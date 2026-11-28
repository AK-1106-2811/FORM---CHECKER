package com.formchecker.clinical.exception;

public class PatientNotFoundException extends RuntimeException {

    public PatientNotFoundException(String patientId) {
        super("No recorded sessions found for patientId '" + patientId + "'");
    }
}
