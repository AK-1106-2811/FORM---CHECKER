# Reproducing the movement classifier

Use a separate private working directory with Python 3.12 and Node 24. Install the pinned Python packages in a virtual environment. The scripts do not send network requests. Supply the quality-wise ZIP from [Mendeley Data V3](https://doi.org/10.17632/kgbb3yn47p.3) as `fitness2.zip` and the [MediaPipe Full task](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task) as `full.task`. The scripts verify their SHA-256 hashes before extraction. Use an empty data directory for a new dataset or pose model. Only identical runs can reuse cached pose traces.

If your checkout is named `repo` inside the working directory, run these commands from the working directory.

```sh
python -m pip install -r repo/benchmark/requirements.txt
python repo/benchmark/prepare.py
node repo/benchmark/features.mjs
python repo/benchmark/train.py --evaluate
node repo/benchmark/export.mjs
node repo/benchmark/parity.mjs
node --test repo/frontend/motion.test.js
```

The first stage processes the source videos on CPU. Allow several GB of free disk space. Exact traces can vary across native runtimes and video decoders. The training scripts produce JSON files in the working directory. The export command replaces only `frontend/studio/models.js` in the checkout. Inspect the held-out errors and coverage before releasing model changes. Keep raw footage, traces, feature records and predictions out of Git. Feature extraction uses the live studio module and omits names, backgrounds, file paths and raw pose coordinates from the classifier input.

## Model selection

The first ten seconds of each side-view clip run at 12 samples per second. Other views and subsequent development windows run at three samples per second to control computation. Each accepted window has at least ten usable observations on the same side, spans at least 1.8 seconds, covers at least 30% of the samples and shows at least 25 degrees of joint motion between the 7th and 93rd percentiles. Runtime alerts additionally require the studio to accept at least 30% of frames. A change of viewpoint, movement variation, mirrored input or incomplete recording can affect these features.

Training compares regularized logistic regression, a random forest and extremely randomized trees. Each is fit with balanced class weights. Tree depth is capped at three. Models use the side view, side plus diagonal views, or all available views, with and without later windows. Only development participant IDs are used for fitting. Validation always uses the opening side-view windows. Each of four folds excludes every training example of its validation participants. The highest mean of sensitivity and specificity wins. Exact ties favor the broader input pool. The export gate checks at least 60% balanced accuracy in development and on the evaluation sample. This engineering gate is exploratory. Test scores were inspected during development, so a fresh cohort is needed for an independent estimate.

## Joint benchmark

The optional `angles.mjs` script reads the local Lite and Full traces with independent 2D references. Supply `baseline.mjs` from the original frontend motion module at FORM---CHECKER commit 28cd53a and run `node repo/benchmark/angles.mjs`. See the validation report for sampling and coverage. These benchmark records are separate from the form training data.
