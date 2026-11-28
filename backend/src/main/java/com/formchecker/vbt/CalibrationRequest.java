package com.formchecker.vbt;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;

/**
 * Payload for POST /api/vbt/calibrate. The client measures a known real-world object
 * on screen (e.g. a 0.45m diameter plate) and tells us how many pixels it spanned.
 */
public class CalibrationRequest {

    @NotBlank
    private String sessionId;

    @Positive
    private double referencePixelLength;

    @Positive
    private double referenceRealWorldMeters;

    public String getSessionId() {
        return sessionId;
    }

    public void setSessionId(String sessionId) {
        this.sessionId = sessionId;
    }

    public double getReferencePixelLength() {
        return referencePixelLength;
    }

    public void setReferencePixelLength(double referencePixelLength) {
        this.referencePixelLength = referencePixelLength;
    }

    public double getReferenceRealWorldMeters() {
        return referenceRealWorldMeters;
    }

    public void setReferenceRealWorldMeters(double referenceRealWorldMeters) {
        this.referenceRealWorldMeters = referenceRealWorldMeters;
    }
}
