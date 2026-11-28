package com.formchecker.clinical.repository;

import com.formchecker.clinical.entity.AsymmetryLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AsymmetryLogRepository extends JpaRepository<AsymmetryLog, Long> {

    List<AsymmetryLog> findByPatientSessionIdOrderByRecordedAtAsc(Long patientSessionId);
}
