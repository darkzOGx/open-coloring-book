# Open Coloring Book

**[Start coloring in your browser](https://darkzogx.github.io/open-coloring-book/)** · [Use offline](#paint-offline)

A free, self-hostable coloring book and sketchpad. Choose from **633 coloring pages**, follow a numbered palette, or start with a blank sheet. Paint with a stylus, a finger, or a mouse.

No accounts, ads, or analytics. Paintings stay in your browser.

[Run locally](#run-locally) · [Deploy to Vercel](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FdarkzOGx%2Fopen-coloring-book) · [Use Docker](#use-docker) · [Contribute](CONTRIBUTING.md)

![Open Coloring Book library with a hibiscus, a red panda, a donkey and a duckling](docs/library.png)

## Try a page

The book opens on a hibiscus. Pick a color and sweep across two petals. **Stay in lines** keeps the stroke inside the first petal. Lift to choose another, or use **Pin shape** to shade the same petal over several passes. Tap the lock to draw freely.

- **Brushes** include marker, colored pencil, watercolor and blending. Hold a swatch for shades. Use Fill for solid colors or drag a gradient across a shape.
- **Shapes & effects** adds lines, stars, hearts, dashes, neon and highlighter strokes.
- **Paint by Colors** gives you 100 color-by-number drawings across four levels. Pick a swatch, then brush inside a matching number. The stripes disappear as you paint. Tap the picture for a hint or use **Find** to zoom to an unfinished spot.
- **Little Adventures** lets you paint nine animals, see them together in the meadow and save a postcard with an optional signature.

<p>
  <img width="49%" alt="Two penguins with the areas for color seven highlighted and four brush tools on the left" src="docs/paint-by-colors.png">
  <img width="49%" alt="The Meadow with nine animals to paint" src="docs/meadow.png">
</p>

Pinch to zoom, pan with two fingers, and tap the zoom percentage to fit the page. Tap with two fingers to undo or three to redo. In **Options**, switch hands or select **Pencil only**. **Auto** reserves fingers for navigation once the browser detects a pen.

## Paint by Colors

A new picture starts with no swatch selected. Choose a numbered color and adjust the brush size. Use marker, colored pencil or watercolor. Each stroke stays in the shape where you start it, even when the next shape has the same number. Starting on a different number leaves the picture untouched.

At 97% coverage, the number disappears and you can leave the last few gaps or shade them yourself. Erasing brings the number back if coverage falls below that point. A checkmark means you’ve finished a color. Your swatch stays selected until you choose another.

| Difficulty | Colors | Numbered areas per picture |
| --- | ---: | ---: |
| Easy | 5 | 25–40 |
| Medium | 7 | 51–76 |
| Hard | 9 | 84–132 |
| Expert | 12 | 162–230 |

Earlier paintings and editable backups keep their original outlines and numbers. Open one in **My work** to use the new brushes, or choose **Options → Color again** to start the more detailed drawing as a separate copy.

## Paint offline

To install on iPad, open the book in Safari and choose **Share → Add to Home Screen**. Turn on **Open as Web App** if prompted, then tap **Add**. Launch the new icon while connected.

In **Library → Offline**, look for **Offline app installed** and 44 starter pages. Download a theme or choose **Get all** for the full book. Allow about 166 MB for downloads, plus space for paintings.

If you downloaded the earlier numbered pages, download **Paint by Colors** again to use all the updated drawings offline.

**My work** saves paintings in this browser on this device. An installed app and a browser tab may have separate collections. In **Save & share**, watch a time-lapse, save a PNG, or export an editable `.ocb` backup. **My work → Import backup** opens a new copy. Backups include outlines and paint, but omit replay frames.

Save backups before clearing site data, changing devices or moving to a different web address. Browsers can reclaim local storage. The app sends no paintings to a server. Your host still receives ordinary web requests for the app and pages.

## Run locally

Use Node.js 22 or newer. The artwork is included, so the build needs no dependency installation.

```sh
git clone https://github.com/darkzOGx/open-coloring-book.git
cd open-coloring-book
npm run build
npm run dev
```

Open [localhost on port 4321](http://127.0.0.1:4321/). Rebuild after changing the source.

For static hosting, serve **only `dist/`** at an HTTPS site root or a project path ending in `/`. Keep the address stable so people can return to their paintings. Serve `sw.js` without a long cache lifetime and preserve the filenames in `pages/`. The included [Vercel configuration](vercel.json) builds the site without a database, API keys or environment variables.

## Use Docker

```sh
docker build -t open-coloring-book .
docker run --rm -p 127.0.0.1:8080:8080 open-coloring-book
```

Open [the book on port 8080](http://127.0.0.1:8080/). For access from other devices, put an HTTPS reverse proxy in front of the container.

## License

The code uses the [MIT license](LICENSE). See [artwork credits and CC BY 4.0 terms](ARTWORK.md) for the illustrations. [Fraunces](public/fonts/Fraunces-OFL.txt) and [Nunito](public/fonts/Nunito-OFL.txt) are bundled under the SIL Open Font License.
