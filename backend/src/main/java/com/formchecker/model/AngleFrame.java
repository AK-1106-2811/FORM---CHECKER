package com.formchecker.model;

import java.util.*;

/**
 * One frame's worth of joint angles, e.g. {"leftKnee": 92.4, "rightKnee": 90.1, "hip": 81.0}.
 * Using a name -> degrees map (instead of fixed fields) means the same class works for
 * any exercise: a squat cares about knees and hips, a bicep curl cares about elbows, etc.
 * A missing joint for a frame (occluded, low confidence) is simply left out of the map
 * rather than stored as a fake value - the scorer knows to skip it.
 */
public class AngleFrame {

    private Map<String, Double> angles = new HashMap<>();

    public AngleFrame() {
    }

    public AngleFrame(Map<String, Double> angles) {
        this.angles = angles;
    }

    public Map<String, Double> getAngles() {
        return angles;
    }

    public void setAngles(Map<String, Double> angles) {
        this.angles = angles;
    }

    public void put(String jointName, double degrees) {
        angles.put(jointName, degrees);
    }

    public Double get(String jointName) {
        return angles.get(jointName);
    }
}
