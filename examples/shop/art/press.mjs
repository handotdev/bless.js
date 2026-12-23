// Four-color instincts, no remote artwork. Run “node art/press.mjs” to
// regenerate the public SVGs without installing a design tool.
import { writeFileSync } from "node:fs"

let state = 71408
function random() {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0
  return state / 4294967296
}
const number = (lo, hi) => Math.round(lo + random() * (hi - lo))
const times = (n, render) => Array.from({ length: n }, (_, index) => render(index)).join("")
const choice = values => values[number(0, values.length - 1)]
const fix = n => Number(n.toFixed(1))
const sans = "Helvetica Neue,Arial,sans-serif"
const serif = "Georgia,Times New Roman,serif"
const mono = "Courier New,monospace"
const heavy = "Arial Black,Arial,sans-serif"
const xMid = 'text-anchor="middle"'
const xEnd = 'text-anchor="end"'
const wide = w => `textLength="${w}" lengthAdjust="spacingAndGlyphs"`
const text = (x, y, size, color, string, style = "", font = sans) =>
  `<text x="${x}" y="${y}" font-family="${font}" font-size="${size}" fill="${color}" ${style}>${string}</text>\n`
const box = (x, y, w, h, color, props = "") =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}" ${props}/>`
const disc = (x, y, radius, color, props = "") =>
  `<circle cx="${x}" cy="${y}" r="${radius}" fill="${color}" ${props}/>`
const path = (d, color, props = "") => `<path d="${d}" fill="${color}" ${props}/>`
const line = (d, color, width, props = "") => path(d, "none", `stroke="${color}" stroke-width="${width}" ${props}`)
function wash(id, stops, axis = 'x2="0" y2="1"') {
  return `<linearGradient id="${id}" ${axis}>` +
    stops.map(([stop, color]) => `<stop offset="${stop}%" stop-color="${color}"/>`).join("") + "</linearGradient>\n"
}
function glow(id, color) {
  return `<radialGradient id="${id}"><stop stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`
}

function press(slug, stock, shapes, grain = .26) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 720" width="960" height="960">
<defs>
  <filter id="tooth" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency=".67" numOctaves="2" stitchTiles="stitch" seed="${slug.length}"/>
    <feColorMatrix type="saturate" values="0"/>
  </filter>
  <pattern id="grain" width="131" height="131" patternUnits="userSpaceOnUse">
    <rect width="131" height="131" filter="url(#tooth)"/>
  </pattern>
</defs>
${box(0, 0, 720, 720, stock)}
${shapes}
${box(0, 0, 720, 720, "url(#grain)", `style="mix-blend-mode:overlay" opacity="${grain}"`)}
</svg>
`
  writeFileSync(new URL(`../public/sleeves/${slug}.svg`, import.meta.url), svg.replaceAll(" />", "/>"))
}

// Blue Hour — city lights, a line of hills, a ferry balancing on its wake.
function harbor() {
  const warm = "#ffe2a1", paper = "#f1e9d3"
  const sky = wash("sky", [[0, "#0b1a59"], [26, "#2043a1"], [70, "#368ccc"], [91, "#fdad83"], [100, "#f17660"]])
  const water = wash("water", [[0, "#578fbd"], [37, "#2b65a6"], [76, "#123a7e"], [100, "#071d46"]])
  const light = glow("light", "#ffc477")
  const roof = times(45, i => {
    const x = i * 16
    const h = number(4, 32) + Math.floor(Math.abs(x - 380) / 6)
    const w = number(10, 34)
    return box(x, 383 - h, w, h, choice(["#132854", "#203c6a", "#27396c"])) +
      (i % 7 ? "" : box(x + 4, 361 - h, 2, 23, "#253359")) +
      times(3, () => box(x + number(2, w - 3), number(385 - h, 380), number(2, 5), 2, choice(["#f79d51", "#abc9e2", warm])))
  })
  const ripples = times(168, () => {
    const y = number(385, 705), x = number(0, 720)
    return `M${x} ${y}l${number(7, 13 + (y - 370) / 5)} -1l-8 ${number(1, 4)}z`
  })
  const flicker = times(64, () => {
    const y = number(385, 627), spread = (y - 370) * .49
    const x = number(432 - spread, 442 + spread)
    return `M${x} ${y}l${number(4, 46)} 0l-6 ${number(1, 3)}z`
  })
  return sky + water + light +
    box(0, 0, 720, 380, "url(#sky)") + disc(451, 225, 88, "url(#light)", 'opacity=".44"') +
    disc(451, 225, 54, "#ffdea1") +
    path("M0 258l73 8 44 16 19-4 23 9 85 14 39-7 30 1 24-7 19 8 59-1 23 16 136-20 24-8 26-1 16-9 81-22 16 139H0Z", "#584d82") +
    path("M0 289l97-5 92 22 43-2 63 27 72-5 77-14 53 8 73-17 24 2 36-17 147-26v122H0Z", "#2c437b") +
    box(0, 383, 720, 337, "url(#water)") + roof +
    path(ripples, "#001b53", 'opacity=".49"') + path(flicker, "#ffdc90", 'opacity=".83"') +
    path("M0 249H65V233H87V274H145V327H223V348H255V377H294V398H0ZM720 246H667V286H631V355H594V368H561V390H720Z", "#091f47") +
    box(98, 290, 40, 10, warm) + times(4, i => box(106 + 9 * i, 289, 2, 13, "#091f47")) +
    box(0, 352, 258, 12, "#172d56") + times(16, i => box(i * 15, 354, 9, 6, i % 3 ? warm : "#a0a9be")) +
    path("M0 398h296l-80 9 34 3-22 5H0v26h142l71 5-125 8H0z", "#102c56") +
    `<g transform="translate(242 437)">
      ${line("M-108 40H207M-68 46H159M-38 51H111", "#829dad", 2)}
      ${path("M-25 12h220l-19 23H-13Z", "#0b264b")}
      ${path("M-18 11H176L145-5H85V-18H41V-5H-13Z", paper)}
      ${box(51, -31, 15, 13, "#1c2847") + box(51, -31, 15, 4, "#e7634a")}
      ${times(12, i => box(i * 12 - 6, 1, 8, 6, "#123464"))}
      ${line("M98 -5V-38M74 -5L98 -35L141 -5", "#0c2748", 2)}
      ${disc(98, -38, 3, "#ffea9f")}
    </g>` +
    line("M611 638V227Q611 186 553 188V199", "#081934", 7) +
    disc(554, 209, 68, "url(#light)", 'opacity=".41"') +
    disc(554, 209, 14, warm) + path("M526 206Q548 178 580 206H526Z", "#081934") +
    path("M0 650L720 552V720H0Z", "#071937") +
    line("M-10 558L730 487M-10 596L730 511", "#071937", 8) +
    times(8, i => box(i * 105 + 16, 554 - i * 10, 7, 100, "#071937")) +
    text(43, 117, 100, paper, "Blue Hour", `font-style="italic" letter-spacing="-5" ${wide(422)}`, serif) +
    text(51, 161, 22, paper, "EMI SATO TRIO", 'letter-spacing="7"') +
    text(681, 679, 16, paper, "HARBOR LIGHT   /   HL 017", `${xEnd} letter-spacing="2"`, mono)
}
press("blue-hour", "#0c245b", harbor(), .47)

// Melt Index — a cut stencil with a lopsided hub.
function melt() {
  const paper = "#fff2ce", ink = "#1b1714"
  return text(35, 114, 118, ink, "MELT INDEX", `font-weight="900" letter-spacing="-8" ${wide(646)}`, heavy) +
    box(40, 134, 640, 4, ink) + text(39, 177, 36, ink, "RELAY  FM", 'font-weight="800"') +
    text(680, 171, 18, ink, "STEREO    /    45 RPM    /    LINK 09", xEnd, mono) +
    `<g transform="translate(349 508) scale(1.19 1) rotate(-19)">
      ${disc(0, 0, 286, ink)}
      ${times(32, i => path("M9 5C45-22 39-140 223-179A286 286 0 0 1 240-155C66-117 47-22 9 5Z",
        paper, `transform="rotate(${i * 11.25})"`))}
      ${disc(0, 0, 56, "#f4421b")}${disc(0, 0, 22, ink)}
    </g>`
}
press("melt-index", "#fa4d25", melt(), .42)

// After Rain — a cut-paper profile.
function rain() {
  const ink = "#1e271e", butter = "#fee39f", light = "#f88644"
  const curls = times(34, i => {
    const angle = (i * 2 * Math.PI) / 34
    return disc(Math.round(252 + 181 * Math.cos(angle)), Math.round(349 + 181 * Math.sin(angle)), number(13, 37), ink)
  })
  const leaves = times(10, i => {
    const x = number(-20, 720), y = number(595, 735)
    return path("M0 0Q-95 -80 -19 -180Q71 -96 0 0", choice(["#294034", "#748042", "#425e36"]),
      `transform="translate(${x} ${y}) rotate(${i % 2 ? number(-65, -8) : number(19, 66)})"`)
  })
  return wash("sun", [[0, "#fbd66c"], [100, "#f67e36"]]) +
    disc(495, 343, 202, "url(#sun)") + leaves +
    disc(252, 349, 188, ink) + curls +
    path("M106 720Q121 645 242 589Q298 549 277 433L264 332Q328 192 424 217Q514 242 509 343Q506 358 527 391L544 410Q546 421 516 427L519 444Q522 451 498 454L514 463Q518 470 507 479L505 500Q497 523 471 518L407 505Q401 569 464 598Q573 630 599 720Z", ink) +
    path("M412 332Q455 313 492 338Q450 325 412 332M437 357Q476 373 493 347Q486 379 437 357", "#bf7135") +
    line("M479 355q20 2 26-12M481 359q15 4 26-6", ink, 4) +
    path("M463 452Q490 438 519 445Q509 458 463 452Z M466 455L516 463Q491 477 466 455", "#d24829") +
    disc(340, 452, 8, butter) + disc(340, 499, 45, "none", `stroke="${butter}" stroke-width="8"`) +
    path("M111 720L109 682Q134 634 243 584Q303 704 467 598L588 661L632 720Z", light) +
    line("M246 589Q292 724 476 606M229 599Q280 758 498 622", "#fbd46e", 10) +
    text(42, 46, 27, butter, "BILLIE WEST", 'font-weight="500" letter-spacing="8"') +
    text(685, 148, 116, butter, "After Rain", `${xEnd} font-style="italic" letter-spacing="-5" ${wide(470)}`, serif)
}
press("after-rain", "#708048", rain(), .44)

// Soft Focus — layers of ridges cut from slowly changing washes.
function mist() {
  const sky = wash("sky", [[0, "#d7ebed"], [44, "#fae2dd"], [73, "#ffaba7"], [100, "#cbb1cf"]])
  const hills = [
    ["#f6c1bd", "#d4bccd", 0], ["#d0b7c7", "#b0b8cc", 1], ["#989dc0", "#899bc1", 2],
    ["#797ca6", "#7794af", 3], ["#545e8a", "#779db0", 4], ["#304464", "#344a75", 5]
  ].map(([top, bottom, i]) => {
    const y = 378 + i * 67
    const coords = times(121, n => {
      const x = n * 6
      const f = i % 2 ? 1 : -1
      const height = 38 * Math.cos(x / 149 + 3 * i) + 24 * Math.sin(x / 110 + 2 * i) +
        14 * Math.cos(x / 44 + 4 * i) + 5 * Math.sin(x / 14 + f * i)
      return `L${x} ${Math.round(y + height + random() * (i * 1.3 + 2))}`
    })
    return wash(`mountain${i}`, [[0, top], [67, bottom]]) +
      path(`M0 764${coords}L720 764Z`, `url(#mountain${i})`)
  }).join("")
  return sky + box(0, 0, 720, 720, "url(#sky)") + glow("light", "#fff9d5") +
    disc(351, 326, 182, "url(#light)") + disc(351, 326, 80, "#fff9e6") + hills +
    text(365, 106, 52, "#2d3e5a", "SOFT FOCUS", `${xMid} letter-spacing="11"`, serif) +
    text(363, 146, 21, "#2d3e5a", "OREN VALE", `${xMid} letter-spacing="6"`)
}
press("soft-focus", "#fac8c4", mist(), .54)


// Here Again — folk woodcut, built around a pair of wrens.
function calico() {
  const lace = "#ffe9aa", bright = "#ff9460", leaf = "#d796cd", ink = "#642849"
  function daisy(x, y, radius, fill, mid) {
    return `<g transform="translate(${x} ${y}) scale(${radius})">
      ${times(8, i => path("M0 0Q-33-45 0-49Q31-45 0 0", fill, `transform="rotate(${45*i})"`))}
      ${disc(0, 0, 13, mid)}</g>`
  }
  const bird = path("M278 308q-42-34-88 16l-94 55 45 8-62 71c43-2 126-9 164-49q18-26 12-58q-7-30 23-43", lace) +
    path("M272 308l40 19-50-1z", bright) + disc(251, 319, 5, ink) +
    path("M128 394Q188 326 228 345Q215 391 128 394", bright) +
    line("M189 424l-1 24m23-37 13 37", lace, 6)
  const half = line("M361 655Q159 697 90 486Q226 424 358 493M155 593Q211 495 320 550", leaf, 8) +
    path("M254 472Q233 489 211 525Q296 512 285 470M144 561Q57 571 77 503Q134 521 144 561M230 638Q228 566 309 575Q293 636 230 638", leaf) +
    path("M188 589Q161 518 210 519Q239 538 188 589M111 607Q169 529 184 632Q133 643 111 607", bright) +
    daisy(309, 454, .89, bright, lace) + daisy(93, 486, .64, lace, ink) + daisy(156, 273, .53, leaf, bright) +
    daisy(66, 176, .58, bright, ink) + daisy(69, 638, .48, leaf, lace) + bird
  return box(30, 30, 660, 660, "none", `rx="169" stroke="${leaf}" stroke-width="5"`) +
    half + `<g transform="translate(720 0) scale(-1 1)">${half}</g>` +
    daisy(360, 305, .67, leaf, bright) + daisy(360, 560, .95, bright, ink) +
    text(360, 112, 35, lace, "CALICO GREEN", `${xMid} letter-spacing="8"`, serif) +
    text(360, 217, 87, lace, "Here Again", `${xMid} font-style="italic" letter-spacing="-3"`, serif)
}
press("here-again", "#642849", calico(), .49)

// Kite Season — a tight stack of cut paper and arcing string.
function kite() {
  const ink = "#191f1c", yellow = "#f3b922", ocean = "#0a786b", stock = "#efe3c0"
  const bars = times(13, i => line(`M${i*56-88} 740Q${i*20+68} 476 ${i*25+470} 90`, ink, 1.7))
  return bars +
    path("M36 220L432 24L326 324L16 516Z", ocean) +
    path("M36 220L432 24L240 228Z", ink) +
    path("M286 445L624 25L724 306L461 673Z", yellow) +
    path("M286 445L624 25L572 336Z", ink) +
    path("M332 742L686 384L757 489L566 782Z", ocean) +
    path("M0 513L386 462L316 738H0Z", ink) +
    disc(150, 188, 78, yellow) +
    line("M179 276Q455 530 612 158", stock, 5) +
    text(40, 578, 97, stock, "KITE", 'font-weight="900" letter-spacing="-6"', heavy) +
    text(43, 652, 58, stock, "SEASON", 'font-weight="900" letter-spacing="-2"', heavy) +
    `<g transform="translate(662 690) rotate(-90)">${box(-1, -33, 392, 44, stock)}
      ${text(12, 0, 31, ink, "LIDO ENSEMBLE", 'letter-spacing="6" font-weight="700"')}</g>`
}
press("kite-season", "#efe3c0", kite(), .49)

// Basin Street — vector monitor study, two lobes pass through a radio grid.
function basin() {
  const green = "#a6ffa4", blue = "#5a89ee", ink = "#11151b", white = "#eff5d9"
  const mesh = times(49, j => {
    const pts = times(43, i => {
      const x = i * 17, d = i - 16, e = j - 22
      const wave = 231 * Math.exp(-((d - 8) ** 2 + e ** 2) / 110) *
        (1 + .5 * Math.cos(i / 2.9 + j / 9)) + 131 * Math.exp(-((d + 6) ** 2 + (e - 5) ** 2) / 50)
      return `L${x} ${Math.floor(225 + j * 7.7 - wave)}`
    })
    return path(`M-80 730${pts}L780 730Z`, ink,
      `stroke="${j % 12 === 0 ? white : j > 24 ? green : blue}" stroke-width="2"`)
  })
  return mesh +
    text(42, 76, 40, white, "NIGHT OBJECTS", 'letter-spacing="5" font-weight="600"', mono) +
    text(680, 73, 23, green, "MU—002", xEnd, mono) +
    text(37, 684, 94, green, "BASIN STREET", `font-style="italic" font-weight="900" ${wide(645)}`, heavy)
}
press("basin-street", "#11151b", basin(), .35)

// Paper Moon — the moon phases are clipped out of a field of stripes.
function moon() {
  const black = "#381434", pink = "#ff9cb9", butter = "#ffeecc"
  return `<defs><clipPath id="moon">${disc(361, 343, 231, "white")}</clipPath></defs>` +
    times(37, i => box(0, i * 20, 720, 10, pink)) +
    `<g clip-path="url(#moon)">
      ${box(0, 0, 720, 720, pink)}
      ${times(36, i => box(157 + Math.floor(44 * Math.cos(i / 11)), i * 20 + 10, 386, 10, black))}
      ${disc(293, 294, 201, butter)}
      ${disc(351, 255, 193, pink)}
    </g>` +
    box(0, 0, 720, 92, black) + box(0, 585, 720, 135, black) +
    text(360, 60, 29, butter, "THE LONGWAYS", `${xMid} letter-spacing="12"`) +
    text(360, 686, 115, butter, "Paper Moon", `${xMid} font-style="italic" letter-spacing="-5" ${wide(618)}`, serif)
}
press("paper-moon", "#381434", moon(), .48)

// Field Work — a line of furrows that leads back to a tiny homestead.
function field() {
  const rust = "#8d3f2b", dark = "#3e3827", cream = "#f8e2a2", leaf = "#555e3a"
  const grass = times(195, () => {
    const x = number(0, 720), y = number(437, 730)
    return `M${x} ${y}l${number(-8, 15)} -${number(3, 6)}`
  })
  return wash("sky", [[0, "#a3bac1"], [77, "#efe0c3"]]) +
    box(0, 0, 720, 386, "url(#sky)") +
    disc(166, 288, 64, "#f3834d") +
    path("M0 307q170-53 362 25T720 301v128H0Z", "#9c8562") +
    path("M0 380Q292 386 470 330T742 327V472H0Z", "#656f4d") +
    path("M0 354Q181 332 720 421V720H0Z", "#dda444") +
    path("M0 443L340 368L0 414ZM0 542L358 373L0 479ZM0 739L361 374L118 740ZM266 726L371 377L411 740ZM586 727L392 377L720 727ZM730 530L400 371L727 621ZM748 437L418 371L724 490Z", rust) +
    line(grass, cream, 2) +
    times(6, i => {
      const x = i * 34 + 399, h = number(73, 139)
      return path(`M${x} 369q-26-28 1-${h}Q${x+29} 358 ${x} 369`, i % 3 ? dark : leaf)
    }) +
    box(277, 322, 101, 49, cream) + path("M269 324L311 296H382L394 324Z", rust) +
    box(345, 342, 15, 29, dark) + box(288, 334, 12, 13, dark) + box(308, 334, 12, 13, dark) +
    text(355, 81, 32, dark, "N O R A   G A L E", `${xMid} letter-spacing="5"`, serif) +
    text(356, 172, 82, dark, "Field Work", `${xMid} font-weight="bold" letter-spacing="-3"`, serif)
}
press("field-work", "#dda444", field(), .68)

// Low Tide — hand-cut contours in two inks.
function tide() {
  const ink = "#103d68", foam = "#c1f8e2"
  const water = times(82, i => {
    const y = Math.round(211 + i * 6.6)
    const k = Math.round(88 * Math.sin(i / 15) + 9 * random())
    return line(`M-20 ${y}q100 ${k + 106} 221 ${k}t247 ${-k}Q592 ${y-k-47} 752 ${y+80}`,
      i % 11 === 0 ? foam : ink, i % 3 === 0 ? 4 : 2)
  })
  return text(40, 64, 22, ink, "CORA NIX", 'letter-spacing="7"') +
    text(680, 63, 15, ink, "STONE POOL   022", xEnd, mono) +
    text(31, 157, 110, ink, "Low Tide", `letter-spacing="-8" ${wide(541)}`, serif) +
    disc(548, 339, 114, foam) + water
}
press("low-tide", "#41acbd", tide(), .4)

// Westbound — route color, oversized direction arrows, an expressive slant.
function west() {
  const ink = "#2c2323", gold = "#faaf24", red = "#d73820"
  return `<g transform="translate(-57 161) rotate(-23 360 360)">
    ${times(5, i => path(`M${i*208-303} -50l207 280L${i*208-303} 541h178l217-311-217-280z`,
      [red, gold, ink, red, gold][i]))}
    ${box(0, 426, 897, 60, ink)}
    ${text(142, 469, 37, "#ffecc5", "RED LINE QUINTET", 'letter-spacing="6" font-weight="bold"')}
  </g>` +
    text(34, 114, 102, ink, "WESTBOUND", `${wide(651)} letter-spacing="-7" font-weight="900"`, heavy) +
    text(674, 647, 36, red, "35", `${xEnd} font-weight="bold"`, mono) +
    text(674, 677, 18, ink, "SIGNAL", xEnd, mono)
}
press("westbound", "#f9e8c5", west(), .5)

// Orbital — a dark foil torus with registration marks.
function orbit() {
  const lilac = "#ebdcff", blue = "#5898fa"
  return wash("foil", [[0, "#80e1fa"], [23, "#503199"], [43, "#ecd8ff"], [57, "#665edc"], [74, "#181329"], [100, "#a996e8"]],
    'x1="0" y1="0" x2="1" y2="1"') +
    glow("aura", "#5e4290") + disc(373, 357, 345, "url(#aura)") +
    `<g transform="rotate(-30 360 360)">
      <ellipse cx="360" cy="357" rx="239" ry="124" fill="none" stroke="url(#foil)" stroke-width="127"/>
      ${times(33, i => `<ellipse cx="360" cy="357" rx="${175+i*4}" ry="${60+i*4}" fill="none" stroke="#131124" stroke-width="1.1" opacity=".57"/>`)}
    </g>` +
    text(46, 64, 29, lilac, "BROAD CHANNEL", 'letter-spacing="5"') +
    text(675, 671, 54, lilac, "orbital", `${xEnd} letter-spacing="3"`) +
    line("M43 653h45m-22-22v45M637 65h44m-22-22v44", blue, 2)
}
press("orbital", "#14132a", orbit(), .44)
