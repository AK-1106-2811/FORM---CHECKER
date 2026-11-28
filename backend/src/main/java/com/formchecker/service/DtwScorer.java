package com.formchecker.service;

import com.formchecker.model.AngleFrame;
import com.formchecker.model.ScoreResult;
import org.springframework.stereotype.Service;

import java.util.*;

/**
 * Compares a user's angle sequence against a reference angle sequence using Dynamic
 * Time Warping (DTW), then grades the match with a tolerance margin.
 *
 * Why DTW and not a simple frame-by-frame diff? Because the user will rarely perform
 * the movement at exactly the same speed as the reference video. DTW finds the best
 * way to "stretch" one sequence onto the other - e.g. it can match 3 slow frames of the
 * user's descent to a single reference frame - before measuring how different they are.
 * This is the standard technique for comparing two time series of different lengths/speeds.
 */
@Service
public class DtwScorer {

    private static final double DEFAULT_PASS_THRESHOLD_PERCENT = 75.0;
    private static final double DEFAULT_TOLERANCE_DEGREES = 15.0;

    public ScoreResult score(List<AngleFrame> user, List<AngleFrame> reference,
                              Map<String, Double> toleranceDegrees) {
        return score(user, reference, toleranceDegrees, DEFAULT_PASS_THRESHOLD_PERCENT);
    }

    public ScoreResult score(List<AngleFrame> user, List<AngleFrame> reference,
                              Map<String, Double> toleranceDegrees, double passThresholdPercent) {
        int n = user.size();
        int m = reference.size();

        if (n == 0 || m == 0) {
            return new ScoreResult(false, 0, null, 0,
                    "Not enough pose data was captured to compare. Make sure your full body is in frame.");
        }

        // --- Step 1: build the DTW cost matrix ---
        double[][] cost = new double[n + 1][m + 1];
        for (double[] row : cost) {
            Arrays.fill(row, Double.POSITIVE_INFINITY);
        }
        cost[0][0] = 0;

        for (int i = 1; i <= n; i++) {
            for (int j = 1; j <= m; j++) {
                double d = frameDistance(user.get(i - 1), reference.get(j - 1));
                double best = Math.min(cost[i - 1][j], Math.min(cost[i][j - 1], cost[i - 1][j - 1]));
                cost[i][j] = d + best;
            }
        }

        // --- Step 2: backtrack from the end to recover which user frame lines up
        //             with which reference frame ---
        List<int[]> path = new ArrayList<>();
        int i = n, j = m;
        while (i > 0 && j > 0) {
            path.add(new int[]{i - 1, j - 1});
            double diag = cost[i - 1][j - 1];
            double up = cost[i - 1][j];
            double left = cost[i][j - 1];
            if (diag <= up && diag <= left) {
                i--;
                j--;
            } else if (up <= left) {
                i--;
            } else {
                j--;
            }
        }
        Collections.reverse(path);

        // --- Step 3: walk the alignment, applying the tolerance margin per joint ---
        Map<String, Double> deviationSum = new HashMap<>();
        Map<String, Integer> deviationCount = new HashMap<>();
        int goodFrames = 0;
        int comparedFrames = 0;

        for (int[] pair : path) {
            AngleFrame userFrame = user.get(pair[0]);
            AngleFrame refFrame = reference.get(pair[1]);

            boolean frameWithinTolerance = true;
            boolean comparedAnyJoint = false;

            for (Map.Entry<String, Double> entry : refFrame.getAngles().entrySet()) {
                String joint = entry.getKey();
                Double refAngle = entry.getValue();
                Double userAngle = userFrame.get(joint);
                if (refAngle == null || userAngle == null) {
                    continue; // joint wasn't visible in one of the two frames - skip it
                }

                comparedAnyJoint = true;
                double diff = Math.abs(userAngle - refAngle);
                deviationSum.merge(joint, diff, Double::sum);
                deviationCount.merge(joint, 1, Integer::sum);

                double tolerance = toleranceDegrees.getOrDefault(joint, DEFAULT_TOLERANCE_DEGREES);
                if (diff > tolerance) {
                    frameWithinTolerance = false;
                }
            }

            if (comparedAnyJoint) {
                comparedFrames++;
                if (frameWithinTolerance) {
                    goodFrames++;
                }
            }
        }

        double scorePercentage = comparedFrames == 0 ? 0 : (goodFrames * 100.0 / comparedFrames);

        String worstJoint = null;
        double worstAvgDeviation = -1;
        for (String joint : deviationSum.keySet()) {
            double avg = deviationSum.get(joint) / deviationCount.get(joint);
            if (avg > worstAvgDeviation) {
                worstAvgDeviation = avg;
                worstJoint = joint;
            }
        }
        if (worstAvgDeviation < 0) {
            worstAvgDeviation = 0;
        }

        boolean pass = scorePercentage >= passThresholdPercent;
        String message = pass
                ? String.format("Good form - %.0f%% of the movement matched the reference within tolerance.", scorePercentage)
                : String.format("Needs work - only %.0f%% matched. Biggest deviation was at the %s.", scorePercentage, worstJoint);

        return new ScoreResult(pass, scorePercentage, worstJoint, worstAvgDeviation, message);
    }

    /**
     * Squared Euclidean distance between two frames, computed only over joints that
     * exist in both frames. If neither frame shares a comparable joint, they're treated
     * as maximally dissimilar so DTW doesn't try to "cheat" by aligning empty frames.
     */
    private double frameDistance(AngleFrame a, AngleFrame b) {
        double sumSquares = 0;
        int count = 0;
        for (Map.Entry<String, Double> entry : a.getAngles().entrySet()) {
            Double bValue = b.get(entry.getKey());
            Double aValue = entry.getValue();
            if (bValue == null || aValue == null) {
                continue;
            }
            double diff = aValue - bValue;
            sumSquares += diff * diff;
            count++;
        }
        return count == 0 ? 1000.0 : sumSquares;
    }
}
