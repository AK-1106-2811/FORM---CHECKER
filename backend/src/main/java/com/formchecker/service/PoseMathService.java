package com.formchecker.service;

import com.formchecker.model.AngleFrame;
import com.formchecker.model.Landmark;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * Converts raw (x, y) landmark coordinates into joint angles.
 *
 * Why angles instead of raw coordinates? Two people doing an identical squat will have
 * completely different x/y numbers if one is closer to the camera, taller, or standing
 * slightly left of frame. The angle at a joint (e.g. the angle your knee bends to) does
 * not care about any of that - it only cares about the shape of the body, which is
 * exactly what "correct form" means.
 *
 * Landmark indices below follow MediaPipe's BlazePose 33-point model.
 * See: https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker
 */
@Service
public class PoseMathService {

    private static final int LEFT_SHOULDER = 11;
    private static final int RIGHT_SHOULDER = 12;
    private static final int LEFT_HIP = 23;
    private static final int RIGHT_HIP = 24;
    private static final int LEFT_KNEE = 25;
    private static final int RIGHT_KNEE = 26;
    private static final int LEFT_ANKLE = 27;
    private static final int RIGHT_ANKLE = 28;

    // Below this confidence, we treat a landmark as "not reliably visible" and skip it
    // rather than feed noisy coordinates into the angle math.
    private static final double VISIBILITY_THRESHOLD = 0.5;

    /**
     * Converts one video's worth of frames (a list of 33-landmark lists) into a list of
     * AngleFrame, one per input frame. This is what both the reference video and the
     * user's live attempt get converted into before they can be compared.
     */
    public List<AngleFrame> computeSequence(List<List<Landmark>> frames) {
        return frames.stream().map(this::computeFrame).toList();
    }

    /**
     * Computes the angles we care about for a squat: the knee angle (hip-knee-ankle) and
     * the hip angle (shoulder-hip-knee), each averaged across left/right when both sides
     * are visible. Add more joints/exercises here later (e.g. elbow angle for a bicep
     * curl) - the rest of the pipeline (DtwScorer) doesn't need to change, since it just
     * compares whatever named angles show up in both sequences.
     */
    public AngleFrame computeFrame(List<Landmark> landmarks) {
        AngleFrame frame = new AngleFrame();

        Double leftKnee = angleIfVisible(landmarks, LEFT_HIP, LEFT_KNEE, LEFT_ANKLE);
        Double rightKnee = angleIfVisible(landmarks, RIGHT_HIP, RIGHT_KNEE, RIGHT_ANKLE);
        Double knee = average(leftKnee, rightKnee);
        if (knee != null) {
            frame.put("knee", knee);
        }

        Double leftHip = angleIfVisible(landmarks, LEFT_SHOULDER, LEFT_HIP, LEFT_KNEE);
        Double rightHip = angleIfVisible(landmarks, RIGHT_SHOULDER, RIGHT_HIP, RIGHT_KNEE);
        Double hip = average(leftHip, rightHip);
        if (hip != null) {
            frame.put("hip", hip);
        }

        return frame;
    }

    /**
     * Returns the angle at point b (formed by a-b-c) in degrees, or null if any of the
     * three landmarks are below the visibility threshold (e.g. the camera can't see that
     * side of the body).
     */
    private Double angleIfVisible(List<Landmark> landmarks, int aIdx, int bIdx, int cIdx) {
        Landmark a = landmarks.get(aIdx);
        Landmark b = landmarks.get(bIdx);
        Landmark c = landmarks.get(cIdx);

        if (a.getVisibility() < VISIBILITY_THRESHOLD
                || b.getVisibility() < VISIBILITY_THRESHOLD
                || c.getVisibility() < VISIBILITY_THRESHOLD) {
            return null;
        }
        return angleDegrees(a, b, c);
    }

    /**
     * Classic "angle between two vectors" formula: build vector b->a and vector b->c,
     * then use the dot product to find the angle between them.
     *   cos(angle) = (BA . BC) / (|BA| * |BC|)
     * We work in 2D (x, y only) - simpler and plenty accurate for a phone/webcam setup
     * where the camera is roughly perpendicular to the plane of motion.
     */
    private double angleDegrees(Landmark a, Landmark b, Landmark c) {
        double baX = a.getX() - b.getX();
        double baY = a.getY() - b.getY();
        double bcX = c.getX() - b.getX();
        double bcY = c.getY() - b.getY();

        double dot = baX * bcX + baY * bcY;
        double magBa = Math.sqrt(baX * baX + baY * baY);
        double magBc = Math.sqrt(bcX * bcX + bcY * bcY);

        if (magBa == 0 || magBc == 0) {
            return 0;
        }

        double cosAngle = dot / (magBa * magBc);
        // clamp to [-1, 1] to guard against floating point drift pushing acos out of range
        cosAngle = Math.max(-1.0, Math.min(1.0, cosAngle));

        return Math.toDegrees(Math.acos(cosAngle));
    }

    private Double average(Double left, Double right) {
        if (left != null && right != null) {
            return (left + right) / 2.0;
        }
        if (left != null) {
            return left;
        }
        return right; // may itself be null, which is fine - means neither side was visible
    }
}
