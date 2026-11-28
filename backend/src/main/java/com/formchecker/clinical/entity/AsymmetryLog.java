package com.formchecker.clinical.entity;

import com.fasterxml.jackson.annotation.JsonBackReference;
import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.Instant;

/**
 * One bilateral comparison event within a session, e.g. "left knee flexed 12% less
 * than right knee during rep 4" or a detected load-shift toward one side. Kept as its
 * own table (rather than columns on PatientSession) because a session can have many of
 * these and clinicians care about the pattern over time, not just a single number.
 */
@Entity
@Table(name = "asymmetry_log")
public class AsymmetryLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "patient_session_id", nullable = false)
    @JsonBackReference
    private PatientSession patientSession;

    @NotBlank
    @Column(nullable = false)
    private String jointName;

    @NotNull
    private Double leftValueDegrees;

    @NotNull
    private Double rightValueDegrees;

    /** (|left - right| / max(left, right)) * 100, stored rather than recomputed so
     *  historical reports stay stable even if the calculation method changes later. */
    private Double deviationPercentage;

    private boolean loadShiftEvent;

    @NotNull
    @Column(nullable = false)
    private Instant recordedAt;

    public AsymmetryLog() {
    }

    /**
     * Computes and stores the deviation percentage. Guards against a zero denominator
     * (both sides measuring exactly zero degrees, e.g. a joint that wasn't tracked).
     */
    public void computeDeviationPercentage() {
        if (leftValueDegrees == null || rightValueDegrees == null) {
            this.deviationPercentage = null;
            return;
        }
        double max = Math.max(Math.abs(leftValueDegrees), Math.abs(rightValueDegrees));
        if (max == 0.0) {
            this.deviationPercentage = 0.0;
            return;
        }
        this.deviationPercentage = (Math.abs(leftValueDegrees - rightValueDegrees) / max) * 100.0;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public PatientSession getPatientSession() {
        return patientSession;
    }

    public void setPatientSession(PatientSession patientSession) {
        this.patientSession = patientSession;
    }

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

    public Double getDeviationPercentage() {
        return deviationPercentage;
    }

    public void setDeviationPercentage(Double deviationPercentage) {
        this.deviationPercentage = deviationPercentage;
    }

    public boolean isLoadShiftEvent() {
        return loadShiftEvent;
    }

    public void setLoadShiftEvent(boolean loadShiftEvent) {
        this.loadShiftEvent = loadShiftEvent;
    }

    public Instant getRecordedAt() {
        return recordedAt;
    }

    public void setRecordedAt(Instant recordedAt) {
        this.recordedAt = recordedAt;
    }
}
