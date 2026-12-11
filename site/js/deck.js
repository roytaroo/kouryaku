/* ---------- カードの塔（ローグライクのカードバトル）：画面 ----------
   データは deck_data.js、戦いのしくみは deck_engine.js。ここは画面・演出・入口。
   カードは小判で買う。塔の中ではカードは増えない（報酬は「買ったカード」の中からだけ出る）。
   手札の操作（長押しで拡大・上スワイプで使う・右クリックで拡大）と演出・効果音はメガポケから移植。 */
const DK_KEY = "kr-dk-run", DK_VER = 3;
let dk = null, dkBusy = false, dkPend = null, dkNew = 0, dkShopR = 0, dkShopG = "", dkIsleSel = -1;
const dkWait = ms => new Promise(r => setTimeout(r, ms));
function dkMeta() { const g = (S.game && S.game.dk) || {}; return { own: g.own || {}, hp: g.hp || 0, best: g.best || 0, runs: g.runs || 0, wins: g.wins || 0, ship: g.ship || {}, clr: g.clr || {}, st: g.st || {}, xp: g.xp || 0 }; }
const dkLvNow = () => dkPassInfo(dkMeta().xp).tier;   // 灯守の道の段
// 使えるカード：最初からの8種＋レベルで解放＋小判で買った
function dkHas(id, m, lv) { m = m || dkMeta(); lv = lv || dkLvNow(); const c = DK_CARDS[id]; if (!c || c.r < 1) return false; return DK_FREE.includes(id) || !!m.own[id] || (dkPassOf(id) > 0 && lv >= dkPassOf(id)); }
function dkOwned() { const m = dkMeta(), lv = dkLvNow(); return Object.keys(DK_CARDS).filter(id => dkHas(id, m, lv)); }
// 島に行けるか：1つ目はいつでも。2つ目からは前の島の灯をともして、船賃を払う
function dkIsleState(i, m) { m = m || dkMeta(); if (i === 0) return "open"; if (!m.clr[i - 1]) return "lock"; return m.ship[i] ? "open" : "ship"; }
function dkLoad() { if (dk) return; try { dk = JSON.parse(localStorage.getItem(DK_KEY) || "null"); } catch (e) { dk = null; } if (dk && dk.v !== DK_VER) dk = null; }
function dkSave() { try { if (dk) localStorage.setItem(DK_KEY, JSON.stringify(dk)); else localStorage.removeItem(DK_KEY); } catch (e) {} }
const dkHpCost = lv => 100 * (lv + 1);

/* ---------- 音（メガポケの SND を小さくしたもの。ファイルを使わずに作って鳴らす） ---------- */
const dkSnd = (() => {
  let ctx = null, bus = null, noiseBuf = null;
  const N = m => 440 * Math.pow(2, (m - 69) / 12);
  function init() {
    if (ctx) return ctx;
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return null;
    ctx = new A(); bus = ctx.createGain(); bus.gain.value = 0.45; bus.connect(ctx.destination); return ctx;
  }
  function tone(freq, t, dur, o = {}) {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || "sine"; osc.frequency.setValueAtTime(freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    const v = o.vol == null ? 0.5 : o.vol;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(bus); osc.start(t); osc.stop(t + dur + 0.02);
  }
  function noise(t, dur, o = {}) {
    if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf; f.type = o.filter || "bandpass"; f.frequency.setValueAtTime(o.freq || 2000, t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    f.Q.value = o.q || 1; g.gain.setValueAtTime(o.vol == null ? 0.4 : o.vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(bus); src.start(t); src.stop(t + dur + 0.02);
  }
  const SFX = {
    card(t) { noise(t, 0.18, { freq: 1200, to: 5000, q: 0.8, vol: 0.35 }); tone(N(76), t + 0.05, 0.12, { type: "triangle", vol: 0.2 }); },
    place(t) { tone(160, t, 0.12, { to: 70, vol: 0.6 }); noise(t, 0.06, { freq: 900, vol: 0.25 }); },
    swoosh(t) { noise(t, 0.25, { freq: 600, to: 3500, q: 1.2, vol: 0.45 }); },
    hit(t) { tone(220, t, 0.18, { type: "square", to: 60, vol: 0.28 }); noise(t, 0.14, { filter: "lowpass", freq: 3000, to: 300, vol: 0.5 }); },
    block(t) { tone(N(64), t, 0.1, { type: "square", vol: 0.12 }); noise(t, 0.08, { freq: 4000, q: 3, vol: 0.25 }); },
    heal(t) { [72, 76, 79, 84].forEach((m, i) => tone(N(m), t + i * 0.06, 0.25, { vol: 0.25 })); },
    ko(t) { tone(N(67), t, 0.5, { type: "triangle", to: N(43), vol: 0.45 }); noise(t, 0.35, { filter: "lowpass", freq: 1500, to: 100, vol: 0.4 }); },
    status(t) { tone(N(70), t, 0.18, { type: "square", vol: 0.12 }); tone(N(66), t + 0.12, 0.25, { type: "square", vol: 0.12 }); },
    power(t) { [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => tone(N(m), t + i * 0.05, 0.3, { type: "triangle", vol: 0.22 })); },
    turn(t) { tone(N(79), t, 0.15, { type: "triangle", vol: 0.3 }); tone(N(84), t + 0.1, 0.3, { type: "triangle", vol: 0.3 }); },
    theirTurn(t) { tone(N(72), t, 0.15, { type: "triangle", vol: 0.25 }); tone(N(67), t + 0.1, 0.3, { type: "triangle", vol: 0.25 }); },
    start(t) { [67, 72, 76, 79].forEach((m, i) => tone(N(m), t + i * 0.09, i === 3 ? 0.6 : 0.15, { type: "square", vol: 0.15 })); },
    win(t) { [72, 76, 79, 84, 79, 84, 88].forEach((m, i) => tone(N(m), t + i * 0.11, i === 6 ? 0.9 : 0.16, { type: "square", vol: 0.15 })); },
    lose(t) { [72, 67, 64, 60].forEach((m, i) => tone(N(m), t + i * 0.2, i === 3 ? 0.9 : 0.25, { type: "triangle", vol: 0.3 })); }
  };
  return name => {
    if (S.settings && S.settings.sound === false) return;
    if (!init() || !SFX[name]) return;
    if (ctx.state !== "running") ctx.resume();
    try { SFX[name](ctx.currentTime + 0.01); } catch (e) {}
  };
})();

/* ---------- 絵（カードごとの紋章・敵の行動・地図の記号。すべて SVG で作る） ---------- */
const dkSw = t => `<g transform="${t}"><path d="M32 6l4 30-4 6-4-6z" fill="currentColor" fill-opacity=".28"/><path d="M32 6l4 30-4 6-4-6zM23 38h18M32 42v11"/><circle cx="32" cy="56" r="2.6" fill="currentColor"/></g>`;
const dkSh = t => `<g transform="${t}"><path d="M32 8l18 6v14c0 13-8 21-18 26-10-5-18-13-18-26V14z" fill="currentColor" fill-opacity=".22"/><path d="M32 8l18 6v14c0 13-8 21-18 26-10-5-18-13-18-26V14z"/><path d="M32 14v34" stroke-opacity=".45"/></g>`;
const dkDrop = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0-7c3 5 5 8 5 10a5 5 0 01-10 0c0-2 2-5 5-10z" fill="currentColor"/>`;
const dkStar = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0-6l1.8 4.2 4.2.4-3.2 2.8 1 4.4L0 3.4-3.8 5.8l1-4.4-3.2-2.8 4.2-.4z" fill="currentColor"/>`;
const DK_GLYPH = {
  utsu: dkSw("rotate(45 32 32)"),
  mamoru: dkSh(""),
  fumikomi: dkSw("rotate(90 32 32) translate(0 -4)") + '<path d="M6 18h12M3 30h11M6 42h12" stroke-opacity=".6"/>',
  nidan: dkSw("rotate(40 32 32)") + dkSw("rotate(-40 32 32)"),
  teppeki: dkSh("") + '<path d="M19 22h26M17 32h30M21 42h22M32 22v10M26 32v10M38 32v10" stroke-opacity=".7"/>',
  ukenagashi: dkSh("translate(-5 3) scale(.88)") + '<path d="M42 8c12 6 15 20 8 31"/><path d="M45 40l5-1 1 6"/>',
  ashibarai: '<path d="M8 44c12 12 38 12 48-4" stroke-width="4"/><path d="M50 34l6 6-8 2"/>' + dkStar(22, 16, 1.4) + dkStar(38, 12, 1) + dkStar(46, 22, .8),
  dokuha: dkSw("translate(4 0) rotate(30 32 32) scale(.86)") + dkDrop(15, 44, 1.3) + dkDrop(24, 55, .9) + dkDrop(10, 56, .7),
  nagi: '<path d="M6 42C14 20 44 12 58 26" stroke-width="5"/><path d="M10 52c10-14 32-18 44-8" stroke-opacity=".6"/><path d="M14 32c6-8 16-12 26-12" stroke-opacity=".4"/>' + dkStar(54, 14, 1.1),
  taiatari: dkSh("translate(-6 0) scale(.92)") + '<path d="M48 20h12M51 32h10M48 44h12" stroke-opacity=".7"/>',
  teate: '<path d="M26 10h12v16h16v12H38v16H26V38H10V26h16z" fill="currentColor" fill-opacity=".25"/><path d="M26 10h12v16h16v12H38v16H26V38H10V26h16z"/>',
  hitoiki: '<path d="M8 24h26c8 0 10-10 3-12s-9 6-5 8"/><path d="M6 34h40c8 0 10 10 3 12s-9-6-5-8"/><path d="M12 44h16" stroke-opacity=".6"/>',
  kiai: '<path d="M32 4c4 11 17 16 17 31a17 17 0 01-34 0c0-9 5-13 9-17 0 7 3 10 6 11-2-11 2-19 2-25z" fill="currentColor" fill-opacity=".28"/><path d="M32 4c4 11 17 16 17 31a17 17 0 01-34 0c0-9 5-13 9-17 0 7 3 10 6 11-2-11 2-19 2-25z"/><path d="M32 40c3 3 5 6 5 9a5 5 0 01-10 0c0-3 2-6 5-9z" fill="currentColor"/>',
  renda: '<path d="M12 50L28 12M24 54L40 16M36 56L52 18" stroke-width="4"/>' + dkStar(52, 50, 1.2),
  shuchu: '<circle cx="32" cy="32" r="23"/><circle cx="32" cy="32" r="14" stroke-opacity=".7"/><circle cx="32" cy="32" r="5" fill="currentColor"/><path d="M32 2v10M32 52v10M2 32h10M52 32h10"/>',
  zenryoku: dkSw("translate(-7 -10) scale(1.22)") + '<path d="M8 10l6 6M56 10l-6 6M4 30h7M53 30h7M10 50l5-4M54 50l-5-4" stroke-opacity=".7"/>',
  dokugiri: '<path d="M16 36a10 10 0 010-20 14 14 0 0126-4 10 10 0 016 24z" fill="currentColor" fill-opacity=".22"/><path d="M16 36a10 10 0 010-20 14 14 0 0126-4 10 10 0 016 24z"/>' + dkDrop(18, 48, 1) + dkDrop(32, 54, 1.2) + dkDrop(46, 48, 1),
  tate: dkSh("translate(10 12) scale(.68)") + '<path d="M6 22l7-9 7 9M13 13v24M44 22l7-9 7 9M51 13v24"/>',
  mikiri: '<path d="M4 32c8-12 18-19 28-19s20 7 28 19c-8 12-18 19-28 19S12 44 4 32z" fill="currentColor" fill-opacity=".16"/><path d="M4 32c8-12 18-19 28-19s20 7 28 19c-8 12-18 19-28 19S12 44 4 32z"/><circle cx="32" cy="32" r="9" fill="currentColor"/><circle cx="35" cy="29" r="2.5" fill="#fff" stroke="none"/>',
  yomi: '<rect x="12" y="16" width="22" height="32" rx="3" transform="rotate(-14 23 32)" fill="currentColor" fill-opacity=".12"/><rect x="21" y="14" width="22" height="32" rx="3" fill="currentColor" fill-opacity=".18"/><rect x="30" y="16" width="22" height="32" rx="3" transform="rotate(14 41 32)" fill="currentColor" fill-opacity=".25"/><path d="M26 56h14m-4-4l4 4-4 4"/>',
  hangeki: dkSh("translate(-4 6) scale(.8)") + dkSw("translate(12 -6) rotate(40 32 32) scale(.78)"),
  dotou: '<path d="M4 20c6-7 12-7 18 0s12 7 18 0 12-7 18 0"/><path d="M4 33c6-7 12-7 18 0s12 7 18 0 12-7 18 0" stroke-width="4"/><path d="M4 46c6-7 12-7 18 0s12 7 18 0 12-7 18 0" stroke-width="5"/>',
  fukutsu: '<circle cx="32" cy="32" r="25" stroke-opacity=".6"/><path d="M36 8L18 35h13l-4 21 18-28H32z" fill="currentColor" fill-opacity=".35"/><path d="M36 8L18 35h13l-4 21 18-28H32z"/>',
  moudoku: '<path d="M25 6h14M28 6v15L15 46a6 6 0 005 9h24a6 6 0 005-9L36 21V6" fill="currentColor" fill-opacity=".18"/><path d="M25 6h14M28 6v15L15 46a6 6 0 005 9h24a6 6 0 005-9L36 21V6"/><circle cx="27" cy="40" r="2.6" fill="currentColor"/><circle cx="37" cy="40" r="2.6" fill="currentColor"/><path d="M28 48h8"/>',
  kongo: '<path d="M18 12h28l11 14-25 30L7 26z" fill="currentColor" fill-opacity=".25"/><path d="M18 12h28l11 14-25 30L7 26zM7 26h50M25 12l7 14 7-14M20 26l12 30 12-30" />',
  suitori: '<path d="M32 6c10 14 17 24 17 33a17 17 0 01-34 0c0-9 7-19 17-33z" fill="currentColor" fill-opacity=".25"/><path d="M32 6c10 14 17 24 17 33a17 17 0 01-34 0c0-9 7-19 17-33z"/><path d="M23 34l4 9 5-9 5 9 4-9"/>',
  senken: '<circle cx="32" cy="27" r="18" fill="currentColor" fill-opacity=".2"/><circle cx="32" cy="27" r="18"/><path d="M18 56h28l-4-9H22z"/>' + dkStar(26, 22, 1.2) + dkStar(38, 30, .8),
  kakusei: '<circle cx="32" cy="32" r="11" fill="currentColor" fill-opacity=".35"/><circle cx="32" cy="32" r="11"/><path d="M32 4v10M32 50v10M4 32h10M50 32h10M12 12l7 7M45 45l7 7M52 12l-7 7M19 45l-7 7"/>',
  toge: dkSh("") + '<path d="M32 0v7M56 8l-5 5M8 8l5 5M63 28h-8M1 28h8M53 46l-6-3M11 46l6-3M32 63v-6" stroke-width="3.5"/>'
};
const dkSvg = (inner, cls) => `<svg class="${cls || ""}" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
const DK_NODE_ICON = {
  fight: dkSw("rotate(45 32 32)") + dkSw("rotate(-45 32 32)"),
  elite: '<path d="M12 10c2 10 6 14 10 16M52 10c-2 10-6 14-10 16"/><path d="M32 16c11 0 18 8 18 18 0 7-4 11-8 13v8H22v-8c-4-2-8-6-8-13 0-10 7-18 18-18z" fill="currentColor" fill-opacity=".25"/><path d="M32 16c11 0 18 8 18 18 0 7-4 11-8 13v8H22v-8c-4-2-8-6-8-13 0-10 7-18 18-18z"/><circle cx="25" cy="34" r="4" fill="currentColor"/><circle cx="39" cy="34" r="4" fill="currentColor"/>',
  rest: '<path d="M32 8c3 8 12 12 12 22a12 12 0 01-24 0c0-6 3-9 6-12 0 5 2 7 4 8-1-8 2-13 2-18z" fill="currentColor" fill-opacity=".3"/><path d="M32 8c3 8 12 12 12 22a12 12 0 01-24 0c0-6 3-9 6-12 0 5 2 7 4 8-1-8 2-13 2-18z"/><path d="M12 54l40-10M12 44l40 10" stroke-width="4"/>',
  shrine: '<path d="M6 14c14 3 38 3 52 0M12 24h40M18 14v42M46 14v42" stroke-width="4"/><path d="M28 24v8h8v-8"/>',
  chest: '<path d="M8 28h48v24H8z" fill="currentColor" fill-opacity=".25"/><path d="M8 28h48v24H8zM8 28c0-10 6-16 24-16s24 6 24 16M8 36h48"/><rect x="28" y="32" width="8" height="9" rx="2" fill="currentColor"/>',
  event: '<circle cx="32" cy="32" r="24" fill="currentColor" fill-opacity=".2"/><circle cx="32" cy="32" r="24"/><path d="M25 25a7 7 0 1114 1c0 5-7 6-7 11"/><circle cx="32" cy="45" r="2.5" fill="currentColor"/>',
  boss: '<path d="M8 48l4-28 12 12 8-18 8 18 12-12 4 28z" fill="currentColor" fill-opacity=".3"/><path d="M8 48l4-28 12 12 8-18 8 18 12-12 4 28zM8 56h48"/><circle cx="32" cy="38" r="3" fill="currentColor"/>'
};
// 追加の絵（新しいカード用）
const dkFist = t => `<g transform="${t}"><path d="M16 32v-9a4.5 4.5 0 019 0v-3a4.5 4.5 0 019 0v3a4.5 4.5 0 019 0v3a4.5 4.5 0 019 0v12c0 10-8 17-18 17h-2c-9 0-16-7-16-16z" fill="currentColor" fill-opacity=".25"/><path d="M16 32v-9a4.5 4.5 0 019 0v-3a4.5 4.5 0 019 0v3a4.5 4.5 0 019 0v3a4.5 4.5 0 019 0v12c0 10-8 17-18 17h-2c-9 0-16-7-16-16zM25 23v8M34 20v10M43 23v8"/></g>`;
const dkFlame = t => `<g transform="${t}"><path d="M32 4c4 11 17 16 17 31a17 17 0 01-34 0c0-9 5-13 9-17 0 7 3 10 6 11-2-11 2-19 2-25z" fill="currentColor" fill-opacity=".28"/><path d="M32 4c4 11 17 16 17 31a17 17 0 01-34 0c0-9 5-13 9-17 0 7 3 10 6 11-2-11 2-19 2-25z"/></g>`;
const dkSkull = t => `<g transform="${t}"><path d="M32 8c13 0 21 9 21 20 0 7-4 12-9 14v10H20V42c-5-2-9-7-9-14 0-11 8-20 21-20z" fill="currentColor" fill-opacity=".22"/><path d="M32 8c13 0 21 9 21 20 0 7-4 12-9 14v10H20V42c-5-2-9-7-9-14 0-11 8-20 21-20zM26 52v-6M32 52v-6M38 52v-6"/><circle cx="24" cy="29" r="4.5" fill="currentColor"/><circle cx="40" cy="29" r="4.5" fill="currentColor"/></g>`;
const dkCloud = t => `<g transform="${t}"><path d="M16 38a10 10 0 010-20 14 14 0 0126-4 10 10 0 016 24z" fill="currentColor" fill-opacity=".22"/><path d="M16 38a10 10 0 010-20 14 14 0 0126-4 10 10 0 016 24z"/></g>`;
const dkCard = t => `<g transform="${t}"><rect x="18" y="10" width="28" height="40" rx="4" fill="currentColor" fill-opacity=".22"/><rect x="18" y="10" width="28" height="40" rx="4"/><path d="M24 20h16M24 28h16M24 36h10" stroke-opacity=".5"/></g>`;
const dkBolt = t => `<g transform="${t}"><path d="M36 6L18 34h13l-4 22 18-28H32z" fill="currentColor" fill-opacity=".35"/><path d="M36 6L18 34h13l-4 22 18-28H32z"/></g>`;
const dkHeart = t => `<g transform="${t}"><path d="M32 54C14 42 6 32 6 21A12 12 0 0132 14a12 12 0 0126 7c0 11-8 21-26 33z" fill="currentColor" fill-opacity=".3"/><path d="M32 54C14 42 6 32 6 21A12 12 0 0132 14a12 12 0 0126 7c0 11-8 21-26 33z"/></g>`;
const dkUp = (x, y) => `<path d="M${x - 6} ${y + 6}l6-7 6 7M${x} ${y - 1}v18" stroke-width="3.5"/>`;
const dkBurstL = '<path d="M32 2v8M32 54v8M2 32h8M54 32h8M10 10l6 6M48 48l6 6M54 10l-6 6M16 48l-6 6" stroke-opacity=".75"/>';
const dkHourglass = '<path d="M18 8h28M18 56h28M21 8c0 14 22 16 22 24S21 42 21 56M43 8c0 14-22 16-22 24s22 10 22 24" /><path d="M26 50h12l-6-8z" fill="currentColor"/>';
Object.assign(DK_GLYPH, {
  kogatana: dkSw("translate(6 4) rotate(35 32 32) scale(.72)") + '<path d="M8 50l10-10M4 40l8-8" stroke-opacity=".5"/>',
  kizu: '<path d="M12 12L52 52M22 6L56 40M6 24l34 34" stroke-width="4"/>' + dkDrop(48, 20, 1.1) + dkDrop(16, 46, .9),
  yakedo: dkFlame("") + dkFlame("translate(36 34) scale(.4)"),
  memai: '<path d="M32 32m-3 0a3 3 0 116 0a7 7 0 11-14 0a11 11 0 1122 0a15 15 0 11-30 0a19 19 0 1138 0"/>' + dkStar(10, 10, 1) + dkStar(54, 54, .9),
  kirikaeshi: dkSw("rotate(45 32 32) scale(.85) translate(6 6)") + '<path d="M10 22c2-10 12-16 22-14"/><path d="M28 4l5 4-5 5"/>',
  kobushi: dkFist(""),
  omoi: '<path d="M10 12h30v18H10z" fill="currentColor" fill-opacity=".3"/><path d="M10 12h30v18H10zM25 30l20 26M40 21h8"/>' + '<path d="M48 8l6-4M50 18h8" stroke-opacity=".6"/>',
  takeru: dkFist("translate(0 6) scale(.9)") + dkUp(10, 14) + dkUp(54, 14),
  tsuranuki: '<path d="M8 56L48 16" stroke-width="4"/><path d="M58 6L40 14l10 10z" fill="currentColor"/><path d="M14 38l8 8M20 32l8 8" stroke-opacity=".6"/>',
  kamae: '<path d="M10 54L54 10M10 10l44 44" stroke-opacity=".45" stroke-width="4"/>' + dkSh("translate(6 6) scale(.82)"),
  mamorinuki: dkSh("translate(-4 4) scale(.85)") + '<path d="M44 46h14m-5-5l5 5-5 5"/>',
  dokubari: '<path d="M10 54L50 14" stroke-width="2.5"/><path d="M50 14l6-8" stroke-width="2"/><circle cx="12" cy="52" r="3" fill="currentColor"/>' + dkDrop(48, 34, 1.3) + dkDrop(36, 48, 1),
  kemuri: dkCloud("translate(0 -2)") + '<path d="M14 50c6-4 12 4 18 0s12 4 18 0" stroke-opacity=".7"/>',
  eguri: dkSw("translate(4 0) rotate(35 32 32) scale(.75)") + '<path d="M10 20c8 10 8 24 0 34" stroke-width="3.5"/>' + dkDrop(52, 50, 1.2),
  shibire: dkBolt("translate(-6 0) scale(.85)") + dkDrop(48, 40, 1.3) + dkDrop(52, 54, .8),
  suteishi: '<path d="M10 48l8-20 16-8 16 8 6 18-12 10H22z" fill="currentColor" fill-opacity=".25"/><path d="M10 48l8-20 16-8 16 8 6 18-12 10H22zM18 28l14 8 18-8M32 36v20" stroke-opacity=".8"/>',
  kakugo: dkSh("") + dkFlame("translate(20 22) scale(.38)"),
  moyasu: dkSw("rotate(45 32 32) scale(.9) translate(3 3)") + dkFlame("translate(4 26) scale(.5)"),
  tegaru: dkSw("translate(10 0) rotate(60 32 32) scale(.8)") + '<path d="M4 20h14M2 30h12M4 40h14" stroke-opacity=".6"/>',
  aseri: dkHourglass,
  tobidougu: dkSw("translate(-8 6) rotate(70 32 32) scale(.55)") + dkSw("translate(4 -2) rotate(70 32 32) scale(.55)") + dkSw("translate(10 14) rotate(70 32 32) scale(.55)"),
  sokkou: '<path d="M8 32h36M34 18l14 14-14 14" stroke-width="4"/><path d="M8 20h16M8 44h16" stroke-opacity=".6"/>' + dkStar(54, 14, 1),
  ikaku: '<path d="M8 24c8-6 18-8 24-2 6-6 16-4 24 2" stroke-width="4"/><circle cx="22" cy="32" r="4" fill="currentColor"/><circle cx="42" cy="32" r="4" fill="currentColor"/><path d="M18 46l5-5 5 5 4-5 4 5 5-5 5 5"/>',
  fumidasu: '<path d="M20 56V40c0-8 4-12 10-14l14-4c6-2 10 2 10 8v4H34l-6 8v14z" fill="currentColor" fill-opacity=".25"/><path d="M20 56V40c0-8 4-12 10-14l14-4c6-2 10 2 10 8v4H34l-6 8v14z"/><path d="M6 18h14M10 10h12" stroke-opacity=".6"/>',
  juuji: '<path d="M10 10l44 44M54 10L10 54" stroke-width="6"/>' + dkStar(32, 32, 1.4),
  tsubute: '<circle cx="18" cy="42" r="8" fill="currentColor" fill-opacity=".3"/><circle cx="18" cy="42" r="8"/><circle cx="36" cy="26" r="7" fill="currentColor" fill-opacity=".3"/><circle cx="36" cy="26" r="7"/><circle cx="50" cy="46" r="6" fill="currentColor" fill-opacity=".3"/><circle cx="50" cy="46" r="6"/><path d="M6 20l6 4M44 10l4-4" stroke-opacity=".6"/>',
  todome: dkSw("rotate(180 32 32) translate(0 -2)") + '<path d="M8 58h48" stroke-width="4"/>' + dkStar(14, 14, 1.1) + dkStar(50, 18, .9),
  abareuchi: dkFist("translate(4 8) scale(.85)") + dkBurstL,
  ikari: dkFist("translate(4 10) scale(.85)") + dkFlame("translate(18 -6) scale(.5)"),
  chikai: dkDrop(28, 40, 3.6) + dkUp(52, 18),
  sougeki: dkSw("translate(-10 0) rotate(20 32 32) scale(.85)") + dkSw("translate(10 0) rotate(20 32 32) scale(.85)") + '<path d="M6 56c14-6 38-6 52 0" stroke-opacity=".6"/>',
  hebi: '<path d="M14 56c0-10 30-6 30-18S16 30 16 20 28 6 38 8c6 1 10 6 8 10" stroke-width="5"/><circle cx="44" cy="14" r="2" fill="currentColor"/><path d="M50 18l6 4M50 18l4 6" stroke-width="2"/>',
  kirisame: dkCloud("translate(0 -6)") + dkDrop(16, 46, .9) + dkDrop(28, 52, 1.1) + dkDrop(40, 46, .9) + dkDrop(52, 54, .8),
  dokubaku: '<path d="M26 10h12M28 10v12L16 44a6 6 0 005 9h22a6 6 0 005-9L36 22V10" fill="currentColor" fill-opacity=".2"/><path d="M26 10h12M28 10v12L16 44a6 6 0 005 9h22a6 6 0 005-9L36 22V10"/>' + '<path d="M6 6l8 8M58 6l-8 8M2 30h8M54 30h8" stroke-opacity=".8"/>',
  nuridoku: dkSw("rotate(45 32 32)") + dkDrop(20, 50, 1.2) + dkDrop(12, 40, .8) + dkDrop(28, 58, .7),
  tateuchi: dkSh("translate(-6 2) scale(.85)") + '<path d="M50 20l8-4M52 32h10M50 44l8 4" stroke-width="3.5"/>',
  kenshu: dkSh("") + '<path d="M26 34l6-8 6 8M32 26v16" stroke-width="3.5"/>',
  nijuu: dkSh("translate(-8 0) scale(.85)") + dkSh("translate(12 6) scale(.85)"),
  uketome: dkSh("translate(0 6) scale(.9)") + '<path d="M18 2v10m-5-5l5 5 5-5M46 2v10m-5-5l5 5 5-5" stroke-width="3"/>',
  kajiba: dkSh("translate(-4 4) scale(.85)") + dkFlame("translate(30 -2) scale(.55)"),
  hai: dkFlame("translate(14 0) scale(.55)") + '<path d="M8 52c8-6 40-6 48 0z" fill="currentColor" fill-opacity=".3"/><path d="M8 52c8-6 40-6 48 0"/><circle cx="16" cy="40" r="2" fill="currentColor"/><circle cx="48" cy="36" r="2" fill="currentColor"/>',
  shoukyaku: dkCard("rotate(-10 32 32) translate(-4 4)") + dkFlame("translate(26 -4) scale(.55)"),
  saigo: dkSw("translate(-6 -6) scale(1.15)") + dkSkull("translate(32 34) scale(.42)"),
  senbon: [0, 30, 60, 90, 120, 150].map(a => `<path transform="rotate(${a} 32 32)" d="M32 4l3 14h-6z" fill="currentColor"/>`).join("") + '<circle cx="32" cy="32" r="8"/>',
  renzoku: '<rect x="4" y="24" width="22" height="16" rx="8"/><rect x="21" y="24" width="22" height="16" rx="8" stroke-width="3.5"/><rect x="38" y="24" width="22" height="16" rx="8"/>' + dkStar(52, 12, 1),
  migaru: '<path d="M50 6C26 12 14 30 14 58" stroke-width="3.5"/><path d="M50 6c-2 18-12 30-30 38M22 40l12-4M26 30l14-6M32 20l12-6" stroke-opacity=".75"/>',
  junbi: '<circle cx="32" cy="34" r="22" fill="currentColor" fill-opacity=".15"/><circle cx="32" cy="34" r="22"/><path d="M32 20v14l10 6M26 6h12"/>',
  otakebi: '<path d="M8 22h10l12-10v40L18 42H8z" fill="currentColor" fill-opacity=".25"/><path d="M8 22h10l12-10v40L18 42H8z"/><path d="M40 22c4 6 4 14 0 20M48 16c7 9 7 23 0 32M56 10c9 12 9 32 0 44" stroke-opacity=".8"/>',
  mawashi: '<path d="M52 32a20 20 0 11-8-16" stroke-width="5"/><path d="M48 6l-2 12 12 0" stroke-width="3.5"/>' + dkStar(32, 32, 1.3),
  izumi: dkDrop(32, 26, 2.6) + '<path d="M6 48c6-5 12-5 18 0s12 5 18 0 12-5 18 0M10 58c6-4 12-4 16 0s12 4 16 0 10-4 14 0" stroke-opacity=".8"/>',
  kishin: '<path d="M14 6c2 10 6 14 10 16M50 6c-2 10-6 14-10 16"/><path d="M32 16c12 0 20 9 20 20 0 12-9 22-20 22S12 48 12 36c0-11 8-20 20-20z" fill="currentColor" fill-opacity=".25"/><path d="M32 16c12 0 20 9 20 20 0 12-9 22-20 22S12 48 12 36c0-11 8-20 20-20zM20 32l8 3M44 32l-8 3M24 46h16"/><path d="M26 46v4M32 46v4M38 46v4"/>',
  jouheki: '<path d="M6 58V24h8v-8h8v8h8v-8h8v8h8v-8h8v8h4v34z" fill="currentColor" fill-opacity=".22"/><path d="M6 58V24h8v-8h8v8h8v-8h8v8h8v-8h8v8h4v34zM26 58V46a6 6 0 0112 0v12M6 36h52" stroke-opacity=".9"/>',
  kaihou: dkFist("translate(10 10) scale(.7)") + dkBurstL + '<circle cx="32" cy="32" r="27" stroke-opacity=".4"/>',
  fushoku: dkSkull("translate(0 -2) scale(.9) translate(4 2)") + dkDrop(52, 50, 1.2) + dkDrop(12, 52, 1),
  ekibyou: dkCloud("translate(0 -8)") + dkSkull("translate(18 26) scale(.45)"),
  moetsuki: dkCard("translate(-6 4) scale(.9)") + dkFlame("translate(24 0) scale(.6)") + '<path d="M52 56l4 4M8 58l-2 4" stroke-opacity=".5"/>',
  gouka: dkFlame("translate(-2 -2) scale(1.05)") + dkFlame("translate(-6 30) scale(.45)") + dkFlame("translate(40 30) scale(.45)"),
  senjin: [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path transform="rotate(${a} 32 32)" d="M32 3l4 16-4 4-4-4z" fill="currentColor" fill-opacity=".6"/>`).join("") + '<circle cx="32" cy="32" r="7" fill="currentColor"/>',
  mugen: '<path d="M32 32c-6-8-12-12-18-12a12 12 0 000 24c6 0 12-4 18-12s12-12 18-12a12 12 0 010 24c-6 0-12-4-18-12z" stroke-width="4"/>' + dkSw("translate(16 -18) rotate(45 32 32) scale(.45)"),
  gokui: dkSh("") + dkStar(32, 31, 2.2) + dkBurstL,
  hissatsu: dkSw("translate(-8 -10) scale(1.25)") + dkStar(50, 14, 2) + dkBurstL
});
const DK_INT_ICON = {
  a: dkSw("rotate(45 32 32)"), b: dkSh(""),
  s: '<path d="M14 30l18-18 18 18M32 12v42" stroke-width="5"/>',
  w: '<path d="M32 32c0-4 4-6 7-4s3 8-2 11-12 1-13-6 5-14 13-14 16 7 15 17-10 17-20 15" stroke-width="4"/>',
  p: dkDrop(32, 34, 3), c: dkHourglass, add: dkCard(""), sum: '<path d="M32 10v44M10 32h44" stroke-width="6"/>',
  h: dkHeart(""), x: '<path d="M14 14l36 36M50 14L14 50" stroke-width="6"/>', boom: '<circle cx="28" cy="38" r="18" fill="currentColor" fill-opacity=".3"/><circle cx="28" cy="38" r="18"/><path d="M40 24l8-8M48 16l4-6M52 18l6 0M46 8l0-4"/>', e: dkBolt("")
};
// 階ごとの背景（冒険の背景画像。無ければ色だけ）
const DK_BG = [[4, ["ruins", "village", "forest"]], [8, ["cave", "cellar"]], [12, ["canal", "harbor", "gate"]], [14, ["storm", "sea", "gate"]], [99, ["throne", "castle", "night_hall", "hall"]]];
function dkBgSrc(f, isle) {
  if (typeof RPG_BG === "undefined") return "";
  if (isle == null && typeof dk !== "undefined" && dk) isle = dk.isle;
  if (isle != null && DK_ISLES[isle]) { for (const k of DK_ISLES[isle].bg[f <= 6 ? 0 : 1]) if (RPG_BG[k]) return RPG_BG[k]; }
  for (const [mx, ks] of DK_BG) if (f <= mx) { for (const k of ks) if (RPG_BG[k]) return RPG_BG[k]; return ""; }
  return "";
}
const DK_KW = {
  "ひるみ": "与えるダメージが25%へる。ターンごとに1へる", "すき": "受けるダメージが50%ふえる。ターンごとに1へる", "もろい": "カードで得るブロックが25%へる。ターンごとに1へる",
  "毒": "ターンのはじめに、その数だけダメージ。そのあと1へる", "力": "攻撃のダメージがその数だけふえる", "堅さ": "カードで得るブロックがその数だけふえる",
  "ブロック": "次の自分の番まで、ダメージをその数だけ防ぐ", "使うと消える": "この戦いのあいだ、もう使えない", "消す": "この戦いのあいだ、もう使えない",
  "エネルギー": "カードを使うのに必要。毎ターン3もどる", "小刀": "0エネルギー。4ダメージ。使うと消える", "傷": "使えないカード。手札をふさぐ",
  "やけど": "使えないカード。ターンの終わりに手札にあると2ダメージ", "めまい": "使えないカード。ターンの終わりに手札にあると消える"
};
/* ---------- 演出（メガポケの fxFloat / fxImpact / fxAnim / fxRibbon をもとに強化） ---------- */
const dkLayer = () => $("dkFx");
const dkEl = t => t === "me" ? document.querySelector("#dk .dk-me") : document.querySelector(`#dk .dk-foe[data-i="${t}"] .dk-art`);
function dkFloat(el, text, cls) {
  if (!el) return; const r = el.getBoundingClientRect(); if (!r.width) return;
  const d = document.createElement("div"); d.className = "dk-float " + cls; d.textContent = text;
  d.style.left = (r.left + r.width / 2 + (Math.random() * 30 - 15)) + "px"; d.style.top = (r.top + r.height * 0.42) + "px";
  dkLayer().appendChild(d); setTimeout(() => d.remove(), 1350);
}
function dkImpact(el, big, color) {
  if (!el) return; const r = el.getBoundingClientRect(); if (!r.width) return;
  const d = document.createElement("div"); d.className = "dk-impact" + (big ? " big" : ""); if (color) d.style.setProperty("--c", color);
  d.style.left = (r.left + r.width / 2) + "px"; d.style.top = (r.top + r.height * 0.45) + "px"; d.innerHTML = "<i></i><b></b><s></s>";
  dkLayer().appendChild(d); setTimeout(() => d.remove(), 700);
}
function dkBurst(el, color, n) {
  if (!el) return; const r = el.getBoundingClientRect(); if (!r.width) return;
  const d = document.createElement("div"); d.className = "dk-burst"; d.style.left = (r.left + r.width / 2) + "px"; d.style.top = (r.top + r.height / 2) + "px"; d.style.setProperty("--c", color || "#ffcf6b");
  for (let k = 0; k < (n || 18); k++) { const s = document.createElement("i"), a = Math.random() * Math.PI * 2, v = 50 + Math.random() * 90; s.style.setProperty("--dx", Math.cos(a) * v + "px"); s.style.setProperty("--dy", Math.sin(a) * v + "px"); s.style.animationDelay = Math.random() * 80 + "ms"; d.appendChild(s); }
  dkLayer().appendChild(d); setTimeout(() => d.remove(), 1100);
}
function dkAnim(el, cls, ms) { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), ms || 700); }
function dkRibbon(text, cls) {
  const d = document.createElement("div"); d.className = "dk-ribbon " + (cls || ""); d.innerHTML = `<span><b>${esc(text)}</b></span>`;
  dkSnd(cls === "start" ? "start" : cls === "theirs" ? "theirTurn" : "turn");
  dkLayer().appendChild(d); setTimeout(() => d.remove(), 1550);
}
// 使ったカードが相手（技は自分）へ飛んでいく
function dkFly(hi, ti) {
  const src = document.querySelector(`#dkHand .dk-hc[data-h="${hi}"]`), to = ti != null ? dkEl(ti) : document.querySelector("#dk .dk-me");
  if (!src || !to) return;
  const a = src.getBoundingClientRect(), b = to.getBoundingClientRect(), c = src.firstElementChild.cloneNode(true);
  c.classList.add("dk-flying"); Object.assign(c.style, { left: a.left + "px", top: a.top + "px", width: a.width + "px", height: a.height + "px" });
  dkLayer().appendChild(c);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
  if (c.animate) c.animate([{ transform: "translate(0,-40px) scale(1.15)", opacity: 1 }, { transform: `translate(${dx * .55}px,${dy * .55 - 30}px) scale(.9) rotate(${dx > 0 ? 8 : -8}deg)`, opacity: 1, offset: .55 }, { transform: `translate(${dx}px,${dy}px) scale(.35)`, opacity: 0, filter: "brightness(2.5)" }], { duration: 380, easing: "cubic-bezier(.3,.7,.4,1)" });
  setTimeout(() => c.remove(), 400);
}
function dkFlush() {
  const q = dkFxQ; dkFxQ = [];
  for (const [k, t, n] of q) {
    const el = dkEl(t);
    if (k === "dmg") {
      dkFloat(el, n > 0 ? String(n) : "防いだ", n > 0 ? "dmg" + (n >= 15 ? " crit" : "") : "blk sm"); dkSnd(n > 0 ? "hit" : "block");
      if (n > 0) { dkImpact(el, n >= 15, t === "me" ? "#ff4d5e" : "#ff9a5c"); dkAnim(el, "dk-hit", 450); if (n >= 15 || t === "me") dkAnim($("dkMain"), "dk-shake", 400); if (t === "me") dkAnim($("dk"), "dk-hurt", 600); }
      else dkImpact(el, false, "#7fb0ff");
    }
    else if (k === "psn") { dkFloat(el, String(n), "psn"); dkSnd("status"); dkAnim(el, "dk-hit", 450); dkBurst(el, "#7ee08a", 10); }
    else if (k === "blk") { dkFloat(el, "+" + n, "blk sm"); dkSnd("block"); const s = t === "me" ? document.querySelector("#dk .dk-me .dk-shield") : document.querySelector(`#dk .dk-foe[data-i="${t}"] .dk-shield`); dkAnim(s, "dk-pop", 500); }
    else if (k === "heal") { dkFloat(el, "+" + n, "heal"); dkSnd("heal"); dkBurst(el, "#7ee08a", 12); }
    else if (k === "info") { dkFloat(el, n, "info sm"); dkSnd("status"); }
    else if (k === "ko") { dkSnd("ko"); dkBurst(el, "#ffcf6b", 26); dkImpact(el, true, "#fff1c2"); }
    else if (k === "lunge") { dkAnim(document.querySelector(`#dk .dk-foe[data-i="${t}"]`), "dk-lunge", 500); dkSnd("swoosh"); }
    else if (k === "ribbon") dkRibbon(t, n);
  }
}


/* ---------- 冒険の進行 ---------- */
function dkStart(isle) {
  if (!ready()) return;
  const m = dkMeta(); isle = isle || 0;
  if (dkIsleState(isle, m) !== "open") return;
  const kb = econ().koban;
  if (kb < DK_PLAY_COST) { toast("小判が足りません（あと" + (DK_PLAY_COST - kb) + "枚）"); sfx("ng"); return; }
  const max = DK_HP0 + m.hp * DK_HP_STEP;
  dk = { v: DK_VER, isle, floor: 0, hp: max, max, deck: [...Array(5).fill("utsu"), ...Array(4).fill("mamoru"), "fumikomi"], seen: [], path: [], boss: DK_ISLES[isle].boss, scr: "map", opts: dkeOpts(1) };
  patchDoc("game", v => { v.dk = v.dk || {}; v.dk.runs = (v.dk.runs || 0) + 1; v.spend = [...(v.spend || []), { kind: "card", id: "play", cost: DK_PLAY_COST, at: Date.now() }]; });
  sfx("coin"); dkOpen();
  dkStory(0, "pick");
}
// 物語。初めての所は必ず見る。読んだ所は「スキップ」でこの挑戦のあいだ飛ばせる
function dkStory(fi, then) {
  const seen = dkMeta().st[dk.isle];
  if (dk.skipSt && seen != null && fi <= seen) return dkThen(then);
  dk.scr = "story"; dk.stF = fi; dk.stThen = then; dkSave(); dkDraw();
}
function dkThen(t) {
  if (t === "pick") { dk.rew = dkeRewards(dkOwned(), false); dk.rewKind = "start"; dk.scr = "reward"; dkSave(); dkDraw(); if (!dk.rew.length) dkThen("map"); return; }
  if (t === "end") return dkEnd(true);
  dk.scr = "map"; dkSave(); dkDraw();
  if (dk.floor === 0) dkFx("ribbon", DK_ISLES[dk.isle].ja, "start");
}
function dkStoryDone(skip) {
  const fi = dk.stF, isle = dk.isle;
  patchDoc("game", v => { v.dk = v.dk || {}; v.dk.st = { ...(v.dk.st || {}) }; v.dk.st[isle] = Math.max(v.dk.st[isle] == null ? -1 : v.dk.st[isle], fi); });
  if (skip) dk.skipSt = 1;
  dkThen(dk.stThen);
}
const DK_NODE = { fight: ["戦い", "ふつうの敵"], elite: ["強敵", "勝つと最大HP+5"], rest: ["休む", "HPを3割回復"], shrine: ["祠", "カードを1枚外せる"], chest: ["宝箱", "めずらしいカードが入っている"], event: ["ふしぎな出来事", "何が起きるかは行ってみないとわからない"], boss: ["塔の主", "灯を取り戻す"] };
function dkGo(i) {
  const k = dk.opts[i]; if (!k) return;
  dk.floor++; (dk.path = dk.path || []).push(k);
  if (k === "rest") dk.scr = "rest";
  else if (k === "shrine") { dk.scr = "shrine"; dk.shMode = "rm"; }
  else if (k === "chest") { dk.rew = dkeRewards(dkOwned(), true); dk.rewKind = "chest"; dk.scr = "reward"; dkSnd("win"); }
  else if (k === "event") { dk.ev = dkR(DK_EVENTS.length); dk.scr = "event"; }
  else {
    dkFxQ = []; dkNew = 0; dkPend = null;
    dkeBattle(dk, k); dk.scr = "battle";
    dkFx("ribbon", k === "boss" ? DK_BOSSES[dk.boss].ja : k === "elite" ? "強敵" : "戦闘開始", "start");
  }
  dkSave(); dkDraw();
}
function dkNext() {
  dk.rew = null;
  if (dk.floor >= DK_FLOORS) return dkStory(DK_FLOORS + 1, "end");
  dk.opts = dkeOpts(dk.floor + 1); dkStory(dk.floor + 1, "map");
}
function dkEvent(o) {
  const E = DK_EVENTS[dk.ev];
  if (o === "heal") { dk.hp = Math.min(dk.max, dk.hp + Math.round(dk.max * 0.25)); dkSnd("heal"); return dkNext(); }
  if (o === "maxhp") { dk.max += 4; dk.hp += 4; dkSnd("heal"); return dkNext(); }
  if (o === "rare") { dk.hp = Math.max(1, dk.hp - 8); const hi = dkOwned().filter(id => DK_CARDS[id].r >= 2); dk.rew = hi.length ? dkShuffle(hi).slice(0, 3) : dkeRewards(dkOwned(), false); dk.rewKind = "event"; dk.scr = "reward"; dkSnd("hit"); dkSave(); return dkDraw(); }
  if (o === "card") { dk.rew = dkeRewards(dkOwned(), false); dk.rewKind = "event"; dk.scr = "reward"; dkSave(); return dkDraw(); }
  if (o === "swap" || o === "dup") { dk.scr = "shrine"; dk.shMode = o; dkSave(); return dkDraw(); }
  return dkNext();
}
function dkEnd(win) {
  const fl = dk.isle * DK_FLOORS + dk.floor, isle = dk.isle;
  const done = win ? dk.path : dk.path.slice(0, -1);
  const xp = Math.round((2 + done.reduce((s, k) => s + (DK_XP[k] || 0), 0)) * (1 + 0.5 * isle));
  const before = dkPassInfo(dkMeta().xp).tier, after = dkPassInfo(dkMeta().xp + xp).tier;
  dk.xpGot = xp; dk.newCards = DK_PASS.slice(before, after);
  patchDoc("game", v => { v.dk = v.dk || {}; v.dk.xp = (v.dk.xp || 0) + xp; });
  patchDoc("game", v => { v.dk = v.dk || {}; v.dk.best = Math.max(v.dk.best || 0, fl); if (win) { v.dk.wins = (v.dk.wins || 0) + 1; v.dk.clr = { ...(v.dk.clr || {}) }; v.dk.clr[isle] = (v.dk.clr[isle] || 0) + 1; } });
  dk.b = null; dk.scr = "end"; dk.win = win; dkPend = null; dkBusy = false;
  dkSnd(win ? "win" : "lose"); dkSave(); dkDraw();
}

/* ---------- 戦い（しくみは deck_engine.js。ここは操作と演出のタイミング） ---------- */
function dkPlay(hi, ti) {
  const B = dk && dk.b; if (!B || dkBusy) return;
  const id = B.hand[hi], c = DK_CARDS[id]; if (!c) return;
  if (c.c < 0) { toast("使えないカードです"); sfx("ng"); return; }
  if (c.c > B.en) { toast("エネルギーが足りません"); sfx("ng"); return; }
  const alive = dkeAlive(dk);
  if (dkeNeedsTgt(c) && ti == null) { if (alive.length === 1) ti = alive[0]; else { dkPend = hi; dkSnd("card"); dkDraw(); return; } }
  dkPend = null;
  dkFly(hi, dkeNeedsTgt(c) ? ti : null);
  dkSnd(c.t === "pow" ? "power" : "card");
  dkePlay(dk, hi, ti);
  dkDraw();
  if (!dkeAlive(dk).length) dkVictory(); else dkSave();
}
async function dkVictory() {
  dkBusy = true; dkDraw(); await dkWait(1100); dkBusy = false;
  if (!dk || !dk.b) return;
  const kind = dk.b.kind; dk.b = null; dkPend = null;
  dkSnd("win");
  if (kind === "boss") return dkStory(DK_FLOORS + 1, "end");
  if (kind === "elite") { dk.max += 5; dk.hp += 5; }
  dk.rew = dkeRewards(dkOwned(), kind === "elite"); dk.rewKind = kind;
  dk.scr = "reward"; dkSave(); dkDraw();
}
async function dkEndTurn() {
  const B = dk && dk.b; if (!B || dkBusy) return;
  dkBusy = true; dkPend = null;
  dkeEndTurn(dk);
  dkFx("ribbon", "相手の番", "theirs"); dkDraw(); await dkWait(1050);
  if (dk.hp <= 0) return dkEnd(false);
  const n = B.foes.length;
  for (let i = 0; i < n; i++) {
    const f = B.foes[i]; if (!f || f.hp <= 0 || dk.b !== B) continue;
    if (f.it && f.it.a) { dkFx("lunge", i); dkDraw(); await dkWait(260); }
    dkeFoeAct(dk, i); dkDraw(); await dkWait(650);
    if (dk.hp <= 0) return dkEnd(false);
  }
  if (dk.b !== B) { dkBusy = false; return; }
  if (!dkeAlive(dk).length) { dkBusy = false; return dkVictory(); }
  dkeRoundEnd(dk); dkBusy = false;
  if (dk.hp <= 0) return dkEnd(false);
  dkFx("ribbon", "あなたの番", ""); dkSave(); dkDraw();
}

/* ---------- 画面 ---------- */
function dkCardHtml(id, cls) {
  const c = DK_CARDS[id]; if (!c) return "";
  const tl = DK_TYPE[c.t] + (c.g && c.g !== "neu" && c.r > 0 ? "・" + DK_GROUP[c.g] : "");
  return `<div class="dkc t-${c.t} r${Math.max(0, c.r)}${c.r < 0 ? " tok" : ""}${cls ? " " + cls : ""}"><div class="dkc-in">
    <div class="dkc-name"><span>${esc(c.n)}</span></div>
    <div class="dkc-art">${dkSvg(DK_GLYPH[c.art] || "")}</div>
    <div class="dkc-type">${tl}</div>
    <div class="dkc-text"><span>${esc(dkDesc(c))}</span></div></div>
    ${c.c >= 0 ? `<i class="dkc-cost">${c.c}</i>` : ""}${c.r === 3 ? '<i class="dkc-foil"></i>' : ""}</div>`;
}
function dkBar(hp, max, blk, big) {
  return `<div class="dk-hpw${big ? " me" : ""}">${blk ? `<span class="dk-shield">${dkSvg(dkSh(""))}<b>${blk}</b></span>` : ""}<div class="dk-hp${blk ? " guard" : ""}"><i class="lag" style="width:${max ? Math.max(0, hp / max * 100) : 0}%"></i><i style="width:${max ? Math.max(0, hp / max * 100) : 0}%"></i><span>${hp}<small>/${max}</small></span></div></div>`;
}
function dkStat(o, foe) {
  const a = [];
  if (o.str) a.push(["力", o.str, o.str > 0 ? "up" : "dn"]); if (o.dex) a.push(["堅さ", o.dex, "up"]);
  if (o.weak) a.push(["ひるみ", o.weak, "dn"]); if (o.vuln) a.push(["すき", o.vuln, "dn"]); if (o.fr) a.push(["もろい", o.fr, "dn"]); if (o.psn) a.push(["毒", o.psn, "psn"]);
  if (foe) {
    if (o.thorns) a.push(["とげ", o.thorns, "pas"]); if (o.ritual) a.push(["成長", o.ritual, "pas"]); if (o.enrage) a.push(["技で怒る", o.enrage, "pas"]);
    if (o.curl) a.push(["丸まる", o.curl, "pas"]); if (o.split) a.push(["分裂", "", "pas"]); if (o.bombT) a.push(["爆発まで", o.bombT, "dn"]);
  }
  return `<div class="dk-st">${a.map(([k, n, c]) => `<span class="${c}">${k}<b>${n}</b></span>`).join("")}</div>`;
}
function dkIntentParts(f) {
  const m = f.it; if (!m || f.hp <= 0) return [];
  const p = [], dmg = m.a ? dkeFoeAtk(dk, f, m.a) : 0;
  if (m.split) return [["x", "", "分裂する"]];
  if (m.boom) return [["boom", dmg, `爆発して${dmg}ダメージ`]];
  if (m.a) p.push(["a", `${dmg}${(m.h || 1) > 1 ? "×" + m.h : ""}`, `${dmg}ダメージ${(m.h || 1) > 1 ? "を" + m.h + "回" : ""}${m.drain ? "（吸い取る）" : ""}`]);
  if (m.b) p.push(["b", m.b, "ブロック" + m.b]);
  if (m.s || m.sAll) p.push(["s", "", m.sAll ? "仲間全員の力+" + m.sAll : "力+" + m.s]);
  if (m.w || m.v || m.fr) p.push(["w", "", [m.w ? "ひるみ" + m.w : "", m.v ? "すき" + m.v : "", m.fr ? "もろい" + m.fr : ""].filter(Boolean).join("・")]);
  if (m.p) p.push(["p", m.p, "毒" + m.p]);
  if (m.add) p.push(["add", m.add[1], `「${DK_CARDS[m.add[0]].n}」を${m.add[1]}枚混ぜる`]);
  if (m.heal || m.healAll) p.push(["h", m.heal || m.healAll, (m.healAll ? "仲間を" : "") + (m.heal || m.healAll) + "回復"]);
  if (m.summon) p.push(["sum", m.summon, `仲間を${m.summon}体呼ぶ`]);
  if (m.enLoss) p.push(["e", "", "次のターンのエネルギー-" + m.enLoss]);
  if (m.charge) p.push(["c", "", "力をためている"]);
  return p;
}
function dkBattleHtml() {
  const B = dk.b, pend = dkPend != null, now = Date.now();
  const shown = B.foes.map((f, i) => [f, i]).filter(([f]) => { if (f.hp > 0) return true; if (!f.koAt) f.koAt = now; return now - f.koAt < 900; });
  const foes = shown.map(([f, i]) => {
    const src = typeof rpgMonSrc === "function" ? rpgMonSrc(f.mon) : "", ko = f.hp > 0 ? 0 : now - f.koAt;
    const ip = dkIntentParts(f), boss = f.src === "b";
    return `<div class="dk-foe${f.hp > 0 ? "" : " dying"}${pend && f.hp > 0 ? " tg" : ""}${f.big ? " big" : ""}${boss ? " boss" : ""}${f.minion ? " minion" : ""}" data-dk="foe" data-i="${i}" style="--d:${i * 0.4}s;--ko:-${ko}ms">
      <div class="dk-int">${ip.map(([k, n]) => `<span class="i${k}">${dkSvg(DK_INT_ICON[k])}${n !== "" ? `<b>${n}</b>` : ""}</span>`).join("")}</div>
      <div class="dk-art"><i class="dk-shadow"></i>${src ? `<img src="${src}" alt="">` : `<span class="dk-ph">${esc(f.name.slice(0, 1))}</span>`}${pend && f.hp > 0 ? '<i class="dk-aim"></i>' : ""}</div>
      <div class="dk-nm">${f.big ? `<em>${boss ? "主" : "強"}</em>` : ""}${esc(f.name)}</div>${dkBar(f.hp, f.max, f.blk)}${dkStat(f, true)}</div>`;
  }).join("");
  const enMax = 3 + (B.pw.enTurn || 0), pw = Object.entries(B.pw).filter(([, v]) => v);
  const anyPlay = B.hand.some(id => DK_CARDS[id].c >= 0 && DK_CARDS[id].c <= B.en);
  return `<div class="dk-top"><button type="button" class="dk-x" data-dk="close" aria-label="とじる"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      <div class="dk-floor"><small>階</small><b>${dk.floor}</b><i>/${DK_FLOORS}</i></div><div class="dk-turn">ターン ${B.turn}</div><button type="button" class="dk-deckb" data-dk="deck">${dkSvg('<rect x="14" y="10" width="26" height="36" rx="4"/><rect x="24" y="18" width="26" height="36" rx="4" fill="currentColor" fill-opacity=".25"/>')}<b>${dk.deck.length}</b></button></div>
    <div class="dk-foes n${shown.length}">${foes}</div>
    <div class="dk-me"><div class="dk-en${B.en ? "" : " zero"}"><i class="ring"></i><b>${B.en}</b><small>/${enMax}</small></div>
      <div class="dk-mebox">${dkBar(dk.hp, dk.max, B.blk, true)}<div class="dk-row2">${dkStat(B)}${pw.map(([k, v]) => `<span class="dk-pw" data-dk="pwinfo" data-k="${k}">${DK_PW_SHORT[k] || k}<b>${v}</b></span>`).join("")}</div></div></div>
    <div class="dk-bar"><button type="button" class="dk-pile" data-dk="pile" data-k="draw">${dkSvg('<rect x="16" y="10" width="32" height="44" rx="5" fill="currentColor" fill-opacity=".2"/><rect x="16" y="10" width="32" height="44" rx="5"/><path d="M24 24l8-6 8 6M32 18v26" stroke-opacity=".6"/>')}<b>${B.draw.length}</b></button>
      ${pend ? `<button type="button" class="dk-end ghost" data-dk="cancel">やめる</button>` : `<button type="button" class="dk-end${!anyPlay && !dkBusy ? " hot" : ""}" data-dk="end"${dkBusy ? " disabled" : ""}>ターン終了</button>`}
      <button type="button" class="dk-pile r" data-dk="pile" data-k="disc"><b>${B.disc.length}</b>${dkSvg('<rect x="16" y="10" width="32" height="44" rx="5" fill="currentColor" fill-opacity=".2"/><rect x="16" y="10" width="32" height="44" rx="5"/><path d="M24 40l8 6 8-6M32 46V20" stroke-opacity=".6"/>')}</button></div>
    <div class="dk-hint">${pend ? "相手をえらぶ" : B.turn === 1 && dk.floor <= 1 ? "上にスワイプで使う・長押しで拡大・敵を押すと次の行動" : ""}</div>
    <div class="dk-hand" id="dkHand"></div>`;
}
function dkHead() {
  return `<div class="dk-top"><button type="button" class="dk-x" data-dk="close" aria-label="とじる"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    <div class="dk-floor"><small>階</small><b>${dk.floor}</b><i>/${DK_FLOORS}</i></div><div class="dk-hpmini">${dkBar(dk.hp, dk.max, 0)}</div>
    <button type="button" class="dk-deckb" data-dk="deck">${dkSvg('<rect x="14" y="10" width="26" height="36" rx="4"/><rect x="24" y="18" width="26" height="36" rx="4" fill="currentColor" fill-opacity=".25"/>')}<b>${dk.deck.length}</b></button></div>`;
}
function dkMapHtml() {
  const nf = dk.floor + 1, path = dk.path || [], rows = [];
  for (let f = DK_FLOORS; f >= 1; f--) {
    const k = f < nf ? path[f - 1] : f === DK_FLOORS ? "boss" : null;
    const cls = f < nf ? "done" : f === nf ? "now" : "next";
    rows.push(`<div class="dk-mrow ${cls}${f === DK_FLOORS ? " top" : ""}"><span class="fl">${f}</span><i class="nd${k ? " k-" + k : ""}">${k ? dkSvg(DK_NODE_ICON[k]) : f === nf ? "" : "?"}</i></div>`);
  }
  const bossSrc = typeof rpgMonSrc === "function" ? rpgMonSrc(DK_BOSSES[dk.boss].mon) : "";
  return dkHead() + `<div class="dk-pane dk-map">
    <div class="dk-mcol"><div class="dk-path">${rows.join("")}</div></div>
    <div class="dk-choose"><div class="dk-bossbox">${bossSrc ? `<img src="${bossSrc}" alt="">` : ""}<div><small>${DK_ISLES[dk.isle].ja}・${DK_FLOORS}階の塔の主</small><b>${esc(DK_BOSSES[dk.boss].ja)}</b></div></div>
      <div class="dk-h">${nf}階<small>${nf === DK_FLOORS ? "塔の主がいる" : "どちらへ進む？"}</small><button type="button" class="dk-storyb" data-dk="restory">この階の話</button></div>
      <div class="dk-opts">${dk.opts.map((k, i) => `<button type="button" class="dk-opt o-${k}" data-dk="go" data-i="${i}" style="--d:${i * 90}ms"><i>${dkSvg(DK_NODE_ICON[k])}</i><b>${DK_NODE[k][0]}</b><small>${DK_NODE[k][1]}</small></button>`).join("")}</div></div></div>`;
}
function dkScreenHtml() {
  if (dk.scr === "map") return dkMapHtml();
  if (dk.scr === "reward") {
    const r = dk.rew || [];
    const RT = { start: "相棒のカード", chest: "宝箱", event: DK_EVENTS[dk.ev] ? DK_EVENTS[dk.ev].ja : "" }[dk.rewKind] || "勝利";
    return dkHead() + `<div class="dk-pane dk-rew"><div class="dk-rays"></div><div class="dk-h glow">${RT}</div>${dk.rewKind === "elite" ? `<div class="dk-gain">最大HP <b>+5</b></div>` : ""}
      ${r.length ? `<p class="dk-p">${dk.rewKind === "start" ? "最初のデッキに1枚入れて出発する" : "1枚えらんでデッキに入れる"}</p><div class="dk-pick">${r.map((id, i) => `<button type="button" data-dk="take" data-id="${id}" style="--d:${i * 120}ms">${dkCardHtml(id)}</button>`).join("")}</div>` : `<p class="dk-p">ここで選べるのは、小判で買ったカードだけです。</p>`}
      <button type="button" class="dk-link" data-dk="skip">${r.length ? "入れない" : "次へ"}</button></div>`;
  }
  if (dk.scr === "rest") {
    const hl = Math.min(Math.round(dk.max * 0.3), dk.max - dk.hp);
    return dkHead() + `<div class="dk-pane dk-camp"><div class="dk-fire">${dkSvg(DK_NODE_ICON.rest)}<i></i><i></i><i></i></div><div class="dk-h">たき火</div><p class="dk-p">ひと休みして、HPを<b>${hl}</b>回復する</p><button type="button" class="dk-go" data-dk="rest">休む</button></div>`;
  }
  if (dk.scr === "shrine") {
    const md = dk.shMode || "rm", lock = md === "rm" && dk.deck.length <= 5;
    const T = { rm: ["祠", "外すカードを1枚えらぶ" + (lock ? "（これ以上は外せません）" : ""), "外さない"], swap: ["旅の商人", "取りかえるカードを1枚えらぶ", "やめる"], dup: ["くもった鏡", "写すカードを1枚えらぶ", "やめる"] }[md];
    return dkHead() + `<div class="dk-pane"><div class="dk-sicon">${dkSvg(DK_NODE_ICON[md === "rm" ? "shrine" : "event"])}</div><div class="dk-h">${T[0]}</div><p class="dk-p">${T[1]}</p>
      <div class="dk-list">${dk.deck.map((id, i) => `<button type="button" data-dk="rm" data-i="${i}"${lock ? " disabled" : ""}>${dkCardHtml(id)}</button>`).join("")}</div>
      <button type="button" class="dk-link" data-dk="skip">${T[2]}</button></div>`;
  }
  if (dk.scr === "event") {
    const E = DK_EVENTS[dk.ev];
    return dkHead() + `<div class="dk-pane dk-evp"><div class="dk-sicon">${dkSvg(DK_NODE_ICON.event)}</div><div class="dk-h">${esc(E.ja)}</div><p class="dk-p">${esc(E.txt)}</p>
      <div class="dk-evo">${E.opt.map(([k, l]) => `<button type="button" class="dk-opt" data-dk="ev" data-k="${k}"><b>${esc(l)}</b></button>`).join("")}</div></div>`;
  }
  if (dk.scr === "story") {
    const fi = dk.stF, seen = dkMeta().st[dk.isle], read = seen != null && fi <= seen, I = DK_ISLES[dk.isle];
    const lab = fi === 0 ? I.ja : fi > DK_FLOORS ? "灯がともった" : fi + "階";
    return `<div class="dk-pane dk-story"><div class="dk-stisle">${esc(I.ja)}</div><div class="dk-h">${lab}</div><p class="dk-sttxt">${esc(DK_STORY[dk.isle][fi] || "")}</p>
      <button type="button" class="dk-go" data-dk="stok">${fi > DK_FLOORS ? "島をあとにする" : "進む"}</button>${read && fi <= DK_FLOORS ? `<button type="button" class="dk-link" data-dk="stskip">読んだ話はスキップ</button>` : ""}</div>`;
  }
  if (dk.scr === "deck" || dk.scr === "pile") {
    const B = dk.b, list = dk.scr === "deck" ? dk.deck : dk.pileK === "draw" ? B.draw : B.disc;
    const title = dk.scr === "deck" ? "デッキ" : dk.pileK === "draw" ? "山札（順番は秘密）" : "捨て札";
    return dkHead() + `<div class="dk-pane"><div class="dk-h">${title}<small>${list.length}枚</small></div><div class="dk-list">${list.slice().sort((a, b) => DK_CARDS[a].c - DK_CARDS[b].c || a.localeCompare(b)).map(id => `<button type="button" data-dk="zoom" data-id="${id}">${dkCardHtml(id)}</button>`).join("")}</div><button type="button" class="dk-link" data-dk="back">もどる</button></div>`;
  }
  if (dk.scr === "end") {
    return `<div class="dk-pane dk-endp ${dk.win ? "win" : "lose"}"><div class="dk-rays"></div>${dk.win ? `<div class="dk-crown">${dkSvg(DK_NODE_ICON.boss)}</div>` : ""}
      <div class="dk-h big">${dk.win ? "灯がともった" : "力尽きた"}</div>
      <p class="dk-p">${dk.win ? esc(DK_ISLES[dk.isle].ja) + "の" + esc(DK_BOSSES[dk.boss].ja) + "をたおした" + (DK_ISLES[dk.isle + 1] ? "。次は" + esc(DK_ISLES[dk.isle + 1].ja) + "（船賃" + DK_SHIP_COST + "小判）" : "") : esc(DK_ISLES[dk.isle].ja) + " " + dk.floor + "階まで到達"}</p>
      <div class="dk-endst"><span><b>${dk.floor}</b>到達</span><span><b>${dk.deck.length}</b>デッキ</span><span><b>+${dk.xpGot || 0}</b>道の経験値</span></div>
      ${(dk.newCards || []).length ? `<p class="dk-p">灯守の道で新しいカードが使えるようになった</p><div class="dk-pick">${dk.newCards.map(id => `<button type="button" data-dk="zoom" data-id="${id}">${dkCardHtml(id)}</button>`).join("")}</div>` : ""}
      <button type="button" class="dk-go" data-dk="done">もどる</button></div>`;
  }
  return "";
}
function dkDraw() {
  const o = $("dk"); if (!o || o.hidden || !dk) return;
  const main = $("dkMain"), prev = main.dataset.scr;
  main.className = "dk-main s-" + dk.scr;
  main.innerHTML = dk.scr === "battle" && dk.b ? dkBattleHtml() : dkScreenHtml();
  if (prev !== dk.scr) { main.dataset.scr = dk.scr; dkAnim(main, "dk-enter", 450); }
  const bg = dkBgSrc(dk.floor || 1);
  o.style.setProperty("--scene", bg ? `url('${bg}')` : "none");
  o.classList.toggle("boss", !!(dk.b && dk.b.kind === "boss"));
  if (dk.scr === "battle" && dk.b) dkHandDom(); else dkNew = 0;
  requestAnimationFrame(dkFlush);
  // 倒れる演出が終わったら描き直して消す
  if (dk.b && dk.b.foes.some(f => f.hp <= 0 && f.koAt && Date.now() - f.koAt < 900)) { clearTimeout(dkDraw.t); dkDraw.t = setTimeout(() => { if (!dkBusy) dkDraw(); }, 950); }
}
function dkHandDom() {
  const row = $("dkHand"), B = dk.b; if (!row) return;
  const mid = (B.hand.length - 1) / 2, fresh = dkNew; dkNew = 0;
  B.hand.forEach((id, hi) => {
    const c = DK_CARDS[id], playable = !dkBusy && c.c >= 0 && c.c <= B.en;
    const div = document.createElement("div");
    div.className = "dk-hc" + (playable ? " playable" : "") + (dkPend === hi ? " pend" : "");
    div.dataset.h = hi;
    const off = hi - mid;
    div.style.setProperty("--rot", `${off * 3.2}deg`); div.style.setProperty("--lift", `${Math.min(12, off * off * 1.6)}px`); div.style.zIndex = hi + 1;
    div.innerHTML = dkCardHtml(id);
    if (hi >= B.hand.length - fresh) { div.classList.add("deal"); div.style.animationDelay = (hi - (B.hand.length - fresh)) * 70 + "ms"; }
    const doPlay = () => { if (dkPend === hi) { dkPend = null; dkDraw(); return; } if (playable) dkPlay(hi); else if (!dkBusy) { toast(c.c < 0 ? "使えないカードです" : "エネルギーが足りません"); sfx("ng"); dkAnim(div, "dk-no", 400); } };
    div.addEventListener("click", () => doPlay());
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      div.title = "右クリックで拡大";
      div.addEventListener("contextmenu", e => { e.preventDefault(); dkView(id); });
    }
    let y0 = null, swiped = false, shown = false, timer = null;
    const stop = () => { if (timer) { clearTimeout(timer); timer = null; } };
    div.addEventListener("touchstart", e => {
      y0 = e.touches[0].clientY; swiped = false; div.classList.add("lifted"); stop();
      timer = setTimeout(() => { timer = null; if (y0 !== null && !swiped) { dkView(id); shown = true; } }, 400);
    }, { passive: true });
    div.addEventListener("touchmove", e => {
      if (y0 === null) return; e.preventDefault();
      const dy = e.touches[0].clientY - y0;
      if (Math.abs(dy) > 10) stop();
      if (playable && dy < -40) { if (!swiped) { swiped = true; div.classList.add("swiping"); if (shown) { dkView(null); shown = false; } } }
      else if (swiped) { swiped = false; div.classList.remove("swiping"); }
    }, { passive: false });
    div.addEventListener("touchend", e => {
      div.classList.remove("lifted", "swiping"); y0 = null; stop();
      if (shown) { dkView(null); shown = false; }
      e.preventDefault();
      if (swiped) { swiped = false; doPlay(); }
    });
    div.addEventListener("touchcancel", () => { div.classList.remove("lifted", "swiping"); y0 = null; swiped = false; stop(); if (shown) { dkView(null); shown = false; } });
    row.appendChild(div);
  });
  const cs = row.children;
  if (cs.length > 1) {
    const w = cs[0].offsetWidth, avail = row.clientWidth - 8;
    if (w > 0 && avail > 0) { const step = Math.max(w * 0.32, Math.min(w * 0.88, (avail - w) / (cs.length - 1))); for (let i = 1; i < cs.length; i++) cs[i].style.marginLeft = (step - w) + "px"; }
  }
}
function dkView(id) {
  const v = $("dkView"); if (!v) return;
  if (!id) { v.hidden = true; return; }
  const c = DK_CARDS[id], d = dkDesc(c), kws = Object.keys(DK_KW).filter(k => d.includes(k));
  v.innerHTML = dkCardHtml(id, "zoom") + (kws.length ? `<div class="dk-kw">${kws.map(k => `<p><b>${k}</b>${DK_KW[k]}</p>`).join("")}</div>` : "");
  v.hidden = false;
}
function dkOpen() {
  let o = $("dk");
  if (!o) {
    o = document.createElement("div"); o.id = "dk"; o.setAttribute("role", "dialog"); o.setAttribute("aria-label", "カードの塔");
    o.innerHTML = `<div class="dk-scene"><div class="dk-sky"></div><div class="dk-embers">${Array.from({ length: 16 }, () => `<i style="left:${Math.random() * 100}%;animation-delay:-${(Math.random() * 9).toFixed(1)}s;animation-duration:${(6 + Math.random() * 6).toFixed(1)}s;--s:${(0.5 + Math.random()).toFixed(2)}"></i>`).join("")}</div></div><div id="dkMain"></div><div id="dkView" class="dk-view" hidden></div><div id="dkFx" class="dk-fxl"></div>`;
    document.body.appendChild(o);
  }
  o.hidden = false; document.body.classList.add("dk-on"); dkDraw();
}
function dkClose() { const o = $("dk"); if (o) o.hidden = true; document.body.classList.remove("dk-on"); dkView(null); dkSave(); if (typeof renderRPG === "function") renderRPG(); }


/* ---------- 入口（冒険タブの「カード」） ---------- */
function dkLobbyHtml() {
  dkLoad();
  const m = dkMeta(), kb = econ().koban, lv = dkLvNow(), ids = Object.keys(DK_CARDS).filter(id => DK_CARDS[id].r > 0);
  const own = ids.filter(id => dkHas(id, m, lv)).length, cost = dkHpCost(m.hp);
  if (dkIsleSel < 0) { dkIsleSel = 0; DK_ISLES.forEach((_, i) => { if (dkIsleState(i, m) !== "lock") dkIsleSel = i; }); }
  const RJ = ["すべて", "ふつう", "めずらしい", "伝説"], GO = ["", "psn", "str", "blk", "exh", "spd", "neu"];
  const list = ids.filter(id => !DK_FREE.includes(id) && (!dkShopR || DK_CARDS[id].r === dkShopR) && (!dkShopG || DK_CARDS[id].g === dkShopG))
    .sort((a, b) => DK_CARDS[a].r - DK_CARDS[b].r || GO.indexOf(DK_CARDS[a].g) - GO.indexOf(DK_CARDS[b].g) || DK_CARDS[a].c - DK_CARDS[b].c);
  const shop = list.map(id => {
    const has = dkHas(id, m, lv), p = dkPrice(id), lvn = dkPassOf(id);
    const tag = has ? `<span class="dk-owned">${dkSvg('<path d="M14 33l12 12 24-26" stroke-width="6"/>')}${DK_FREE.includes(id) ? "最初から" : m.own[id] ? "所持" : "道の" + lvn + "段"}</span>`
      : `<button type="button" class="dk-buy${kb < p ? " short" : ""}" data-dk="buy" data-id="${id}"><i class="kb"></i>${p}</button>${lvn ? `<small class="dk-lvn">道の${lvn}段で手に入る</small>` : ""}`;
    return `<div class="dk-item${has ? " own" : ""}"><button type="button" class="dk-cardb" data-dk="zoom" data-id="${id}">${dkCardHtml(id)}${lvn ? `<i class="dk-pmark">道<b>${lvn}</b></i>` : ""}</button>${tag}</div>`;
  }).join("");
  const I = DK_ISLES[dkIsleSel], st = dkIsleState(dkIsleSel, m), cont = dk && dk.scr !== "end";
  const isles = DK_ISLES.map((x, i) => { const s2 = dkIsleState(i, m); return `<button type="button" class="dk-isl ${s2}" data-dk="isle" data-i="${i}" aria-pressed="${dkIsleSel === i}"><b>${i + 1}</b><small>${s2 === "lock" ? "？？？" : esc(x.ja)}</small>${m.clr[i] ? '<i class="lit"></i>' : ""}</button>`; }).join("");
  const bg = dkBgSrc(DK_FLOORS, dkIsleSel);
  const btn = cont ? `<button type="button" class="dk-go" data-dk="start">つづきから<small>${esc(DK_ISLES[dk.isle || 0].ja)} ${dk.floor}階</small></button><button type="button" class="dk-link" data-dk="quit">この挑戦をやめる</button>`
    : st === "open" ? `<button type="button" class="dk-go" data-dk="start" data-i="${dkIsleSel}">塔にのぼる<small><i class="kb"></i>${DK_PLAY_COST}</small></button>`
    : st === "ship" ? `<button type="button" class="dk-go ship" data-dk="ship" data-i="${dkIsleSel}">船で渡る<small><i class="kb"></i>${DK_SHIP_COST}</small></button>`
    : `<p class="dk-lockp">${esc(DK_ISLES[dkIsleSel - 1].ja)}の灯をともすと、船が出る</p>`;
  return `<div class="dk-lobby">
    <div class="dk-hero"${bg ? ` style="--hero:url('${bg}')"` : ""}>
      <div class="dk-htxt"><div class="dk-title">${st === "lock" ? "霧の向こう" : esc(I.ja)}</div><div class="dk-sub">${st === "lock" ? "まだ見えない島" : `塔の主：${esc(DK_BOSSES[I.boss].ja)}${m.clr[dkIsleSel] ? `・灯をともした回数 ${m.clr[dkIsleSel]}` : ""}`}</div></div>
      <div class="dk-isles">${isles}</div>
      <div class="dk-stats"><span><b>${own}</b>使えるカード</span><span><b>${m.runs}</b>挑戦</span><span><b>${Object.keys(m.clr).length}</b>/${DK_ISLES.length} 灯</span></div>
      ${btn}</div>
    ${dkPassHtml(m)}
    <div class="dk-up"><i class="dk-upi">${dkSvg('<path d="M32 54C14 42 6 32 6 21A12 12 0 0132 14a12 12 0 0126 7c0 11-8 21-26 33z" fill="currentColor" fill-opacity=".3"/><path d="M32 54C14 42 6 32 6 21A12 12 0 0132 14a12 12 0 0126 7c0 11-8 21-26 33z"/>')}</i><div><b>体力</b><small>最大HP ${DK_HP0 + m.hp * DK_HP_STEP}${m.hp < DK_HP_MAX ? ` → <em>${DK_HP0 + (m.hp + 1) * DK_HP_STEP}</em>` : ""}</small><div class="dk-lv">${Array.from({ length: DK_HP_MAX }, (_, k) => `<i class="${k < m.hp ? "on" : ""}"></i>`).join("")}</div></div>${m.hp >= DK_HP_MAX ? `<span class="dk-owned">最大</span>` : `<button type="button" class="dk-buy${kb < cost ? " short" : ""}" data-dk="hpup"><i class="kb"></i>${cost}</button>`}</div>
    <div class="dk-shead"><b>カード</b><small>${own}/${ids.length}</small><div class="dk-own"><i style="width:${own / ids.length * 100}%"></i></div></div>
    <p class="dk-shopnote">塔で手に入るのは、使えるカードだけ。強い島ほど、めずらしいカードがないと勝てない。</p>
    <div class="dk-rtabs">${RJ.map((l, r) => `<button type="button" data-dk="shopr" data-i="${r}" aria-pressed="${dkShopR === r}">${l}</button>`).join("")}</div>
    <div class="dk-gtabs">${GO.map(g => `<button type="button" data-dk="shopg" data-k="${g}" aria-pressed="${dkShopG === g}" class="g-${g || "all"}">${g ? DK_GROUP[g] : "全系統"}</button>`).join("")}</div>
    <div class="dk-shop">${shop || `<p class="note">この条件のカードはありません</p>`}</div></div>`;
}
function dkPassHtml(m) {
  const P = dkPassInfo(m.xp), nx = DK_PASS[P.tier];
  setTimeout(() => { const t = $("dkTrack"), n = t && (t.querySelector(".next") || t.lastElementChild); if (t && n) t.scrollLeft = Math.max(0, n.offsetLeft - 60); }, 0);
  const track = DK_PASS.map((id, i) => { const t = i + 1, got = t <= P.tier; return `<button type="button" class="dk-tier${got ? " got" : ""}${t === P.tier + 1 ? " next" : ""}${t % 5 === 0 ? " big" : ""}" data-dk="zoom" data-id="${id}"><small>${t}</small>${dkCardHtml(id)}</button>`; }).join("");
  return `<div class="dk-pass"><div class="dk-phead"><b>灯守の道</b><span>${P.tier}<small>/${DK_PASS.length}段</small></span></div>
    <div class="dk-pbar"><i style="width:${P.need ? P.cur / P.need * 100 : 100}%"></i></div>
    <p class="dk-pnote">${nx ? `塔で戦うと経験値がたまる。次の段まで ${P.need - P.cur}。次は「${esc(DK_CARDS[nx].n)}」` : "すべての段をのぼりきった"}</p>
    <div class="dk-track" id="dkTrack">${track}</div></div>`;
}
// 道で手に入るカードは、先に買うと2倍の値段
const dkPrice = id => DK_PRICE[DK_CARDS[id].r] * (dkPassOf(id) ? 2 : 1);
function dkShip(i) {
  if (!ready()) return;
  if (dkIsleState(i) !== "ship") return;
  const kb = econ().koban;
  if (kb < DK_SHIP_COST) { toast("小判が足りません（あと" + (DK_SHIP_COST - kb) + "枚）"); sfx("ng"); return; }
  patchDoc("game", v => { v.dk = v.dk || {}; v.dk.ship = { ...(v.dk.ship || {}), [i]: Date.now() }; v.spend = [...(v.spend || []), { kind: "card", id: "ship" + i, cost: DK_SHIP_COST, at: Date.now() }]; });
  sfx("coin"); toast(DK_ISLES[i].ja + "への船が出る");
}
function dkBuy(id) {
  if (!ready()) return;
  const c = DK_CARDS[id]; if (!c || c.r < 1 || dkHas(id)) return;
  const cost = dkPrice(id), kb = econ().koban;
  if (kb < cost) { toast("小判が足りません（あと" + (cost - kb) + "枚）"); sfx("ng"); return; }
  patchDoc("game", v => { v.dk = v.dk || {}; v.dk.own = { ...(v.dk.own || {}), [id]: Date.now() }; v.spend = [...(v.spend || []), { kind: "card", id, cost, at: Date.now() }]; });
  sfx("coin"); toast("「" + c.n + "」を手に入れた");
}
function dkHpUp() {
  if (!ready()) return;
  const lv = dkMeta().hp; if (lv >= DK_HP_MAX) return;
  const cost = dkHpCost(lv), kb = econ().koban;
  if (kb < cost) { toast("小判が足りません（あと" + (cost - kb) + "枚）"); sfx("ng"); return; }
  patchDoc("game", v => { v.dk = v.dk || {}; v.dk.hp = (v.dk.hp || 0) + 1; v.spend = [...(v.spend || []), { kind: "card", id: "hp", cost, at: Date.now() }]; });
  sfx("coin"); toast("最大HPが" + (DK_HP0 + (lv + 1) * DK_HP_STEP) + "になった");
}
function dkOpenView(id) {
  let v = $("dkLobbyView");
  if (!v) { v = document.createElement("div"); v.id = "dkLobbyView"; v.className = "dk-view solo"; document.body.appendChild(v); v.addEventListener("click", () => { v.hidden = true; }); }
  const c = DK_CARDS[id], d = dkDesc(c), kws = Object.keys(DK_KW).filter(k => d.includes(k));
  v.innerHTML = dkCardHtml(id, "zoom") + (kws.length ? `<div class="dk-kw">${kws.map(k => `<p><b>${k}</b>${DK_KW[k]}</p>`).join("")}</div>` : "");
  v.hidden = false;
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-dk]"); if (!b || b.disabled) return;
  const k = b.dataset.dk, i = +b.dataset.i;
  if (k === "start") { dkLoad(); if (dk) dkOpen(); else dkStart(i || 0); return; }
  if (k === "ship") return dkShip(i);
  if (k === "isle") { dkIsleSel = i; sfx("tap"); return renderRPG(); }
  if (k === "quit") { if (confirm("いまの挑戦をやめますか？（払った小判は戻りません）")) { if (dk && dk.scr !== "end") { const fl = (dk.isle || 0) * DK_FLOORS + dk.floor; patchDoc("game", v => { v.dk = v.dk || {}; v.dk.best = Math.max(v.dk.best || 0, fl); }); } dk = null; dkSave(); renderRPG(); } return; }
  if (k === "buy") return dkBuy(b.dataset.id);
  if (k === "hpup") return dkHpUp();
  if (k === "shopr") { dkShopR = i; sfx("tap"); return renderRPG(); }
  if (k === "shopg") { dkShopG = b.dataset.k; sfx("tap"); return renderRPG(); }
  if (k === "zoom") { if (!$("dk") || $("dk").hidden) dkOpenView(b.dataset.id); else dkView(b.dataset.id); return; }
  if (!dk) return;
  if (k === "close") return dkClose();
  if (k === "go") return dkGo(i);
  if (k === "end") return dkEndTurn();
  if (k === "cancel") { dkPend = null; return dkDraw(); }
  if (k === "foe") {
    const f = dk.b && dk.b.foes[i]; if (!f || f.hp <= 0) return;
    if (dkPend != null) return dkPlay(dkPend, i);
    const ip = dkIntentParts(f); toast(f.name + "：次は " + (ip.map(x => x[2]).join("・") || "様子見")); return;
  }
  if (k === "pwinfo") { const fn = DK_PW[b.dataset.k]; if (fn && dk.b) toast(fn(dk.b.pw[b.dataset.k])); return; }
  if (k === "pile") { if (dkBusy) return; dk.back = dk.scr; dk.pileK = b.dataset.k; dk.scr = "pile"; return dkDraw(); }
  if (k === "take") { dk.deck.push(b.dataset.id); dkSnd("card"); return dk.rewKind === "start" && dk.scr === "reward" ? (dk.rewKind = "", dkThen("map")) : dkNext(); }
  if (k === "skip") return dk.scr === "reward" && dk.rewKind === "start" ? (dk.rewKind = "", dkThen("map")) : dkNext();
  if (k === "ev") return dkEvent(b.dataset.k);
  if (k === "stok") return dkStoryDone(false);
  if (k === "stskip") return dkStoryDone(true);
  if (k === "restory") { dk.scr = "story"; dk.stF = dk.floor + 1; dk.stThen = "map"; return dkDraw(); }
  if (k === "rest") { const hl = Math.min(Math.round(dk.max * 0.3), dk.max - dk.hp); dk.hp += hl; dkSnd("heal"); return dkNext(); }
  if (k === "rm") {
    const md = dk.shMode || "rm";
    if (md === "rm" && dk.deck.length > 5) { dk.deck.splice(i, 1); dkSnd("swoosh"); }
    else if (md === "swap") { const pool = dkOwned().filter(id => id !== dk.deck[i]); if (pool.length) { const nw = pool[dkR(pool.length)]; dk.deck[i] = nw; toast("「" + DK_CARDS[nw].n + "」になった"); dkSnd("card"); } }
    else if (md === "dup") { dk.deck.push(dk.deck[i]); dkSnd("card"); }
    dk.shMode = "rm"; return dkNext();
  }
  if (k === "deck") { if (dkBusy) return; dk.back = dk.scr; dk.scr = "deck"; return dkDraw(); }
  if (k === "back") { dk.scr = dk.back || "map"; return dkDraw(); }
  if (k === "done") { dk = null; dkSave(); return dkClose(); }
});
document.addEventListener("click", e => { if (e.target.closest("#dkView")) dkView(null); });
