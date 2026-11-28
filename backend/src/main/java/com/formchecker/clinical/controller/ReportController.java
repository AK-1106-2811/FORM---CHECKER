package com.formchecker.clinical.controller;

import com.formchecker.clinical.exception.PatientNotFoundException;
import com.formchecker.clinical.service.ReportGenerationService;
import com.lowagie.text.DocumentException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;

import java.io.IOException;
import java.io.OutputStream;

/**
 * Exposes the clinical PDF report as a download.
 *
 * NOTE ON SECURITY: this endpoint currently has no authentication/authorization check -
 * anyone who can reach it and knows/guesses a patientId can download that patient's
 * report. That is NOT acceptable for real patient health data. Before this goes near
 * real patients, put it behind Spring Security with a check that the authenticated
 * clinician is actually permitted to view this patientId, and put the whole API behind
 * TLS. Flagging this explicitly rather than pretending it's handled.
 */
@RestController
@CrossOrigin(origins = "*")
public class ReportController {

    private static final Logger log = LoggerFactory.getLogger(ReportController.class);

    private final ReportGenerationService reportGenerationService;

    public ReportController(ReportGenerationService reportGenerationService) {
        this.reportGenerationService = reportGenerationService;
    }

    @GetMapping("/api/reports/download/{patientId}")
    public ResponseEntity<StreamingResponseBody> downloadReport(@PathVariable String patientId) {
        if (patientId == null || patientId.isBlank()) {
            return ResponseEntity.badRequest().build();
        }

        // Checked BEFORE we build the StreamingResponseBody, and therefore before Spring
        // commits any response headers - this is what lets a missing patient come back
        // as a clean 404 instead of a 200 that then breaks mid-stream.
        if (!reportGenerationService.hasAnySession(patientId)) {
            throw new PatientNotFoundException(patientId);
        }

        // StreamingResponseBody writes directly onto the servlet response's OutputStream
        // as the PDF is built, instead of materializing the whole document as a byte[]
        // in server memory first - this is what actually satisfies the "don't buffer
        // large byte arrays" requirement, more so than any byte[]-returning signature would.
        StreamingResponseBody body = (OutputStream outputStream) -> {
            try {
                reportGenerationService.writeReport(patientId, outputStream);
            } catch (DocumentException e) {
                log.error("Failed to assemble PDF for patient {}", patientId, e);
                throw new IOException("Failed to generate PDF report", e);
            }
        };

        String filename = "pt-report-" + patientId.replaceAll("[^a-zA-Z0-9_-]", "_") + ".pdf";
        HttpHeaders headers = new HttpHeaders();
        headers.setContentDisposition(ContentDisposition.attachment().filename(filename).build());

        return ResponseEntity.ok()
                .headers(headers)
                .contentType(MediaType.APPLICATION_PDF)
                .body(body);
    }
}
