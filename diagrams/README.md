# Diagrams

The pictures in the org's documentation, as HTML in [`src/`](src/) rendered to PNG: a light and a
dark variant of each, which a README shows with `<picture>` and `prefers-color-scheme`.

```html
<picture>
  <source
    media="(prefers-color-scheme: dark)"
    srcset="diagrams/delivery-dark.png"
  />
  <img
    alt="What the picture says, in one or two sentences"
    src="diagrams/delivery-light.png"
  />
</picture>
```

Other repositories use the same files by their `raw.githubusercontent.com` URL, so each picture has
one source.

## Changing one

1. Edit `src/<name>.html`. Shared styles and both palettes are in `src/base.css`; arrows between
   boxes are declared in the page's `EDGES` and drawn by `src/edges.js`.
2. Render: `diagrams/render.sh <name>` (all without arguments). It needs Chrome or Chromium (`CHROME`
   picks one) and ImageMagick; the fonts come from Google Fonts.
3. Look at both variants, on a light and on a dark background, and commit the HTML and the PNGs
   together.

Write the alt text in the README from what the picture says, not "diagram".
