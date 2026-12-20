#!/usr/bin/env python3
"""Generate ShipPick raster brand assets (og-default.png, apple-touch-icon.png).

Usage: python3 scripts/generate-brand.py
Requires Pillow and the Noto Sans CJK KR font (path can be overridden with
SHIPPICK_FONT=/path/to/font.ttf).
"""
from __future__ import annotations

import os
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
FONT_PATH = os.environ.get(
    "SHIPPICK_FONT", "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf"
)

INK = "#0B1622"
CORAL = "#FF5A36"
TEAL = "#0F766E"
PAPER = "#FBFBF8"
BORDER = "#E5E7EB"
MUTED = "#4B5563"


def font(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(FONT_PATH, size)


def cubic(p0, p1, p2, p3, n=24):
    pts = []
    for i in range(n + 1):
        t = i / n
        x = (1 - t) ** 3 * p0[0] + 3 * (1 - t) ** 2 * t * p1[0] + 3 * (1 - t) * t**2 * p2[0] + t**3 * p3[0]
        y = (1 - t) ** 3 * p0[1] + 3 * (1 - t) ** 2 * t * p1[1] + 3 * (1 - t) * t**2 * p2[1] + t**3 * p3[1]
        pts.append((x, y))
    return pts


# The same 'S' monogram path as public/logo.svg, in a 32x32 grid.
S_SEGMENTS = [
    ((21.4, 10.3), (20.0, 9.1), (17.7, 8.4), (15.5, 8.4)),
    ((15.5, 8.4), (12.3, 8.4), (10.2, 10.0), (10.2, 12.3)),
    ((10.2, 12.3), (10.2, 14.7), (12.1, 15.6), (15.3, 16.3)),
    ((15.3, 16.3), (18.6, 17.0), (20.5, 18.0), (20.5, 20.2)),
    ((20.5, 20.2), (20.5, 22.4), (18.5, 23.8), (15.3, 23.8)),
    ((15.3, 23.8), (12.9, 23.8), (10.6, 23.0), (8.9, 21.6)),
]


def draw_mark(draw: ImageDraw.ImageDraw, x: float, y: float, size: float) -> None:
    """Draw the rounded-square ShipPick mark at (x, y) with the given edge size."""
    scale = size / 32.0
    radius = max(1, round(8 * scale))
    draw.rounded_rectangle([x, y, x + size, y + size], radius=radius, fill=INK)
    stroke = max(1, round(2.8 * scale))
    pts: list[tuple[float, float]] = []
    for seg in S_SEGMENTS:
        pts.extend(cubic(*seg, n=18))
    abs_pts = [(x + px * scale, y + py * scale) for px, py in pts]
    draw.line(abs_pts, fill=CORAL, width=stroke, joint="curve")
    # round caps and joints (smooths the small-angle joins on the curve)
    r = stroke / 2 - 0.5
    for px, py in abs_pts:
        draw.ellipse([px - r, py - r, px + r, py + r], fill=CORAL)
    dot = 2.0 * scale
    cx, cy = x + 25.2 * scale, y + 7.4 * scale
    draw.ellipse([cx - dot, cy - dot, cx + dot, cy + dot], fill=TEAL)


def make_og_default() -> None:
    W, H = 1200, 630
    img = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(img)

    # Top accent line
    d.rectangle([0, 0, W, 10], fill=CORAL)
    # Subtle frame line at the bottom
    d.rectangle([0, H - 1, W, H], fill=BORDER)

    # Mark + wordmark
    draw_mark(d, 80, 72, 72)
    d.text((168, 78), "ShipPick", font=font(44), fill=INK, stroke_width=1, stroke_fill=INK)
    d.text((170, 130), "BUILD IT. SHIP IT. GET DISCOVERED.", font=font(17), fill=TEAL)

    # Headline
    headline_font = font(58)
    d.text((80, 228), "세상에 아직 알려지지 않은", font=headline_font, fill=INK, stroke_width=1, stroke_fill=INK)
    d.text((80, 306), "좋은 서비스를 발견하세요.", font=headline_font, fill=INK, stroke_width=1, stroke_fill=INK)

    # Coral underline accent under the second line
    d.rectangle([80, 392, 152, 398], fill=CORAL)

    # Sub copy
    sub_font = font(25)
    d.text(
        (80, 430),
        "1인 개발자부터 작은 스타트업까지, 새로운 서비스와 아이디어가 모이는 공간.",
        font=sub_font,
        fill=MUTED,
    )

    # Bottom row
    d.text((80, 546), "shippick.pages.dev", font=font(22), fill=MUTED)
    label = "SERVICE DISCOVERY BOARD · KOREA"
    lf = font(18)
    tw = d.textlength(label, font=lf)
    d.text((W - 80 - tw, 549), label, font=lf, fill=TEAL)

    img.save(PUBLIC / "og-default.png", optimize=True)
    print("wrote", PUBLIC / "og-default.png", img.size)


def make_apple_touch_icon() -> None:
    size = 180
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    draw_mark(d, 0, 0, size)
    img.save(PUBLIC / "apple-touch-icon.png", optimize=True)
    print("wrote", PUBLIC / "apple-touch-icon.png", img.size)


if __name__ == "__main__":
    PUBLIC.mkdir(parents=True, exist_ok=True)
    make_og_default()
    make_apple_touch_icon()
