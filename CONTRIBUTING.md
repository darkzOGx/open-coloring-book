# Contributing to Open Coloring Book

Start with one small change. For a drawing issue, include its title, the tool you used and the shape that behaved unexpectedly. For a layout issue, include your browser and screen size. Use a fresh browser profile for screenshots and leave out names, signatures and personal paintings.

## Check your changes

Use Node.js 22 or later and Python 3.10 or later. Build the book, stage the intended files, then run the checks.

```sh
npm run build
npm test
npm run verify
python tests/privacy.py
```

The Node tests exercise the painting engine and region maps. The release check verifies page digests, offline resources and every file in `dist/`. The privacy check reads the Git index and build output for unexpected files, addresses and image metadata. Review the images themselves as well.

To compare a running server with your build, run `npm run verify:live -- http://127.0.0.1:4321`. This fetches the full book. For a public site you operate, use its HTTPS URL including the project path and trailing slash.

After the release checks pass on `main`, the [workflow](.github/workflows/check.yml) publishes the verified `dist/` to GitHub Pages. Pull requests and forks run the checks without publishing.

## Browser tests

Install the browser test dependency in a virtual environment.

```sh
python -m pip install "playwright>=1.50,<2"
python -m playwright install chromium webkit
python tests/functional.py
python tests/installed.py
```

Each script starts a temporary loopback server and uses a disposable browser profile. Run the relevant extra checks from the project root.

| Change | Script in `tests/` |
| --- | --- |
| Stylus input, pinch or interrupted gestures | `gestures.py` |
| Brushes, effects or outlines | `atelier.py` |
| Magic Selector previews, stylus taps, layers or group undo | `magic.py` |
| Detail window, area undo, recipes or custom palettes | `version12.py` |
| Layers, linked coloring, lighting, gradients or layered backups | `version13.py` |
| Gallery, presets, playback speeds and backup recovery | `version21.py` |
| Worlds, Living Paintings or animated exports | `version20.py` |
| Whole-sketchbook recovery, paper finishes or time-lapse export | `version14.py`, `video.py` |
| Meadow, postcard or replay | `garden.py` |
| Numbered drawings and guided painting | `paintbook.py` |
| Paint Along, opacity, textures, fur and separate saves | `reference.py` |
| Automatic updates in multiple tabs during a stroke | `auto_update.py` |
| Offline upgrades and earlier numbered backups | `guide_upgrade.py` (requires a full Git clone) |
| Storage failures, concurrent edits or downloads | `recovery.py` |
| Responsive layouts and screenshots | `layout.py`, `browser.py` |

Browser tests simulate pen and touch input. For gesture changes, describe any physical tablet testing separately.

## Artwork and saved work

The [scene book](docs/scene-book.md) supplies the descriptions, groups and detail levels of the free coloring pages. Keep its table structure intact. Titles live in `art/titles.json`. Each `.bin` page contains a deflated ink plane followed by a little-endian 16-bit region ID per pixel. `art/files.json` records dimensions and content hashes. The original raster masters are unnecessary for building the app.

Numbered drawings are defined in [tools/paintbook](tools/paintbook). To regenerate the numbered or Expert artwork, install the optional development dependency with `npm ci`. Run `node tools/paintbook/compile.mjs --check` to validate the drawings without rewriting them. After editing a collection, run `npm run paintbook -- garden`, replacing `garden` with its module name. Check meadow cutouts with `node tools/portraits.mjs --check`.

The nine Worlds drawings share vector paths with the moving characters in `src/actors.js`. The backgrounds and motion paths are in `src/world-scenes.js`. Run `python tools/compile-actors.py --check` with Playwright Chromium to check the maps and thumbnails. The build verifies the checked-in files against `art/worlds.json`. Keep published IDs and region boundaries stable so earlier paintings still match the moving parts.

The 50 Expert drawings are original vectors in [tools/expert](tools/expert). Run `node tools/expert/compile.mjs --check prisms` to inspect the area counts and a contact sheet. The other sets are `motifs`, `towns` and `wilds`. Run `npm run expert` to regenerate the 2048 × 2048 maps, thumbnails and `art/expert.json`. Each connected space gets its own ID. The displayed lower bound counts spaces with an estimated interior radius of at least 11 pixels. Run `python tests/expert.py` to check painting, backups and offline access.

Keep page IDs and palette assignments stable. Saved paintings include their own region maps, so preserve the corresponding numbered keys before changing a drawing. The first edition’s keys live in `art/guide-v1.json`. The build bundles them in `guide-history.js` for offline use. Run `python tests/guide_upgrade.py` to check an upgrade and backup import using the first release.

Include only artwork you can redistribute under the [artwork terms](ARTWORK.md). Leave out private reference material, generation prompts, device backups, credentials and hosting configuration linked to a particular account.
