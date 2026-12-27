# project.json

Write only what differs from the defaults. The picture is rebuilt from this file every time.

```json
{
  "lang": "ru",
  "name": "Ваза Спираль",
  "model": "files/vase.stl",
  "style": "dynamic",
  "formats": { "v": true, "h": true },
  "palette": "Clay",
  "font": "Unbounded",
  "layout": "top",
  "motion": { "type": "turn" },
  "blocks": [
    { "role": "title", "text": "Ваза «Спираль»" },
    { "role": "subtitle", "text": "Печатаем под ваш интерьер" },
    { "role": "cta", "text": "Заказать" }
  ],
  "site": { "on": true, "mode": "scroll" }
}
```

`init` sets `model`; keep that line. `v` is vertical 1080×1920, `h` is horizontal 1920×1080.

## Whole video

| Field | Values | Default |
|---|---|---|
| `lang` | `ru` or `en`: captions in the pictures you show, so the language of the conversation | `ru` |
| `languages` | languages of the video, e.g. `["ru", "de"]`; more than one adds `-ru`, `-de` to every file name | same as `lang` |
| `sound` | `off`, `soft`, `lively` | `off` |
| `volume` | 0 to 1 | 1 |
| `style` | `dynamic`, `calm`, `simple`; see [directing the film](direction.md) | `simple`; `init` writes `dynamic` |
| `shots` | the order of shots in a film | chosen from the product |
| `duration` | seconds, 4 to 30 | as long as the film needs; 10 for `simple` |
| `fps` | 30 or 60 | 30 |
| `cover` | second used for the cover and main preview | the final picture |
| `background` | `solid`, `gradient`, `spot` | `gradient` |
| `modelSize` | 1 fills the free space; 0.8 smaller, 1.2 larger | 1 |
| `place` | `{"v": {"x": 0.5, "y": 0.5, "s": 1}}`: exact model position, only if asked | automatic |

**palette**: a name or your own colours, all five as six-digit HEX:
`{"bg": "#efe3d6", "bg2": "#d9bfa6", "model": "#c4613a", "text": "#33201a", "accent": "#8e3b1f"}`.
Names: Tone on tone (follows `look.color`; white on white for white plastic), Clay, Mint, Night blue, Lemon, Graphite, Lilac, White, Tomato, Forest, Powder, Sky, Black.

**font**: Unbounded, Montserrat, Rubik, Golos Text, Nunito, Oswald, Alumni Sans, Comfortaa, Roboto Slab,
Playfair Display, Lora, Cormorant, JetBrains Mono, Dela Gothic One, Russo One, Yeseva One, Rubik Mono One,
Press Start 2P, Lobster, Pacifico, Caveat, Marck Script. All have Latin and Cyrillic. For another alphabet, or if a
warning says that letters are missing, use their own font file. For their own font, copy the file
into `files/`, add `"customFonts": [{"name": "Brand", "src": "files/brand.ttf"}]`, then `"font": "Brand"`.

**layout**: `top` (title above, price and button below), `left` (left aligned), `bottom` (all text below).
In horizontal video the text stands beside the model.

## Model

- `motion.type` (for `simple`; in a film only `print` matters, it starts with the printing): `turn`, `print` (grows layer by layer, then turns), `swing`, `still`.
  Also `turns` (whole numbers loop cleanly), `angle` for swing, `build` (share of the video spent printing,
  0.45), `zoom` (0.1), `reverse`.
- `pose`: `rx`, `ry`, `rz` are quarter turns, 0 to 3, to stand the model up
  (layer lines still follow the original printing position); `yaw` is the starting angle in
  degrees; `pitch` is the camera height, 14 by default, 0 level, 45 from above.
- `look`: `color` is the real plastic colour (HEX), kept in every palette; `finish` is `matte`, `silk` or `gloss`; `layers` is how visible the layer lines are, 0 to 1;
  `layerHeight` in mm (thin layers are grouped, so that they do not shimmer on a phone); `shadow`;
  `variants` is a list of up to five more plastic colours, shown in turn.

## Moving parts

`render.py DIR parts` numbers the separate bodies (1 is the largest) and prints their sizes and likely hinges in
file coordinates: millimetres, Z up. Use those same coordinates here, whatever `pose` is.

```json
"moves": [
  { "parts": [2, 3], "axis": "x", "at": [0, 0, 12], "from": -180, "to": -70 },
  { "parts": [4], "by": [0, 40, 0], "start": 4, "end": 6, "back": false }
]
```

- **Turning**: `axis` is `x`, `y`, `z` or a direction `[0, 1, 1]`; `at` is any point on the hinge line; `from`
  and `to` are degrees from the position in the file. A box saved open that should start closed gets `from` for
  closed and `to` for open. The direction follows the right-hand rule: around `x`, positive takes +y towards +z.
- **Sliding**: `by` is how far it goes, in mm.
- **Timing**: a film times the movement itself. Otherwise `start` and `end` in seconds. With `back` (the default) it returns in the second half, so the video
  loops cleanly; then `end` has to come before the middle. `"back": false` leaves it moved.
- **One part carried by another**: list the outer movement first and name the carried part in both. For a
  two-segment arm: `{"parts": [2, 3], ...}` for the shoulder, then `{"parts": [3], ...}` for the elbow.

`"look": {"parts": {"1": "#f2b134"}}` gives a part its own plastic colour. Several files exported in the same
coordinates also work: repeat `--model` in `init`.

## Blocks

Drawn in order; blocks in the same place stack top to bottom, and the model takes the space that is left.

| Field | Values |
|---|---|
| `role` | `title`, `subtitle`, `price`, `cta`, or none for a plain line |
| `text` | a string, or one per language: `{"ru": "Заказать", "de": "Jetzt bestellen"}`; `\n` makes a line break |
| `sound` | `false` keeps this block silent; the same works in `moves` |
| `src` | instead of text: a photo or logo in `files/` (PNG, JPG, WebP, SVG) |
| `at` | `top`, `bottom`, `center`, `left`, `right`, `top-left`, `top-right`, `bottom-left`, `bottom-right`; one value or `{"v": "top", "h": "left"}` |
| `nudge` | fine shift in shares of the frame, `{"y": 0.03}` is a little lower; also per format |
| `size` | multiplier: 1 normal, 1.3 larger |
| `align` | `left`, `center`, `right` |
| `font`, `weight` | for this block only; weight 400, 700 or 900 |
| `color`, `boxColor` | `text`, `accent`, `bg`, `model` or HEX |
| `box` | `""`, `box`, `pill` |
| `anim` | `none`, `fade`, `rise`, `pop`, `wipe`, `type`, `words` (each word climbs into its line), `grow`; films choose by themselves |
| `start`, `end` | seconds; leave them out in a film, which times the texts to the shots |
| `behind` | `true` puts it behind the model |
| `radius` | rounded photo corners, 0 to 1 |

Text shrinks when a word is too long. In vertical video, blocks stay clear of the TikTok and Reels buttons.

## Website

`site`: `on`; `mode` is `scroll`, `pointer` or `loop`; `pin: true` holds a scroll video on the screen until it
has played through; a film follows the scrolling too, while `pointer` and `loop` always use the plain turn; `text: false` leaves the texts out, for use as a background with the site's own headline.
