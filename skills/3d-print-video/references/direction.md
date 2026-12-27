# Directing the film

You are the motion designer. The person tells you what they want to feel or change; you decide how the film does
it. The engine plans camera, light, timing, blur and sound from `project.json` every time, so after a change you
only have to say what should be different, not repair the rest.

## What makes these films work

- **The product is the star, and movement explains it.** Every shot should show something new: the texture, the
  whole shape, how it works, another side, the colours. If a shot could be removed without losing information,
  remove it.
- **It works on mute.** Someone who sees the film without sound should be able to say what the product is and
  why they would want it.
- **Something happens at once.** The first second is a close-up in motion or the first printed layers, not a logo
  or an empty background.
- **One place to read.** One line at a time while the camera shows things; everything together only at the end.
  Titles of two to five words. A shorter text is nearly always the better fix than a smaller font.
- **Fast between, calm on.** The camera leaves quickly, arrives softly and then nearly stands still while people
  read or look. Speed everywhere feels nervous; slowness everywhere feels like a slideshow.
- **A clean end.** The last picture holds still with title, benefit and button. Nothing blinks or floats.
- **Restraint.** No confetti, glow, sparkles, spinning text or effects without a reason. One accent colour.

## Choosing the treatment

| `style` | Feels like | Suits |
|---|---|---|
| `dynamic` | quick moves, a spin into the reveal, the background opens up | gadgets, toys, gifts, anything for Reels and TikTok |
| `calm` | one long soft camera move | decor, jewellery, premium, tone on tone |
| `simple` | one steady turn, as in a shop window | website loops, or when they ask for no effects |

Shots are chosen by themselves. Set `shots` when the product has its own story:

| Shot | Shows |
|---|---|
| `macro` | the most interesting detail, very close, with a shallow depth of field |
| `build` | the product printing itself layer by layer |
| `reveal` | the whole product, with the title |
| `work` | moving parts opening, folding, sliding |
| `detail` | a second close-up from another side |
| `low`, `top` | the whole product from lower or from above |
| `colors` | the plastic colours one after another |
| `hero` | the final picture; always last |

Examples: a folding stand `["reveal", "work", "low", "hero"]`; a vase in three colours
`["build", "reveal", "colors", "hero"]`; a box with an engraving `["macro", "reveal", "work", "detail", "hero"]`.
Four to six shots are plenty. A shot can also be an object:
`{ "type": "detail", "at": "top", "zoom": 1.2, "yaw": 20, "pitch": 5, "seconds": 2 }`, where `at` is `top`, `middle` or
`bottom` and the angles are added to the planned ones.

Leave out `duration`: the film then takes as long as its shots and texts need, usually 9 to 14 seconds. If they
want an exact length, set it; the engine drops the least important shots instead of rushing them all.

## Changing it without spoiling it

Translate the wish, change the smallest thing that does it, then look at the strip again.

| They say | Do this | Not this |
|---|---|---|
| "more energy", "boring" | `style` `dynamic`; a shorter title; `shots` that show more | speeding everything up |
| "too fast", "I can't read it" | `seconds` on that shot, or fewer words | a longer hold on everything |
| "more expensive", "calmer" | `style` `calm`, `Tone on tone`, fewer blocks | gold, glow, thin tiny text |
| "show the engraving" | `{ "type": "detail", "at": "top" }`, and check that this is what you see | a bigger model everywhere |
| "bigger" | `modelSize`; if there is a warning, shorten the text to make room | letting it cover the words |
| "add price, address, phone and discount" | the most important one or two; offer the rest for the caption of the post | six blocks |
| "make it 5 seconds" | `duration` 5 and `shots` `["reveal", "hero"]` | squeezing in all shots |
| "I don't like the start" | another first shot: `build`, `reveal`, or `macro` with a different `at` | a new film |

If a wish would hurt the film (six texts, red on orange, 20 fonts), do it if they insist, but first say in one
sentence what it costs and offer the version that keeps the idea. It is their product and their decision.

After a change, everything they approved before stays: same palette, font, texts and shots, unless the change is
about them.

## Look before you show

`preview` checks the finished frames and warns about words over the product, a product that is cut or tiny, text that
cannot be read in time, missing letters and weak contrast. Then use your own eyes:

```bash
R ./vase-video strip
R ./vase-video strip --range 1.0 2.2
```

The first shows the film at equal steps, the second looks closely at one passage. Ask yourself:

1. Is the first frame interesting on its own, and does the second row differ from the first?
2. Does each close-up show a real detail, and not a blank wall or an edge? If not, set `at`, or drop the shot.
3. Is the front of the product facing the viewer in `reveal` and `hero`? Turn it with `pose.yaw`.
4. Can every line be read twice, calmly, before it leaves?
5. In `work`: does the part move the right way, and is the open state held long enough to understand?
6. Is the last frame good enough to be the poster?

Fix what you find before showing it. A weak draft costs them more time than one more render costs you.
