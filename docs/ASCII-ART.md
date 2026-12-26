# ASCII art

A 72×26 character scene per project, shown on cards and in article headers. `cards` in `site/config.ts` decides when: `photo` (only without a cover), `cycle` (in turn with the cover) or `ascii`.

| Source                | Where                  | Made by                                                    |
| --------------------- | ---------------------- | ---------------------------------------------------------- |
| Reviewed scene (best) | `site/art/<slug>.json` | A function in `site/art/scenes.ts`, drawn by `npm run art` |
| Generated scene       | `$DATA_DIR/ascii-art/` | An OpenAI model at release time, if you add a key          |
| Title plate           | computed               | `fallbackArt()`; needs nothing                             |

Rules, checked by `npm test`: 26 rows of 72 printable ASCII characters, 1–48 frames, 2–15 fps, and an accent layer of the same shape.

## Draw a scene

1. Read the article and its photos. Pick one recognisable view and one moving idea.
2. Add a function that draws frame `i` of `n` on a `Canvas` (`scripts/art/raster.ts`). One world unit is a column; a row is two units, so circles stay round. Drive motion from `i / n` so the loop has no seam.
3. `npm run art -- --preview <slug>` writes the JSON and prints two frames.
4. Check it on a card at 1440 and 390 px.

- [ ] Recognisable without the title; readable at 330 px wide.
- [ ] Every frame differs, outlines stay still, the loop does not jump.
- [ ] Accent only on the live part, about 5–40 cells.
- [ ] Labels come from the article. No invented parts or values.
- [ ] Rows 0–3, columns 0–10 stay empty for the card number.

## Generate at release

Put an API key in `.local/openai-api-key` (0600), or set `PB_OPENAI_KEY_FILE`. `scripts/release.sh` then draws up to `PB_ART_MAX_NEW` (3) missing scenes with `PB_ART_MODEL`. It sends the article text to OpenAI. The answer is untrusted: it is clipped, validated, repaired once and otherwise dropped, and the release continues.

```sh
bash scripts/generate-art.sh --slug <slug> --out .local/try.json   # compare without saving
```

The brief is in `scripts/art/brief.ts`. `references` in `site/art/scenes.ts` lists the scenes it shows as style examples.
