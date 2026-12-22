"""
Social-Engine — Renderizador de Cards Editoriais (Pillow)
Gera 1080x1920 (Stories/Reels/TikTok/Status) e 1080x1350 (Feed 4:5)
com fotografia real, vinheta cinematográfica e tipografia serifada limpa.
"""

import json
import os
import sys
import unicodedata
from PIL import Image, ImageDraw, ImageFont, ImageOps, ImageFilter


def find_font(candidates, size):
    for p in candidates:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                continue
    return ImageFont.load_default()


SERIF_ITALIC = [
    r"C:\Windows\Fonts\georgiai.ttf",
    r"C:\Windows\Fonts\cambriai.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Italic.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf",
]
SERIF_REGULAR = [
    r"C:\Windows\Fonts\georgia.ttf",
    r"C:\Windows\Fonts\times.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf",
]
SERIF_EXTENDED = [
    r"C:\Windows\Fonts\times.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
    r"C:\Windows\Fonts\segoeui.ttf",
    r"C:\Windows\Fonts\arial.ttf",
]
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


def hex_to_rgb(h):
    h = (h or "#D4AF37").lstrip("#")
    if len(h) != 6:
        return (212, 175, 55)
    return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))


def cover_crop(img, tw, th):
    return ImageOps.fit(img.convert("RGB"), (tw, th), method=Image.Resampling.LANCZOS, centering=(0.5, 0.5))


def wrap_text(draw, text, font, max_width):
    words = text.split()
    lines = []
    current = ""
    for w in words:
        test = f"{current} {w}".strip()
        bbox = draw.textbbox((0, 0), test, font=font)
        if (bbox[2] - bbox[0]) > max_width and current:
            lines.append(current)
            current = w
        else:
            current = test
    if current:
        lines.append(current)
    return lines


def draw_gradient_scrim(base_img, top_alpha=125, mid_alpha=160, bottom_alpha=230):
    w, h = base_img.size
    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    for y in range(h):
        t = y / max(1, h - 1)
        if t < 0.45:
            a = int(top_alpha + (mid_alpha - top_alpha) * (t / 0.45))
        else:
            a = int(mid_alpha + (bottom_alpha - mid_alpha) * ((t - 0.45) / 0.55))
        od.line([(0, y), (w, y)], fill=(8, 10, 14, a))
    return Image.alpha_composite(base_img.convert("RGBA"), overlay)


def draw_spaced_text(draw, cx, y, text, font, fill, tracking=4):
    total_w = 0
    chars = list(text)
    widths = []
    for ch in chars:
        bb = draw.textbbox((0, 0), ch, font=font)
        cw = bb[2] - bb[0]
        widths.append(cw)
        total_w += cw + tracking
    total_w -= tracking
    x = cx - total_w / 2
    for ch, cw in zip(chars, widths):
        draw.text((x, y), ch, font=font, fill=fill)
        x += cw + tracking


def render_sacred_card(job, out_path, width, height):
    bg_rgb = hex_to_rgb(job.get("bgColor", "#0E1218"))
    accent_rgb = hex_to_rgb(job.get("accentColor", "#E2C66D"))
    text_rgb = hex_to_rgb(job.get("textColor", "#F5F2EB"))

    photo_path = job.get("photoPath", "")
    if photo_path and os.path.exists(photo_path):
        canvas = cover_crop(Image.open(photo_path), width, height)
        canvas = draw_gradient_scrim(canvas, top_alpha=158, mid_alpha=162, bottom_alpha=235)
    else:
        canvas = Image.new("RGBA", (width, height), bg_rgb + (255,))

    draw = ImageDraw.Draw(canvas)
    is_story = (height / max(1, width)) >= 1.5
    pad_outer = 68 if is_story else 54
    pad_inner = pad_outer + 18

    # Moldura dupla editorial (sem neon)
    draw.rectangle([pad_outer, pad_outer, width - pad_outer, height - pad_outer], outline=accent_rgb + (135,), width=2)
    draw.rectangle([pad_inner, pad_inner, width - pad_inner, height - pad_inner], outline=(245, 241, 234, 48), width=1)

    cx = width // 2
    top_y = 195 if is_story else 125

    font_brand = find_font(SANS_BOLD, 24 if is_story else 21)
    font_tag = find_font(SANS_REGULAR, 17 if is_story else 15)
    draw_spaced_text(draw, cx, top_y, job["header"].upper(), font_brand, accent_rgb + (245,), tracking=5)
    draw_spaced_text(draw, cx, top_y + 42, job["tag"].upper(), font_tag, (245, 241, 234, 195), tracking=4)

    # Logo opcional (Aposento Alto Leão de Judá)
    logo_path = job.get("logoPath", "")
    quote_center_offset = 25 if is_story else 20
    if logo_path and os.path.exists(logo_path):
        try:
            logo = Image.open(logo_path).convert("RGBA")
            lsize = 112 if is_story else 88
            logo.thumbnail((lsize, lsize), Image.Resampling.LANCZOS)
            ly = top_y + (98 if is_story else 80)
            canvas.alpha_composite(logo, (cx - logo.width // 2, ly))
            quote_center_offset = 65 if is_story else 42
        except Exception:
            pass

    # Citação principal
    quote_raw = unicodedata.normalize("NFC", job["quote"].strip())
    quote = f"\u201C{quote_raw}\u201D"
    max_w = width - (210 if is_story else 170)

    q_size = 54 if is_story else 46
    if len(quote) > 150:
        q_size = 44 if is_story else 38
    elif len(quote) > 100:
        q_size = 48 if is_story else 42
    elif len(quote) < 55:
        q_size = 62 if is_story else 52

    has_extended_chars = any(
        (0x0180 <= ord(ch) <= 0x036F) or (0x1E00 <= ord(ch) <= 0x1EFF)
        for ch in quote_raw
    )
    if job.get("uprightSerif") or has_extended_chars:
        font_pool = SERIF_EXTENDED
    else:
        font_pool = SERIF_ITALIC
    font_quote = find_font(font_pool, q_size)
    lines = wrap_text(draw, quote, font_quote, max_w)
    line_h = int(q_size * 1.48)
    total_h = len(lines) * line_h

    # Pré-mede referência para centralizar o conjunto inteiro (citação + filete + ref)
    ref_text = unicodedata.normalize("NFC", job["ref"].upper())
    font_ref = find_font(SANS_BOLD, 21 if is_story else 18)
    ref_lines = wrap_text(draw, ref_text, font_ref, max_w)
    rule_gap = 58 if is_story else 42
    ref_gap = 32 if is_story else 26
    ref_block_h = len(ref_lines) * (32 if is_story else 28)
    full_block_h = total_h + rule_gap + ref_gap + ref_block_h

    start_y = (height // 2) - (full_block_h // 2) + quote_center_offset
    min_start_y = top_y + (260 if logo_path and os.path.exists(logo_path) else 155 if is_story else 115)
    start_y = max(min_start_y, start_y)

    # Usa o bbox real da última linha para nunca encostar descendentes no filete
    last_bottom = start_y + total_h
    for i, line in enumerate(lines):
        bb = draw.textbbox((0, 0), line, font=font_quote)
        lw = bb[2] - bb[0]
        y = start_y + i * line_h
        draw.text((cx - lw / 2, y + 2), line, font=font_quote, fill=(0, 0, 0, 140))
        draw.text((cx - lw / 2, y), line, font=font_quote, fill=text_rgb + (255,))
        last_bottom = y + bb[3]

    # Filete + referência com respiro limpo
    rule_y = last_bottom + (46 if is_story else 34)
    draw.line([(cx - 46, rule_y), (cx + 46, rule_y)], fill=accent_rgb + (195,), width=2)

    ry = rule_y + ref_gap
    for rline in ref_lines:
        bb = draw.textbbox((0, 0), rline, font=font_ref)
        rw = bb[2] - bb[0]
        draw.text((cx - rw / 2, ry), rline, font=font_ref, fill=accent_rgb + (250,))
        ry += 32 if is_story else 28

    # Rodapé
    foot_y = height - (210 if is_story else 150)
    font_greet = find_font(SERIF_ITALIC, 28 if is_story else 23)
    greet_lines = wrap_text(draw, unicodedata.normalize("NFC", job["greeting"]), font_greet, max_w)
    gy = foot_y
    for gline in greet_lines[:2]:
        bb = draw.textbbox((0, 0), gline, font=font_greet)
        gw = bb[2] - bb[0]
        draw.text((cx - gw / 2, gy), gline, font=font_greet, fill=(245, 241, 234, 200))
        gy += 36

    font_url = find_font(SANS_BOLD, 19 if is_story else 16)
    draw_spaced_text(draw, cx, height - (128 if is_story else 98), job["domain"], font_url, accent_rgb + (235,), tracking=2)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    canvas.convert("RGB").save(out_path, "PNG", optimize=True)


def draw_pill(draw, cx, center_y, text, font, fill_bg, fill_fg, pad_x=30, pad_y=15, radius=None):
    bb = draw.textbbox((0, 0), text, font=font)
    tw = bb[2] - bb[0]
    th = bb[3] - bb[1]
    x0 = cx - tw / 2 - pad_x
    x1 = cx + tw / 2 + pad_x
    y0 = center_y - th / 2 - pad_y
    y1 = center_y + th / 2 + pad_y
    rad = radius if radius is not None else int((y1 - y0) / 2)
    draw.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=fill_bg)
    tx = cx - tw / 2 - bb[0]
    ty = center_y - th / 2 - bb[1]
    draw.text((tx, ty), text, font=font, fill=fill_fg)
    return (y0, y1)


def render_wrapped_card(job, out_path, width, height):
    is_story = (height / max(1, width)) >= 1.5
    bg_rgb = hex_to_rgb(job.get("bgColor", "#11131A"))
    accent_rgb = hex_to_rgb(job.get("accentColor", "#FF6B5A"))

    canvas = Image.new("RGBA", (width, height), bg_rgb + (255,))
    base_art = job.get("photoPath", "")
    if base_art and os.path.exists(base_art):
        art = cover_crop(Image.open(base_art), width, height)
        art_blur = art.filter(ImageFilter.GaussianBlur(radius=24))
        canvas = Image.alpha_composite(art_blur.convert("RGBA"), Image.new("RGBA", (width, height), (12, 14, 20, 178)))

    draw = ImageDraw.Draw(canvas)
    cx = width // 2
    max_w = width - 160

    # Tag superior
    font_tag = find_font(SANS_BOLD, 22 if is_story else 18)
    tag_text = job["tag"].upper()
    tag_cy = 152 if is_story else 76
    _, tag_bottom = draw_pill(
        draw, cx, tag_cy, tag_text, font_tag,
        fill_bg=accent_rgb + (245,), fill_fg=(14, 16, 22, 255),
        pad_x=28, pad_y=12,
    )

    # Headline (encapsulada até 3 linhas)
    h_size = 62 if is_story else 48
    font_h = find_font(SANS_BOLD, h_size)
    h_lines = wrap_text(draw, job["headline"], font_h, max_w)
    if len(h_lines) > 2 and not is_story:
        h_size = 42
        font_h = find_font(SANS_BOLD, h_size)
        h_lines = wrap_text(draw, job["headline"], font_h, max_w)
    h_lines = h_lines[:3]
    line_step = int(h_size * 1.18)
    hy = int(tag_bottom + (42 if is_story else 26))
    for line in h_lines:
        bb = draw.textbbox((0, 0), line, font=font_h)
        lw = bb[2] - bb[0]
        draw.text((cx - lw / 2 - bb[0], hy), line, font=font_h, fill=(255, 255, 255, 255))
        hy += line_step

    # Pré-calcula subtexto e CTA para garantir ZERO sobreposição
    font_sub = find_font(SANS_REGULAR, 30 if is_story else 24)
    s_lines = wrap_text(draw, job["subtitle"], font_sub, max_w)[:2]
    sub_step = 40 if is_story else 32
    sub_h = len(s_lines) * sub_step

    cta = job["cta"]
    font_cta = find_font(SANS_BOLD, 28 if is_story else 23)
    cta_cy = height - (132 if is_story else 86)
    cta_half_h = 34 if is_story else 28
    cta_top = cta_cy - cta_half_h

    gap_top = 48 if is_story else 28
    gap_mid = 44 if is_story else 26
    gap_bot = 46 if is_story else 30

    avail_h = max(260, int(cta_top - gap_bot - sub_h - gap_mid - (hy + gap_top)))

    # Preview real do criativo em moldura limpa + sombra suave
    if base_art and os.path.exists(base_art):
        art_orig = Image.open(base_art).convert("RGBA")
        box_h = min(avail_h, 1020 if is_story else 680)
        box_w = int(box_h * 9 / 16)
        if box_w > width - 180:
            box_w = width - 180
            box_h = int(box_w * 16 / 9)
        thumb = ImageOps.fit(art_orig, (box_w, box_h), method=Image.Resampling.LANCZOS)
        # Centraliza verticalmente o bloco (preview + subtexto) entre headline e CTA
        block_h = box_h + gap_mid + sub_h
        space_start = hy + gap_top
        space_end = cta_top - gap_bot
        py = int(space_start + max(0, (space_end - space_start - block_h) / 2))
        px = cx - box_w // 2

        # Sombra suave atrás da moldura
        shadow = Image.new("RGBA", (box_w + 64, box_h + 64), (0, 0, 0, 0))
        ImageDraw.Draw(shadow).rounded_rectangle([32, 36, 32 + box_w, 36 + box_h], radius=32, fill=(0, 0, 0, 145))
        shadow = shadow.filter(ImageFilter.GaussianBlur(radius=18))
        canvas.alpha_composite(shadow, (px - 32, py - 32))
        draw = ImageDraw.Draw(canvas)

        mask = Image.new("L", (box_w, box_h), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, box_w, box_h], radius=28, fill=255)
        draw.rounded_rectangle([px - 4, py - 4, px + box_w + 4, py + box_h + 4], radius=31, outline=accent_rgb + (215,), width=3)
        canvas.paste(thumb, (px, py), mask)
        sy = py + box_h + gap_mid
    else:
        sy = int((hy + cta_top - sub_h) / 2)

    # Subtexto
    for line in s_lines:
        bb = draw.textbbox((0, 0), line, font=font_sub)
        lw = bb[2] - bb[0]
        draw.text((cx - lw / 2 - bb[0], sy), line, font=font_sub, fill=(235, 232, 226, 238))
        sy += sub_step

    # CTA rodapé
    draw_pill(
        draw, cx, cta_cy, cta, font_cta,
        fill_bg=(255, 255, 255, 252), fill_fg=(16, 18, 24, 255),
        pad_x=36 if is_story else 32, pad_y=16 if is_story else 13,
    )

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    canvas.convert("RGB").save(out_path, "PNG", optimize=True)


def main():
    if len(sys.argv) < 2:
        print("Usage: render_cards.py <jobs.json>")
        sys.exit(1)
    with open(sys.argv[1], "r", encoding="utf-8") as f:
        jobs = json.load(f)
    for job in jobs:
        fn = render_wrapped_card if job.get("style") == "wrapped" else render_sacred_card
        fn(job, job["output"], int(job["width"]), int(job["height"]))
        print(f"Rendered: {job['output']}")


if __name__ == "__main__":
    main()
