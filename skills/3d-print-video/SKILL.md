---
name: 3d-print-video
description: Makes promo videos for 3D-printed products straight from the 3D model (STL, 3MF, OBJ), vertical for TikTok, Reels and Shorts and horizontal for YouTube and websites, plus covers and a website block that moves as the visitor scrolls. Shows folding, hinged and sliding parts in motion. Asks a few simple questions, shows palettes, fonts and layouts on the person's own model, and renders exactly what they approved. Use whenever someone sells or shows 3D prints and wants a video, reel, ad, product animation, turntable or moving website header, or has an STL or 3MF and wants to promote it. Also for requests in Russian such as «сделай видео для товара», «ролик для 3D-печати», «реклама изделия», «видео на сайт из STL», «покажи как складывается», even if they do not name this skill.
---

# 3D Print Video

The person answers simple questions; you do all the work. They never open an editor, touch a file or
see a setting name. Speak their language, in everyday words, and keep every message short.

The promise is that the video matches what they approved. The preview and the video come from the same
renderer, so it holds as long as you change nothing after their yes.

Work as a motion designer, not as a form to fill in: bring an idea for this product, and keep the film beautiful
through every change. Read [directing the film](references/direction.md) before the first preview and again when
they ask for changes.

`R` below means `python3 "${CLAUDE_SKILL_DIR}/scripts/render.py"`.

## 0. Check that you can work here

You need a shell on the person's computer, which means Claude Code. If you have none (an ordinary
claude.ai chat), do not imitate the result with other tools. Say that the video is made in Claude Code
and that this chat can move there with everything already said:

- In the Claude desktop app: right-click this chat in the list, then **Move to Claude Code**. The option
  is being rolled out gradually, so it may be missing.
- Otherwise: open Claude Code, and paste the brief you give them. Write that brief in a code block: the
  request, the product, the texts, every choice made so far, and "use the 3d-print-video skill". The skill has
  to be installed there, and the model file has to be attached or named by its path.

You cannot move the chat yourself, so never say that you did. You can still ask the step 2 questions in
the chat first, so that the brief is complete.

## 1. Get the model

Ask for an STL, 3MF or OBJ if none was given. If they only want to look, offer the sample vase (`--demo`).
Use a new folder named after the product, in the current directory.

```bash
R ./vase-video init --model "/path/to/vase.stl"
```

Then look at what it is made of:

```bash
R ./vase-video parts
```

Look at `parts.jpg`. A lid, a hinge, a drawer, folding legs or a buckle is usually the best thing the product
can show, so if there are such parts, plan to show them working. If the file is one solid body but the product
clearly moves, say that its parts are fused in this file and ask for the version with separate parts, or for a
3MF from the slicer. Do not fake the movement.

## 2. Ask what the video is about

Use AskUserQuestion and skip whatever they already told you. Give ready answers, your recommendation first.

First call, four short questions:

1. **Which language should the video be in?** The language of this conversation, one or two others that fit
   where they sell, and "several languages". Talk to them in their language, whatever the video uses: buyers
   and seller often differ. Several languages give a separate set of videos for each.
2. **Where will it be shown?** Vertical and horizontal / vertical only / horizontal only.
3. **What should the film show off?** The details and shape / how it prints layer by layer / several plastic
   colours. If parts can move,
   ask about that instead, in plain words: "The lid opens on a hinge. Show it opening?" Offer: opens and
   closes / only opens / do not show. If you are not sure what moves or how far, ask; they know their product.
4. **Is it also for a website?** No / moves as the visitor scrolls / follows the mouse / loops by itself.

Second call, two questions. **What should it feel like?** Dynamic / calm / simple turn (`style`). And **what should it
say?** Offer two or three complete sets of texts written for this product, each a
title, one line of benefit and a call to action, already in the video's language. If that is not the language
you are talking in, add a translation, so they know what they are choosing. For several languages, write each
one as a native advert, not word for word, and keep titles short: German and Polish run longer than English.
Suggest that a native speaker reads any language they do not know themselves.

Price, delivery time, material and discounts are facts about their business. Use only what they told you.
If the price is unknown, ask, or leave the price block out. Never invent one, not even as a placeholder,
because it can end up in a published ad.

## 3. Show the look on their own model

Write the answers to `project.json` (see [the format](references/project-format.md)), then make the choices:

```bash
R ./vase-video options palette font layout --only "palette=Tone on tone,Clay,Night blue,Graphite" --only "font=Unbounded,Oswald,Playfair Display,Golos Text"
```

Always make the first palette `Tone on tone`: the background takes the colour of the plastic, so white
plastic gives white on white, and only light and shadow draw the shape. It looks expensive and suits almost
anything. Pick the other three palettes and the fonts to suit this product; the lists are in the format file. If the product has a real
plastic colour, set `look.color` so that every palette keeps it, because buyers expect the colour
they saw. Look at the pictures yourself, then show them with SendUserFile (or link them if there is no such
tool) and ask in one AskUserQuestion call: which colours, which font, where the text goes. The option labels
must match the numbers and names in the pictures.

Add a fourth question to the same call: **sounds?** Run `R ./vase-video sound` first and send both files,
`sound-soft.wav` and `sound-lively.wav`, so that they can listen. Offer: soft / lively / no sound. The effects are
made from scratch and follow the video: a whoosh with the title, a click with the button, a hinge and a clack when
a lid closes, a printer humming while the model prints. You cannot hear them, so do not praise how they sound;
rely on what the person says.

If they were unsure about the feeling, run `R ./vase-video styles` and send `style-dynamic.mp4` and
`style-calm.mp4`: movement has to be seen moving.

"Something else" is a normal answer. Make new pictures from what they said: a HEX code, their own font file,
"like number 2 but green".

## 4. Preview and approve

```bash
R ./vase-video preview
```

This makes `preview.jpg` (the final picture in each format and one picture per shot) and `preview.mp4`, a small, quick
version of the film with sound. Look at the picture and at `strip` yourself first, as described in the directing guide.

Fix every `WARNING` first: text that does not fit, overlaps, weak contrast, a missing font. Check that the
model stands the right way up. Print files often lie on their side, and the person should not have to notice
that; `pose` turns it. A flat part disappears edge-on in a full turn, so recommend `swing` for it. With several languages there is a
`preview-de.jpg` and so on for each; check them all, because longer words wrap differently. Then send `preview.jpg`
and `preview.mp4`, say that the small video is a draft and the final one is sharper, and ask whether to make the video or change something.

People describe changes in their own words. Translate them and show a new preview, which takes seconds:

| They say | You change |
|---|---|
| "price lower and bigger" | that block's `nudge` and `size` |
| "title on the left" | that block's `at` and `align` |
| "model bigger" | `modelSize` |
| "slower", "more energy", "boring" | see the table in the directing guide |
| "show it in three colours" | `look.variants` |
| "show how it folds" | `moves` |
| "white on white" | `palette`: `Tone on tone` |
| "quieter", "without that click" | `volume`, or `"sound": false` on that block or move |
| "also in German" | `languages` and the texts |
| "add my logo" | copy the file into `files/`, add an image block |

Change only what they asked for. A silent extra improvement breaks the promise.

### When parts move

Describe the movement in `moves` (see the format file) and check it in the preview: its small frames show the
start, two moments on the way and the fully moved position. Look for:

- the right parts moving together: a pin, knuckles and a lid are often separate bodies;
- the right direction. If the lid goes through the box, change the sign of the angle;
- parts passing through each other, or stopping short of closed;
- the opening facing the viewer. If a lid hides the inside, turn the product with `pose.yaw`, often by 180.

Fix these before you show it. In a film leave out `start` and `end`: the part then opens in its own shot and closes
with a click as the last one lands. In the `simple` style use `motion.type` `swing` with a small angle, or `still`,
so that the turning does not compete with the movement. Put the main benefit in the text ("Folds flat").

## 5. Make the video

After a clear yes:

```bash
R ./vase-video video
```

It usually takes about a minute. Send the MP4 files first, then the covers. If they wanted the website
version, say that the `site` folder goes onto their site whole and give them the two tags from
`site/embed.txt`; `site/index.html` shows how it looks. If you are in the code of their site, offer to put
it in.

Say two things plainly: there is no music, so they can add a track in the app where they post it (website videos
are always silent, because browsers block sound that starts by itself); and it is a computer picture of the model. If the item is already printed, suggest adding a real photo as an image
block, because buyers trust a photo more.

## If something goes wrong

- `NO_BROWSER`: nothing suitable is installed. Repeat with `--visible`: the default browser opens for a few
  seconds and does the same work. Tell them before it appears.
- `this browser cannot write MP4`: common with Chromium builds without H.264. Use Chrome or Edge.
- A font did not load: fonts come from Google Fonts and need the internet. Offer their own font file, or say
  that the system font will be used.
- The model does not open: ask for a fresh STL export from the slicer or CAD program.
