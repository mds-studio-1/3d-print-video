<img src="docs/logo.png" width="140" alt="An orange 3D-printed play button">

# 3D Print Video

**Turn an STL into a promo video. Answer a few questions in Claude Code, get films ready for Reels, TikTok, Shorts and your website.**

English | [Русский](README.ru.md)

| It prints itself and changes colour | It shows how it works |
|:---:|:---:|
| <img src="docs/vase.gif" width="270" alt="A vase grows layer by layer, spins and changes colour while the texts appear"> | <img src="docs/box.gif" width="270" alt="A white box on a white background opens on its hinge and closes again"> |

Both films were made from nothing but the model file. No photos, no filming, no video editor.

## What you get

- **Vertical 1080×1920 and horizontal 1920×1080 MP4**, plus cover pictures
- **Directed like an ad**: a close-up with depth of field, a fast reveal, the product at work, a calm final picture
- **Moving parts in motion**: lids, hinges, drawers and folding legs, if they are separate bodies in the file
- **Sound effects** that match the picture, made from scratch, so there is nothing to license
- **Several languages at once**, each with its own set of videos
- **A website block** that plays as visitors scroll, follows the mouse, or loops

<img src="docs/wide.jpg" width="640" alt="The horizontal version: text on the left, the vase on the right">

## Install

In a terminal:

```bash
claude plugin marketplace add Pip-Skill/3d-print-video
claude plugin install 3d-print-video@3d-print-video
```

Then attach a model in Claude Code and write:

> Make a promo video for this vase

## How it works

1. Claude asks what the video is for, what to show, the language and the words.
2. It shows colours, fonts and layouts **on your own model**, and you pick.
3. You watch a short draft and say what to change, in your own words: "calmer", "show the engraving", "5 seconds".
4. After your yes, it renders the final files. The draft and the video come from the same project, so you get what you approved.

<img src="docs/palettes.jpg" width="720" alt="The same vase in four palettes: white on white, clay, night blue and mint">

## What you need

- Claude Code
- Python 3.8 or newer; nothing else to install
- Chrome, Edge, Brave or a Chromium that can write H.264

Rendering happens on your computer and takes about a minute, longer for very detailed models. The skill does not
upload your model anywhere; the renderer only downloads fonts from Google Fonts. Pictures that Claude looks at to
check the result are part of your Claude conversation.

So far it has been tested on a Mac with Chrome. Windows and Linux are supported in the code but not tested yet;
reports are welcome.

## Good to know

- There is no music. Add a track in the app where you post the video.
- A model that is one fused body cannot open or fold. Use a file with separate parts.
- The film is a computer picture of your model. A real photo of the print can be added to it.
- Only make videos from models you may use commercially.

## Try the examples

From the folder of this repository:

```bash
python3 skills/3d-print-video/scripts/render.py examples/box video
```

```bash
python3 skills/3d-print-video/scripts/render.py examples/vase init --demo
python3 skills/3d-print-video/scripts/render.py examples/vase video
```

Every setting is described in [project-format.md](skills/3d-print-video/references/project-format.md), and the ideas
behind the camera and timing in [direction.md](skills/3d-print-video/references/direction.md).

## Credits

The directing principles were partly inspired by the skills Cinetic Studio, heypip and unslop. None of their code or
text is included.

[MIT licence](LICENSE)
