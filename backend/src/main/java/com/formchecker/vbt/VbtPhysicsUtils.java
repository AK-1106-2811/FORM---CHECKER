package com.formchecker.vbt;

/**
 * Pure math for velocity-based training. Deliberately has zero Spring annotations and
 * zero references to the service/controller layer, so the physics can be unit tested
 * and re-tuned independently of how frames arrive (WebSocket today, could be anything
 * later).
 */
public final class VbtPhysicsUtils {

    /** Minimum time delta we'll trust for a velocity calculation. Two frames closer
     *  together than this are almost certainly a duplicate/glitched timestamp rather
     *  than real motion, and dividing by a near-zero delta blows up the result. */
    public static final double MIN_VALID_DELTA_T_MILLIS = 2.0;

    /** Above this we assume the frame was dropped/stalled (e.g. tab backgrounded) and
     *  the sample pair shouldn't be used to compute a velocity. */
    public static final double MAX_VALID_DELTA_T_MILLIS = 500.0;

    /** A rep's concentric (upward) phase must contain at least this many samples for a
     *  sticking point to be considered meaningful - fewer than this and "the minimum"
     *  is just noise, not a real deceleration event. */
    public static final int MIN_SAMPLES_FOR_STICKING_POINT = 4;

    /** Velocity magnitude (m/s) below which we consider the bar "not moving" - used to
     *  separate genuine phase transitions from sensor jitter around zero. */
    public static final double MOVEMENT_THRESHOLD_MPS = 0.02;

    private VbtPhysicsUtils() {
        // utility class, not meant to be instantiated
    }

    /**
     * Converts a pixel measurement to meters using a calibration factor established by
     * the user (they measure a known real-world distance, e.g. a 0.45 m plate diameter,
     * against how many pixels it spans on screen).
     *
     * @throws IllegalArgumentException if the calibration factor is not a usable positive number
     */
    public static double pixelsToMeters(double pixels, double pixelsPerMeter) {
        if (pixelsPerMeter <= 0 || Double.isNaN(pixelsPerMeter) || Double.isInfinite(pixelsPerMeter)) {
            throw new IllegalArgumentException(
                    "pixelsPerMeter must be a positive finite number, got: " + pixelsPerMeter);
        }
        if (Double.isNaN(pixels) || Double.isInfinite(pixels)) {
            throw new IllegalArgumentException("pixels must be a finite number, got: " + pixels);
        }
        return pixels / pixelsPerMeter;
    }

    /**
     * Instantaneous velocity between two consecutive frames, in meters/second.
     * Positive = moving up on screen (y decreasing), which we treat as the concentric
     * direction for a standard vertical lift.
     *
     * @param deltaYPixels   previousY - currentY, in screen pixels (so "up" is positive)
     * @param deltaTimeMillis wall-clock time between the two frames, in milliseconds
     * @param pixelsPerMeter  calibration factor for this session
     * @return velocity in m/s, or 0.0 if the time delta is outside the trusted range
     *         (rather than throwing, since one bad frame shouldn't crash a real-time stream)
     */
    public static double computeVelocityMetersPerSecond(double deltaYPixels, double deltaTimeMillis,
                                                          double pixelsPerMeter) {
        if (Double.isNaN(deltaYPixels) || Double.isInfinite(deltaYPixels)) {
            return 0.0;
        }
        if (deltaTimeMillis < MIN_VALID_DELTA_T_MILLIS || deltaTimeMillis > MAX_VALID_DELTA_T_MILLIS) {
            // guards the division-by-zero / division-by-near-zero case, and rejects
            // stalled frame gaps that would otherwise register as a huge fake velocity
            return 0.0;
        }
        double deltaYMeters = pixelsToMeters(deltaYPixels, pixelsPerMeter);
        double deltaTimeSeconds = deltaTimeMillis / 1000.0;
        return deltaYMeters / deltaTimeSeconds;
    }

    /**
     * Finds the sticking point - the local minimum velocity - within one rep's
     * concentric-phase velocity samples. This is deliberately an INTERIOR local minimum
     * (never the first or last sample): the true sticking point is a mid-lift
     * deceleration, not the natural near-zero velocity at the very start or top of the rep.
     *
     * @param concentricVelocities velocity samples (m/s, all should be roughly positive)
     *                             in chronological order for a single rep's upward phase
     * @return the index (into the input list) of the sticking point, or -1 if there
     *         isn't enough data to identify one meaningfully
     */
    public static int findStickingPointIndex(java.util.List<Double> concentricVelocities) {
        if (concentricVelocities == null || concentricVelocities.size() < MIN_SAMPLES_FOR_STICKING_POINT) {
            return -1;
        }

        int minIndex = -1;
        double minValue = Double.POSITIVE_INFINITY;

        // Interior only: skip index 0 and the last index on purpose.
        for (int i = 1; i < concentricVelocities.size() - 1; i++) {
            Double v = concentricVelocities.get(i);
            if (v == null || Double.isNaN(v)) {
                continue;
            }
            Double previous = concentricVelocities.get(i - 1);
            Double next = concentricVelocities.get(i + 1);
            if (previous != null && next != null && v < previous && v < next && v < minValue) {
                minValue = v;
                minIndex = i;
            }
        }
        return minIndex;
    }
}
