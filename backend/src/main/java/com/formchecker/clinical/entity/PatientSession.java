package com.formchecker.clinical.entity;

import com.fasterxml.jackson.annotation.JsonManagedReference;
import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/**
 * One recorded physical-therapy session for a patient: the raw metrics a clinician
 * would want to see trended over time. Deliberately stores raw numbers rather than
 * derived judgments ("good"/"bad") - that interpretation belongs in the report layer,
 * not the data layer.
 */
@Entity
@Table(name = "patient_session", indexes = {
        @Index(name = "idx_patient_session_patient_id", columnList = "patientId")
})
public class PatientSession {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank
    @Column(nullable = false)
    private String patientId;

    @NotNull
    @Column(nullable = false)
    private LocalDate sessionDate;

    @NotBlank
    @Column(nullable = false)
    private String exerciseType;

    /** Maximum joint flexion angle observed this session, in degrees. */
    private Double maxFlexionAngleDegrees;

    /** Maximum joint extension angle observed this session, in degrees. */
    private Double maxExtensionAngleDegrees;

    @PositiveOrZero
    private Integer repCount;

    @Column(length = 1000)
    private String clinicianNotes;

    @OneToMany(mappedBy = "patientSession", cascade = CascadeType.ALL, orphanRemoval = true,
            fetch = FetchType.LAZY)
    @JsonManagedReference
    private List<AsymmetryLog> asymmetryLogs = new ArrayList<>();

    public PatientSession() {
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getPatientId() {
        return patientId;
    }

    public void setPatientId(String patientId) {
        this.patientId = patientId;
    }

    public LocalDate getSessionDate() {
        return sessionDate;
    }

    public void setSessionDate(LocalDate sessionDate) {
        this.sessionDate = sessionDate;
    }

    public String getExerciseType() {
        return exerciseType;
    }

    public void setExerciseType(String exerciseType) {
        this.exerciseType = exerciseType;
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

    public List<AsymmetryLog> getAsymmetryLogs() {
        return asymmetryLogs;
    }

    public void setAsymmetryLogs(List<AsymmetryLog> asymmetryLogs) {
        this.asymmetryLogs = asymmetryLogs;
    }

    /** Convenience method that keeps both sides of the relationship in sync. */
    public void addAsymmetryLog(AsymmetryLog log) {
        asymmetryLogs.add(log);
        log.setPatientSession(this);
    }
}
