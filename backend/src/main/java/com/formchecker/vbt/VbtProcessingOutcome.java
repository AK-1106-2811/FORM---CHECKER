package com.formchecker.vbt;

/**
 * Result of processing one frame: always a VelocityResult, and - only on the frame
 * where a concentric phase just ended - a RepSummary as well.
 */
public final class VbtProcessingOutcome {

    private final VelocityResult velocityResult;
    private final RepSummary completedRep; // null unless a rep finished on this frame

    private VbtProcessingOutcome(VelocityResult velocityResult, RepSummary completedRep) {
        this.velocityResult = velocityResult;
        this.completedRep = completedRep;
    }

    public static VbtProcessingOutcome of(VelocityResult velocityResult, RepSummary completedRep) {
        return new VbtProcessingOutcome(velocityResult, completedRep);
    }

    public static VbtProcessingOutcome of(VelocityResult velocityResult) {
        return new VbtProcessingOutcome(velocityResult, null);
    }

    public VelocityResult getVelocityResult() {
        return velocityResult;
    }

    public boolean hasCompletedRep() {
        return completedRep != null;
    }

    public RepSummary getCompletedRep() {
        return completedRep;
    }
}
