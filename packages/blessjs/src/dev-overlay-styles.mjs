// Mounted in a shadow root so application resets and theme rules stay outside.
export const styles = `
:host { all: initial; color-scheme: dark; -webkit-font-smoothing: antialiased; }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
dialog, button, textarea {
  font: 14px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
  color: #f6f6f7;
  letter-spacing: normal;
  text-align: left;
  direction: ltr;
}
dialog {
  --line: #ffffff18;
  --muted: #b2b2ba;
  --red: #ff868a;
  --pad: 28px;
  --mono: ui-monospace, "SFMono-Regular", Consolas, "Liberation Mono", monospace;
  margin: auto;
  padding: 0;
  width: min(720px, 100vw - 32px);
  max-width: none;
  max-height: min(90vh, 100dvh - 32px);
  overflow: hidden;
  background: #1b1b1e;
  border: 1px solid #ffffff2b;
  border-radius: 18px;
  box-shadow: 0 30px 100px #0007, 0 6px 20px #0004, inset 0 1px #ffffff08;
}
dialog[open] { display: flex; flex-direction: column; }
dialog::backdrop { background: #0a0a10a1; backdrop-filter: blur(5px); }
@media (prefers-reduced-motion: no-preference) {
  dialog[open], .badge { animation: appear .15s ease-out; }
  @keyframes appear { from { opacity: 0; transform: translateY(6px); } }
}
header, footer, .bar, .group, .label, button, summary, .badge, .place, .tip h3 {
  display: flex;
  align-items: center;
  gap: 8px;
}
header, footer, .bar, .label { justify-content: space-between; }
header, footer { flex: none; padding: 8px 14px 8px 22px; }
header { border-bottom: 1px solid var(--line); }
.brand { font-size: 16px; font-weight: 630; letter-spacing: -.5px; gap: 7px; }
.brand svg { color: #ff7789; }
.brand span { color: var(--muted); font-size: 13px; font-weight: 450; letter-spacing: 0; }
.brand span::before { content: '/'; margin: 0 10px 0 4px; color: #74747d; }
svg { flex: none; display: block; }
button, summary { cursor: pointer; user-select: none; }
button {
  position: relative;
  border-radius: 8px;
  justify-content: center;
  background: transparent;
  color: var(--muted);
  border: 1px solid transparent;
  padding: 0;
  width: 36px;
  height: 36px;
  font-size: 13px;
  font-weight: 510;
}
button::after { content: ''; position: absolute; inset: -5px; }
button:hover, #copy:hover { color: white; background: #ffffff10; }
button:active { background: #ffffff1c; }
:focus-visible { outline: 2px solid #92baff; outline-offset: 2px; }
#copy {
  background: #ffffff09;
  color: #eeeeef;
  min-width: 112px;
  width: auto;
  padding: 0 12px;
  border-color: #ffffff24;
  box-shadow: 0 1px 2px #0003;
}
#copy.done, .done { color: #84edbf; }
main {
  min-height: 0;
  padding: 26px var(--pad) 28px;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-color: #55555b transparent;
  overflow-wrap: anywhere;
}
.label { font-weight: 550; color: var(--red); font-size: 13px; }
.label code { font: 12px/1.6 var(--mono); color: var(--muted); text-align: right; }
h2 {
  font-weight: 600;
  font-size: 26px;
  line-height: 1.27;
  letter-spacing: -.7px;
  margin: 10px 0 0;
  white-space: pre-wrap;
}
h2:focus { outline: none; }
p { margin: 6px 0 0; color: #c4c4cc; line-height: 1.6; white-space: pre-wrap; }
.source { border: 1px solid #ffffff1c; background: #131315; border-radius: 11px; margin-top: 22px; overflow: hidden; }
.bar { background: #ffffff08; padding: 6px 9px 6px 15px; }
.place { color: #b0b0ba; font: 13px/1.6 var(--mono); gap: 10px; min-width: 0; }
.place code { color: #eeeef2; font: inherit; min-width: 0; }
.place b { color: var(--red); font-weight: 500; white-space: nowrap; }
.bar button { flex: none; }
#frame {
  padding: 12px 0;
  overflow: auto;
  border-top: 1px solid var(--line);
  scrollbar-color: #55555b transparent;
  font: 13px/24px var(--mono);
  tab-size: 2;
  white-space: pre;
}
.listing { min-width: 100%; width: max-content; }
.row { padding-right: 24px; color: #d6d6de; }
.row .num { display: inline-block; text-align: right; padding: 0 15px; margin-right: 16px; color: #92929e; border-right: 1px solid #ffffff12; user-select: none; }
.row .keyword { color: #c1a6ff; }
.row .string { color: #a2ddc4; }
.row .function { color: #9acbff; }
.fault { background: #f558641a; box-shadow: inset 3px 0 #ff6974; color: #fff1f1; }
.fault .num { color: var(--red); }
mark { background: #e9445554; color: #fff; border-bottom: 2px solid #ff6974; }
.caption { color: var(--muted); font: 12px/1.5 var(--mono); margin-left: auto; white-space: nowrap; }
.tip { margin-top: 22px; }
.tip h3 { color: #ededf0; font-size: 14px; font-weight: 580; margin: 0; }
.tip h3 svg { color: #eac277; }
.tip p { margin: 4px 0 0 25px; }
details { margin-top: 14px; }
summary { min-height: 44px; color: var(--muted); width: fit-content; font-size: 13px; font-weight: 510; }
summary:hover { color: white; }
summary::-webkit-details-marker { display: none; }
details[open] summary svg { transform: rotate(90deg); }
pre, textarea {
  margin: 0;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: #111114;
  font: 12px/1.75 var(--mono);
  white-space: pre-wrap;
  color: #d7d7df;
}
textarea { width: 100%; min-height: 106px; resize: vertical; margin-top: 10px; }
#manual p { margin-top: 16px; }
footer { border-top: 1px solid var(--line); color: var(--muted); font-size: 12px; padding-block: 6px; min-height: 50px; }
#watch::before { content:''; width: 7px; height: 7px; margin: 0 3px; border-radius: 50%; background: #69d7a2; box-shadow: 0 0 0 4px #69d7a212; }
#watch.offline::before { background: #eac277; box-shadow: none; }
kbd { border: 1px solid #ffffff24; border-radius: 5px; font: 11px/19px var(--mono); padding: 0 5px; color: #d0d0d6; }
#shortcut { padding-right: 8px; }
#count { font-variant-numeric: tabular-nums; }
.badge {
  position: fixed;
  z-index: 2147483647;
  left: max(16px, env(safe-area-inset-left));
  bottom: max(16px, env(safe-area-inset-bottom));
  width: auto;
  height: 44px;
  padding: 0 15px;
  gap: 10px;
  border: 1px solid #ffffff45;
  border-radius: 24px;
  box-shadow: 0 3px 18px #0003, inset 0 1px #ffffff1a;
  color: white;
  background: #bc293d;
}
.badge:hover { background: #a82233; }
.badge span { border-left: 1px solid #ffffff50; padding-left: 10px; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (max-width: 540px) {
  dialog { --pad: 18px; width: calc(100vw - 20px); max-height: calc(100dvh - 24px); border-radius: 15px; }
  .brand span, #shortcut { display: none; }
  header, footer { padding-inline: 16px 9px; }
  main { padding-block: 20px; }
  h2 { font-size: 22px; }
  .label { flex-wrap: wrap; }
  .label code { font-size: 11px; }
  .bar { padding-left: 10px; flex-wrap: wrap; gap: 0 4px; }
  .place { max-width: calc(100% - 40px); gap: 6px; }
  .caption { order: 1; width: 100%; padding: 0 0 4px 23px; font-size: 11px; }
  .place, #frame { font-size: 12px; }
  .row .num { padding: 0 9px; margin-right: 10px; }
  .tip p { margin-left: 0; }
  #watch { font-size: 11px; }
  #pager { gap: 2px; }
}
@media (max-width: 360px) {
  .place > svg { display: none; }
  .caption { padding-left: 0; }
}
`
