"""Rebuild the private web edition's images from the adjacent print assets.

Requires Python 3.10+, Pillow (verification) and cwebp. Run from any directory.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from shutil import which
from subprocess import run
import json

from PIL import Image

GAME = Path(__file__).resolve().parents[1]
SRC = GAME.parent
ART = GAME / "dist/art"
FRONTS = SRC / "02_正式卡牌_210張/三部曲全套_300DPI"
LEADERS = SRC / "03_將領算子圖檔/將領算子_高畫質"
# The first file is Chiang's troops during the Central Plains War, the
# second the Hundred Regiments Offensive, the third the end of the siege
# of Changchun. See assets/photos/photo_manifest.json for original credits.
BANNERS = [
    ("central_plains_war", (0, 46, 940, 500)),
    ("hundred_regiments", (0, 136, 960, 510)),
    ("changchun_siege", (0, 8, 960, 510)),
]


def ids(filename, field="cards"):
    rows = json.loads((SRC / f"09_遊戲資料庫/{filename}.json").read_text(encoding="utf-8"))[field]
    keys = {r["id"] for r in rows}
    assert len(rows) == len(keys), filename
    return keys


def sources():
    cards = ids("cards_trilogy_156") | ids("warlord_ai_deck_24") | ids("ija_deck")
    generals = ids("generals_90_doublesided", "generals")
    assert (len(cards), len(generals)) == (210, 90)
    for key in sorted(cards):
        image, = FRONTS.glob(f"*/{key}.png")
        yield image, f"cards/{key}.webp", 83, None
    for key in sorted(generals):
        for face in ["front", "back"]:
            name = f"{key}_{face}"
            yield LEADERS / (name + ".png"), f"leaders/{name}.webp", 88, None
    for key in ["main", "ija", "warlord"]:
        yield FRONTS / f"三款專屬牌背/card_back_{key}.png", key + ".webp", 90, None
    for i, (key, rect) in enumerate(BANNERS, 1):
        yield SRC / f"08_美術與歷史素材/歷史照片/{key}.jpg", f"{i}.webp", 90, rect


def encode(job):
    src, rel, quality, rect = job
    dest = ART / rel
    params = ["cwebp", "-quiet", "-sharp_yuv", "-q", str(quality), "-m", "5"]
    if rect is not None:
        params += ["-crop", *map(str, rect)]
    run([*params, src, "-o", dest], check=True)
    with Image.open(src) as original, Image.open(dest) as web:
        web.load()
        assert web.format == "WEBP" and web.size == (rect[2:] if rect else original.size), rel
        if "A" in original.getbands() and original.getchannel("A").getextrema()[0] < 255:
            assert web.getchannel("A").tobytes() == original.getchannel("A").tobytes(), rel
    return dest.stat().st_size


if __name__ == "__main__":
    if not which("cwebp"):
        raise SystemExit("Please install cwebp (libwebp) first.")
    for subdir in ("cards", "leaders"):
        (ART / subdir).mkdir(parents=True, exist_ok=True)
    jobs = list(sources())
    assert len(set(job[1] for job in jobs)) == 396
    with ThreadPoolExecutor(max_workers=4) as pool:
        sizes = list(pool.map(encode, jobs))
    print(f"Verified {len(sizes)} images, {sum(sizes):,} bytes, largest {max(sizes):,} bytes.")
    assert sum(sizes) < 24_000_000
