"""
Social-Engine — Gerador de Vídeos Curtos 9:16 (MP4) para Reels, TikTok e Shorts
- Modo "sacred" (Aposento Alto / Morada da Paz): zoom cinematográfico sereno + trilha calma.
- Modo "wrapped_kinetic" (MeuZapWrapped): Reel de 3 cenas (Hook -> Card -> CTA) com transições suaves.
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageOps


SANS_BOLD = [
    r"C:\Windows\Fonts\segoeuib.ttf",
    r"C:\Windows\Fonts\arialbd.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
]
SANS_REGULAR = [
    r"C:\Windows\Fonts\segoeui.ttf",
    r"C:\Windows\Fonts\arial.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
]


def find_font(candidates, size):
    for p in candidates:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                continue
    return ImageFont.load_default()


def hex_to_rgb(h):
    h = (h or "#FF6B5A").lstrip("#")
    if len(h) != 6:
        return (255, 107, 90)
    return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))


def wrap_text(draw, text, font, max_width):
    words = text.split()
    lines = []
    cur = ""
    for w in words:
        test = f"{cur} {w}".strip()
        bb = draw.textbbox((0, 0), test, font=font)
        if (bb[2] - bb[0]) > max_width and cur:
            lines.append(cur)
            cur = w
        else:
            cur = test
    if cur:
        lines.append(cur)
    return lines


def draw_pill(draw, cx, cy, text, font, bg, fg, pad_x=38, pad_y=20):
    bb = draw.textbbox((0, 0), text, font=font)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    x0, x1 = cx - tw / 2 - pad_x, cx + tw / 2 + pad_x
    y0, y1 = cy - th / 2 - pad_y, cy + th / 2 + pad_y
    draw.rounded_rectangle([x0, y0, x1, y1], radius=int((y1 - y0) / 2), fill=bg)
    draw.text((cx - tw / 2 - bb[0], cy - th / 2 - bb[1]), text, font=font, fill=fg)
    return (y0, y1)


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


def make_wrapped_bg(base_img_path, w=1080, h=1920, tint_alpha=188):
    if base_img_path and os.path.exists(base_img_path):
        art = ImageOps.fit(Image.open(base_img_path).convert("RGB"), (w, h), method=Image.Resampling.LANCZOS)
        art = art.filter(ImageFilter.GaussianBlur(radius=34))
        return Image.alpha_composite(art.convert("RGBA"), Image.new("RGBA", (w, h), (14, 12, 26, tint_alpha)))
    return Image.new("RGBA", (w, h), (16, 14, 30, 255))


def build_wrapped_scene_hook(job, out_path):
    w, h = 1080, 1920
    accent = hex_to_rgb(job.get("accentColor", "#FF6B5A"))
    canvas = make_wrapped_bg(job.get("input", ""), w, h, tint_alpha=195)
    draw = ImageDraw.Draw(canvas)
    cx = w // 2
    max_w = w - 140

    # Barra decorativa de progresso no topo (estilo Stories/Reels)
    draw.rounded_rectangle([90, 130, w - 90, 142], radius=6, fill=(255, 255, 255, 55))
    draw.rounded_rectangle([90, 130, int(90 + (w - 180) * 0.33), 142], radius=6, fill=accent + (255,))

    # Badge superior
    f_badge = find_font(SANS_BOLD, 30)
    _, by1 = draw_pill(draw, cx, 520, (job.get("tag") or "RETROSPECTIVA 2026").upper(), f_badge, accent + (250,), (16, 14, 24, 255), pad_x=40, pad_y=18)

    # Headline gigante de parada de scroll
    h_text = job.get("headline") or "Quem deixou mais no vácuo?"
    h_size = 92 if len(h_text) <= 32 else 78
    f_h = find_font(SANS_BOLD, h_size)
    lines = wrap_text(draw, h_text, f_h, max_w)[:4]
    step = int(h_size * 1.18)
    hy = int(by1 + 96)
    for line in lines:
        bb = draw.textbbox((0, 0), line, font=f_h)
        lw = bb[2] - bb[0]
        draw.text((cx - lw / 2 - bb[0], hy + 4), line, font=f_h, fill=(0, 0, 0, 150))
        draw.text((cx - lw / 2 - bb[0], hy), line, font=f_h, fill=(255, 255, 255, 255))
        hy += step

    # Sub-gancho de curiosidade
    f_sub = find_font(SANS_BOLD, 36)
    draw_pill(draw, cx, hy + 130, "OLHA O RESULTADO  →", f_sub, (52, 232, 158, 250), (12, 20, 18, 255), pad_x=44, pad_y=22)

    # Rodapé limpo
    f_foot = find_font(SANS_REGULAR, 28)
    foot = "100% no seu celular · zero login"
    bb = draw.textbbox((0, 0), foot, font=f_foot)
    draw.text((cx - (bb[2] - bb[0]) / 2, h - 220), foot, font=f_foot, fill=(235, 232, 245, 200))

    canvas.convert("RGB").save(out_path, "PNG", optimize=True)


def build_wrapped_scene_cta(job, out_path):
    w, h = 1080, 1920
    accent = hex_to_rgb(job.get("accentColor", "#FF6B5A"))
    canvas = make_wrapped_bg(job.get("input", ""), w, h, tint_alpha=208)
    draw = ImageDraw.Draw(canvas)
    cx = w // 2
    max_w = w - 150

    draw.rounded_rectangle([90, 130, w - 90, 142], radius=6, fill=(255, 255, 255, 55))
    draw.rounded_rectangle([90, 130, w - 90, 142], radius=6, fill=(52, 232, 158, 255))

    f_top = find_font(SANS_BOLD, 32)
    draw_pill(draw, cx, 490, "GRÁTIS · ATÉ 31 DE DEZEMBRO", f_top, (52, 232, 158, 245), (12, 22, 18, 255), pad_x=42, pad_y=18)

    f_big = find_font(SANS_BOLD, 84)
    lines = wrap_text(draw, "Quer fazer o seu agora?", f_big, max_w)
    hy = 640
    for line in lines:
        bb = draw.textbbox((0, 0), line, font=f_big)
        draw.text((cx - (bb[2] - bb[0]) / 2 - bb[0], hy), line, font=f_big, fill=(255, 255, 255, 255))
        hy += 102

    # Card CTA de comentário em overlay RGBA (alpha-composite real -> vidro escuro translúcido)
    box_top = hy + 80
    card_ov = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(card_ov).rounded_rectangle(
        [110, box_top, w - 110, box_top + 250],
        radius=34, fill=(255, 255, 255, 28), outline=accent + (235,), width=4,
    )
    canvas = Image.alpha_composite(canvas, card_ov)
    draw = ImageDraw.Draw(canvas)
    f_lbl = find_font(SANS_REGULAR, 32)
    lbl = "COMENTE AQUI EMBAIXO:"
    bb = draw.textbbox((0, 0), lbl, font=f_lbl)
    draw.text((cx - (bb[2] - bb[0]) / 2, box_top + 48), lbl, font=f_lbl, fill=(242, 240, 250, 235))
    f_kw = find_font(SANS_BOLD, 74)
    kw = "EU QUERO"
    bb = draw.textbbox((0, 0), kw, font=f_kw)
    draw.text((cx - (bb[2] - bb[0]) / 2 - bb[0], box_top + 118), kw, font=f_kw, fill=accent + (255,))

    f_or = find_font(SANS_REGULAR, 30)
    or_txt = "ou acesse direto no link da bio:"
    bb = draw.textbbox((0, 0), or_txt, font=f_or)
    draw.text((cx - (bb[2] - bb[0]) / 2, box_top + 330), or_txt, font=f_or, fill=(225, 222, 236, 210))

    f_url = find_font(SANS_BOLD, 48)
    draw_pill(draw, cx, box_top + 445, "zap.superweb.fun", f_url, (255, 255, 255, 252), (16, 14, 24, 255), pad_x=54, pad_y=24)

    f_priv = find_font(SANS_REGULAR, 27)
    priv = "Nada sai do seu celular · iPhone e Android"
    bb = draw.textbbox((0, 0), priv, font=f_priv)
    draw.text((cx - (bb[2] - bb[0]) / 2, h - 220), priv, font=f_priv, fill=(220, 218, 232, 195))

    canvas.convert("RGB").save(out_path, "PNG", optimize=True)


def render_sacred_reel(ffmpeg_bin, job):
    img_path = job["input"]
    out_path = job["output"]
    audio_path = job.get("audioPath", "") or ""
    duration = float(job.get("duration", 7.5))
    fps = int(job.get("fps", 30))
    zoom_end = float(job.get("zoomEnd", 1.07))
    total_frames = max(1, int(round(duration * fps)))
    zoom_step = (zoom_end - 1.0) / total_frames
    fade_out_start = max(0.5, duration - 0.55)

    if not os.path.exists(img_path):
        raise FileNotFoundError(f"Imagem base não encontrada: {img_path}")

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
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
        af = f"volume=0.42,afade=t=in:st=0:d=0.6,afade=t=out:st={max(0.5, duration - 0.9):.2f}:d=0.9"
        cmd += ["-map", "0:v:0", "-map", "1:a:0", "-vf", vf, "-af", af]
    else:
        cmd += ["-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=44100", "-map", "0:v:0", "-map", "1:a:0", "-vf", vf]

    cmd += [
        "-t", f"{duration:.2f}",
        "-c:v", "libx264", "-preset", "medium", "-crf", "23", "-r", str(fps),
        "-c:a", "aac", "-b:a", "128k", "-ar", "44100",
        "-movflags", "+faststart", "-shortest", out_path,
    ]
    subprocess.check_call(cmd)
    print(f"Video rendered: {out_path} ({os.path.getsize(out_path)/1024:.1f} KB)")


def render_wrapped_kinetic_reel(ffmpeg_bin, job):
    card_path = job["input"]
    out_path = job["output"]
    audio_path = job.get("audioPath", "") or ""
    fps = int(job.get("fps", 30))
    os.makedirs(os.path.dirname(out_path), exist_ok=True)

    d1, d2, d3 = 2.4, 3.6, 2.7
    td = 0.30
    total_dur = d1 + d2 + d3 - 2 * td  # 8.10s

    with tempfile.TemporaryDirectory() as tmp:
        s1 = os.path.join(tmp, "scene1_hook.png")
        s3 = os.path.join(tmp, "scene3_cta.png")
        build_wrapped_scene_hook(job, s1)
        build_wrapped_scene_cta(job, s3)

        f1 = int(round(d1 * fps))
        f2 = int(round(d2 * fps))
        f3 = int(round(d3 * fps))

        # Cena 1: zoom suave pra frente | Cena 2: card real | Cena 3: zoom leve de fechamento
        filter_complex = (
            f"[0:v]scale=1620:2880:flags=lanczos,"
            f"zoompan=z='min(1+0.0009*on,1.065)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={f1}:s=1080x1920:fps={fps},settb=AVTB,format=yuv420p[v0];"
            f"[1:v]scale=1620:2880:flags=lanczos,"
            f"zoompan=z='min(1+0.0005*on,1.055)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={f2}:s=1080x1920:fps={fps},settb=AVTB,format=yuv420p[v1];"
            f"[2:v]scale=1620:2880:flags=lanczos,"
            f"zoompan=z='min(1+0.0005*on,1.04)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={f3}:s=1080x1920:fps={fps},settb=AVTB,format=yuv420p[v2];"
            f"[v0][v1]xfade=transition=slideup:duration={td}:offset={d1 - td:.2f}[v01];"
            f"[v01][v2]xfade=transition=smoothleft:duration={td}:offset={d1 + d2 - 2*td:.2f},"
            f"fade=t=in:st=0:d=0.22,fade=t=out:st={total_dur - 0.35:.2f}:d=0.35,format=yuv420p[vout]"
        )

        cmd = [
            ffmpeg_bin, "-y", "-hide_banner", "-loglevel", "error",
            "-loop", "1", "-t", f"{d1:.2f}", "-i", s1,
            "-loop", "1", "-t", f"{d2:.2f}", "-i", card_path,
            "-loop", "1", "-t", f"{d3:.2f}", "-i", s3,
        ]
        if audio_path and os.path.exists(audio_path):
            cmd += ["-i", audio_path]
            af = f"volume=0.45,afade=t=in:st=0:d=0.25,afade=t=out:st={total_dur - 0.7:.2f}:d=0.7"
            cmd += ["-filter_complex", filter_complex, "-map", "[vout]", "-map", "3:a:0", "-af", af]
        else:
            cmd += ["-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=44100", "-filter_complex", filter_complex, "-map", "[vout]", "-map", "3:a:0"]

        cmd += [
            "-t", f"{total_dur:.2f}",
            "-c:v", "libx264", "-preset", "medium", "-crf", "23", "-r", str(fps),
            "-c:a", "aac", "-b:a", "128k", "-ar", "44100",
            "-movflags", "+faststart", "-shortest", out_path,
        ]
        subprocess.check_call(cmd)
        print(f"Kinetic video rendered: {out_path} ({os.path.getsize(out_path)/1024:.1f} KB)")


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
        if job.get("style") == "wrapped_kinetic":
            render_wrapped_kinetic_reel(ffmpeg_bin, job)
        else:
            render_sacred_reel(ffmpeg_bin, job)


if __name__ == "__main__":
    main()
