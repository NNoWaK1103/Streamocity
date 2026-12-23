"""Synthetic codec comparison for OpenStream presets.

Needs Python 3.9+ and FFmpeg/ffprobe with drawtext and the chosen encoders.
  python experiment.py                         32 original cases (motion, text; VP8, VP9)
  python experiment.py --scenes grain          stress case: dense detail plus grain
  python experiment.py --rate vbr              only cap the rate, do not force a minimum
  python experiment.py --codecs libx264        any of: libvpx libvpx-vp9 libx264 libaom-av1

The CSV starts with the same nine columns as the 0.6 script. Added columns:
  ceiling_ssim   score of the same size and frame rate with no compression at all.
                 If ssim_720p is close to it, more bitrate cannot help; more pixels might.
  ssim_p5        5th percentile frame, which exposes brief collapses that a mean hides.
  frames         encoded frames; a lower number than expected means the encoder dropped some.
  peak_1s_kbps   busiest one-second window, relevant to a limited upload.
  largest_kb     largest single frame in kB, usually the opening keyframe.
  encode_fps     speed on this machine only. Do not compare across machines.
"""
import argparse
import csv
import os
import re
import subprocess as sp
import sys
import tempfile
import time
from pathlib import Path

SIZE, FPS = "1280x720", 24
CASES = [(360, 24, 350), (480, 24, 350), (360, 24, 600), (480, 24, 600),
         (720, 24, 600), (480, 24, 1000), (720, 24, 1000), (720, 12, 600)]
CODECS = ["libvpx", "libvpx-vp9", "libx264", "libaom-av1"]
COLUMNS = ["scene", "encoder", "height", "fps", "target_kbps", "container_kbps",
           "ssim_720p", "payload_kbps", "miss_pct", "ceiling_ssim", "ssim_p5",
           "frames", "peak_1s_kbps", "largest_kb", "encode_fps"]


def scenes(seconds):
    src = f"s={SIZE}:r={FPS}:d={seconds}"
    return {
        "motion": f"testsrc2={src}",
        "text": (f"color=0x182634:{src},drawgrid=w=56:h=56:t=1:c=gray,"
                 "drawtext=text='Screen  0123456789    OpenStream    Fine print    720p'"
                 ":fontsize=21:fontcolor=white:x=80:y=180,"
                 "drawtext=text='Subtitle sample - a moving line'"
                 ":fontsize=32:fontcolor=yellow:x=300+90*t:y=500"),
        # Dense detail, constant zoom and per-frame grain. A stress case, not a model of real film.
        "grain": (f"mandelbrot=s={SIZE}:r={FPS}:start_scale=0.02:end_scale=0.004:end_pts=240"
                 f":start_x=-0.743643:start_y=-0.131825:maxiter=400,trim=duration={seconds},"
                 "noise=alls=10:allf=t:all_seed=7,"
                 "drawtext=text='Subtitle sample - grain'"
                 ":fontsize=32:fontcolor=white:borderw=2:x=(w-tw)/2:y=620"),
    }


def run(args, cwd):
    p = sp.run(["ffmpeg", "-hide_banner", "-nostdin", "-y", "-filter_threads", "1",
                "-filter_complex_threads", "1", *args],
               stderr=sp.PIPE, text=True, cwd=cwd)
    if p.returncode:
        raise RuntimeError(p.stderr[-2000:])


def encoder_args(codec, scene, height, fps, kbps, rate):
    k = f"{kbps}k"
    args = ["-c:v", codec, "-threads", "2", "-b:v", k, "-maxrate", k, "-bufsize", k,
            "-g", str(10 * fps)]
    if rate == "cbr":
        args += ["-minrate", k]
    if codec == "libx264":
        return args + ["-preset", "veryfast", "-tune", "zerolatency", "-profile:v", "baseline"]
    if codec == "libaom-av1":
        return args + ["-usage", "realtime", "-cpu-used", "8", "-lag-in-frames", "0",
                       "-row-mt", "1"]
    args += ["-deadline", "realtime", "-cpu-used", "6", "-lag-in-frames", "0"]
    if codec == "libvpx-vp9":
        args += ["-row-mt", "1", "-tile-columns", str(int(height == 720))]
        if scene == "text":
            args += ["-tune-content", "screen"]
    return args


def ssim(clip, cwd):
    """Return (mean, 5th percentile) SSIM against ref.nut after bilinear scaling to 720p."""
    run(["-i", clip, "-i", "ref.nut", "-filter_complex",
         f"[0:v]fps={FPS},scale=1280:720:flags=bilinear[a];[a][1:v]ssim=stats_file=ssim.log",
         "-f", "null", "-"], cwd)
    values = [float(v) for v in re.findall(r"All:([\d.]+)", (cwd / "ssim.log").read_text())]
    return sum(values) / len(values), sorted(values)[int(len(values) * 0.05)]


def packets(clip, cwd):
    out = sp.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                           "packet=pts_time,size", "-of", "csv=p=0", clip], text=True, cwd=cwd)
    rows = [line.split(",") for line in out.splitlines() if line.strip()]
    return [(float(r[0]), int(r[1])) for r in rows]


def measure(scene, codec, height, fps, kbps, args, cwd, ceiling):
    vf = f"fps={fps},scale=-2:{height}:flags=bicubic"
    start = time.perf_counter()
    run(["-i", "ref.nut", "-vf", vf,
         *encoder_args(codec, scene, height, fps, kbps, args.rate), "out.mkv"], cwd)
    elapsed = time.perf_counter() - start
    if (height, fps) not in ceiling:
        run(["-i", "ref.nut", "-vf", vf, "-c:v", "rawvideo", "scaled.nut"], cwd)
        ceiling[height, fps] = ssim("scaled.nut", cwd)[0]
    mean, p5 = ssim("out.mkv", cwd)
    pk = packets("out.mkv", cwd)
    to_kbps = 8 / 1000 / args.seconds
    payload = sum(n for _, n in pk) * to_kbps
    peak = max(sum(n for t, n in pk if t0 <= t < t0 + 1) for t0, _ in pk) * 8 / 1000
    return [scene, codec, height, fps, kbps,
            round((cwd / "out.mkv").stat().st_size * to_kbps), f"{mean:.6f}",
            round(payload, 1), round((payload / kbps - 1) * 100, 1),
            f"{ceiling[height, fps]:.6f}", f"{p5:.6f}", len(pk), round(peak),
            round(max(n for _, n in pk) / 1000, 1), round(len(pk) / elapsed)]


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--scenes", nargs="+", default=["motion", "text"], choices=list(scenes(1)))
    ap.add_argument("--codecs", nargs="+", default=["libvpx", "libvpx-vp9"], choices=CODECS)
    ap.add_argument("--rate", choices=["cbr", "vbr"], default="cbr")
    ap.add_argument("--seconds", type=int, default=4)
    ap.add_argument("--out", default="quality.csv")
    args = ap.parse_args()
    if args.seconds < 1:
        ap.error("--seconds must be at least 1")

    target = Path(args.out).resolve()
    partial = target.with_name(target.name + ".partial")
    # FFmpeg gets cwd= instead of os.chdir(): Windows cannot delete the current directory.
    with tempfile.TemporaryDirectory() as temp:
        cwd = Path(temp)
        with open(partial, "w", newline="") as out:
            log = csv.writer(out)
            log.writerow(COLUMNS)
            for scene in args.scenes:
                run(["-f", "lavfi", "-i", scenes(args.seconds)[scene], "-pix_fmt", "yuv420p",
                     "-c:v", "rawvideo", "-threads", "1", "ref.nut"], cwd)
                ceiling = {}
                for codec in args.codecs:
                    for height, fps, kbps in CASES:
                        row = measure(scene, codec, height, fps, kbps, args, cwd, ceiling)
                        log.writerow(row)
                        out.flush()
                        print(*row, flush=True)
    # Existing results survive a failed or interrupted run.
    os.replace(partial, target)
    print(f"Wrote {target}", file=sys.stderr)


if __name__ == "__main__":
    main()
