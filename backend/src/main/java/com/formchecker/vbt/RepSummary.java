package com.formchecker.vbt;

/**
 * Emitted once per completed rep: the headline VBT numbers a lifter actually cares
 * about, including the isolated sticking point.
 */
public class RepSummary {

    private final String type = "repSummary";
    private String sessionId;
    private int repNumber;
    private double peakConcentricVelocityMps;
    private double meanConcentricVelocityMps;
    private Double stickingPointVelocityMps; // null if none could be identified
    private Long stickingPointTimestampMillis; // null if none could be identified
    private int concentricSampleCount;

    public RepSummary() {
    }

    public String getType() {
        return type;
    }

    public String getSessionId() {
        return sessionId;
    }

    public void setSessionId(String sessionId) {
        this.sessionId = sessionId;
    }

    public int getRepNumber() {
        return repNumber;
    }

    public void setRepNumber(int repNumber) {
        this.repNumber = repNumber;
    }

    public double getPeakConcentricVelocityMps() {
        return peakConcentricVelocityMps;
    }

    public void setPeakConcentricVelocityMps(double peakConcentricVelocityMps) {
        this.peakConcentricVelocityMps = peakConcentricVelocityMps;
    }

    public double getMeanConcentricVelocityMps() {
        return meanConcentricVelocityMps;
    }

    public void setMeanConcentricVelocityMps(double meanConcentricVelocityMps) {
        this.meanConcentricVelocityMps = meanConcentricVelocityMps;
    }

    public Double getStickingPointVelocityMps() {
        return stickingPointVelocityMps;
    }

    public void setStickingPointVelocityMps(Double stickingPointVelocityMps) {
        this.stickingPointVelocityMps = stickingPointVelocityMps;
    }

    public Long getStickingPointTimestampMillis() {
        return stickingPointTimestampMillis;
    }

    public void setStickingPointTimestampMillis(Long stickingPointTimestampMillis) {
        this.stickingPointTimestampMillis = stickingPointTimestampMillis;
    }

    public int getConcentricSampleCount() {
        return concentricSampleCount;
    }

    public void setConcentricSampleCount(int concentricSampleCount) {
        this.concentricSampleCount = concentricSampleCount;
    }
}
