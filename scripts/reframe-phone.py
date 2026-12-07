"""Prototype: make fixed and face-aware MotionRender crops from upright portrait footage."""

import argparse
import json
import math
import os
from pathlib import Path
from statistics import mean, median
import subprocess

import mediapipe as mp
import numpy as np


def run(args):
    return subprocess.check_output(args)


def sample_faces(source, model, sample_width, sample_height, rate=10):
    frames = run(["ffmpeg", "-v", "error", "-i", str(source), "-an", "-vf",
                  f"fps={rate},scale={sample_width}:{sample_height}", "-pix_fmt", "rgb24",
                  "-f", "rawvideo", "pipe:1"])
    frame_bytes = sample_width * sample_height * 3
    options = mp.tasks.vision.FaceDetectorOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(model)),
        running_mode=mp.tasks.vision.RunningMode.VIDEO,
        min_detection_confidence=0.45,
    )
    hits = []
    with mp.tasks.vision.FaceDetector.create_from_options(options) as detector:
        for index in range(len(frames) // frame_bytes):
            pixels = np.frombuffer(frames, dtype=np.uint8, count=frame_bytes, offset=index * frame_bytes)
            image = mp.Image(image_format=mp.ImageFormat.SRGB,
                             data=pixels.reshape(sample_height, sample_width, 3))
            detections = detector.detect_for_video(image, round(index * 1000 / rate)).detections
            if not detections:
                continue
            box = max(detections, key=lambda face: face.bounding_box.width * face.bounding_box.height).bounding_box
            hits.append((index / rate, (box.origin_x + box.width / 2) / sample_width,
                         (box.origin_y + box.height / 2) / sample_height))
    if not hits:
        raise SystemExit("No face detected. Try a closer shot or use a fixed crop.")
    return hits


def crop_track(hits, duration, fps, width, height, zoom):
    times = np.array([hit[0] for hit in hits])
    full_times = np.arange(duration) / fps
    # Every frame interpolates the same offline samples. A centered window avoids tracking lag.
    tracks = []
    for column in (1, 2):
        values = [hit[column] for hit in hits]
        filtered = [median(values[max(0, i - 2):i + 3]) for i in range(len(values))]
        smoothed = [mean(filtered[max(0, i - 3):i + 4]) for i in range(len(filtered))]
        tracks.append(np.interp(full_times, times, smoothed))
    x = np.clip(width * (0.5 - zoom * tracks[0]), width * (1 - zoom), 0)
    y = np.clip(height * (0.33 - zoom * tracks[1]), height * (1 - zoom), 0)
    return x, y


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="Upright portrait video with baked orientation")
    parser.add_argument("--model", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--zoom", type=float, default=1.25)
    args = parser.parse_args()
    if not math.isfinite(args.zoom) or not 1 <= args.zoom <= 2:
        parser.error("--zoom must be between 1 and 2")
    source = args.input.resolve()
    probe = json.loads(run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                            "-show_entries", "stream=width,height,duration:stream_side_data=rotation",
                            "-of", "json", str(source)]))["streams"][0]
    width, height = probe["width"], probe["height"]
    if width >= height or any(item.get("rotation", 0) for item in probe.get("side_data_list", [])):
        parser.error("input must be upright portrait footage; bake rotation with FFmpeg first")
    fps = 30
    duration = round(float(probe["duration"]) * fps)
    if not 1 <= duration <= 30 * fps:
        parser.error("prototype supports clips up to 30 seconds")
    sample_width = 360
    hits = sample_faces(source, args.model.resolve(), sample_width, round(height * sample_width / width))
    x, y = crop_track(hits, duration, fps, width, height, args.zoom)
    out = args.out.resolve()
    out.mkdir(parents=True, exist_ok=True)
    relative = Path(os.path.relpath(source, out)).as_posix()
    frames = sorted(set(range(0, duration, 3)) | {duration - 1})
    fixed_x = width * (1 - args.zoom) / 2
    fixed_y = height * (1 - args.zoom) / 2

    def composition(tracked):
        mode = "tracked" if tracked else "fixed"
        layer = {"id": "footage", "type": "video", "src": "source",
                 "width": width * args.zoom, "height": height * args.zoom,
                 "x": float(x[0]) if tracked else fixed_x, "y": float(y[0]) if tracked else fixed_y}
        if tracked:
            layer["animations"] = [
                {"property": name, "keyframes": [{"frame": frame, "value": round(float(values[frame]), 2)}
                                                   for frame in frames]}
                for name, values in (("x", x), ("y", y))
            ]
        result = {
            "version": "1.0", "id": f"reframe-{mode}", "name": f"{mode.title()} crop",
            "width": width, "height": height, "fps": fps, "durationFrames": duration,
            "assets": [{"id": "source", "type": "video", "src": relative}],
            "scenes": [{"id": "take", "name": "Take", "startFrame": 0, "durationFrames": duration,
                        "layers": [layer]}],
            "export": {"loudness": -16},
        }
        (out / f"{mode}.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf8")

    for tracked in (False, True):
        composition(tracked)
    fixed_errors, tracked_errors = [], []
    for time, face_x, face_y in hits:
        frame = min(duration - 1, round(time * fps))
        for errors, px, py in ((fixed_errors, fixed_x, fixed_y), (tracked_errors, x[frame], y[frame])):
            errors.append(math.hypot(face_x * args.zoom + px / width - 0.5,
                                     face_y * args.zoom + py / height - 0.33))
    print(json.dumps({"detectedSamples": len(hits), "keyframes": len(frames),
                      "fixedMeanTargetError": mean(fixed_errors), "trackedMeanTargetError": mean(tracked_errors)}))


if __name__ == "__main__":
    main()
