package com.formchecker.vbt;

import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/vbt")
@CrossOrigin(origins = "*")
public class VbtCalibrationController {

    private final VbtTrackingService trackingService;

    public VbtCalibrationController(VbtTrackingService trackingService) {
        this.trackingService = trackingService;
    }

    @PostMapping("/calibrate")
    public ResponseEntity<Map<String, Object>> calibrate(@Valid @RequestBody CalibrationRequest request) {
        try {
            trackingService.calibrate(request.getSessionId(), request.getReferencePixelLength(),
                    request.getReferenceRealWorldMeters());
            double pixelsPerMeter = request.getReferencePixelLength() / request.getReferenceRealWorldMeters();
            return ResponseEntity.ok(Map.of(
                    "sessionId", request.getSessionId(),
                    "pixelsPerMeter", pixelsPerMeter,
                    "calibrated", true
            ));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping("/session/{sessionId}/reset")
    public ResponseEntity<Map<String, Object>> reset(@PathVariable String sessionId) {
        if (sessionId == null || sessionId.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "sessionId must not be blank"));
        }
        trackingService.resetSession(sessionId);
        return ResponseEntity.ok(Map.of("sessionId", sessionId, "reset", true));
    }

    @GetMapping("/session/{sessionId}/status")
    public ResponseEntity<Map<String, Object>> status(@PathVariable String sessionId) {
        return ResponseEntity.ok(Map.of(
                "sessionId", sessionId,
                "calibrated", trackingService.isCalibrated(sessionId)
        ));
    }
}
