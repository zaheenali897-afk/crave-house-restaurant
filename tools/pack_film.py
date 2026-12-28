"""Turns the rendered pictures into the files the website uses.  python pack_film.py IN_DIR OUT_DIR   (needs Pillow)"""
import shutil
import sys
from pathlib import Path

from PIL import Image

source, target = Path(sys.argv[1]), Path(sys.argv[2])
target.mkdir(parents=True, exist_ok=True)
for file in sorted(source.glob("*.png")):
    # the first frame is also the still people see while the rest arrives, so it gets the better quality
    Image.open(file).convert("RGB").save(target / f"{file.stem}.webp", quality=84 if file.stem == "000" else 80, method=6)
shutil.copy(source / "marks.json", target / "marks.json")
print(f"{len(list(target.glob('*.webp')))} frames, {sum(f.stat().st_size for f in target.glob('*.webp')) / 1e6:.1f} MB")
