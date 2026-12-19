"""
Social-Engine — Gerador de Vídeos Curtos 9:16 (MP4) para Reels, TikTok e Shorts
Transforma story_9x16.png (1080x1920) em vídeo suave de 7s (H.264 + AAC)
com zoom cinematográfico sem tremor, fade-in/out e áudio opcional.
"""

import json
import os
import shutil
import subprocess
import sys


def find_ffmpeg():
    env_bin = os.environ.get("FFMPEG_BIN", "").strip()
    if env_bin and os.path.exists(env_bin):
        return env_bin
    path_bin = shutil.which("ffmpeg")
    if path_bin:
        return path_bin
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return None


def render_reel(ffmpeg_bin, job):
    img_path = job["input"]
    out_path = job["output"]
    audio_path = job.get("audioPath", "") or ""
    duration = float(job.get("duration", 7.0))
    fps = int(job.get("fps", 30))
    zoom_end = float(job.get("zoomEnd", 1.07))
    total_frames = max(1, int(round(duration * fps)))
    zoom_step = (zoom_end - 1.0) / total_frames
    fade_out_start = max(0.5, duration - 0.55)

    if not os.path.exists(img_path):
        raise FileNotFoundError(f"Imagem base não encontrada: {img_path}")

    os.makedirs(os.path.dirname(out_path), exist_ok=True)

    # Upscale 2x antes do zoompan evita serrilhado/tremor de pixel inteiro
    vf = (
        f"scale=2160:3840:flags=lanczos,"
        f"zoompan=z='min(1+{zoom_step:.6f}*on,{zoom_end:.3f})':"
        f"x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':"
        f"d={total_frames}:s=1080x1920:fps={fps},"
        f"fade=t=in:st=0:d=0.45,"
        f"fade=t=out:st={fade_out_start:.2f}:d=0.55,"
        f"format=yuv420p"
    )

    cmd = [ffmpeg_bin, "-y", "-hide_banner", "-loglevel", "error", "-loop", "1", "-i", img_path]

    if audio_path and os.path.exists(audio_path):
        cmd += ["-i", audio_path]
        af = (
            f"volume=0.38,"
            f"afade=t=in:st=0:d=0.6,"
            f"afade=t=out:st={max(0.5, duration - 0.9):.2f}:d=0.9"
        )
        cmd += [
            "-map", "0:v:0",
            "-map", "1:a:0",
            "-vf", vf,
            "-af", af,
        ]
    else:
        # Faixa estéreo silenciosa garante aceitação no Reels, TikTok e YouTube Shorts
        cmd += [
            "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=44100",
            "-map", "0:v:0",
            "-map", "1:a:0",
            "-vf", vf,
        ]

    cmd += [
        "-t", f"{duration:.2f}",
        "-c:v", "libx264",
        "-preset", "medium",
        "-crf", "23",
        "-r", str(fps),
        "-c:a", "aac",
        "-b:a", "128k",
        "-ar", "44100",
        "-movflags", "+faststart",
        "-shortest",
        out_path,
    ]

    subprocess.check_call(cmd)
    kb = os.path.getsize(out_path) / 1024
    print(f"Video rendered: {out_path} ({kb:.1f} KB)")


def main():
    if len(sys.argv) < 2:
        print("Usage: render_video.py <video_jobs.json>")
        sys.exit(1)

    ffmpeg_bin = find_ffmpeg()
    if not ffmpeg_bin:
        print("SKIP_NO_FFMPEG: ffmpeg não encontrado (instale ffmpeg ou imageio-ffmpeg).")
        sys.exit(0)

    with open(sys.argv[1], "r", encoding="utf-8") as f:
        jobs = json.load(f)

    for job in jobs:
        render_reel(ffmpeg_bin, job)


if __name__ == "__main__":
    main()
