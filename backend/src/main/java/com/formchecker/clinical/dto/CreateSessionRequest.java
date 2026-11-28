package com.formchecker.clinical.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.PositiveOrZero;

import java.time.LocalDate;

public class CreateSessionRequest {

    @NotBlank
    private String exerciseType;

    private LocalDate sessionDate; // optional - defaults to today if omitted

    private Double maxFlexionAngleDegrees;

    private Double maxExtensionAngleDegrees;

    @PositiveOrZero
    private Integer repCount;

    private String clinicianNotes;

    public String getExerciseType() {
        return exerciseType;
    }

    public void setExerciseType(String exerciseType) {
        this.exerciseType = exerciseType;
    }

    public LocalDate getSessionDate() {
        return sessionDate;
    }

    public void setSessionDate(LocalDate sessionDate) {
        this.sessionDate = sessionDate;
    }

    public Double getMaxFlexionAngleDegrees() {
        return maxFlexionAngleDegrees;
    }

    public void setMaxFlexionAngleDegrees(Double maxFlexionAngleDegrees) {
        this.maxFlexionAngleDegrees = maxFlexionAngleDegrees;
    }

    public Double getMaxExtensionAngleDegrees() {
        return maxExtensionAngleDegrees;
    }

    public void setMaxExtensionAngleDegrees(Double maxExtensionAngleDegrees) {
        this.maxExtensionAngleDegrees = maxExtensionAngleDegrees;
    }

    public Integer getRepCount() {
        return repCount;
    }

    public void setRepCount(Integer repCount) {
        this.repCount = repCount;
    }

    public String getClinicianNotes() {
        return clinicianNotes;
    }

    public void setClinicianNotes(String clinicianNotes) {
        this.clinicianNotes = clinicianNotes;
    }
}
