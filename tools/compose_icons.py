"""Composes the app icons from the transparent render: exe/web (rounded square), Android legacy, round and adaptive foreground."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
fg_path, root = Path(sys.argv[1]), Path(sys.argv[2])
fg = Image.open(fg_path).convert("RGBA")
bbox = fg.getbbox()
fg = fg.crop(bbox)
S = 1024
def background(size, round_=False, radius=0.22):
    bg = Image.new("RGBA", (size, size))
    d = ImageDraw.Draw(bg)
    # Radial gradient teal → deep navy.
    c1, c2 = (88, 196, 178), (13, 18, 32)
    for i in range(size // 2, 0, -2):
        t = i / (size / 2)
        col = tuple(int(c1[k] * (1 - t) ** 0.8 + c2[k] * (1 - (1 - t) ** 0.8)) for k in range(3))
        cx, cy = size * 0.5, size * 0.44
        d.ellipse([cx - i * 1.25, cy - i * 1.25, cx + i * 1.25, cy + i * 1.25], fill=col + (255,))
    mask = Image.new("L", (size, size), 0)
    md = ImageDraw.Draw(mask)
    if round_:
        md.ellipse([0, 0, size - 1, size - 1], fill=255)
    else:
        md.rounded_rectangle([0, 0, size - 1, size - 1], radius=int(size * radius), fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(bg, (0, 0), mask)
    return out, mask
def place(canvas, scale, mask=None, dy=0.04):
    size = canvas.size[0]
    w, h = fg.size
    k = size * scale / max(w, h)
    im = fg.resize((max(1, int(w * k)), max(1, int(h * k))), Image.LANCZOS)
    x = (size - im.size[0]) // 2
    y = size - im.size[1] + int(size * dy) if mask is not None else (size - im.size[1]) // 2
    # Soft glow behind the monster.
    glow = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    a = im.split()[3].point(lambda v: 120 if v > 8 else 0)
    gl = Image.new("RGBA", im.size, (255, 236, 170, 0))
    gl.putalpha(a)
    glow.alpha_composite(gl, (x, y))
    glow = glow.filter(ImageFilter.GaussianBlur(size * 0.03))
    canvas.alpha_composite(glow)
    canvas.alpha_composite(im, (x, y))
    if mask is not None:
        clipped = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        clipped.paste(canvas, (0, 0), mask)
        return clipped
    return canvas
square, smask = background(S)
master = place(square, 0.9, smask, dy=0.06)
roundbg, rmask = background(S, round_=True)
round_master = place(roundbg, 0.86, rmask, dy=0.06)
# Adaptive foreground: 108 dp canvas, monster inside the 66 dp safe circle.
fgc = Image.new("RGBA", (S, S), (0, 0, 0, 0))
fg_master = place(fgc, 0.74, Image.new("L", (S, S), 255), dy=0.0)
(root / "build").mkdir(exist_ok=True)
master.resize((512, 512), Image.LANCZOS).save(root / "build" / "icon.png")
master.save(root / "build" / "icon-1024.png")
(root / "public").mkdir(exist_ok=True)
master.resize((192, 192), Image.LANCZOS).save(root / "public" / "icon-192.png")
master.resize((512, 512), Image.LANCZOS).save(root / "public" / "icon-512.png")
master.resize((64, 64), Image.LANCZOS).save(root / "public" / "favicon.png")
res = root / "android" / "app" / "src" / "main" / "res"
for d, n in {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}.items():
    master.resize((n, n), Image.LANCZOS).save(res / f"mipmap-{d}" / "ic_launcher.png")
    round_master.resize((n, n), Image.LANCZOS).save(res / f"mipmap-{d}" / "ic_launcher_round.png")
    f = int(n * 108 / 48)
    fg_master.resize((f, f), Image.LANCZOS).save(res / f"mipmap-{d}" / "ic_launcher_foreground.png")
# Preview sheet.
sheet = Image.new("RGBA", (1024 + 512, 512), (240, 240, 240, 255))
sheet.alpha_composite(master.resize((512, 512)), (0, 0))
sheet.alpha_composite(round_master.resize((512, 512)), (512, 0))
ad, am = background(512, round_=True)
ad.alpha_composite(fg_master.resize((512, 512)))
c = Image.new("RGBA", (512, 512), (0, 0, 0, 0)); c.paste(ad, (0, 0), am)
sheet.alpha_composite(c, (1024, 0))
sheet.save(fg_path.parent / "preview.png")
print("ok")
