package com.formchecker.clinical.service;

import com.formchecker.clinical.entity.AsymmetryLog;
import com.formchecker.clinical.entity.PatientSession;
import com.formchecker.clinical.exception.PatientNotFoundException;
import com.formchecker.clinical.repository.PatientSessionRepository;
import com.lowagie.text.*;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.awt.Color;
import java.io.OutputStream;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * Compiles a patient's raw session/asymmetry data into a formal clinical PDF.
 *
 * Kept deliberately separate from the controller (constraint: decoupled architecture) -
 * this class knows nothing about HTTP; it just needs somewhere to write PDF bytes.
 * The caller decides whether that's a file, a servlet response stream, or a test buffer.
 */
@Service
public class ReportGenerationService {

    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("dd MMM yyyy");
    private static final Color HEADER_BG = new Color(30, 41, 59);
    private static final Color ALT_ROW_BG = new Color(241, 245, 249);

    private final PatientSessionRepository patientSessionRepository;

    public ReportGenerationService(PatientSessionRepository patientSessionRepository) {
        this.patientSessionRepository = patientSessionRepository;
    }

    /**
     * Cheap existence check, meant to be called BEFORE the response is committed (e.g.
     * before a StreamingResponseBody starts writing), so a missing patient can still
     * return a clean 404 instead of a broken PDF after a 200 has already gone out.
     */
    public boolean hasAnySession(String patientId) {
        return patientId != null && !patientId.isBlank()
                && patientSessionRepository.existsByPatientId(patientId);
    }

    /**
     * Streams a full clinical progress report PDF for the given patient directly onto
     * the supplied OutputStream. Writes incrementally via PdfWriter rather than building
     * a byte[] in memory first, so a very long patient history doesn't spike server heap.
     *
     * @throws PatientNotFoundException if no sessions exist for this patientId
     * @throws DocumentException        if the PDF itself cannot be assembled
     */
    @Transactional(readOnly = true)
    public void writeReport(String patientId, OutputStream outputStream) throws DocumentException {
        if (patientId == null || patientId.isBlank()) {
            throw new IllegalArgumentException("patientId must not be blank");
        }

        List<PatientSession> sessions = patientSessionRepository.findByPatientIdOrderBySessionDateAsc(patientId);
        if (sessions.isEmpty()) {
            throw new PatientNotFoundException(patientId);
        }

        Document document = new Document(PageSize.A4, 42, 42, 56, 48);
        try {
            PdfWriter.getInstance(document, outputStream);
            document.addTitle("Clinical Progress Report - " + patientId);
            document.open();

            addTitle(document, patientId);
            addHeaderMetadataTable(document, patientId, sessions);
            addComplianceTable(document, sessions);
            addRomProgressionTable(document, sessions);
            addAsymmetryTable(document, sessions);
        } finally {
            // Document.close() flushes remaining buffered content to the OutputStream.
            // We do NOT close the OutputStream itself here - that's the caller's
            // responsibility (e.g. the servlet container owns the response stream).
            if (document.isOpen()) {
                document.close();
            }
        }
    }

    private void addTitle(Document document, String patientId) throws DocumentException {
        Font titleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 18, Color.BLACK);
        Font subtitleFont = FontFactory.getFont(FontFactory.HELVETICA, 10, Color.GRAY);

        Paragraph title = new Paragraph("Clinical Progress Report", titleFont);
        title.setSpacingAfter(2f);
        document.add(title);

        Paragraph subtitle = new Paragraph("Patient ID: " + patientId, subtitleFont);
        subtitle.setSpacingAfter(16f);
        document.add(subtitle);
    }

    private void addHeaderMetadataTable(Document document, String patientId, List<PatientSession> sessions)
            throws DocumentException {
        LocalDate first = sessions.get(0).getSessionDate();
        LocalDate last = sessions.get(sessions.size() - 1).getSessionDate();

        PdfPTable table = newTable(new float[]{1f, 1f});
        addLabelValueRow(table, "Patient ID", patientId);
        addLabelValueRow(table, "Report generated", LocalDate.now().format(DATE_FMT));
        addLabelValueRow(table, "Sessions on record", String.valueOf(sessions.size()));
        addLabelValueRow(table, "Date range",
                first.format(DATE_FMT) + "  -  " + last.format(DATE_FMT));

        document.add(sectionHeading("Report Summary"));
        document.add(table);
        document.add(spacer());
    }

    private void addComplianceTable(Document document, List<PatientSession> sessions) throws DocumentException {
        int totalReps = 0;
        int sessionsWithReps = 0;
        for (PatientSession s : sessions) {
            if (s.getRepCount() != null) {
                totalReps += s.getRepCount();
                sessionsWithReps++;
            }
        }
        // Guard against division by zero if no session recorded a rep count.
        double avgRepsPerSession = sessionsWithReps == 0 ? 0.0 : (double) totalReps / sessionsWithReps;

        PdfPTable table = newTable(new float[]{1f, 1f});
        addLabelValueRow(table, "Total sessions completed", String.valueOf(sessions.size()));
        addLabelValueRow(table, "Total reps logged", String.valueOf(totalReps));
        addLabelValueRow(table, "Average reps per session", String.format("%.1f", avgRepsPerSession));

        document.add(sectionHeading("Workout Compliance"));
        document.add(table);
        document.add(spacer());
    }

    private void addRomProgressionTable(Document document, List<PatientSession> sessions) throws DocumentException {
        PdfPTable table = newTable(new float[]{1.2f, 1.6f, 1f, 1f, 0.8f});
        addTableHeaderRow(table, "Date", "Exercise", "Max Flexion", "Max Extension", "Reps");

        boolean shaded = false;
        for (PatientSession s : sessions) {
            addDataRow(table, shaded,
                    s.getSessionDate().format(DATE_FMT),
                    nullSafe(s.getExerciseType()),
                    formatDegrees(s.getMaxFlexionAngleDegrees()),
                    formatDegrees(s.getMaxExtensionAngleDegrees()),
                    s.getRepCount() == null ? "-" : String.valueOf(s.getRepCount()));
            shaded = !shaded;
        }

        document.add(sectionHeading("Range of Motion Progression"));
        document.add(table);
        document.add(spacer());
    }

    private void addAsymmetryTable(Document document, List<PatientSession> sessions) throws DocumentException {
        PdfPTable table = newTable(new float[]{1.1f, 1.1f, 0.9f, 0.9f, 0.9f, 0.9f});
        addTableHeaderRow(table, "Date", "Joint", "Left", "Right", "Deviation", "Load shift");

        boolean anyLogs = false;
        boolean shaded = false;
        for (PatientSession s : sessions) {
            for (AsymmetryLog log : s.getAsymmetryLogs()) {
                anyLogs = true;
                addDataRow(table, shaded,
                        s.getSessionDate().format(DATE_FMT),
                        nullSafe(log.getJointName()),
                        formatDegrees(log.getLeftValueDegrees()),
                        formatDegrees(log.getRightValueDegrees()),
                        log.getDeviationPercentage() == null ? "-" : String.format("%.1f%%", log.getDeviationPercentage()),
                        log.isLoadShiftEvent() ? "YES" : "-");
                shaded = !shaded;
            }
        }

        document.add(sectionHeading("Bilateral Asymmetry Log"));
        if (anyLogs) {
            document.add(table);
        } else {
            Font noteFont = FontFactory.getFont(FontFactory.HELVETICA_OBLIQUE, 10, Color.GRAY);
            document.add(new Paragraph("No asymmetry events recorded in this date range.", noteFont));
        }
    }

    // ---- small formatting helpers, kept private since they're presentation-only ----

    private PdfPTable newTable(float[] relativeWidths) throws DocumentException {
        PdfPTable table = new PdfPTable(relativeWidths);
        table.setWidthPercentage(100);
        table.setSpacingBefore(4f);
        return table;
    }

    private Paragraph sectionHeading(String text) {
        Font font = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 13, Color.BLACK);
        Paragraph p = new Paragraph(text, font);
        p.setSpacingBefore(10f);
        p.setSpacingAfter(6f);
        return p;
    }

    private Paragraph spacer() {
        return new Paragraph(" ");
    }

    private void addLabelValueRow(PdfPTable table, String label, String value) {
        Font labelFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 10, Color.DARK_GRAY);
        Font valueFont = FontFactory.getFont(FontFactory.HELVETICA, 10, Color.BLACK);

        PdfPCell labelCell = new PdfPCell(new Phrase(label, labelFont));
        labelCell.setBorderColor(Color.LIGHT_GRAY);
        labelCell.setPadding(6f);

        PdfPCell valueCell = new PdfPCell(new Phrase(value, valueFont));
        valueCell.setBorderColor(Color.LIGHT_GRAY);
        valueCell.setPadding(6f);

        table.addCell(labelCell);
        table.addCell(valueCell);
    }

    private void addTableHeaderRow(PdfPTable table, String... headers) {
        Font headerFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9, Color.WHITE);
        for (String header : headers) {
            PdfPCell cell = new PdfPCell(new Phrase(header, headerFont));
            cell.setBackgroundColor(HEADER_BG);
            cell.setPadding(6f);
            cell.setHorizontalAlignment(Element.ALIGN_CENTER);
            table.addCell(cell);
        }
    }

    private void addDataRow(PdfPTable table, boolean shaded, String... values) {
        Font cellFont = FontFactory.getFont(FontFactory.HELVETICA, 9, Color.BLACK);
        for (String value : values) {
            PdfPCell cell = new PdfPCell(new Phrase(value, cellFont));
            cell.setPadding(5f);
            cell.setHorizontalAlignment(Element.ALIGN_CENTER);
            if (shaded) {
                cell.setBackgroundColor(ALT_ROW_BG);
            }
            table.addCell(cell);
        }
    }

    private String formatDegrees(Double value) {
        return value == null ? "-" : String.format("%.1f°", value);
    }

    private String nullSafe(String value) {
        return value == null || value.isBlank() ? "-" : value;
    }
}
