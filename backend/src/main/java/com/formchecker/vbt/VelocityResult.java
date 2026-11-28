package com.formchecker.vbt;

/**
 * What we send back to the browser after processing one incoming frame: the
 * instantaneous velocity and what phase of the rep we currently think we're in.
 */
public class VelocityResult {

    public enum Phase {
        IDLE,        // not enough motion to classify yet
        ECCENTRIC,   // lowering (bar moving down)
        CONCENTRIC   // lifting (bar moving up) - the phase we look for a sticking point in
    }

    private final String type = "velocity";
    private String sessionId;
    private long timestampMillis;
    private double velocityMetersPerSecond;
    private Phase phase;
    private boolean error;
    private String errorMessage;

    public VelocityResult() {
    }

    public static VelocityResult of(String sessionId, long timestampMillis,
                                     double velocityMetersPerSecond, Phase phase) {
        VelocityResult r = new VelocityResult();
        r.sessionId = sessionId;
        r.timestampMillis = timestampMillis;
        r.velocityMetersPerSecond = velocityMetersPerSecond;
        r.phase = phase;
        r.error = false;
        return r;
    }

    public static VelocityResult error(String sessionId, String message) {
        VelocityResult r = new VelocityResult();
        r.sessionId = sessionId;
        r.error = true;
        r.errorMessage = message;
        return r;
    }

    public String getType() {
        return type;
    }

    public String getSessionId() {
        return sessionId;
    }

    public long getTimestampMillis() {
        return timestampMillis;
    }

    public double getVelocityMetersPerSecond() {
        return velocityMetersPerSecond;
    }

    public Phase getPhase() {
        return phase;
    }

    public boolean isError() {
        return error;
    }

    public String getErrorMessage() {
        return errorMessage;
    }
}
