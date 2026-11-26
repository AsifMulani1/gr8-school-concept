"""Upscale GR8 concept images and estimate a depth map for each, for the depth-scene site.

Run with the Coimbatore film venv, which has torch, spandrel and transformers:
  ~/gems-coimbatore-film/.venv/bin/python scripts/prep_depth.py
"""
from pathlib import Path

import numpy as np
import torch
from PIL import Image
from spandrel import ModelLoader
from transformers import pipeline

ROOT = Path(__file__).resolve().parent.parent
SRC = Path.home() / "gr8-website/dist/assets"
OUT = ROOT / "assets/scenes"
SR_MODEL = Path.home() / "gems-coimbatore-film/models/RealESRGAN_x4plus.pth"
DEVICE = "mps" if torch.backends.mps.is_available() else "cpu"
TARGET_W, DEPTH_W, TILE, PAD, SCALE = 2560, 1280, 320, 16, 4

SCENES = {
    "hero": "classroom-overview.webp",
    "core": "classroom-personalised.webp",
    "mentors": "gr8-new-06-human-mentor-subject-guidance.webp",
    "labs": "gr8-new-13-lab-mechatronics-aeromodelling.webp",
    "hydro": "gr8-new-14-lab-hydroponics.webp",
    "energy": "gr8-new-02-compass-clean-energy.webp",
    "together": "gr8-new-16-wellbeing-connection.webp",
}


def run_tiled(model, x):
    """x4 super-resolution in overlapping tiles so MPS memory stays small."""
    _, _, h, w = x.shape
    out = np.zeros((h * SCALE, w * SCALE, 3), np.float32)
    for top in range(0, h, TILE):
        for left in range(0, w, TILE):
            t0, l0 = max(top - PAD, 0), max(left - PAD, 0)
            t1, l1 = min(top + TILE + PAD, h), min(left + TILE + PAD, w)
            with torch.no_grad():
                y = model(x[:, :, t0:t1, l0:l1].to(DEVICE)).clamp(0, 1)[0].permute(1, 2, 0).cpu().numpy()
            th, tw = min(TILE, h - top), min(TILE, w - left)
            oy, ox = (top - t0) * SCALE, (left - l0) * SCALE
            out[top * SCALE:(top + th) * SCALE, left * SCALE:(left + tw) * SCALE] = y[oy:oy + th * SCALE, ox:ox + tw * SCALE]
    return out


def upscale(model, img):
    x = torch.from_numpy(np.asarray(img).copy()).permute(2, 0, 1).float().div(255)[None]
    big = Image.fromarray((run_tiled(model, x) * 255).round().astype(np.uint8))
    return big.resize((TARGET_W, round(big.height * TARGET_W / big.width)), Image.LANCZOS)


def depth(estimator, img):
    d = np.asarray(estimator(img)["predicted_depth"].squeeze(), dtype=np.float32)
    d = (d - d.min()) / (d.max() - d.min() + 1e-6)  # 1 = near
    return Image.fromarray((d * 255).astype(np.uint8)).resize((DEPTH_W, round(DEPTH_W * img.height / img.width)), Image.BICUBIC)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    sr = ModelLoader().load_from_file(SR_MODEL).model.eval().to(DEVICE)
    est = pipeline("depth-estimation", model="depth-anything/Depth-Anything-V2-Large-hf", device=DEVICE)
    for name, file in SCENES.items():
        img = Image.open(SRC / file).convert("RGB")
        upscale(sr, img).save(OUT / f"{name}.webp", quality=86)
        depth(est, img).save(OUT / f"{name}-depth.png")
        print("done", name, flush=True)


if __name__ == "__main__":
    main()
