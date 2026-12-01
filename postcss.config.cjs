// Keep component dimensions and typography on the same root-relative scale.
// Breakpoints, borders and small alignment offsets stay in CSS pixels.
module.exports = {
  plugins: {
    "postcss-pxtorem": {
      rootValue: 16,
      minPixelValue: 12,
      propList: [
        "font-size", "line-height", "padding*", "margin*", "*gap",
        "*width", "*height", "*inline-size", "*block-size",
        "grid-template-columns", "flex-basis", "inset*", "top", "bottom",
        "left", "right", "--registration-inset", "--rdp-*",
      ],
    },
  },
};
