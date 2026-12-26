# Demo images

Nothing here documents a real build. All pictures are drawn in code and stored in `site/public/media`.

| Files                                                                                                                 | Drawn in                   |
| --------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| Project pictures: `torque-sensor`, `thermal-chamber`, `camera-slider`, `reflow-hot-plate`, `lamp-arm`, `encoder-disc` | [`covers.ts`](covers.ts)   |
| Charts, the load path and the clip `5c1de000-0001.mp4`                                                                | [`figures.ts`](figures.ts) |
| Their colours, made from `--brand` in `site/theme.css`                                                                | [`colors.ts`](colors.ts)   |

```sh
npx tsx site/content/figures.ts          # pictures
npm install --no-save h264-mp4-encoder   # then also the clip
```

The pictures have no background, so the page shows through in both themes. Draw every outer part in a colour that shows on light and dark.
