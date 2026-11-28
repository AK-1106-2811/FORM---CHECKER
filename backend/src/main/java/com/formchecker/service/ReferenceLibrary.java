package com.formchecker.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.formchecker.model.AngleFrame;
import jakarta.annotation.PostConstruct;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Loads the "correct form" reference data for each supported workout.
 *
 * In a real product, this JSON is produced OFFLINE, once per workout: you take a good
 * demonstration video, run it through the exact same pose-extraction + angle-calculation
 * pipeline the live app uses, and save the resulting angle sequence. That offline step
 * isn't built yet (it's a natural next step - a small admin script that processes a
 * video file the same way PoseMathService processes live frames). For now this class
 * just loads a hand-written sample sequence for squats so the whole pipeline is testable
 * end to end.
 */
@Service
public class ReferenceLibrary {

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final Map<String, List<AngleFrame>> sequencesByWorkout = new HashMap<>();
    private final Map<String, Map<String, Double>> tolerancesByWorkout = new HashMap<>();

    @PostConstruct
    public void loadReferenceData() throws IOException {
        sequencesByWorkout.put("squat", loadSequence("reference/squat_reference.json"));

        Map<String, Double> squatTolerance = new HashMap<>();
        squatTolerance.put("knee", 15.0); // degrees of allowed deviation - the "margin for human error"
        squatTolerance.put("hip", 15.0);
        tolerancesByWorkout.put("squat", squatTolerance);
    }

    public List<AngleFrame> getSequence(String workout) {
        return sequencesByWorkout.get(workout);
    }

    public Map<String, Double> getTolerances(String workout) {
        return tolerancesByWorkout.getOrDefault(workout, Map.of());
    }

    public boolean isSupported(String workout) {
        return sequencesByWorkout.containsKey(workout);
    }

    private List<AngleFrame> loadSequence(String classpathLocation) throws IOException {
        try (InputStream in = new ClassPathResource(classpathLocation).getInputStream()) {
            List<Map<String, Double>> raw = objectMapper.readValue(in, new TypeReference<>() {});
            return raw.stream().map(AngleFrame::new).toList();
        }
    }
}
