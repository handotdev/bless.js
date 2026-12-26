#pragma once
// Use the dark River palette from examples/docs/app/river.css and docs/vessel-logo.svg.
constexpr U blush = 0xff7789, porcelain = 0xfff7f5;
constexpr U night = 0x0f0c0e, muted = 0xc7b9bf, mid = 0x1a1014;
constexpr U wine = 0xab0730, aubergine = 0x32111e;
F glide(F a, F b, F t) {
  F p = u(a, b, t);
  return p * p * p * (10 - 15 * p + 6 * p * p);
}
F ride(F a, F b, F t) {
  F p = u(a, b, t);
  return 1 - pow(1 - p, 4) * (1 + 4 * p);
}
F span(Draw &d, string str, F x, F base, F size, U color, F a = 1, int face = 1, F tr = -.049) {
  if (str.size() == 0)
    return 0;
  auto w = d.typepath(str, x, base, size, face, tr, 0, 10000, true);
  d.fill(color, a);
  return w;
}
void blackPaper(Draw &d) {
  d.base(night);
  // The same dark brand surface continues into the timing chart.
  d.haze(d.x, d.y - 85, W * .63, H * .72, mid, .24);
}
// By the time the catalog lanes open this is the first ripple of the drop.
F ruleHeight(F t) {
  F first = stageWater();
  return mix(first, firstRule(), glide(5.62, 6.39, t));
}
