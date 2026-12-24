"""Extract public benchmark clips and run the production pose model locally.

Run from a private data folder with fitness2.zip (quality-wise archive) and
full.task. Neither the recordings nor the resulting traces belong in Git.
"""
import concurrent.futures
import hashlib
import json
import re
import zipfile
from pathlib import Path
import cv2

cv2.setNumThreads(1)
EXERCISES = {"bicep_curl": "curl", "push_up": "push", "squat": "squat", "shoulder": "press"}
STEMS = {"curl": "bicep_curl", "push": "push_up"}


def checksum(path, expected):
    with open(path, "rb") as f:
        digest = hashlib.file_digest(f, "sha256").hexdigest()
    if digest != expected:
        raise ValueError("Unexpected input hash for " + path)


def extract():
    checksum("fitness2.zip", "49ab2791bdbd2a830cad2f4956f6dadaa10b305c5ceece8918cc8adb6dd9b102")
    rows = []
    with zipfile.ZipFile("fitness2.zip") as z:
        for info in z.infolist():
            if not info.filename.endswith(".mp4"):
                continue
            _, exercise, quality, view, name = info.filename.split("/")
            if exercise not in EXERCISES:
                continue
            if view not in ("side","diagonal","front") or quality not in ("good","bad"):
                raise ValueError(info.filename)
            subject = int(re.match(r"subject_(\d+)_", name)[1])
            key = EXERCISES[exercise]
            stem = f"subject_{subject:03}_{STEMS.get(key,key)}_{quality}_{view}"
            content = z.read(info)
            h = hashlib.sha256(content).hexdigest()
            path = Path("clips", stem + ".mp4")
            path.write_bytes(content)
            rows.append(dict(id=stem, subject=subject, key=key, bad=int(quality=="bad"), view=view, sha=h))
    if len({r["id"] for r in rows}) != 594:
        raise ValueError("Expected 594 different source names")
    Path("manifest.json").write_text(json.dumps(rows, indent=1))
    return rows


def trace(job):
    import mediapipe as mp
    name, dest, start, rate = job
    path = Path(dest, name + ".json")
    if path.exists():
        return
    source = Path("clips", name + ".mp4")
    cap = cv2.VideoCapture(str(source), cv2.CAP_FFMPEG,[cv2.CAP_PROP_N_THREADS,1])
    fps = cap.get(cv2.CAP_PROP_FPS)
    if not cap.isOpened() or not fps>0:
        raise ValueError(str(source))
    n = round(start*fps)
    j = start*rate
    if start:
        if cap.get(cv2.CAP_PROP_FRAME_COUNT)<=n+fps*2:
            cap.release()
            return
        cap.set(cv2.CAP_PROP_POS_FRAMES,n)
    frames = []
    opts = mp.tasks.vision.PoseLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path="full.task"),
        running_mode=mp.tasks.vision.RunningMode.VIDEO,num_poses=2,
        min_pose_detection_confidence=.55,min_tracking_confidence=.55)
    with mp.tasks.vision.PoseLandmarker.create_from_options(opts) as model:
        while (start or j<rate*10) and cap.grab():
            i,n = n,n+1
            if i<round(j*fps/rate):
                continue
            ok,f = cap.retrieve()
            if not ok:
                break
            h,w = f.shape[:2]
            scale = min(1,960/max(w,h))
            if scale<1:
                f = cv2.resize(f,(round(w*scale),round(h*scale)),interpolation=cv2.INTER_AREA)
            while i==round(j*fps/rate):
                ts = round(j*1000/rate)
                image = mp.Image(image_format=mp.ImageFormat.SRGB,data=cv2.cvtColor(f,cv2.COLOR_BGR2RGB))
                poses = model.detect_for_video(image,ts).pose_landmarks
                pts = [] if len(poses)!=1 else [
                    None if k<11 or 16<k<23 else dict(x=round(p.x,6),y=round(p.y,6),v=round(p.visibility,5))
                    for k,p in enumerate(poses[0])]
                frames.append([ts,pts])
                j+=1
    cap.release()
    if not frames:
        raise ValueError(f"No decodable frames in {source}")
    tmp=path.with_suffix(".tmp")
    tmp.write_text(json.dumps(dict(name=source.name,ratio=w/h,frames=frames),separators=(",",":")))
    tmp.replace(path)


if __name__ == "__main__":
    checksum("full.task","5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1")
    for d in ["clips","tails","study","extratraces"]:
        Path(d).mkdir(exist_ok=True)
    rows = extract()
    jobs = [(r["id"],"study",0,12) if r["view"]=="side" else (r["id"],"extratraces",0,3) for r in rows]
    unique = {}
    for r in sorted(rows,key=lambda row: row["id"]):
        unique.setdefault(r["sha"],[]).append(r)
    for copies in unique.values():
        r = copies[0]
        if r["subject"]<=16 and all(c["bad"]==r["bad"] for c in copies):
            jobs.append((r["id"],"tails",10,3))
    with concurrent.futures.ProcessPoolExecutor(3) as pool:
        for i,_ in enumerate(pool.map(trace,jobs)):
            if i%20==0:
                print(i,len(jobs),flush=True)
