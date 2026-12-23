package com.formchecker.vbt;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Owns all per-session VBT state and is the only place that mutates it. Thread safety
 * strategy: one lock object per session (not a single global lock), so frames for
 * different lifters/sessions never contend with each other, while frames for the SAME
 * session (which must be processed in order) are serialized correctly.
 */
@Service
public class VbtTrackingService {

    private final Map<String, SessionState> sessions = new ConcurrentHashMap<>();

    @Value("${vbt.session.ttl-ms:600000}")
    private long sessionTtlMillis;

    /**
     * Establishes the pixels-per-meter calibration for a session. Must be called before
     * any frames are processed for that session.
     *
     * @throws IllegalArgumentException if the calibration inputs are invalid
     */
    public void calibrate(String sessionId, double referencePixelLength, double referenceRealWorldMeters) {
        if (sessionId == null || sessionId.isBlank()) {
            throw new IllegalArgumentException("sessionId must not be blank");
        }
        if (referenceRealWorldMeters <= 0 || !Double.isFinite(referenceRealWorldMeters)) {
            throw new IllegalArgumentException("referenceRealWorldMeters must be a positive number");
        }
        if (referencePixelLength <= 0 || !Double.isFinite(referencePixelLength)) {
            throw new IllegalArgumentException("referencePixelLength must be a positive number");
        }
        double pixelsPerMeter = referencePixelLength / referenceRealWorldMeters;
        if (!Double.isFinite(pixelsPerMeter) || pixelsPerMeter < 1 || pixelsPerMeter > 1_000_000) {
            throw new IllegalArgumentException("Scale is outside the supported range.");
        }
        SessionState state = sessions.computeIfAbsent(sessionId, id -> new SessionState());
        synchronized (state) {
            state.pixelsPerMeter = pixelsPerMeter;
            state.lastActivityMillis = System.currentTimeMillis();
        }
    }

    public void resetSession(String sessionId) {
        sessions.remove(sessionId);
    }

    public boolean isCalibrated(String sessionId) {
        SessionState state = sessions.get(sessionId);
        return state != null && state.pixelsPerMeter > 0;
    }

    /**
     * Processes one incoming frame for a session and returns the resulting velocity
     * (always) plus a completed rep summary (only on the frame where a concentric
     * phase just ended).
     */
    public VbtProcessingOutcome processFrame(FrameSample sample) {
        if (sample == null || sample.getSessionId() == null || sample.getSessionId().isBlank()) {
            return VbtProcessingOutcome.of(VelocityResult.error(
                    sample == null ? null : sample.getSessionId(), "Missing sessionId on frame."));
        }
        if (Double.isNaN(sample.getXPixel()) || Double.isNaN(sample.getYPixel())
                || Double.isInfinite(sample.getXPixel()) || Double.isInfinite(sample.getYPixel())) {
            return VbtProcessingOutcome.of(
                    VelocityResult.error(sample.getSessionId(), "Received non-finite coordinates."));
        }

        SessionState state = sessions.get(sample.getSessionId());
        if (state == null || state.pixelsPerMeter <= 0) {
            return VbtProcessingOutcome.of(VelocityResult.error(sample.getSessionId(),
                    "Session is not calibrated yet. Call the calibration endpoint first."));
        }

        synchronized (state) {
            state.lastActivityMillis = System.currentTimeMillis();

            if (state.lastSample == null) {
                state.lastSample = sample;
                state.currentPhase = VelocityResult.Phase.IDLE;
                return VbtProcessingOutcome.of(
                        VelocityResult.of(sample.getSessionId(), sample.getTimestampMillis(), 0.0,
                                VelocityResult.Phase.IDLE));
            }

            long deltaTimeMillis = sample.getTimestampMillis() - state.lastSample.getTimestampMillis();
            if (deltaTimeMillis <= 0) {
                // out-of-order or duplicate frame - drop it rather than corrupt the
                // velocity math or the rep state machine. Don't update lastSample.
                return VbtProcessingOutcome.of(VelocityResult.error(sample.getSessionId(),
                        "Received a frame with a non-increasing timestamp; frame ignored."));
            }

            // Screen y grows downward, so "moving up" (concentric direction for a
            // standard lift) is previousY - currentY being positive.
            double deltaYPixels = state.lastSample.getYPixel() - sample.getYPixel();
            double velocity = VbtPhysicsUtils.computeVelocityMetersPerSecond(
                    deltaYPixels, deltaTimeMillis, state.pixelsPerMeter);

            if (deltaTimeMillis > VbtPhysicsUtils.MAX_VALID_DELTA_T_MILLIS) {
                state.lastSample = sample;
                state.currentPhase = VelocityResult.Phase.IDLE;
                state.clearRise();
                return VbtProcessingOutcome.of(VelocityResult.error(sample.getSessionId(), "Video interrupted."));
            }
            VelocityResult.Phase newPhase = classifyPhase(velocity, state.currentPhase);
            if (Math.abs(velocity) < .04) {
                state.quietMillis += deltaTimeMillis;
                if (state.quietMillis >= 300) newPhase = VelocityResult.Phase.IDLE;
                else newPhase = state.currentPhase;
            } else {
                state.quietMillis = 0;
            }

            RepSummary completedRep = null;
            if (newPhase == VelocityResult.Phase.CONCENTRIC) {
                if (velocity >= .04 && state.currentConcentricVelocities.size() < 2000) {
                    state.riseMeters += velocity * deltaTimeMillis / 1000.0;
                    state.currentConcentricVelocities.add(velocity);
                    state.currentConcentricTimestamps.add(sample.getTimestampMillis());
                }
            } else if (state.currentPhase == VelocityResult.Phase.CONCENTRIC
                    && !state.currentConcentricVelocities.isEmpty()) {
                // the concentric phase that was in progress just ended -> a rep completed
                if (state.riseMeters >= .05 && state.currentConcentricVelocities.size() >= 3) {
                    completedRep = buildRepSummary(state, sample.getSessionId());
                }
                state.clearRise();
            }

            state.currentPhase = newPhase;
            state.lastSample = sample;

            VelocityResult velocityResult = VelocityResult.of(
                    sample.getSessionId(), sample.getTimestampMillis(), velocity, newPhase);

            return completedRep == null
                    ? VbtProcessingOutcome.of(velocityResult)
                    : VbtProcessingOutcome.of(velocityResult, completedRep);
        }
    }

    private VelocityResult.Phase classifyPhase(double velocity, VelocityResult.Phase previousPhase) {
        if (velocity > VbtPhysicsUtils.MOVEMENT_THRESHOLD_MPS) {
            return VelocityResult.Phase.CONCENTRIC;
        }
        if (velocity < -VbtPhysicsUtils.MOVEMENT_THRESHOLD_MPS) {
            return VelocityResult.Phase.ECCENTRIC;
        }
        // near-zero velocity: keep whatever phase we were already in to avoid flicker
        // from sensor jitter right around a direction change
        return previousPhase == null ? VelocityResult.Phase.IDLE : previousPhase;
    }

    private RepSummary buildRepSummary(SessionState state, String sessionId) {
        List<Double> velocities = state.currentConcentricVelocities;

        double peak = Double.NEGATIVE_INFINITY;
        double sum = 0;
        for (double v : velocities) {
            if (v > peak) {
                peak = v;
            }
            sum += v;
        }
        double mean = velocities.isEmpty() ? 0 : sum / velocities.size();

        int stickingIndex = VbtPhysicsUtils.findStickingPointIndex(velocities);

        RepSummary summary = new RepSummary();
        summary.setSessionId(sessionId);
        summary.setRepNumber(++state.repCounter);
        summary.setPeakConcentricVelocityMps(peak == Double.NEGATIVE_INFINITY ? 0 : peak);
        summary.setMeanConcentricVelocityMps(mean);
        summary.setConcentricSampleCount(velocities.size());

        if (stickingIndex >= 0) {
            summary.setStickingPointVelocityMps(velocities.get(stickingIndex));
            summary.setStickingPointTimestampMillis(state.currentConcentricTimestamps.get(stickingIndex));
        }

        return summary;
    }

    /**
     * Periodic cleanup so a client that disconnects without a clean WebSocket close
     * (phone locks, tab crashes, wifi drops) doesn't leak session state in memory forever.
     */
    @Scheduled(fixedDelayString = "${vbt.session.ttl-ms:600000}")
    void evictStaleSessions() {
        long now = System.currentTimeMillis();
        sessions.entrySet().removeIf(entry -> {
            SessionState state = entry.getValue();
            synchronized (state) {
                return (now - state.lastActivityMillis) > sessionTtlMillis;
            }
        });
    }

    /** All mutable state for one tracked session. Access must be synchronized on the
     *  instance itself (see usage above) since multiple frames for the same session
     *  could theoretically arrive on different threads. */
    private static final class SessionState {
        long quietMillis;
        double riseMeters;
        void clearRise() {
            currentConcentricVelocities.clear();
            currentConcentricTimestamps.clear();
            riseMeters = 0;
        }
        volatile double pixelsPerMeter = -1;
        FrameSample lastSample;
        VelocityResult.Phase currentPhase = VelocityResult.Phase.IDLE;
        int repCounter = 0;
        final List<Double> currentConcentricVelocities = new ArrayList<>();
        final List<Long> currentConcentricTimestamps = new ArrayList<>();
        volatile long lastActivityMillis = System.currentTimeMillis();
    }
}
