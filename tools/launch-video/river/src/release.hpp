#pragma once
// One physical build. The record is the asset. Two print inserts carry
// the app and the runtime. The seal on their jacket becomes the favicon.
namespace release {
struct Stage {
  const F fanX = W * .5;
  const F fanY = Q ? 580. : T ? 1018. : 620.;
  const F spread = T ? 293. : 485.;
  const F side = Q ? 374. : T ? 392. : 518.;
  const F x = T ? 540. : 499.;
  const F y = Q ? 698. : T ? 1127. : 540.;
  const F size = Q ? 500. : T ? 594. : 603.;
  const F scale = T ? 1.191 : 1.112;
  F iconX() const { return x - 146 * scale; }
  F iconY() const { return y - 165.5 * scale; }
  F iconSize() const { return scale * 36.; }
};

void gather(Draw &d, F t, const Stage &stage) {
  const RecordShop::Dial vinyl;
  const F lift = glide(26.28, 27.20, t);
  const F catchup = glide(26.239, 27.145, t);
  const F hide = glide(26.239, 26.88, t);
  const F compress = glide(27.743, 28.917, t);
  const F cx = mix(stage.fanX, stage.x, compress);
  const F cy = mix(stage.fanY, stage.y, compress);
  const F size = mix(stage.side, stage.size * .904, compress);
  // The jacket enters under the stylus. The right lip follows the record
  // until its outside edge is clear. Nothing cuts across the moving label.
  const F arc = sin(lift * PI);
  const F sx = mix(vinyl.x, cx - stage.spread * (1 - compress), lift);
  const F sy = mix(vinyl.y, cy + 18 * (1 - compress), lift) - 29 * arc;
  const F side = mix(Q ? 448 : T ? 553 : 686, size, lift);
  const F roll = mix(-.196, -.109, lift) + .092 * compress;
  const F slide = side * .21 * (1 - glide(27.0, 27.81, t));
  if (t < 27.89) {
    const F age = max(0.,t - 26.40);
    const F angle = RecordShop::platterAngle(min(t,26.40) + 5.) +
                    (tau / 1.8) * (1 - exp(-4.8 * age)) / 4.8;
    const F old = d.t;
    d.t = t + 5.;
    RecordShop::dial(d, sx + slide * catchup, sy, mix(vinyl.radius, side * .465, lift),
                     angle, 1., 1. - hide);
    d.t = old;
  }
  printAlbum(d, sleeve, sx - (1 - catchup) * (T ? 901 : 1198),
             sy + (1 - catchup) * (T ? 137 : 273), side, roll - .169 * (1 - catchup));
  for (int n = 0; n < 2; n++) {
    const F stop = 27.137 + n * .205;
    const F travel = glide(stop - .695, stop, t);
    if (travel <= 0) continue;
    const F edge = 1. - travel;
    const F p = glide(27.84 - .075 * n, 28.91 - .025 * n, t);
    const F px = cx + stage.spread * n * (1 - p) + edge * (T ? 824 : 1220);
    const F py = cy + (n ? 24. : -21.) * (1 - p) + edge * (T ? 1059 : 342) -
                 (n ? 30. : 44.) * sin(travel * PI);
    const F a = mix(n ? .118 : .012, -.026, p) + edge * .31;
    insertPage(d, px, py, size, a, n);
  }
}

struct Seal {
  F x, y, size, a;
  Seal(F t, const Stage &stage) {
    const F wrap = glide(27.975, 29.048, t);
    const F raised = 1. - wrap;
    const F press = g((t - 30.492) / .068);
    const F land = g((t - 29.047) / .081);
    x = stage.x + raised * (T ? 200. : 791.);
    y = stage.y + raised * (T ? 1357. : 1191.) + 3.9 * land + 5.2 * press;
    size = stage.size * (1 - .014 * land - .037 * press);
    a = -.037 + .186 * raised + .012 * press - .008 * land;
  }
};

void prompt(Draw &d, F t) {
  const F open = ride(26.56, 27.089, t);
  const F fold = glide(28.324, 28.769, t);
  const F shift = glide(30.401, 30.971, t);
  const F leave = glide(32.457, 32.954, t);
  const F a = s(26.571, 26.92, t) * (1. - leave);
  if (a < .001) return;
  const F yd = Q ? 187. : T ? 557. : 171.;
  const F xEnd = T ? 540. : 990.;
  const F yEnd = Q ? 125. : T ? 384. : 371.;
  const F y = mix(yd, yEnd + (Q ? 146 : T ? 167 : 167), fold) +
              67 * (1 - open) + shift * (Q ? 81 : T ? 104 : 112);
  const F f = mix(T ? 47. : 63., T ? 63. : 65., fold);
  const F key = g((t - 27.288) / .06) + g((t - 30.49) / .063);
  const string main = "npm run build --";
  const string flag = " --standalone";
  const string command = "./runout-records";
  const F bWidth = letters(main + flag, 2, -.018).adv * f / 1000.;
  const F eWidth = letters(command, 2, -.018).adv * f / 1000.;
  const F lead = f * .74;
  const F x = mix(d.x - (bWidth + lead) * .5, T ? xEnd - (eWidth + lead) * .5 : xEnd, fold);
  d.save();
  d.move(0, -117 * leave);
  d.alpha(a);
  CGContextBeginTransparencyLayer(d.c, nullptr);
  const F rise = ride(28.609, 29.181, t);
  const F enter = s(28.692, 29.026, t);
  if (enter > .001) {
    const F top = yEnd + (1. - rise) * 107 - shift * (Q ? 17. : 8.);
    d.txt("One executable.", xEnd, top, Q ? 104 : T ? 111 : 107, porcelain, enter,
          0, -.061, T ? .5 : 0, T ? 912 : 838);
    const F run = s(30.673, 31.015, t);
    d.txt("Runs without Node.js.", xEnd, top + (Q ? 102 : T ? 121 : 123) +
          14 * (1 - run), T ? 72 : 74, blush, run, 1, -.051, T ? .5 : 0, T ? 917 : 851);
  }
  d.move(x, y);
  const F remove = glide(28.03,28.35,t);
  const F place = ride(28.829,29.157,t);
  const F radius = f * .234;
  d.begin(0, -radius);
  d.to(radius, 0);
  d.to(0, radius);
  d.stroke(tint(blush, porcelain, key), f * .091, 1. - remove + place);
  const F roll = remove;
  d.clip(lead * .6, -.645 * f, W, 1.318 * f);
  F base = f * .357 + 5. * key;
  if (roll < 1) {
    F offset = lead;
    F line = base - f * 1.4 * roll;
    offset += span(d, main, offset, line, f, porcelain, 1. - roll, 2, -.018);
    constexpr F hits[] = {26.677,26.706,26.759,26.805,26.846,26.866,26.936,
                          26.969,27.006,27.036,27.067,27.123,27.162};
    int count = 0;
    for (auto hit : hits) count += (t >= hit);
    offset += span(d, flag.substr(0, count), offset, line, f, blush, 1. - roll, 2, -.018);
    d.box(offset + 5, line - f * .824, 4, .943 * f, 2, blush, 1 - s(27.253, 27.333, t));
  }
  if (place > 0) {
    const F base2 = base + f * .86 * (1 - place);
    const F taps[] = {29.137,29.205,29.28,29.312,29.368,29.436,29.507,
                      29.547,29.626,29.692,29.748,29.804,29.867,29.906};
    int count = 2;
    for (auto hit : taps) count += (t >= hit);
    const F width = span(d, command.substr(0, count), lead, base2, f, porcelain, place, 2, -.018);
    d.box(lead + width + 5, base2 - f * .824, 4.8, .943 * f, 2, blush,
          place * (1 - s(30.485, 30.54, t)));
  }
  CGContextEndTransparencyLayer(d.c);
  d.restore();
}


// The content image is from the packaged binary, captured at 2x with
// JavaScript disabled. The surrounding browser chrome is drawn in place.
void browser(Draw &d, F t, const Stage &stage, const Seal &cover) {
  const F width = stage.scale * 718, height = stage.scale * 404;
  const F enter = glide(30.471, 31.084, t);
  const F page = glide(30.557, 31.136, t);
  const F leave = glide(32.536, 33.326, t);
  const F y = stage.y + (T ? H : 1058.) * leave;
  // Pull the page out from behind its printed jacket. The browser
  // expands to its final width while the app is still under the paper.
  if (t > 30.48 && leave < 1) {
    const F slide = 1. - glide(30.49, 30.999, t);
    const F w = mix(stage.size * .887, width, glide(30.568, 30.954,t));
    const F h = mix(min(stage.size * .88, height), height, page);
    d.save();
    d.move(stage.x, y + slide * min(25., stage.size * .033));
    d.turn(-.037 * slide);
    const F r = mix(6., 27., page);
    d.save();
    castShadow(d, 41 * page, .4 * page, 0, 27 * page);
    d.box(-w * .5, -h * .5, w, h, r, 0x291217);
    d.restore();
    d.roundPath(-w * .5, -h * .5, w, h, r);
    d.mask();
    d.rect(-w * .5, -h * .5, w, h, 0xfff5ed);
    d.scale(stage.scale);
    d.photo(shippedPage, -359, -129, 718, 331);
    d.rect(-359, -202, 718, 73, 0xe6d7d2);
    for (int i = 0; i < 3; i++)
      d.dot(-w * .5 / stage.scale + 41 + i * 27, -166, 8.3, 0x745962, .76 - i * .17);
    d.line(-359, -129, 359, -129, 0x56303c, 1.1, .24);
    d.mono("localhost:3000", -111, -166, 29, 0x513a40, s(31.003, 31.204, t), 0);
    d.restore();
  }
  if (t < 31.314) {
    const F out = glide(30.537, 31.304, t);
    const F travel = (H - stage.y) + stage.size * .86;
    edition(d, cover.x + 52. * out, cover.y + travel * out,
            cover.size * (1 - .067 * out), cover.a + .132 * out);
  }
  if (t >= 32.50) return;
  const F offset = -17. * cover.size / 600.;
  const F x = cover.x - sin(cover.a) * offset;
  const F yr = cover.y + cos(cover.a) * offset;
  d.save();
  d.move(mix(x, stage.iconX(), enter) + 62. * sin(enter * PI),
         mix(yr, stage.iconY(), enter) - 62. * sin(enter * PI));
  d.turn(cover.a * (1. - enter));
  const F label = 1 - s(30.692, 31.116, t);
  if (label > .001) {
    d.save();
    castShadow(d, 24 * enter, .22 * label, 0, 9 * enter);
    d.dot(0, 0, (1 - .39 * enter) * 71 * cover.size / 600., 0xffeed8, label);
    d.restore();
  }
  d.mark(0, 0, mix(84 * cover.size / 600., stage.iconSize(), enter), wine);
  d.restore();
}
} // namespace release

void packRecord(Draw &d, F sec) {
  release::Stage stage;
  const release::Seal front(sec, stage);
  if (sec < 29.048)
    release::gather(d, sec, stage);
  if (sec > 27.975) release::browser(d, sec, stage, front);
  release::prompt(d, sec);
}
