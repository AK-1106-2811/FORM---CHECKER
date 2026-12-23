package com.formchecker.vbt;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;

/**
 * One incoming (x, y, t) sample from the browser for a tracked point (bar or hand).
 * Deserialized straight from the WebSocket JSON message.
 */
public class FrameSample {

    private String sessionId;
    private double xPixel;
    private double yPixel;
    private long timestampMillis;

    public FrameSample() {
        // required for Jackson deserialization
    }

    public FrameSample(String sessionId, double xPixel, double yPixel, long timestampMillis) {
        this.sessionId = sessionId;
        this.xPixel = xPixel;
        this.yPixel = yPixel;
        this.timestampMillis = timestampMillis;
    }

    public String getSessionId() {
        return sessionId;
    }

    public void setSessionId(String sessionId) {
        this.sessionId = sessionId;
    }

    @JsonProperty("xPixel")
    @JsonAlias("xpixel")
    public double getXPixel() {
        return xPixel;
    }

    public void setXPixel(double xPixel) {
        this.xPixel = xPixel;
    }

    @JsonProperty("yPixel")
    @JsonAlias("ypixel")
    public double getYPixel() {
        return yPixel;
    }

    public void setYPixel(double yPixel) {
        this.yPixel = yPixel;
    }

    public long getTimestampMillis() {
        return timestampMillis;
    }

    public void setTimestampMillis(long timestampMillis) {
        this.timestampMillis = timestampMillis;
    }
}
