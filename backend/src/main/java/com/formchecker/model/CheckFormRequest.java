package com.formchecker.model;

import java.util.List;

/**
 * What the frontend sends us: which workout this is, plus the raw pose landmarks
 * captured frame-by-frame while the user performed the movement.
 * frames.get(i) is the list of 33 landmarks detected at frame i.
 */
public class CheckFormRequest {

    private String workout;
    private List<List<Landmark>> frames;

    public String getWorkout() {
        return workout;
    }

    public void setWorkout(String workout) {
        this.workout = workout;
    }

    public List<List<Landmark>> getFrames() {
        return frames;
    }

    public void setFrames(List<List<Landmark>> frames) {
        this.frames = frames;
    }
}
