/* ---------- カードの塔（ローグライクのカードバトル） ----------
   カードは小判で買う。塔の中ではカードは増えない（報酬は「買ったカード」の中からだけ出る）。
   手札の操作（長押しで拡大・上スワイプで使う・右クリックで拡大）と演出・効果音はメガポケから移植。 */
const DK_MON_JA = ["", "よだれスライム", "かげコウモリ", "灰オオカミ", "どくろ牛", "宝箱おばけ", "嵐の亡霊", "鉄のガーゴイル", "こけのインプ", "からゴブリン", "とげカブト",
  "深海のクラーケン", "歯車グモ", "氷のサメ", "やみクラゲ", "ひすいの飛竜", "水晶の牙", "あわ玉", "ほのおのトーテム", "おくりものゴーレム", "霜の翼",
  "リーフスプライト", "見張りフクロウ", "つるヘビ", "ルビーハート", "ひトカゲ", "おのイノシシ", "羽根グリフォン", "石のゾウ", "ぼうしモグラ", "ミントおばけ",
  "さびた戦車", "ぼうしウサギ", "いばらハリネズミ", "風のウナギ", "くもガエル", "岩フクロウ", "あおい竜", "溶岩ガエル", "しおクラゲ", "マグマスライム",
  "根っこの魔女", "ワニガエル", "キノコの賢者", "波の精", "花ガメ", "切り株のエント", "花びらの妖精", "庭のオーガ", "むらさきヒドラ", "ブタの荒くれ",
  "ちびゴースト", "あおガラス", "どろドーム", "よろいガニ", "人食い草", "まるのみ魚", "こけトカゲ", "葉っぱカマキリ", "ほうたいウサギ", "赤オニ",
  "まぼろしの織り手", "かみなり蛾", "キノコの魔道士", "カラスの騎士", "長老の大樹", "星のクマ", "金のクジラ", "ガラスのオオカミ", "ちょうちんアンコウ", "ねんどゴーレム",
  "すすネコ", "夜の竜", "ドリルカタツムリ", "ほねの巫女", "氷の火の玉", "ヤドカリ", "ほのおのミミズ", "こけイモムシ", "ネオンカマキリ", "紅の獣",
  "松ガエルの王", "氷のヘビ", "バラの精", "エメラルドのガーゴイル", "刃トカゲ", "月の魔女", "ほのおのしっぽ", "あおい竜王", "ツノカブト", "つるのクラーケン",
  "ふたごガエル", "ほのおの鳥", "水晶の石碑", "氷のゴーレム", "うろこの獣", "子ギツネ", "岩ナメクジ", "すずラクダ", "鉄の騎士", "かみなりライオン",
  "氷河の巨人", "からくり仮面", "ハンマーグマ", "かかし", "あやつり人形", "いくさ太鼓", "もふもふ獣", "信号あたま", "かごネコ", "にんじんウサギ"];

// r: 0=最初のデッキ（買えない） 1〜3=レア度（値段は DK_PRICE）
const DK_CARDS = {
  utsu: { n: "打つ", c: 1, t: "atk", r: 0, dmg: 6, d: "6ダメージ" },
  mamoru: { n: "守る", c: 1, t: "skl", r: 0, blk: 5, d: "ブロック5" },
  fumikomi: { n: "踏み込み", c: 2, t: "atk", r: 0, dmg: 8, vuln: 2, d: "8ダメージ。すき2" },
  nidan: { n: "二段斬り", c: 1, t: "atk", r: 1, dmg: 5, hits: 2, d: "5ダメージを2回" },
  teppeki: { n: "鉄壁", c: 2, t: "skl", r: 1, blk: 12, d: "ブロック12" },
  ukenagashi: { n: "受け流し", c: 1, t: "skl", r: 1, blk: 6, draw: 1, d: "ブロック6。1枚引く" },
  ashibarai: { n: "足払い", c: 1, t: "atk", r: 1, dmg: 7, weak: 2, d: "7ダメージ。ひるみ2" },
  dokuha: { n: "毒の刃", c: 1, t: "atk", r: 1, dmg: 4, psn: 3, d: "4ダメージ。毒3" },
  nagi: { n: "なぎ払い", c: 1, t: "atk", r: 1, dmg: 8, all: true, d: "全員に8ダメージ" },
  taiatari: { n: "体当たり", c: 1, t: "atk", r: 1, sp: "slam", d: "ブロックと同じダメージ" },
  teate: { n: "手当て", c: 1, t: "skl", r: 1, heal: 6, ex: true, d: "6回復。使うと消える" },
  hitoiki: { n: "一息", c: 0, t: "skl", r: 1, blk: 3, draw: 1, d: "ブロック3。1枚引く" },
  kiai: { n: "気合い", c: 1, t: "pow", r: 2, str: 2, d: "力+2" },
  renda: { n: "連打", c: 1, t: "atk", r: 2, dmg: 3, hits: 3, d: "3ダメージを3回" },
  shuchu: { n: "集中", c: 0, t: "skl", r: 2, en: 2, ex: true, d: "エネルギー+2。使うと消える" },
  zenryoku: { n: "全力の一撃", c: 2, t: "atk", r: 2, dmg: 20, d: "20ダメージ" },
  dokugiri: { n: "毒霧", c: 1, t: "skl", r: 2, psn: 4, all: true, d: "全員に毒4" },
  tate: { n: "盾の構え", c: 1, t: "pow", r: 2, pw: "blk", pv: 4, d: "毎ターン、ブロック4" },
  mikiri: { n: "見切り", c: 1, t: "skl", r: 2, blk: 6, weak: 1, d: "ブロック6。ひるみ1" },
  yomi: { n: "読み", c: 1, t: "skl", r: 2, draw: 3, d: "3枚引く" },
  hangeki: { n: "反撃", c: 1, t: "atk", r: 2, dmg: 6, blk: 6, d: "6ダメージ。ブロック6" },
  dotou: { n: "怒涛", c: 2, t: "atk", r: 3, dmg: 7, hits: 3, d: "7ダメージを3回" },
  fukutsu: { n: "不屈", c: 2, t: "pow", r: 3, pw: "en", pv: 1, d: "毎ターン、エネルギー+1" },
  moudoku: { n: "猛毒", c: 1, t: "skl", r: 3, sp: "dbl", ex: true, d: "毒を2倍にする。使うと消える" },
  kongo: { n: "金剛の構え", c: 2, t: "skl", r: 3, blk: 30, ex: true, d: "ブロック30。使うと消える" },
  suitori: { n: "吸い取り", c: 2, t: "atk", r: 3, dmg: 12, sp: "drain", ex: true, d: "12ダメージ。与えた分回復。使うと消える" },
  senken: { n: "先見", c: 1, t: "pow", r: 3, pw: "draw", pv: 1, d: "毎ターン、1枚多く引く" },
  kakusei: { n: "覚醒", c: 1, t: "skl", r: 3, str: 3, ex: true, d: "力+3。使うと消える" },
  toge: { n: "とげの鎧", c: 1, t: "pow", r: 3, pw: "thorns", pv: 3, d: "攻撃されるたび3ダメージ返す" }
};
const DK_PRICE = [0, 150, 300, 600];
const DK_FLOORS = 15, DK_HP0 = 60, DK_HP_STEP = 5, DK_HP_MAX = 10;
const DK_KEY = "kr-dk-run";
const DK_TYPE = { atk: "攻撃", skl: "技", pow: "能力" };
const DK_ICON = {
  atk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 3.5l6 6-9 9-3-3zM8.5 15.5l-4 4M6 13l5 5"/></svg>',
  skl: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/></svg>',
  pow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17l-6.1 3.4 1.5-6.8L2.2 9l6.9-.7z"/></svg>'
};

let dk = null, dkBusy = false, dkPend = null, dkFxQ = [];
const dkR = n => Math.floor(Math.random() * n);
const dkShuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = dkR(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const dkWait = ms => new Promise(r => setTimeout(r, ms));
function dkMeta() { const g = (S.game && S.game.dk) || {}; return { own: g.own || {}, hp: g.hp || 0, best: g.best || 0, runs: g.runs || 0, wins: g.wins || 0 }; }
function dkLoad() { if (dk) return; try { dk = JSON.parse(localStorage.getItem(DK_KEY) || "null"); } catch (e) { dk = null; } }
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
  boss: '<path d="M8 48l4-28 12 12 8-18 8 18 12-12 4 28z" fill="currentColor" fill-opacity=".3"/><path d="M8 48l4-28 12 12 8-18 8 18 12-12 4 28zM8 56h48"/><circle cx="32" cy="38" r="3" fill="currentColor"/>'
};
const DK_INT_ICON = {
  a: dkSw("rotate(45 32 32)"), b: dkSh(""),
  s: '<path d="M14 30l18-18 18 18M32 12v42" stroke-width="5"/>',
  w: '<path d="M32 32c0-4 4-6 7-4s3 8-2 11-12 1-13-6 5-14 13-14 16 7 15 17-10 17-20 15" stroke-width="4"/>',
  p: dkDrop(32, 34, 3)
};
// 階ごとの背景（冒険の背景画像。無ければ色だけ）
const DK_BG = [[4, ["ruins", "village", "forest"]], [8, ["cave", "cellar"]], [12, ["canal", "harbor", "gate"]], [14, ["storm", "sea", "gate"]], [99, ["throne", "castle", "night_hall", "hall"]]];
function dkBgSrc(f) {
  if (typeof RPG_BG === "undefined") return "";
  for (const [mx, ks] of DK_BG) if (f <= mx) { for (const k of ks) if (RPG_BG[k]) return RPG_BG[k]; return ""; }
  return "";
}
const DK_KW = { "ひるみ": "与えるダメージが25%へる。ターンごとに1へる", "すき": "受けるダメージが50%ふえる。ターンごとに1へる", "毒": "ターンのはじめに、その数だけダメージ。そのあと1へる", "力": "攻撃のダメージがその数だけふえる", "ブロック": "次の自分の番まで、ダメージをその数だけ防ぐ", "使うと消える": "この戦いのあいだ、もう使えない", "エネルギー": "カードを使うのに必要。毎ターン3もどる" };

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
const dkFx = (...a) => dkFxQ.push(a);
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
function dkStart() {
  if (!ready()) return;
  const m = dkMeta(), max = DK_HP0 + m.hp * DK_HP_STEP;
  dk = { floor: 0, hp: max, max, deck: [...Array(5).fill("utsu"), ...Array(4).fill("mamoru"), "fumikomi"], seen: [], path: [], scr: "map", opts: dkOpts(1) };
  patchDoc("game", v => { v.dk = v.dk || {}; v.dk.runs = (v.dk.runs || 0) + 1; });
  dkSave(); dkOpen(); dkFx("ribbon", "1階から", "start"); dkDraw();
}
function dkOpts(f) {
  if (f >= DK_FLOORS) return ["boss"];
  if (f === 1) return ["fight", "fight"];
  const pick = () => { const r = Math.random(); if (f >= 4 && r < 0.18) return "elite"; if (f >= 4 && r < 0.34) return "rest"; if (f >= 3 && r < 0.46) return "shrine"; return "fight"; };
  const a = pick(); let b = pick(), g = 0;
  while (b === a && a !== "fight" && g++ < 6) b = pick();
  return [a, b];
}
const DK_NODE = { fight: ["戦い", "ふつうの敵"], elite: ["強敵", "勝つと最大HP+5"], rest: ["休む", "HPを3割回復"], shrine: ["祠", "カードを1枚外せる"], boss: ["塔の主", "最後の戦い"] };
function dkGo(i) {
  const k = dk.opts[i]; if (!k) return;
  dk.floor++; (dk.path = dk.path || []).push(k);
  if (k === "rest") dk.scr = "rest";
  else if (k === "shrine") dk.scr = "shrine";
  else dkBattle(k);
  dkSave(); dkDraw();
}
function dkNext() {
  if (dk.floor >= DK_FLOORS) return dkEnd(true);
  dk.opts = dkOpts(dk.floor + 1); dk.scr = "map"; dk.rew = null; dkSave(); dkDraw();
}
function dkEnd(win) {
  const fl = dk.floor;
  patchDoc("game", v => { v.dk = v.dk || {}; v.dk.best = Math.max(v.dk.best || 0, fl); if (win) v.dk.wins = (v.dk.wins || 0) + 1; });
  dk.b = null; dk.scr = "end"; dk.win = win; dkPend = null;
  dkSnd(win ? "win" : "lose"); dkSave(); dkDraw();
}

/* ---------- 戦い ---------- */
function dkFoe(f, kind, mon) {
  let hp = 16 + f * 4.2 + dkR(7), atk = 5 + f * 0.75;
  if (kind === "elite") { hp *= 1.9; atk *= 1.3; }
  if (kind === "pair") { hp *= 0.6; atk *= 0.7; }
  if (kind === "boss") { hp = 190; atk = 15; }
  hp = Math.round(hp);
  return { mon, name: DK_MON_JA[mon] || "？", hp, max: hp, blk: 0, str: 0, weak: 0, vuln: 0, psn: 0, atk: Math.round(atk), ai: kind === "boss" ? "boss" : ["brute", "guard", "hex", "rage", "venom"][dkR(5)], step: kind === "boss" ? 0 : dkR(3), big: kind === "boss" || kind === "elite" };
}
function dkIntent(f) {
  const A = f.atk, P = {
    brute: [{ a: A }, { a: A }, { a: Math.round(A * 1.6) }],
    guard: [{ b: Math.round(A * 1.2), a: Math.round(A * 0.6) }, { a: A }],
    hex: [{ w: 2, v: 1 }, { a: A }, { a: Math.round(A * 0.6), h: 2 }],
    rage: [{ s: 2, b: Math.round(A * 0.5) }, { a: A }, { a: A }],
    venom: [{ a: Math.round(A * 0.6), p: 3 }, { a: A }],
    boss: [{ s: 3, b: 15 }, { a: 6, h: 3 }, { a: Math.round(A * 1.8) }, { w: 2, v: 2, a: 8 }, { a: A }]
  }[f.ai];
  return P[f.step % P.length];
}
function dkBattle(kind) {
  const f = dk.floor, foes = [], all = Array.from({ length: DK_MON_JA.length - 1 }, (_, i) => i + 1);
  const pickMon = pool => { let c = pool.filter(m => !dk.seen.includes(m)); if (!c.length) c = pool; const m = c[dkR(c.length)]; dk.seen.push(m); return m; };
  if (kind === "boss") foes.push(dkFoe(f, "boss", pickMon([88, 101, 99, 65, 60, 72, 100])));
  else if (kind === "elite") foes.push(dkFoe(f, "elite", pickMon(all)));
  else if (f >= 3 && Math.random() < 0.4) foes.push(dkFoe(f, "pair", pickMon(all)), dkFoe(f, "pair", pickMon(all)));
  else foes.push(dkFoe(f, "fight", pickMon(all)));
  dk.b = { kind, foes, blk: 0, en: 0, str: 0, weak: 0, vuln: 0, psn: 0, pw: {}, draw: dkShuffle(dk.deck.slice()), hand: [], disc: [], exh: [], turn: 0 };
  dk.scr = "battle"; dkPend = null;
  dkTurnStart();
}
const dkAlive = () => dk.b.foes.map((f, i) => f.hp > 0 ? i : -1).filter(i => i >= 0);
const dkCalc = (base, weak, vuln) => Math.max(0, Math.floor(base * (weak > 0 ? 0.75 : 1) * (vuln > 0 ? 1.5 : 1)));
function dkDrawN(n) {
  const B = dk.b;
  for (let k = 0; k < n; k++) {
    if (B.hand.length >= 10) break;
    if (!B.draw.length) { if (!B.disc.length) break; B.draw = dkShuffle(B.disc); B.disc = []; }
    B.hand.push(B.draw.pop()); dkNew++;
  }
}
function dkTurnStart() {
  const B = dk.b; B.turn++; B.blk = 0;
  if (B.psn > 0) { dk.hp = Math.max(0, dk.hp - B.psn); dkFx("psn", "me", B.psn); B.psn--; if (dk.hp <= 0) return dkEnd(false); }
  B.en = 3 + (B.pw.en || 0);
  if (B.pw.blk) { B.blk += B.pw.blk; dkFx("blk", "me", B.pw.blk); }
  dkDrawN(5 + (B.pw.draw || 0));
  for (const f of B.foes) if (f.hp > 0) f.it = dkIntent(f);
  dkFx("ribbon", B.turn === 1 ? (B.kind === "boss" ? "塔の主" : B.kind === "elite" ? "強敵" : "戦闘開始") : "あなたの番", B.turn === 1 ? "start" : "");
  dkSave();
}
function dkHitFoe(i, n) {
  const f = dk.b.foes[i]; if (f.hp <= 0) return 0;
  const bl = Math.min(f.blk, n); f.blk -= bl; const d = Math.min(f.hp, n - bl); f.hp -= d;
  dkFx("dmg", i, n - bl);
  if (f.hp <= 0) dkFx("ko", i);
  return d;
}
function dkHurtMe(n, f) {
  const B = dk.b, bl = Math.min(B.blk, n); B.blk -= bl; const d = n - bl;
  dk.hp = Math.max(0, dk.hp - d); dkFx("dmg", "me", d);
  if (B.pw.thorns && f && f.hp > 0) { const i = B.foes.indexOf(f); dkHitFoe(i, B.pw.thorns); }
}
const dkNeedsTgt = c => !c.all && (c.t === "atk" || c.weak || c.vuln || c.psn || c.sp === "dbl");
function dkPlay(hi, ti) {
  const B = dk.b; if (!B || dkBusy) return;
  const id = B.hand[hi], c = DK_CARDS[id]; if (!c) return;
  if (c.c > B.en) { toast("エネルギーが足りません"); sfx("ng"); return; }
  const alive = dkAlive();
  if (dkNeedsTgt(c) && ti == null) { if (alive.length === 1) ti = alive[0]; else { dkPend = hi; dkSnd("card"); dkDraw(); return; } }
  dkPend = null;
  dkFly(hi, c.t === "atk" || dkNeedsTgt(c) ? (c.all ? null : ti) : null);
  B.en -= c.c; B.hand.splice(hi, 1);
  const tg = c.all ? alive : ti != null ? [ti] : [];
  dkSnd(c.t === "pow" ? "power" : "card");
  if (c.blk) { B.blk += c.blk; dkFx("blk", "me", c.blk); }
  if (c.dmg || c.sp === "slam") {
    const base = (c.sp === "slam" ? B.blk : c.dmg) + B.str; let dealt = 0;
    for (let h = 0; h < (c.hits || 1); h++) for (const i of tg) dealt += dkHitFoe(i, dkCalc(base, B.weak, B.foes[i].vuln));
    if (c.sp === "drain" && dealt) { const hl = Math.min(dealt, dk.max - dk.hp); dk.hp += hl; if (hl) dkFx("heal", "me", hl); }
  }
  for (const i of tg) {
    const f = B.foes[i]; if (f.hp <= 0) continue;
    if (c.weak) { f.weak += c.weak; dkFx("info", i, "ひるみ" + c.weak); }
    if (c.vuln) { f.vuln += c.vuln; dkFx("info", i, "すき" + c.vuln); }
    if (c.psn) { f.psn += c.psn; dkFx("info", i, "毒" + c.psn); }
    if (c.sp === "dbl" && f.psn) { f.psn *= 2; dkFx("info", i, "毒" + f.psn); }
  }
  if (c.str) { B.str += c.str; dkFx("info", "me", "力+" + c.str); }
  if (c.en) { B.en += c.en; dkFx("info", "me", "エネルギー+" + c.en); }
  if (c.heal) { const hl = Math.min(c.heal, dk.max - dk.hp); dk.hp += hl; dkFx("heal", "me", hl); }
  if (c.pw) B.pw[c.pw] = (B.pw[c.pw] || 0) + c.pv;
  if (c.draw) dkDrawN(c.draw);
  (c.t === "pow" || c.ex ? B.exh : B.disc).push(id);
  dkDraw();
  if (!dkAlive().length) dkVictory(); else dkSave();
}
async function dkVictory() {
  dkBusy = true; dkDraw(); await dkWait(1100); dkBusy = false;
  if (!dk || !dk.b) return;
  const kind = dk.b.kind; dk.b = null; dkPend = null;
  dkSnd("win");
  if (kind === "boss") return dkEnd(true);
  if (kind === "elite") { dk.max += 5; dk.hp += 5; }
  const pool = Object.keys(dkMeta().own).filter(id => DK_CARDS[id]);
  dk.rew = dkShuffle(pool).slice(0, 3); dk.rewKind = kind;
  dk.scr = "reward"; dkSave(); dkDraw();
}
async function dkEndTurn() {
  const B = dk && dk.b; if (!B || dkBusy) return;
  dkBusy = true; dkPend = null;
  B.disc.push(...B.hand); B.hand = [];
  B.weak = Math.max(0, B.weak - 1); B.vuln = Math.max(0, B.vuln - 1);
  dkFx("ribbon", "相手の番", "theirs"); dkDraw(); await dkWait(1100);
  for (const [i, f] of B.foes.entries()) {
    if (f.hp <= 0 || dk.b !== B) continue;
    f.blk = 0;
    if (f.psn > 0) {
      const d = Math.min(f.hp, f.psn); f.hp -= d; dkFx("psn", i, d); f.psn--;
      if (f.hp <= 0) dkFx("ko", i);
      dkDraw(); await dkWait(550); if (f.hp <= 0) continue;
    }
    const it = f.it || dkIntent(f);
    if (it.s) { f.str += it.s; dkFx("info", i, "力+" + it.s); }
    if (it.b) { f.blk += it.b; dkFx("blk", i, it.b); }
    if (it.w) { B.weak += it.w; dkFx("info", "me", "ひるみ" + it.w); }
    if (it.v) { B.vuln += it.v; dkFx("info", "me", "すき" + it.v); }
    if (it.p) { B.psn += it.p; dkFx("info", "me", "毒" + it.p); }
    if (it.a) {
      dkFx("lunge", i); dkDraw(); await dkWait(260);
      for (let h = 0; h < (it.h || 1); h++) {
        dkHurtMe(dkCalc(it.a + f.str, f.weak, B.vuln), f); dkDraw();
        if (dk.hp <= 0) break;
        if ((it.h || 1) > 1) await dkWait(280);
      }
    }
    f.weak = Math.max(0, f.weak - 1); f.vuln = Math.max(0, f.vuln - 1); f.step++;
    dkDraw(); await dkWait(650);
    if (dk.hp <= 0) { dkBusy = false; return dkEnd(false); }
  }
  dkBusy = false;
  if (dk.b !== B) return;
  if (!dkAlive().length) return dkVictory();
  dkTurnStart(); dkDraw();
}

/* ---------- 画面 ---------- */
function dkCardHtml(id, cls) {
  const c = DK_CARDS[id]; if (!c) return "";
  return `<div class="dkc t-${c.t} r${c.r}${cls ? " " + cls : ""}"><div class="dkc-in">
    <div class="dkc-name"><span>${esc(c.n)}</span></div>
    <div class="dkc-art">${dkSvg(DK_GLYPH[id] || "")}</div>
    <div class="dkc-type">${DK_TYPE[c.t]}</div>
    <div class="dkc-text"><span>${esc(c.d)}</span></div></div>
    <i class="dkc-cost">${c.c}</i>${c.r === 3 ? '<i class="dkc-foil"></i>' : ""}</div>`;
}
function dkBar(hp, max, blk, big) {
  return `<div class="dk-hpw${big ? " me" : ""}">${blk ? `<span class="dk-shield">${dkSvg(dkSh(""))}<b>${blk}</b></span>` : ""}<div class="dk-hp${blk ? " guard" : ""}"><i class="lag" style="width:${max ? Math.max(0, hp / max * 100) : 0}%"></i><i style="width:${max ? Math.max(0, hp / max * 100) : 0}%"></i><span>${hp}<small>/${max}</small></span></div></div>`;
}
function dkStat(o) {
  const a = []; if (o.str) a.push(["力", o.str, "up"]); if (o.weak) a.push(["ひるみ", o.weak, "dn"]); if (o.vuln) a.push(["すき", o.vuln, "dn"]); if (o.psn) a.push(["毒", o.psn, "psn"]);
  return `<div class="dk-st">${a.map(([k, n, c]) => `<span class="${c}">${k}<b>${n}</b></span>`).join("")}</div>`;
}
function dkIntentParts(f) {
  const it = f.it; if (!it || f.hp <= 0) return [];
  const B = dk.b, p = [];
  if (it.a) p.push(["a", `${dkCalc(it.a + f.str, f.weak, B.vuln)}${(it.h || 1) > 1 ? "×" + it.h : ""}`, `${dkCalc(it.a + f.str, f.weak, B.vuln)}ダメージ${(it.h || 1) > 1 ? "を" + it.h + "回" : ""}`]);
  if (it.b) p.push(["b", it.b, "ブロック" + it.b]);
  if (it.s) p.push(["s", "", "力+" + it.s]);
  if (it.w || it.v) p.push(["w", "", [it.w ? "ひるみ" + it.w : "", it.v ? "すき" + it.v : ""].filter(Boolean).join("・")]);
  if (it.p) p.push(["p", it.p, "毒" + it.p]);
  return p;
}
function dkBattleHtml() {
  const B = dk.b, pend = dkPend != null;
  const foes = B.foes.map((f, i) => {
    const src = typeof rpgMonSrc === "function" ? rpgMonSrc(f.mon) : "";
    let st = "", ko = 0;
    if (f.hp <= 0) { if (!f.koAt) f.koAt = Date.now(); ko = Date.now() - f.koAt; st = ko < 900 ? " dying" : " dead"; }
    const ip = dkIntentParts(f);
    return `<div class="dk-foe${st}${pend && f.hp > 0 ? " tg" : ""}${f.big ? " big" : ""}${B.kind === "boss" ? " boss" : ""}" data-dk="foe" data-i="${i}" style="--d:${i * 0.4}s;--ko:-${ko}ms">
      <div class="dk-int">${ip.map(([k, n]) => `<span class="i${k}">${dkSvg(DK_INT_ICON[k])}${n !== "" ? `<b>${n}</b>` : ""}</span>`).join("")}</div>
      <div class="dk-art"><i class="dk-shadow"></i>${src ? `<img src="${src}" alt="">` : `<span class="dk-ph">${esc(f.name.slice(0, 1))}</span>`}${pend && f.hp > 0 ? '<i class="dk-aim"></i>' : ""}</div>
      <div class="dk-nm">${f.big ? `<em>${B.kind === "boss" ? "主" : "強"}</em>` : ""}${esc(f.name)}</div>${dkBar(f.hp, f.max, f.blk)}${dkStat(f)}</div>`;
  }).join("");
  const enMax = 3 + (B.pw.en || 0), pw = Object.entries(B.pw).filter(([, v]) => v);
  const PWJ = { blk: ["盾", "毎ターン ブロック"], en: ["不屈", "毎ターン エネルギー"], draw: ["先見", "毎ターン 引く枚数"], thorns: ["とげ", "受けると返す"] };
  const anyPlay = B.hand.some(id => DK_CARDS[id].c <= B.en);
  return `<div class="dk-top"><button type="button" class="dk-x" data-dk="close" aria-label="とじる"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      <div class="dk-floor"><small>階</small><b>${dk.floor}</b><i>/${DK_FLOORS}</i></div><div class="dk-turn">ターン ${B.turn}</div><button type="button" class="dk-deckb" data-dk="deck">${dkSvg('<rect x="14" y="10" width="26" height="36" rx="4"/><rect x="24" y="18" width="26" height="36" rx="4" fill="currentColor" fill-opacity=".25"/>')}<b>${dk.deck.length}</b></button></div>
    <div class="dk-foes n${B.foes.length}">${foes}</div>
    <div class="dk-me"><div class="dk-en${B.en ? "" : " zero"}"><i class="ring"></i><b>${B.en}</b><small>/${enMax}</small></div>
      <div class="dk-mebox">${dkBar(dk.hp, dk.max, B.blk, true)}<div class="dk-row2">${dkStat(B)}${pw.map(([k, v]) => `<span class="dk-pw" title="${PWJ[k][1]}">${PWJ[k][0]}<b>${v}</b></span>`).join("")}</div></div></div>
    <div class="dk-bar"><span class="dk-pile">${dkSvg('<rect x="16" y="10" width="32" height="44" rx="5" fill="currentColor" fill-opacity=".2"/><rect x="16" y="10" width="32" height="44" rx="5"/><path d="M24 24l8-6 8 6M32 18v26" stroke-opacity=".6"/>')}<b>${B.draw.length}</b></span>
      ${pend ? `<button type="button" class="dk-end ghost" data-dk="cancel">やめる</button>` : `<button type="button" class="dk-end${!anyPlay && !dkBusy ? " hot" : ""}" data-dk="end"${dkBusy ? " disabled" : ""}>ターン終了</button>`}
      <span class="dk-pile r"><b>${B.disc.length}</b>${dkSvg('<rect x="16" y="10" width="32" height="44" rx="5" fill="currentColor" fill-opacity=".2"/><rect x="16" y="10" width="32" height="44" rx="5"/><path d="M24 40l8 6 8-6M32 46V20" stroke-opacity=".6"/>')}</span></div>
    <div class="dk-hint">${pend ? "相手をえらぶ" : B.turn === 1 && dk.floor <= 1 ? "上にスワイプで使う・長押しで拡大" : ""}</div>
    <div class="dk-hand" id="dkHand"></div>`;
}
function dkHead() {
  return `<div class="dk-top"><button type="button" class="dk-x" data-dk="close" aria-label="とじる"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    <div class="dk-floor"><small>階</small><b>${dk.floor}</b><i>/${DK_FLOORS}</i></div><div class="dk-hpmini">${dkBar(dk.hp, dk.max, 0)}</div>
    <button type="button" class="dk-deckb" data-dk="deck">${dkSvg('<rect x="14" y="10" width="26" height="36" rx="4"/><rect x="24" y="18" width="26" height="36" rx="4" fill="currentColor" fill-opacity=".25"/>')}<b>${dk.deck.length}</b></button></div>`;
}
function dkMapHtml() {
  const nf = dk.floor + 1, path = dk.path || [];
  const rows = [];
  for (let f = DK_FLOORS; f >= 1; f--) {
    const k = f < nf ? path[f - 1] : f === DK_FLOORS ? "boss" : null;
    const cls = f < nf ? "done" : f === nf ? "now" : "next";
    rows.push(`<div class="dk-mrow ${cls}${f === DK_FLOORS ? " top" : ""}"><span class="fl">${f}</span><i class="nd${k ? " k-" + k : ""}">${k ? dkSvg(DK_NODE_ICON[k]) : f === nf ? "" : "?"}</i></div>`);
  }
  return dkHead() + `<div class="dk-pane dk-map">
    <div class="dk-mcol"><div class="dk-path">${rows.join("")}</div></div>
    <div class="dk-choose"><div class="dk-h">${nf}階<small>${nf === DK_FLOORS ? "塔の主がいる" : "どちらへ進む？"}</small></div>
      <div class="dk-opts">${dk.opts.map((k, i) => `<button type="button" class="dk-opt o-${k}" data-dk="go" data-i="${i}" style="--d:${i * 90}ms"><i>${dkSvg(DK_NODE_ICON[k])}</i><b>${DK_NODE[k][0]}</b><small>${DK_NODE[k][1]}</small></button>`).join("")}</div></div></div>`;
}
function dkScreenHtml() {
  if (dk.scr === "map") return dkMapHtml();
  if (dk.scr === "reward") {
    const r = dk.rew || [];
    return dkHead() + `<div class="dk-pane dk-rew"><div class="dk-rays"></div><div class="dk-h glow">勝利</div>${dk.rewKind === "elite" ? `<div class="dk-gain">最大HP <b>+5</b></div>` : ""}
      ${r.length ? `<p class="dk-p">1枚えらんでデッキに入れる</p><div class="dk-pick">${r.map((id, i) => `<button type="button" data-dk="take" data-id="${id}" style="--d:${i * 120}ms">${dkCardHtml(id)}</button>`).join("")}</div>` : `<p class="dk-p">ここで選べるのは、小判で買ったカードだけです。</p>`}
      <button type="button" class="dk-link" data-dk="skip">${r.length ? "入れない" : "次へ"}</button></div>`;
  }
  if (dk.scr === "rest") {
    const hl = Math.min(Math.round(dk.max * 0.3), dk.max - dk.hp);
    return dkHead() + `<div class="dk-pane dk-camp"><div class="dk-fire">${dkSvg(DK_NODE_ICON.rest)}<i></i><i></i><i></i></div><div class="dk-h">たき火</div><p class="dk-p">ひと休みして、HPを<b>${hl}</b>回復する</p><button type="button" class="dk-go" data-dk="rest">休む</button></div>`;
  }
  if (dk.scr === "shrine") {
    return dkHead() + `<div class="dk-pane"><div class="dk-sicon">${dkSvg(DK_NODE_ICON.shrine)}</div><div class="dk-h">祠</div><p class="dk-p">外すカードを1枚えらぶ${dk.deck.length <= 5 ? "（これ以上は外せません）" : ""}</p>
      <div class="dk-list">${dk.deck.map((id, i) => `<button type="button" data-dk="rm" data-i="${i}"${dk.deck.length <= 5 ? " disabled" : ""}>${dkCardHtml(id)}</button>`).join("")}</div>
      <button type="button" class="dk-link" data-dk="skip">外さない</button></div>`;
  }
  if (dk.scr === "deck") {
    return dkHead() + `<div class="dk-pane"><div class="dk-h">デッキ<small>${dk.deck.length}枚</small></div><div class="dk-list">${dk.deck.slice().sort((a, b) => DK_CARDS[a].c - DK_CARDS[b].c || a.localeCompare(b)).map(id => `<button type="button" data-dk="zoom" data-id="${id}">${dkCardHtml(id)}</button>`).join("")}</div><button type="button" class="dk-link" data-dk="back">もどる</button></div>`;
  }
  if (dk.scr === "end") {
    return `<div class="dk-pane dk-endp ${dk.win ? "win" : "lose"}"><div class="dk-rays"></div>${dk.win ? `<div class="dk-crown">${dkSvg(DK_NODE_ICON.boss)}</div>` : ""}
      <div class="dk-h big">${dk.win ? "制覇" : "力尽きた"}</div>
      <p class="dk-p">${dk.win ? DK_FLOORS + "階の塔の主をたおした" : dk.floor + "階まで到達"}</p>
      <div class="dk-endst"><span><b>${dk.floor}</b>到達</span><span><b>${dk.deck.length}</b>デッキ</span><span><b>${Math.max(dkMeta().best, dk.floor)}</b>最高</span></div>
      <button type="button" class="dk-go" data-dk="done">もどる</button></div>`;
  }
  return "";
}
let dkNew = 0;
function dkDraw() {
  const o = $("dk"); if (!o || o.hidden || !dk) return;
  const main = $("dkMain"), prev = main.dataset.scr;
  main.className = "dk-main s-" + dk.scr;
  main.innerHTML = dk.scr === "battle" && dk.b ? dkBattleHtml() : dkScreenHtml();
  if (prev !== dk.scr) { main.dataset.scr = dk.scr; dkAnim(main, "dk-enter", 450); }
  const bg = dkBgSrc(dk.floor || 1);
  o.style.setProperty("--scene", bg ? `url('${bg}')` : "none");
  o.classList.toggle("boss", !!(dk.b && dk.b.kind === "boss"));
  if (dk.scr === "battle" && dk.b) dkHandDom();
  requestAnimationFrame(dkFlush);
}
// 手札（メガポケの手札操作：長押しで拡大、上スワイプで使う、マウスはクリックで使う・右クリックで拡大）
function dkHandDom() {
  const row = $("dkHand"), B = dk.b; if (!row) return;
  const mid = (B.hand.length - 1) / 2, fresh = dkNew; dkNew = 0;
  B.hand.forEach((id, hi) => {
    const c = DK_CARDS[id], playable = !dkBusy && c.c <= B.en;
    const div = document.createElement("div");
    div.className = "dk-hc" + (playable ? " playable" : "") + (dkPend === hi ? " pend" : "");
    div.dataset.h = hi;
    const off = hi - mid;
    div.style.setProperty("--rot", `${off * 3.2}deg`); div.style.setProperty("--lift", `${Math.min(12, off * off * 1.6)}px`); div.style.zIndex = hi + 1;
    div.innerHTML = dkCardHtml(id);
    if (hi >= B.hand.length - fresh) { div.classList.add("deal"); div.style.animationDelay = (hi - (B.hand.length - fresh)) * 70 + "ms"; }
    const doPlay = () => { if (dkPend === hi) { dkPend = null; dkDraw(); return; } if (playable) dkPlay(hi); else if (!dkBusy) { toast("エネルギーが足りません"); sfx("ng"); dkAnim(div, "dk-no", 400); } };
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
  const c = DK_CARDS[id], kws = Object.keys(DK_KW).filter(k => c.d.includes(k) || (k === "エネルギー" && c.en));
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
let dkShopR = 0;
function dkLobbyHtml() {
  dkLoad();
  const m = dkMeta(), kb = econ().koban, ids = Object.keys(DK_CARDS).filter(id => DK_CARDS[id].r > 0);
  const own = ids.filter(id => m.own[id]).length, cost = dkHpCost(m.hp);
  const RJ = ["すべて", "ふつう", "めずらしい", "伝説"];
  const shop = ids.filter(id => !dkShopR || DK_CARDS[id].r === dkShopR).sort((a, b) => DK_CARDS[a].r - DK_CARDS[b].r).map(id => {
    const has = m.own[id], p = DK_PRICE[DK_CARDS[id].r];
    return `<div class="dk-item${has ? " own" : ""}"><button type="button" class="dk-cardb" data-dk="zoom" data-id="${id}">${dkCardHtml(id)}</button>${has ? `<span class="dk-owned">${dkSvg('<path d="M14 33l12 12 24-26" stroke-width="6"/>')}所持</span>` : `<button type="button" class="dk-buy${kb < p ? " short" : ""}" data-dk="buy" data-id="${id}"><i class="kb"></i>${p}</button>`}</div>`;
  }).join("");
  const fan = ["dotou", "kongo", "fukutsu"].map((id, i) => `<div class="f${i}">${dkCardHtml(id)}</div>`).join("");
  const bg = dkBgSrc(DK_FLOORS);
  return `<div class="dk-lobby">
    <div class="dk-hero"${bg ? ` style="--hero:url('${bg}')"` : ""}><div class="dk-fan">${fan}</div>
      <div class="dk-htxt"><div class="dk-title">カードの塔</div><div class="dk-sub">小判でカードを買って、15階を目指す</div></div>
      <div class="dk-stats"><span><b>${m.best}</b>最高到達</span><span><b>${m.runs}</b>挑戦</span><span><b>${m.wins}</b>制覇</span></div>
      <button type="button" class="dk-go" data-dk="start">${dk ? `つづきから<small>${dk.floor}階</small>` : "塔にのぼる"}</button>${dk ? `<button type="button" class="dk-link" data-dk="quit">最初からやり直す</button>` : ""}</div>
    <div class="dk-up"><i class="dk-upi">${dkSvg('<path d="M32 54C14 42 6 32 6 21A12 12 0 0132 14a12 12 0 0126 7c0 11-8 21-26 33z" fill="currentColor" fill-opacity=".3"/><path d="M32 54C14 42 6 32 6 21A12 12 0 0132 14a12 12 0 0126 7c0 11-8 21-26 33z"/>')}</i><div><b>体力</b><small>最大HP ${DK_HP0 + m.hp * DK_HP_STEP}${m.hp < DK_HP_MAX ? ` → <em>${DK_HP0 + (m.hp + 1) * DK_HP_STEP}</em>` : ""}</small><div class="dk-lv">${Array.from({ length: DK_HP_MAX }, (_, k) => `<i class="${k < m.hp ? "on" : ""}"></i>`).join("")}</div></div>${m.hp >= DK_HP_MAX ? `<span class="dk-owned">最大</span>` : `<button type="button" class="dk-buy${kb < cost ? " short" : ""}" data-dk="hpup"><i class="kb"></i>${cost}</button>`}</div>
    <div class="dk-shead"><b>カード</b><small>${own}/${ids.length}</small><div class="dk-own"><i style="width:${own / ids.length * 100}%"></i></div></div>
    <div class="dk-rtabs">${RJ.map((l, r) => `<button type="button" data-dk="shopr" data-i="${r}" aria-pressed="${dkShopR === r}">${l}</button>`).join("")}</div>
    <div class="dk-shop">${shop}</div></div>`;
}
function dkBuy(id) {
  if (!ready()) return;
  const c = DK_CARDS[id]; if (!c || !c.r || dkMeta().own[id]) return;
  const cost = DK_PRICE[c.r], kb = econ().koban;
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
document.addEventListener("click", e => {
  const b = e.target.closest("[data-dk]"); if (!b || b.disabled) return;
  const k = b.dataset.dk, i = +b.dataset.i;
  if (k === "start") { dkLoad(); if (dk) dkOpen(); else dkStart(); return; }
  if (k === "quit") { if (confirm("いまの挑戦をやめて、最初からやり直しますか？")) { if (dk && dk.scr !== "end") patchDoc("game", v => { v.dk = v.dk || {}; v.dk.best = Math.max(v.dk.best || 0, dk.floor); }); dk = null; dkSave(); renderRPG(); } return; }
  if (k === "buy") return dkBuy(b.dataset.id);
  if (k === "hpup") return dkHpUp();
  if (k === "shopr") { dkShopR = i; sfx("tap"); return renderRPG(); }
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
  if (k === "take") { dk.deck.push(b.dataset.id); dkSnd("card"); return dkNext(); }
  if (k === "skip") return dkNext();
  if (k === "rest") { const hl = Math.min(Math.round(dk.max * 0.3), dk.max - dk.hp); dk.hp += hl; dkSnd("heal"); return dkNext(); }
  if (k === "rm") { if (dk.deck.length > 5) { dk.deck.splice(i, 1); dkSnd("swoosh"); } return dkNext(); }
  if (k === "deck") { dk.back = dk.scr; dk.scr = "deck"; return dkDraw(); }
  if (k === "back") { dk.scr = dk.back || "map"; return dkDraw(); }
  if (k === "done") { dk = null; dkSave(); return dkClose(); }
});
document.addEventListener("click", e => { if (e.target.closest("#dkView")) dkView(null); });
// 入口の画面でカードを押したとき：全画面を開かずに拡大だけ出す
function dkOpenView(id) {
  let v = $("dkLobbyView");
  if (!v) { v = document.createElement("div"); v.id = "dkLobbyView"; v.className = "dk-view solo"; document.body.appendChild(v); v.addEventListener("click", () => { v.hidden = true; }); }
  const c = DK_CARDS[id], kws = Object.keys(DK_KW).filter(k => c.d.includes(k) || (k === "エネルギー" && c.en));
  v.innerHTML = dkCardHtml(id, "zoom") + (kws.length ? `<div class="dk-kw">${kws.map(k => `<p><b>${k}</b>${DK_KW[k]}</p>`).join("")}</div>` : "");
  v.hidden = false;
}
