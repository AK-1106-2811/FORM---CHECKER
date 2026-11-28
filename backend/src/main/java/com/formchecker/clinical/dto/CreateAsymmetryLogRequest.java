package com.formchecker.clinical.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public class CreateAsymmetryLogRequest {

    @NotBlank
    private String jointName;

    @NotNull
    private Double leftValueDegrees;

    @NotNull
    private Double rightValueDegrees;

    private boolean loadShiftEvent;

    public String getJointName() {
        return jointName;
    }

    public void setJointName(String jointName) {
        this.jointName = jointName;
    }

    public Double getLeftValueDegrees() {
        return leftValueDegrees;
    }

    public void setLeftValueDegrees(Double leftValueDegrees) {
        this.leftValueDegrees = leftValueDegrees;
    }

    public Double getRightValueDegrees() {
        return rightValueDegrees;
    }

    public void setRightValueDegrees(Double rightValueDegrees) {
        this.rightValueDegrees = rightValueDegrees;
    }

    public boolean isLoadShiftEvent() {
        return loadShiftEvent;
    }

    public void setLoadShiftEvent(boolean loadShiftEvent) {
        this.loadShiftEvent = loadShiftEvent;
    }
}
