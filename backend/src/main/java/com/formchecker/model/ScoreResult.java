package com.formchecker.model;

/**
 * The verdict we send back to the browser.
 * "pass" is the simple yes/no the user actually wants.
 * The rest (score, worstJoint, worstJointAvgDeviation) is diagnostic detail that will
 * feed the future "how to improve your form" page.
 */
public class ScoreResult {

    private boolean pass;
    private double scorePercentage;
    private String worstJoint;
    private double worstJointAvgDeviationDegrees;
    private String message;

    public ScoreResult() {
    }

    public ScoreResult(boolean pass, double scorePercentage, String worstJoint,
                        double worstJointAvgDeviationDegrees, String message) {
        this.pass = pass;
        this.scorePercentage = scorePercentage;
        this.worstJoint = worstJoint;
        this.worstJointAvgDeviationDegrees = worstJointAvgDeviationDegrees;
        this.message = message;
    }

    public boolean isPass() {
        return pass;
    }

    public void setPass(boolean pass) {
        this.pass = pass;
    }

    public double getScorePercentage() {
        return scorePercentage;
    }

    public void setScorePercentage(double scorePercentage) {
        this.scorePercentage = scorePercentage;
    }

    public String getWorstJoint() {
        return worstJoint;
    }

    public void setWorstJoint(String worstJoint) {
        this.worstJoint = worstJoint;
    }

    public double getWorstJointAvgDeviationDegrees() {
        return worstJointAvgDeviationDegrees;
    }

    public void setWorstJointAvgDeviationDegrees(double worstJointAvgDeviationDegrees) {
        this.worstJointAvgDeviationDegrees = worstJointAvgDeviationDegrees;
    }

    public String getMessage() {
        return message;
    }

    public void setMessage(String message) {
        this.message = message;
    }
}
