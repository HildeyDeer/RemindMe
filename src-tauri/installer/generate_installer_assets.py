"""Generate branded NSIS installer images and icon.

Run from the repository root:
    python src-tauri/installer/generate_installer_assets.py
"""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

BG = "#0f1110"
SURFACE = "#161917"
SURFACE_ALT = "#1d211e"
BORDER = "#2a302b"
BORDER_STRONG = "#3a423b"
ACCENT = "#b7c7a6"
ACCENT_STRONG = "#d1dfc0"
ACCENT_SOFT = "#242c24"
INK = "#eef1ea"
MUTED = "#9aa196"
FAINT = "#6e756d"
WATER = "#82b6c1"
STRETCH = "#c8b77c"
EYES = "#b9a1cd"

ROOT = Path(__file__).resolve().parent
FONT_DIR = Path("C:/Windows/Fonts")


def font(name: str, size: int) -> ImageFont.FreeTypeFont:
    candidates = [
        FONT_DIR / name,
        FONT_DIR / "segoeui.ttf",
        FONT_DIR / "arial.ttf",
    ]
    for candidate in candidates:
        if candidate.exists():
            return ImageFont.truetype(str(candidate), size)
    return ImageFont.load_default()


def rounded_mark(
    draw: ImageDraw.ImageDraw,
    box: tuple[int, int, int, int],
    scale: float = 1.0,
) -> None:
    x0, y0, x1, y1 = box
    draw.rounded_rectangle(box, radius=int((x1 - x0) * 0.28), fill=ACCENT_SOFT, outline=BORDER, width=max(1, int(scale)))
    cx = (x0 + x1) / 2
    cy = (y0 + y1) / 2
    radius = (x1 - x0) * 0.27
    draw.ellipse(
        (cx - radius, cy - radius, cx + radius, cy + radius),
        outline=ACCENT,
        width=max(1, int((x1 - x0) * 0.035)),
    )
    hand_width = max(1, int((x1 - x0) * 0.035))
    draw.line((cx, cy, cx, cy - radius * 0.62), fill=ACCENT, width=hand_width)
    draw.line((cx, cy, cx + radius * 0.52, cy + radius * 0.2), fill=ACCENT, width=hand_width)
    draw.ellipse((cx - 1.5, cy - 1.5, cx + 1.5, cy + 1.5), fill=ACCENT_STRONG)


def gradient(size: tuple[int, int]) -> Image.Image:
    width, height = size
    image = Image.new("RGB", size, BG)
    draw = ImageDraw.Draw(image)
    for y in range(height):
        mix = y / max(1, height - 1)
        color = tuple(
            round(int(BG[i : i + 2], 16) * (1 - mix) + int(SURFACE_ALT[i : i + 2], 16) * mix)
            for i in (1, 3, 5)
        )
        draw.line((0, y, width, y), fill=color)
    return image


def make_header() -> None:
    scale = 4
    image = Image.new("RGB", (150 * scale, 57 * scale), BG)
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle(
        (9 * scale, 9 * scale, 39 * scale, 39 * scale),
        radius=8 * scale,
        fill=ACCENT_SOFT,
        outline=BORDER,
        width=scale,
    )
    rounded_mark(draw, (12 * scale, 12 * scale, 36 * scale, 36 * scale), scale=scale)
    draw.text((47 * scale, 13 * scale), "RemindMe", font=font("segoeuib.ttf", 13 * scale), fill=INK)
    draw.text((47 * scale, 31 * scale), "health reminders", font=font("segoeui.ttf", 7 * scale), fill=MUTED)
    draw.rectangle((0, 54 * scale, 150 * scale, 57 * scale), fill=ACCENT)
    image = image.resize((150, 57), Image.Resampling.LANCZOS)
    image.save(ROOT / "header.bmp", format="BMP")


def make_sidebar() -> None:
    scale = 3
    width, height = 164, 314
    image = gradient((width * scale, height * scale))
    draw = ImageDraw.Draw(image)

    draw.ellipse(
        (26 * scale, 20 * scale, 138 * scale, 132 * scale),
        outline=BORDER_STRONG,
        width=scale,
    )
    draw.arc(
        (20 * scale, 14 * scale, 144 * scale, 138 * scale),
        start=205,
        end=335,
        fill=ACCENT,
        width=2 * scale,
    )

    mark_box = (57 * scale, 34 * scale, 107 * scale, 84 * scale)
    draw.rounded_rectangle(mark_box, radius=14 * scale, fill=ACCENT_SOFT, outline=BORDER_STRONG, width=scale)
    rounded_mark(draw, (63 * scale, 40 * scale, 101 * scale, 78 * scale), scale=scale)

    draw.text((width * scale // 2, 104 * scale), "RemindMe", font=font("segoeuib.ttf", 19 * scale), fill=INK, anchor="ma")
    draw.text(
        (width * scale // 2, 129 * scale),
        "health reminders",
        font=font("segoeui.ttf", 8 * scale),
        fill=MUTED,
        anchor="ma",
    )

    features = [
        (WATER, "Water"),
        (STRETCH, "Stretch"),
        (EYES, "Eyes"),
    ]
    y = 174
    for color, label in features:
        draw.rounded_rectangle(
            (26 * scale, y * scale, 138 * scale, (y + 22) * scale),
            radius=7 * scale,
            fill=SURFACE,
            outline=BORDER,
            width=scale,
        )
        draw.ellipse(
            (36 * scale, (y + 8) * scale, 42 * scale, (y + 14) * scale),
            fill=color,
        )
        draw.text(
            (51 * scale, (y + 4) * scale),
            label,
            font=font("segoeui.ttf", 8 * scale),
            fill=MUTED,
        )
        y += 30

    draw.line((26 * scale, 286 * scale, 138 * scale, 286 * scale), fill=BORDER_STRONG, width=scale)
    draw.text(
        (width * scale // 2, 295 * scale),
        "WINDOWS · LINUX",
        font=font("segoeuib.ttf", 6 * scale),
        fill=FAINT,
        anchor="ma",
    )

    image = image.resize((width, height), Image.Resampling.LANCZOS).convert("RGB")
    image.save(ROOT / "sidebar.bmp", format="BMP")


def make_icon() -> None:
    size = 256
    image = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle(
        (10, 10, size - 10, size - 10),
        radius=58,
        fill=SURFACE,
        outline=BORDER_STRONG,
        width=5,
    )
    draw.rounded_rectangle(
        (32, 32, size - 32, size - 32),
        radius=40,
        fill=ACCENT_SOFT,
        outline=BORDER,
        width=3,
    )
    rounded_mark(draw, (52, 52, size - 52, size - 52), scale=1)

    image.save(ROOT / "installer.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    image.resize((1024, 1024), Image.Resampling.LANCZOS).save(ROOT / "icon-source.png")


if __name__ == "__main__":
    make_header()
    make_sidebar()
    make_icon()
    print("Installer assets written to", ROOT)
