"""Turn the mp4 clips in media/ into animated GIFs for the README.

GitHub plays an mp4 inline only if it is uploaded in the web editor, but it always
plays a GIF inline. Same frames as the mp4, fewer of them (lower frame rate) so
each GIF stays small.

  python scripts/make_gifs.py            # all clip_*.mp4
"""
from __future__ import annotations

from pathlib import Path

import imageio.v2 as imageio
from PIL import Image

MEDIA = Path(__file__).resolve().parents[1] / "media"
TARGET_FPS = 12   # GIF frame rate
MAX_MB = 9.5      # keep every GIF under GitHub's 10 MB


def to_gif(mp4: Path, fps: int = TARGET_FPS) -> Path:
    r = imageio.get_reader(str(mp4))
    src_fps = r.get_meta_data().get("fps", 30)
    step = max(1, round(src_fps / fps))
    frames = [Image.fromarray(f) for i, f in enumerate(r) if i % step == 0]
    r.close()
    out = mp4.with_suffix(".gif")
    while True:
        # one shared palette keeps colours stable and the file small
        pal = frames[len(frames) // 2].convert("P", palette=Image.ADAPTIVE, colors=64)
        pframes = [f.quantize(palette=pal, dither=Image.Dither.NONE) for f in frames]
        pframes[0].save(out, save_all=True, append_images=pframes[1:], loop=0,
                        duration=round(1000 * step / src_fps), optimize=True, disposal=1)
        mb = out.stat().st_size / 1e6
        if mb <= MAX_MB or len(frames) < 50:
            break
        frames, step = frames[::2], step * 2  # too big: halve the frame rate
    print(f"{out.name}: {len(frames)} frames, {mb:.2f} MB")
    return out


if __name__ == "__main__":
    for mp4 in sorted(MEDIA.glob("clip_*.mp4")):
        to_gif(mp4)
