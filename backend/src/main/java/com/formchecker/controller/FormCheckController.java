package com.formchecker.controller;

import com.formchecker.model.AngleFrame;
import com.formchecker.model.CheckFormRequest;
import com.formchecker.model.ScoreResult;
import com.formchecker.service.DtwScorer;
import com.formchecker.service.PoseMathService;
import com.formchecker.service.ReferenceLibrary;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
// CrossOrigin is wide open here purely for local development (the frontend is a plain
// static HTML file opened separately from the backend). Lock this down before deploying.
@CrossOrigin(origins = "*")
public class FormCheckController {

    private final PoseMathService poseMathService;
    private final DtwScorer dtwScorer;
    private final ReferenceLibrary referenceLibrary;

    public FormCheckController(PoseMathService poseMathService, DtwScorer dtwScorer,
                                ReferenceLibrary referenceLibrary) {
        this.poseMathService = poseMathService;
        this.dtwScorer = dtwScorer;
        this.referenceLibrary = referenceLibrary;
    }

    @PostMapping("/api/check-form")
    public ScoreResult checkForm(@RequestBody CheckFormRequest request) {
        if (request.getWorkout() == null || !referenceLibrary.isSupported(request.getWorkout())) {
            return new ScoreResult(false, 0, null, 0,
                    "Unknown workout '" + request.getWorkout() + "'. Supported workouts: squat.");
        }
        if (request.getFrames() == null || request.getFrames().isEmpty()) {
            return new ScoreResult(false, 0, null, 0, "No pose frames were received.");
        }

        List<AngleFrame> userSequence = poseMathService.computeSequence(request.getFrames());
        List<AngleFrame> referenceSequence = referenceLibrary.getSequence(request.getWorkout());

        return dtwScorer.score(userSequence, referenceSequence,
                referenceLibrary.getTolerances(request.getWorkout()));
    }
}
