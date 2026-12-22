"""Draw every raster of the Titra mark: the PWA icons, the notification badge and the iOS launch
screens. The geometry is the one of src/components/brand/Brand.tsx: change both together.

Run:  python scripts/brand.py   (writes public/icons and public/splash; the <link> tags of
index.html only change with the list of devices, and are printed to paste)
"""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
ICONS = ROOT / "public" / "icons"
SPLASH = ROOT / "public" / "splash"
ICONS.mkdir(parents=True, exist_ok=True)
SPLASH.mkdir(parents=True, exist_ok=True)

GROUND = (10, 11, 16)
INK = (243, 244, 248)
GLASS = (63, 66, 104)
LEVEL = (143, 147, 255)

SUPER = 4  # drawn this many times larger and brought down, for clean diagonals
BOX = (106, 108, 406, 412)  # of the mark, on a 512 grid
WORD = (259, 100)


def mark(height: float, ink=INK, glass=GLASS, level=LEVEL) -> Image.Image:
    """The stopper, and the vial with its level: 300 x 304 on the 512 grid."""
    x0, y0, x1, y1 = BOX
    k = height / (y1 - y0) * SUPER
    size = (round((x1 - x0) * k), round((y1 - y0) * k))
    at = lambda points: [((x - x0) * k, (y - y0) * k) for x, y in points]  # noqa: E731

    img = Image.new("RGBA", size, (0, 0, 0, 0))
    ImageDraw.Draw(img).rounded_rectangle(at([(106, 108), (406, 178)]), radius=16 * k, fill=(*ink, 255))

    inside = Image.new("RGBA", size, (*glass, 255))
    ImageDraw.Draw(inside).polygon(at([(206, 316), (306, 262), (306, 420), (206, 420)]), fill=(*level, 255))
    vial = Image.new("L", size, 0)
    d = ImageDraw.Draw(vial)
    d.rounded_rectangle(at([(206, 250), (306, 412)]), radius=40 * k, fill=255)
    d.rectangle(at([(206, 202), (306, 330)]), fill=255)
    img.paste(inside, (0, 0), vial)
    return img.resize((round(size[0] / SUPER), round(size[1] / SUPER)), Image.LANCZOS)


def word(height: float) -> Image.Image:
    """«Titra», drawn with the same shapes as the SVG."""
    k = height / WORD[1] * SUPER
    size = (round(WORD[0] * k), round(WORD[1] * k))
    ink = Image.new("L", size, 0)
    d = ImageDraw.Draw(ink)

    def box(x: float, y: float, w: float, h: float, fill: int = 255) -> None:
        d.rectangle([x * k, y * k, (x + w) * k - 1, (y + h) * k - 1], fill=fill)

    def ring(cx: float, cy: float, r: float, fill: int, start: int = 0, end: int = 360) -> None:
        d.pieslice([(cx - r) * k, (cy - r) * k, (cx + r) * k, (cy + r) * k], start, end, fill=fill)

    box(0, 4, 66, 16), box(25, 4, 16, 96)  # T
    box(69, 40, 16, 60)  # i
    ring(125, 80, 20, 255, 90, 180), ring(125, 80, 4, 0, 90, 180)  # t
    box(105, 20, 16, 60), box(97, 40, 44, 16), box(125, 84, 16, 16)
    ring(185, 74, 34, 255, 180, 270), ring(185, 74, 18, 0, 180, 270)  # r
    box(151, 40, 16, 60), box(185, 40, 6, 16)
    ring(229, 70, 30, 255), box(229, 40, 30, 60), ring(229, 70, 14, 0)  # a

    img = Image.new("RGBA", size, (*INK, 0))
    img.putalpha(ink)
    ImageDraw.Draw(img).polygon([(x * k, y * k) for x, y in [(69, 14), (85, 6), (85, 24), (69, 32)]], fill=(*LEVEL, 255))
    return img.resize((round(size[0] / SUPER), round(size[1] / SUPER)), Image.LANCZOS)


def icon(size: int, share: float) -> Image.Image:
    """`share`: how much of the side the mark takes. Square: each system rounds its own corners."""
    img = Image.new("RGB", (size, size), GROUND)
    m = mark(size * share)
    img.paste(m, ((size - m.width) // 2, (size - m.height) // 2), m)
    return img


def halo(size: tuple[int, int]) -> Image.Image:
    """The soft aurora at the top of the app's night."""
    w, h = size
    cx, cy, radius = w * 0.5, -h * 0.12, w * 1.1
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for i in range(40, 0, -1):
        r = radius * i / 40
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(*LEVEL, int(255 * 0.16 * (1 - i / 40) ** 2)))
    return layer.filter(ImageFilter.GaussianBlur(radius * 0.05))


# (css width, css height, device pixel ratio) of the iPhones in use today.
DEVICES = [
    (440, 956, 3),  # 17 and 16 Pro Max
    (430, 932, 3),  # 15 and 14 Pro Max, 16 and 15 Plus
    (428, 926, 3),  # 14 Plus, 13 and 12 Pro Max
    (420, 912, 3),  # Air
    (414, 896, 3),  # 11 Pro Max, XS Max
    (414, 896, 2),  # 11, XR
    (402, 874, 3),  # 17, 17 Pro and 16 Pro
    (393, 852, 3),  # 16, 15, 15 Pro and 14 Pro
    (390, 844, 3),  # 14, 13, 12
    (375, 812, 3),  # 13 and 12 mini, 11 Pro, X
    (414, 736, 3),  # 8 Plus
    (375, 667, 2),  # SE, 8
]


def splash(w: int, h: int, dpr: int) -> Image.Image:
    """The app's own loading screen (Splash.tsx) at the same place, so one turns into the other:
    a 92 px mark, 28 of air and the name 32 px high, centred together."""
    img = Image.new("RGBA", (w * dpr, h * dpr), (*GROUND, 255))
    img.alpha_composite(halo(img.size))
    m, n = mark(92 * dpr), word(32 * dpr)
    top = round((h * dpr - 152 * dpr) / 2)
    img.alpha_composite(m, ((img.width - m.width) // 2, top))
    img.alpha_composite(n, ((img.width - n.width) // 2, top + 120 * dpr))
    return img.convert("RGB")


def main() -> None:
    for size, name, share in [
        (192, "icon-192.png", 0.6),
        (512, "icon-512.png", 0.6),
        # Android crops a maskable icon to a circle of 80 %.
        (512, "icon-512-maskable.png", 0.48),
        (180, "apple-touch-icon.png", 0.58),
    ]:
        icon(size, share).save(ICONS / name, optimize=True)

    # Android paints the badge of a notification from its alpha alone: the empty glass, lighter.
    white = (255, 255, 255)
    badge = Image.new("RGBA", (72, 72), (*white, 0))
    m = mark(60, white, white, white)
    badge.paste(m, ((72 - m.width) // 2, 6), m)
    badge.save(ICONS / "badge-72.png", optimize=True)

    (ICONS / "icon.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#0a0b10"/>'
        '<g transform="translate(256 256) scale(1.1) translate(-256 -260)">'
        '<rect x="106" y="108" width="300" height="70" rx="16" fill="#f3f4f8"/>'
        '<path fill="#3f4268" d="M206 202h100v170a40 40 0 0 1-40 40h-20a40 40 0 0 1-40-40z"/>'
        '<path fill="#8f93ff" d="M206 316l100-54v110a40 40 0 0 1-40 40h-20a40 40 0 0 1-40-40z"/></g></svg>\n',
        encoding="utf-8",
        newline="\n",
    )

    for w, h, dpr in DEVICES:
        name = f"splash-{w * dpr}x{h * dpr}.png"
        splash(w, h, dpr).save(SPLASH / name, optimize=True)
        print(
            f'    <link\n      rel="apple-touch-startup-image"\n      media="(device-width: {w}px) and (device-height: {h}px) and '
            f'(-webkit-device-pixel-ratio: {dpr}) and (orientation: portrait)"\n      href="./splash/{name}"\n    />'
        )


if __name__ == "__main__":
    main()
