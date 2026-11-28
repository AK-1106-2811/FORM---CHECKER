package com.formchecker.clinical.repository;

import com.formchecker.clinical.entity.PatientSession;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PatientSessionRepository extends JpaRepository<PatientSession, Long> {

    List<PatientSession> findByPatientIdOrderBySessionDateAsc(String patientId);

    boolean existsByPatientId(String patientId);
}
