#!/usr/bin/env python3
"""Generate the PWA icons (192 / 512 / 512-maskable) into pwa/icons/.

PNG binaries are not stored in this repo snapshot, so icons are generated:
  - locally:  python3 pwa/tools/make-icons.py [path-to-logo.webp|png]
              With a source logo, it is centre-cropped square and resized.
  - in CI:    the workflow runs this with no argument; without a source
              logo it draws the gold zodiac-A ring on midnight instead.
Requires Pillow:  pip install pillow
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "icons")
MIDNIGHT = (11, 16, 38)      # #0B1026
GOLD = (212, 175, 55)        # #D4AF37


def drawn_logo(size):
    img = Image.new("RGB", (size, size), MIDNIGHT)
    d = ImageDraw.Draw(img)
    m = size * 0.08
    d.ellipse([m, m, size - m, size - m], outline=GOLD, width=max(2, size // 48))
    try:
        font = ImageFont.truetype(
            "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf", int(size * 0.52))
    except Exception:
        font = ImageFont.load_default()
    d.text((size / 2, size * 0.54), "A", font=font, fill=GOLD, anchor="mm")
    r = max(2, size // 64)
    d.ellipse([size / 2 - r, size * 0.16 - r, size / 2 + r, size * 0.16 + r],
              fill=(255, 230, 160))
    return img


def from_source(path, size, pad_ratio=0.0):
    img = Image.open(path).convert("RGB")
    side = min(img.size)
    left = (img.size[0] - side) // 2
    top = (img.size[1] - side) // 2
    img = img.crop((left, top, left + side, top + side))
    if pad_ratio:  # maskable safe-zone padding on midnight
        inner = int(size * (1 - 2 * pad_ratio))
        canvas = Image.new("RGB", (size, size), MIDNIGHT)
        canvas.paste(img.resize((inner, inner), Image.LANCZOS),
                     ((size - inner) // 2, (size - inner) // 2))
        return canvas
    return img.resize((size, size), Image.LANCZOS)


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else None
    if src and not os.path.exists(src):
        print(f"source logo not found: {src} — drawing fallback logo")
        src = None
    os.makedirs(OUT, exist_ok=True)
    jobs = [("icon-192.png", 192, 0.0),
            ("icon-512.png", 512, 0.0),
            ("icon-512-maskable.png", 512, 0.12)]
    for name, size, pad in jobs:
        img = from_source(src, size, pad) if src else drawn_logo(size)
        img.save(os.path.join(OUT, name))
        print("wrote", os.path.join("pwa/icons", name), f"{size}x{size}")


if __name__ == "__main__":
    main()
