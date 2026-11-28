package com.formchecker.model;

/**
 * One point from the pose model (MediaPipe PoseLandmarker gives 33 of these per frame).
 * x, y, z are normalized 0-1 image coordinates. visibility is the model's own
 * confidence that this joint is actually visible in the frame (0-1).
 */
public class Landmark {

    private double x;
    private double y;
    private double z;
    private double visibility;

    public Landmark() {
        // needed for JSON deserialization
    }

    public Landmark(double x, double y, double z, double visibility) {
        this.x = x;
        this.y = y;
        this.z = z;
        this.visibility = visibility;
    }

    public double getX() {
        return x;
    }

    public void setX(double x) {
        this.x = x;
    }

    public double getY() {
        return y;
    }

    public void setY(double y) {
        this.y = y;
    }

    public double getZ() {
        return z;
    }

    public void setZ(double z) {
        this.z = z;
    }

    public double getVisibility() {
        return visibility;
    }

    public void setVisibility(double visibility) {
        this.visibility = visibility;
    }
}
