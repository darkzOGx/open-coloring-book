"""Rebuild the Living Worlds sheets with the same paths as the moving actors.

Install tools/requirements.txt and Playwright Chromium once. The build itself
is offline. Pass --check to compare a local rebuild with the checked-in files.
"""
import argparse
import base64
import hashlib
import json
import zlib
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PAGES = ROOT / "public/pages"
SIDE = 1536

RENDER = """async ([kind, i, side]) => {
    const {ink, labels} = actorMap(kind, i), n = side * side
    if (ink.length !== n || labels.length !== n || labels.includes(0)) {
        throw Error('Invalid coloring map')
    }
    const sizes = new Map()
    const buf = new Uint8Array(n * 3)
    const view = new DataView(buf.buffer)
    const page = document.createElement('canvas')
    page.width = page.height = side
    const ctx = page.getContext('2d')
    const pixels = ctx.createImageData(side, side)
    buf.set(ink)
    for (let k = 0; k < n; k++) {
        view.setUint16(n + k * 2, labels[k], true)
        if (ink[k] < 128) sizes.set(labels[k], (sizes.get(labels[k]) || 0) + 1)
        const c = 255 - ink[k]
        pixels.data.set([c, c, c, 255], k * 4)
    }
    if (sizes.size < 19 || Math.min(...sizes.values()) < 60) {
        throw Error('Missing or very small coloring targets')
    }
    ctx.putImageData(pixels, 0, 0)
    const mini = document.createElement('canvas')
    mini.width = mini.height = 360
    const small = mini.getContext('2d')
    small.imageSmoothingQuality = 'high'
    small.drawImage(page, 0, 0, 360, 360)
    const image = mini.toDataURL('image/webp', .95).split(',')[1]
    const raw = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result.split(',')[1])
        reader.onerror = reject
        reader.readAsDataURL(new Blob([buf]))
    })
    return {raw, image, areas: sizes.size}
}"""


def webp_pixels(data):
    # Canvas encoders may attach a color profile. Keep only the actual
    # compressed pixels, as the paper previews are opaque grayscale.
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        pos = 12
        while pos + 8 <= len(data):
            size = int.from_bytes(data[pos + 4:pos + 8], "little")
            end = pos + 8 + size + size % 2
            if data[pos:pos + 4] in (b"VP8 ", b"VP8L") and end <= len(data):
                body = b"WEBP" + data[pos:end]
                return b"RIFF" + len(body).to_bytes(4, "little") + body
            pos = end
    raise ValueError("Unexpected WebP thumbnail format")


def compile_sheets():
    files, catalog = {}, []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--disable-gpu"])
        page = browser.new_page(offline=True)
        js = (ROOT / "src/actors.js").read_text(encoding="utf-8")
        page.add_script_tag(type="module", content=js + "\nwindow.actorMap = actorMap")
        page.wait_for_function("typeof window.actorMap === 'function'")
        for kind in ("garden", "reef", "sky"):
            for i in range(3):
                key = f"LIV-{len(catalog) + 1:02d}"
                data = page.evaluate(RENDER, [kind, i, SIDE])
                packed = zlib.compress(base64.b64decode(data["raw"]), 9)
                thumb = webp_pixels(base64.b64decode(data["image"]))
                files[PAGES / f"{key}.bin"] = packed
                files[PAGES / f"{key}.webp"] = thumb
                catalog.append(dict(id=key, sha=hashlib.sha256(packed).hexdigest(),
                                    thumb=hashlib.sha256(thumb).hexdigest()[:12],
                                    w=SIDE, h=SIDE, bytes=len(packed)))
                print(f"{key}   {data['areas']:3d} areas   {len(packed):6d} bytes")
        browser.close()
    rows = (json.dumps(item, separators=(",", ":")) for item in catalog)
    files[ROOT / "art/worlds.json"] = ("[\n" + ",\n".join(rows) + "\n]\n").encode()
    return files


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    for path, content in compile_sheets().items():
        if args.check:
            if not path.exists() or path.read_bytes() != content:
                raise SystemExit(f"Outdated file: {path.relative_to(ROOT)}")
        else:
            path.write_bytes(content)
