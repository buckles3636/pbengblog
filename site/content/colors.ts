/** Colours of the demo's drawings. They lie on the page itself, so each must show on light and dark paper. */
export const colors = {
  ink: "#26272b",
  body: "#f1f1f3", // housings
  metal: "#c3c5cc", // plates and rails
  deep: "#75777f", // the darkest solid part
  hue: "#3f6fd8", // the part that does the work
  tint: "#b9cdf7", // glass, light and heat
  mid: "#7b7d86", // words and axes: large and bold, so 3:1 on both papers is enough
};
export type Colors = typeof colors;
