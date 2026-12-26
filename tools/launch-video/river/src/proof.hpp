#pragma once
// Blue Hour, the native form record from the Runout Records example.
// Keep the sleeve, vinyl and paper in one continuous coordinate system.
void sheet(Draw &d) { d.linear(0, H, W, 0, {{0, night}, {.52, 0x120d10}, {1, night}}); }
void castShadow(Draw &d, F radius, F alpha, F dx = 0, F dy = 0) {
  auto color = CGColorCreateGenericRGB(.03, .012, .023, alpha);
  CGContextSetShadowWithColor(d.c, CGSizeMake(dx, dy), radius, color);
  CGColorRelease(color);
}
void sleeveShadow(Draw &d, F side, F elevation) {
  d.save();
  castShadow(d, side * (.049 + .022 * elevation), .24, side * .013, side * .040);
  d.rect(-side * .49, -side * .49, side * .98, side * .98, 0x321722);
  d.restore();
  d.save();
  castShadow(d, side * .009, .22, side * .004, side * .008);
  d.rect(-side * .496, -side * .496, side * .992, side * .992, 0x2f131c);
  d.restore();
}
void groove(Draw &d, F x, F y, F r, F turn, F open, bool second) {
  if (r < 5)
    return;
  d.save();
  d.move(x, y);
  d.save();
  castShadow(d, 21, .24, 3, 13);
  d.dot(0, 0, r, 0x111015);
  d.restore();
  d.save();
  d.circle(0, 0, r);
  d.mask();
  d.linear(-r, -r, r, r, {{0, 0x181319}, {.38, 0x231e23}, {.59, 0x110f14}, {1, 0x242129}});
  // The reflections move across the grooves as the record is lifted.
  d.save();
  d.turn(.13 * sin(turn * .91) + .34 + .14 * (1 - open));
  for (int j = 0; j < 2; j++) {
    d.turn(PI);
    d.save();
    d.begin(0, 0);
    d.to(-r * .78, -r * 1.12);
    d.to(r * .89, -r * 1.1);
    d.close();
    d.mask();
    d.linear(-r * .53, -r, r * .67, -r,
             {{0, 0xac8d93, 0},
              {.25, 0xe8d3c3, .12},
              {.53, 0xfff3e8, .29},
              {.74, 0xaaa6c7, .10},
              {1, 0x928391, 0}});
    d.restore();
  }
  d.restore();
  for (int j = 0; j < 117; j++) {
    F k = (.356 + j * .00522);
    d.circle(0, 0, k * r);
    d.stroke(j % 29 < 2 ? 0x030205
             : j % 2    ? 0xc3aebb
                        : 0x09060c,
             .63 + r * .00036, j % 2 ? .17 + .12 * rnd(j) : .68);
  }
  d.haze(.69 * r, -.55 * r, r * .59, r * .78, 0xffdbb1, .087);
  d.circle(0, 0, r * .99);
  d.stroke(0xcbb6b9, 1.9, .89);
  d.restore();
  // A printed A-side label with the demo's actual last track.
  d.save();
  d.turn(turn);
  d.scale(r / 300.);
  U deep = second ? 0x0e483b : 0x472148;
  d.dot(0, 0, 103, 0x161017);
  d.dot(0, 0, 99, second ? 0xc4de98 : 0xffca9b);
  for (int j = 0; j < 4; j++) {
    d.circle(0, 0, 91 - j * 2);
    d.stroke(deep, .84, .44);
  }
  d.txt(second ? "After Rain" : "Blue Hour", 0, -49, 20, deep, 1, 0, -.054);
  d.mono(second ? "SIDE B" : "SIDE A", 0, -24, 9, deep);
  d.mono(second ? "B" : "A", 66, 1, 25, deep);
  d.mono("33", -64, 2, 18, deep);
  d.mono(second ? "02" : "EMI SATO TRIO", 0, 40, 10, deep);
  d.mono(second ? "" : "1977", 0, 57, 10, deep);
  d.dot(0, 0, 10, deep);
  d.dot(0, 0, 5, 0xfaefe3);
  d.restore();
  d.restore();
}
void printAlbum(Draw &d, CGImageRef im, F x, F y, F w, F roll, F alpha = 1) {
  if (alpha < .001)
    return;
  d.save();
  d.move(x, y);
  d.turn(roll);
  d.scale(w / 600);
  sleeveShadow(d, 600, .49);
  d.rect(-300, -296, 600, 600, 0x2b161c);
  d.photo(im, -300, -300, 600, 600, alpha);
  d.save();
  d.clip(-300, -300, 600, 600);
  d.linear(-300, 0, 300, 0,
           {{0, 0xfff9ea, .06},
            {.004, 0x302436, .45},
            {.012, 0x230d19, .2},
            {.02, 0xfff9ea, .17},
            {.078, 0xfff9ea, .05},
            {.9, 0xfff9ea, 0},
            {1, 0x3b243b, .09}});
  d.line(-298, -299, 298, -299, cream, 2, .37);
  d.rect(-300, -298, 2, 597, porcelain, .24);
  d.rect(298, -298, 2, 597, porcelain, .16);
  d.line(-292, -299, -292, 299, 0x2f071b, 1, .35);
  d.restore();
  d.restore();
}
void clicker(Draw &d, F cx, F cy, F at, F k) {
  F t = d.t, r = ride(at - .78, at - .045, t), gone = glide(at + .18, at + .69, t);
  F opacity = s(at - .81, at - .4, t) * (1 - gone) * k;
  if (opacity < .001)
    return;
  F x = cx + 262 * (1 - r) + 113 * gone, y = cy + 177 * (1 - r) + gone * 135;
  d.save();
  d.move(x, y - 26 * sin(PI * r));
  d.scale(1 - .102 * g((t - at) / .067));
  d.alpha(opacity);
  d.turn(-.235 + .107 * (1 - r));
  for (int j : {0, 1}) {
    d.begin(0, 0);
    d.to(1, 54);
    d.to(15, 40);
    d.to(24, 60);
    d.to(34, 56);
    d.to(25, 36);
    d.to(45, 36);
    d.close();
    if (!j) {
      d.save();
      castShadow(d, 5, .16, 1, 3);
      d.stroke(night, 7);
      d.restore();
    } else
      d.fill(porcelain);
  }
  d.restore();
}
