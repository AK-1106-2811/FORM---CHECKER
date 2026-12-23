package com.formchecker.vbt;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import java.io.IOException;

/**
 * Handles the /ws/vbt socket. Each incoming text frame is a JSON-encoded FrameSample;
 * each outgoing text frame is either a VelocityResult or (when a rep just finished)
 * both a VelocityResult and a RepSummary, sent as two separate messages so the client
 * doesn't need to branch on message shape.
 */
@Component
public class VbtWebSocketHandler extends TextWebSocketHandler {

    private static final Logger log = LoggerFactory.getLogger(VbtWebSocketHandler.class);

    private final VbtTrackingService trackingService;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public VbtWebSocketHandler(VbtTrackingService trackingService) {
        this.trackingService = trackingService;
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) {
        FrameSample sample;
        try {
            var payload = objectMapper.readTree(message.getPayload());
            // The calibration POST and socket can land on different instances.
            if (payload.has("referencePixelLength")) {
                var calibration = objectMapper.treeToValue(payload, CalibrationRequest.class);
                trackingService.resetSession(session.getId());
                trackingService.calibrate(session.getId(), calibration.getReferencePixelLength(),
                        calibration.getReferenceRealWorldMeters());
                session.getAttributes().put("calibrated", true);
                return;
            }
            sample = objectMapper.treeToValue(payload, FrameSample.class);
            if (sample == null) throw new IllegalArgumentException();
            if (session.getAttributes().containsKey("calibrated")) sample.setSessionId(session.getId());
        } catch (IOException | IllegalArgumentException e) {
            sendSafely(session, VelocityResult.error(null, "Invalid tracking data."));
            return;
        }

        try {
            VbtProcessingOutcome outcome = trackingService.processFrame(sample);
            sendSafely(session, outcome.getVelocityResult());
            if (outcome.hasCompletedRep()) {
                sendSafely(session, outcome.getCompletedRep());
            }
        } catch (Exception e) {
            // Defensive catch-all: a single malformed/edge-case frame must never kill
            // the socket for the rest of the set.
            log.error("Unexpected error processing VBT frame on session {}", session.getId(), e);
            sendSafely(session, VelocityResult.error(sample.getSessionId(),
                    "Internal error processing frame."));
        }
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        log.info("VBT WebSocket connection opened: {}", session.getId());
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        trackingService.resetSession(session.getId());
        log.info("VBT WebSocket connection closed: {} ({})", session.getId(), status);
    }

    private void sendSafely(WebSocketSession session, Object payload) {
        if (!session.isOpen()) {
            return;
        }
        try {
            session.sendMessage(new TextMessage(objectMapper.writeValueAsString(payload)));
        } catch (IOException e) {
            log.warn("Failed to send VBT message on session {}: {}", session.getId(), e.getMessage());
        }
    }
}
