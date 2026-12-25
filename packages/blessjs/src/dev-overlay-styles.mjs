// Mounted in a shadow root so application resets and theme rules stay outside.
export const styles = `
:host {
  all: initial;
  color-scheme: light dark;
  -webkit-font-smoothing: antialiased;
  --panel: light-dark(#fff8f5, #1a1317);
  --inset: light-dark(#f8eae8, #0f0c0e);
  --editor: light-dark(#fffcfd, #21191d);
  --raised: 0 0 0 .5px light-dark(#5b12243d, #ffced01e), 0 1px 2px light-dark(#5b122424, #0009);
  --ink: light-dark(#32111e, #fff7f5);
  --body: light-dark(#65414c, #d8c6cc);
  --muted: light-dark(#775460, #bca8b0);
  --line: light-dark(#5b122421, #ffced01e);
  --hover: light-dark(#ab073010, #ffced013);
  --accent: light-dark(#ab0730, #ff7789);
  --glint: light-dark(#995111, #ffd2b5);
  --mono: ui-monospace, "SFMono-Regular", Consolas, "Liberation Mono", monospace;
}
* { box-sizing: border-box; }
[hidden], #code:empty { display: none !important; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
dialog, button, textarea {
  font: 14px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
  color: var(--ink);
  letter-spacing: normal;
  text-align: left;
  direction: ltr;
}
dialog {
  --pad: 14px;
  margin: auto;
  padding: 0;
  width: min(736px, 100vw - 32px);
  max-width: none;
  max-height: min(92vh, 100dvh - 32px);
  overflow: hidden;
  overflow-wrap: anywhere;
  background: var(--inset);
  border: 0;
  border-radius: 14px;
  box-shadow: 0 24px 80px #1a030f33, 0 8px 20px #1a030f12, 0 2px 6px #1a030f12;
}
dialog[open] { display: flex; flex-direction: column; }
.panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
  background: var(--panel);
  border-radius: inherit;
  box-shadow: 0 1px 2px light-dark(#5b12242e, #0008);
}
@media (forced-colors: active) {
  dialog, #frame { border: 1px solid CanvasText; }
}
dialog::backdrop { background: light-dark(#32111e40, #0f080c94); backdrop-filter: blur(6px); }
header, footer, .bar, .group, button, summary, .place, .tip h3 {
  display: flex;
  align-items: center;
  gap: 8px;
}
header, footer { flex: none; justify-content: space-between; }
header { padding: 9px 7px 0 var(--pad); }
.label { color: var(--accent); font-size: 13px; font-weight: 580; gap: 6px; flex-wrap: wrap; }
.label code { color: var(--muted); font: 12px/1.5 var(--mono); margin-left: 4px; }
.actions { flex: none; gap: 6px; }
svg { flex: none; display: block; }
button, summary { cursor: pointer; user-select: none; -webkit-tap-highlight-color: transparent; }
button {
  flex: none;
  justify-content: center;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--muted);
  padding: 0;
  width: 32px;
  height: 32px;
  font-size: 13px;
  font-weight: 510;
}
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
#copy {
  color: var(--ink);
  min-width: 103px;
  width: auto;
  gap: 6px;
  padding: 0 10px 0 8px;
  background: light-dark(#fffcfd, #ffced00a);
  border-color: var(--line);
  border-radius: 999px;
  box-shadow: 0 1px 2px #0000000d;
}
#copy.done, .done { color: var(--accent); }
main {
  min-height: 0;
  padding: 6px var(--pad) 18px;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-color: var(--muted) transparent;
}
h2 {
  font-weight: 590;
  font-size: 24px;
  line-height: 1.3;
  letter-spacing: -.025em;
  margin: 0;
  white-space: pre-wrap;
  text-wrap: pretty;
}
h2:focus { outline: none; }
p { margin: 6px 0 0; color: var(--body); line-height: 1.55; white-space: pre-wrap; text-wrap: pretty; }
.source { padding: 4px; background: var(--inset); border-radius: 9px; margin-top: 14px; }
.bar { padding: 0 0 3px 6px; gap: 4px; }
.bar:has(+ [hidden]) { padding-bottom: 0; }
.place { color: var(--muted); font: 13px/1.6 var(--mono); min-width: 0; }
.place code { color: var(--ink); font: inherit; }
.place code span { color: var(--muted); }
.place b { color: var(--accent); font-weight: 500; white-space: nowrap; }
.caption { color: var(--muted); font-size: 12px; margin-left: auto; white-space: nowrap; padding: 0 4px; }
.caption[hidden] + #wrap { margin-left: auto; }
#wrap[aria-pressed=true] { background: var(--hover); color: var(--ink); }
#frame {
  position: relative;
  padding: 7px 0;
  overflow: auto;
  max-height: min(350px, 43dvh);
  border-radius: 6px;
  box-shadow: var(--raised);
  background: var(--editor);
  overscroll-behavior: contain;
  scrollbar-color: var(--muted) transparent;
  font: 13px/1.85 var(--mono);
  tab-size: 2;
  white-space: pre;
}
#frame:focus-visible { outline-offset: -2px; }
.listing { min-width: 100%; width: max-content; }
.row { display: flex; padding-right: 20px; background: var(--editor); color: var(--body); }
.row .num {
  flex: none;
  position: sticky;
  left: 0;
  background: inherit;
  padding: 0 12px 0 16px;
  margin-right: 8px;
  user-select: none;
  color: var(--muted);
  text-align: right;
}
.source:has(#wrap[aria-pressed=true]) .listing { width: auto; white-space: pre-wrap; }
.row .keyword { color: light-dark(#aa1037, #ff8498); }
.row .string { color: var(--glint); }
.row .function { color: light-dark(#6b3991, #d2aeff); }
.fault { background: light-dark(#f9e6ec, #42202d); color: var(--ink); }
.fault .num { color: var(--accent); box-shadow: inset 3px 0 var(--accent); }
mark { background: light-dark(#ffcbd5, #76273f); color: var(--ink); border-bottom: 2px solid var(--accent); }
.tip { margin-top: 16px; }
.tip h3 { font-size: 14px; font-weight: 570; margin: 0; }
.tip h3 svg { color: var(--glint); }
.tip p { margin: 4px 0 0 25px; }
main > details { margin: 5px -6px -13px; }
summary { min-height: 44px; padding: 0 6px; color: var(--body); font-size: 13px; font-weight: 520; border-radius: 7px; }
summary::-webkit-details-marker { display: none; }
summary svg { color: var(--muted); }
summary small {
  color: var(--muted);
  background: var(--hover);
  padding: 0 5px;
  font: 11px/1.6 var(--mono);
  border-radius: 5px;
}
main > details > summary svg:last-child { margin-left: auto; }
details[open] > summary svg:last-child, #framework[open] summary svg { transform: rotate(90deg); }
ol { list-style: none; padding: 0; margin: 0 6px; }
li {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  padding: 9px 0;
  gap: 4px 20px;
  font: 13px/1.55 var(--mono);
  border-top: 1px solid var(--line);
}
li code { font: 12px/1.6 var(--mono); color: var(--muted); }
#framework { color: var(--body); }
#framework summary { font-weight: 450; color: var(--muted); }
pre, textarea {
  margin: 0 6px 12px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--editor);
  font: 13px/1.65 var(--mono);
  white-space: pre-wrap;
  color: var(--body);
}
textarea { width: 100%; min-height: 106px; resize: vertical; margin: 10px 0 0; }
#manual p { margin-top: 24px; }
footer { padding: 0 var(--pad); color: var(--muted); font-size: 12px; min-height: 32px; }
#pager button:focus-visible { outline-offset: -2px; }
.brand { color: var(--body); font-size: 13px; font-weight: 610; letter-spacing: -.035em; gap: 5px; }
.brand svg { width: 15px; color: var(--accent); }
#watch::before { content:''; width: 6px; height: 6px; margin: 0 2px; border-radius: 50%; background: var(--glint); box-shadow: 0 0 0 3px color-mix(in srgb, var(--glint) 12%, transparent); }
#watch.offline::before { background: var(--accent); box-shadow: none; }
#count { font-variant-numeric: tabular-nums; white-space: nowrap; }
.badge {
  position: fixed;
  z-index: 2147483647;
  left: max(16px, env(safe-area-inset-left));
  bottom: max(16px, env(safe-area-inset-bottom));
  width: auto;
  height: 42px;
  padding: 0 12px 0 14px;
  gap: 10px;
  border: 1px solid var(--line);
  border-radius: 24px;
  box-shadow: 0 4px 16px #0002, 0 1px 4px #0001;
  background: var(--panel);
  color: var(--accent);
}
.badge span { border-left: 1px solid var(--line); padding-left: 10px; font-weight: 590; }
.badge svg:last-child { color: var(--muted); }
@media (hover: hover) {
  button:hover, #copy:hover, summary:hover { background: var(--hover); color: var(--ink); }
  .badge:hover { background: var(--inset); }
}
button:active, #copy:active, summary:active { background: var(--line); }
@media (prefers-reduced-motion: no-preference) {
  dialog[open], .badge { animation: appear .15s ease-out; }
  dialog::backdrop { animation: dim .15s ease-out; }
  button, summary { transition: background-color .12s, color .12s; }
  summary svg { transition: transform .12s ease-out; }
  @keyframes appear { from { opacity: 0; transform: translateY(4px); } }
  @keyframes dim { from { opacity: 0; } }
}
@media (max-width: 540px) {
  dialog { --pad: 10px; width: calc(100vw - 20px); max-height: calc(100dvh - 24px); }
  header { padding: 9px 6px 0 var(--pad); }
  .actions { gap: 3px; }
  .label { row-gap: 0; }
  .label code { margin: 0; width: 100%; font-size: 11px; }
  main { padding-top: 5px; }
  h2 { font-size: 21px; }
  .bar { padding-left: 5px; gap: 2px; }
  .place { gap: 6px; }
  .caption { font-size: 11px; }
  .place, #frame { font-size: 12px; }
  .row { padding-right: 10px; }
  .row .num { padding: 0 9px 0 12px; margin-right: 4px; }
  .tip p { margin-left: 0; }
  li { flex-direction: column; gap: 1px; }
  textarea { font-size: 16px; }
  footer:has(#pager:not([hidden])) .brand { display: none; }
  #pager { gap: 1px; }
}
@media (max-width: 380px) {
  .place > svg { display: none; }
  .bar { gap: 0; padding-left: 4px; }
  .bar button { width: 28px; }
  .caption { padding: 0 3px; }
  #watch { font-size: 11px; }
}
`
