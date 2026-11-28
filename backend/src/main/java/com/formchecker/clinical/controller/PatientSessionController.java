package com.formchecker.clinical.controller;

import com.formchecker.clinical.dto.CreateAsymmetryLogRequest;
import com.formchecker.clinical.dto.CreateSessionRequest;
import com.formchecker.clinical.entity.AsymmetryLog;
import com.formchecker.clinical.entity.PatientSession;
import com.formchecker.clinical.repository.PatientSessionRepository;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.NoSuchElementException;

@RestController
@RequestMapping("/api/patients/{patientId}/sessions")
@CrossOrigin(origins = "*")
public class PatientSessionController {

    private final PatientSessionRepository patientSessionRepository;

    public PatientSessionController(PatientSessionRepository patientSessionRepository) {
        this.patientSessionRepository = patientSessionRepository;
    }

    @GetMapping
    public ResponseEntity<List<PatientSession>> listSessions(@PathVariable String patientId) {
        return ResponseEntity.ok(patientSessionRepository.findByPatientIdOrderBySessionDateAsc(patientId));
    }

    @PostMapping
    public ResponseEntity<PatientSession> createSession(@PathVariable String patientId,
                                                          @Valid @RequestBody CreateSessionRequest request) {
        PatientSession session = new PatientSession();
        session.setPatientId(patientId);
        session.setExerciseType(request.getExerciseType());
        session.setSessionDate(request.getSessionDate() != null ? request.getSessionDate() : LocalDate.now());
        session.setMaxFlexionAngleDegrees(request.getMaxFlexionAngleDegrees());
        session.setMaxExtensionAngleDegrees(request.getMaxExtensionAngleDegrees());
        session.setRepCount(request.getRepCount());
        session.setClinicianNotes(request.getClinicianNotes());

        PatientSession saved = patientSessionRepository.save(session);
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @PostMapping("/{sessionId}/asymmetry-logs")
    public ResponseEntity<PatientSession> addAsymmetryLog(@PathVariable String patientId,
                                                            @PathVariable Long sessionId,
                                                            @Valid @RequestBody CreateAsymmetryLogRequest request) {
        PatientSession session = patientSessionRepository.findById(sessionId)
                .orElseThrow(() -> new NoSuchElementException("No session with id " + sessionId));

        if (!session.getPatientId().equals(patientId)) {
            // defensive check: the sessionId path segment must actually belong to the
            // patientId path segment, not just exist somewhere in the database
            return ResponseEntity.badRequest().build();
        }

        AsymmetryLog log = new AsymmetryLog();
        log.setJointName(request.getJointName());
        log.setLeftValueDegrees(request.getLeftValueDegrees());
        log.setRightValueDegrees(request.getRightValueDegrees());
        log.setLoadShiftEvent(request.isLoadShiftEvent());
        log.setRecordedAt(Instant.now());
        log.computeDeviationPercentage();

        session.addAsymmetryLog(log);
        PatientSession saved = patientSessionRepository.save(session);
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }
}
