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

/* ---------- 演出（メガポケの fxFloat / fxImpact / fxAnim / fxRibbon） ---------- */
const dkLayer = () => $("dkFx");
const dkEl = t => t === "me" ? document.querySelector("#dk .dk-me") : document.querySelector(`#dk .dk-foe[data-i="${t}"]`);
function dkFloat(el, text, cls) {
  if (!el) return; const r = el.getBoundingClientRect(); if (!r.width) return;
  const d = document.createElement("div"); d.className = "dk-float " + cls; d.textContent = text;
  d.style.left = (r.left + r.width / 2) + "px"; d.style.top = (r.top + r.height * 0.42) + "px";
  dkLayer().appendChild(d); setTimeout(() => d.remove(), 1350);
}
function dkImpact(el, big) {
  if (!el) return; const r = el.getBoundingClientRect(); if (!r.width) return;
  const d = document.createElement("div"); d.className = "dk-impact" + (big ? " big" : "");
  d.style.left = (r.left + r.width / 2) + "px"; d.style.top = (r.top + r.height * 0.45) + "px"; d.innerHTML = "<i></i><b></b>";
  dkLayer().appendChild(d); setTimeout(() => d.remove(), 700);
}
function dkAnim(el, cls, ms) { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), ms || 700); }
function dkRibbon(text, cls) {
  const d = document.createElement("div"); d.className = "dk-ribbon " + (cls || ""); d.innerHTML = `<span>${esc(text)}</span>`;
  dkSnd(cls === "start" ? "start" : cls === "theirs" ? "theirTurn" : "turn");
  dkLayer().appendChild(d); setTimeout(() => d.remove(), 1550);
}
const dkFx = (...a) => dkFxQ.push(a);
function dkFlush() {
  const q = dkFxQ; dkFxQ = [];
  for (const [k, t, n] of q) {
    const el = dkEl(t);
    if (k === "dmg") { dkFloat(el, n > 0 ? "-" + n : "ブロック", n > 0 ? "dmg" : "info"); dkSnd(n > 0 ? "hit" : "block"); if (n > 0) { dkImpact(el, n >= 15); dkAnim(el, "dk-hit", 450); if (n >= 15 || t === "me") dkAnim($("dkMain"), "dk-shake", 400); } }
    else if (k === "psn") { dkFloat(el, "-" + n, "psn"); dkSnd("status"); dkAnim(el, "dk-hit", 450); }
    else if (k === "blk") { dkFloat(el, "+" + n, "blk sm"); dkSnd("block"); }
    else if (k === "heal") { dkFloat(el, "+" + n, "heal"); dkSnd("heal"); }
    else if (k === "info") { dkFloat(el, n, "info sm"); dkSnd("status"); }
    else if (k === "ko") { dkFloat(el, "たおした", "ko"); dkSnd("ko"); }
    else if (k === "lunge") { dkAnim(el, "dk-lunge", 500); dkSnd("swoosh"); }
    else if (k === "ribbon") dkRibbon(t, n);
  }
}

/* ---------- 冒険の進行 ---------- */
function dkStart() {
  if (!ready()) return;
  const m = dkMeta(), max = DK_HP0 + m.hp * DK_HP_STEP;
  dk = { floor: 0, hp: max, max, deck: [...Array(5).fill("utsu"), ...Array(4).fill("mamoru"), "fumikomi"], seen: [], scr: "map", opts: dkOpts(1) };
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
  dk.floor++;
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
    B.hand.push(B.draw.pop());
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
  dkBusy = true; dkDraw(); await dkWait(900); dkBusy = false;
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
  return `<div class="dkc t-${c.t} r${c.r}${cls ? " " + cls : ""}"><i class="dkc-cost">${c.c}</i><b class="dkc-n">${esc(c.n)}</b><div class="dkc-art">${DK_ICON[c.t]}</div><small class="dkc-t">${DK_TYPE[c.t]}</small><p class="dkc-d">${esc(c.d)}</p></div>`;
}
function dkBar(hp, max, blk) {
  return `<div class="dk-hp${blk ? " guard" : ""}"><i style="width:${max ? Math.max(0, hp / max * 100) : 0}%"></i><span>${blk ? `<em>${blk}</em>` : ""}${hp}/${max}</span></div>`;
}
function dkStat(o) {
  const a = []; if (o.str) a.push(["力", o.str, "up"]); if (o.weak) a.push(["ひるみ", o.weak, "dn"]); if (o.vuln) a.push(["すき", o.vuln, "dn"]); if (o.psn) a.push(["毒", o.psn, "psn"]);
  return `<div class="dk-st">${a.map(([k, n, c]) => `<span class="${c}">${k}${n}</span>`).join("")}</div>`;
}
function dkIntentHtml(f) {
  const it = f.it; if (!it || f.hp <= 0) return "";
  const B = dk.b, p = [];
  if (it.a) p.push(`<span class="ia">${DK_ICON.atk}${dkCalc(it.a + f.str, f.weak, B.vuln)}${(it.h || 1) > 1 ? "×" + it.h : ""}</span>`);
  if (it.b) p.push(`<span class="ib">${DK_ICON.skl}${it.b}</span>`);
  if (it.s) p.push(`<span class="is">強化</span>`);
  if (it.w || it.v) p.push(`<span class="iw">妨害</span>`);
  if (it.p) p.push(`<span class="ip">毒</span>`);
  return p.join("");
}
function dkBattleHtml() {
  const B = dk.b, pend = dkPend != null;
  const foes = B.foes.map((f, i) => {
    const src = typeof rpgMonSrc === "function" ? rpgMonSrc(f.mon) : "";
    return `<div class="dk-foe${f.hp <= 0 ? " dead" : ""}${pend && f.hp > 0 ? " tg" : ""}${f.big ? " big" : ""}" data-dk="foe" data-i="${i}">
      <div class="dk-int">${dkIntentHtml(f)}</div>
      <div class="dk-art">${src ? `<img src="${src}" alt="">` : `<span>${esc(f.name.slice(0, 1))}</span>`}</div>
      <div class="dk-nm">${esc(f.name)}</div>${dkBar(f.hp, f.max, f.blk)}${dkStat(f)}</div>`;
  }).join("");
  const enMax = 3 + (B.pw.en || 0);
  return `<div class="dk-top"><button type="button" class="dk-x" data-dk="close" aria-label="とじる">✕</button><b>${dk.floor}/${DK_FLOORS}階</b><span>デッキ ${dk.deck.length}</span></div>
    <div class="dk-foes n${B.foes.length}">${foes}</div>
    <div class="dk-me"><div class="dk-en${B.en ? "" : " zero"}"><b>${B.en}</b><small>/${enMax}</small></div><div class="dk-mebox">${dkBar(dk.hp, dk.max, B.blk)}${dkStat(B)}</div></div>
    <div class="dk-bar"><span class="dk-pile">山札 ${B.draw.length}</span>${pend ? `<button type="button" class="dk-end ghost" data-dk="cancel">やめる</button>` : `<button type="button" class="dk-end" data-dk="end"${dkBusy ? " disabled" : ""}>ターン終了</button>`}<span class="dk-pile">捨て札 ${B.disc.length}</span></div>
    <div class="dk-hint">${pend ? "相手を選ぶ" : B.turn === 1 && dk.floor === 1 ? "上にスワイプで使う・長押しで拡大" : ""}</div>
    <div class="dk-hand" id="dkHand"></div>`;
}
function dkScreenHtml() {
  const head = `<div class="dk-top"><button type="button" class="dk-x" data-dk="close" aria-label="とじる">✕</button><b>${dk.floor}/${DK_FLOORS}階</b><span>HP ${dk.hp}/${dk.max}</span></div>`;
  if (dk.scr === "map") {
    const nf = dk.floor + 1;
    return head + `<div class="dk-pane"><div class="dk-h">${nf}階</div><div class="dk-tower">${Array.from({ length: DK_FLOORS }, (_, k) => `<i class="${k < dk.floor ? "done" : k === dk.floor ? "now" : ""}"></i>`).join("")}</div>
      <div class="dk-opts">${dk.opts.map((k, i) => `<button type="button" class="dk-opt o-${k}" data-dk="go" data-i="${i}"><b>${DK_NODE[k][0]}</b><small>${DK_NODE[k][1]}</small></button>`).join("")}</div>
      <button type="button" class="dk-link" data-dk="deck">デッキを見る（${dk.deck.length}枚）</button></div>`;
  }
  if (dk.scr === "reward") {
    const r = dk.rew || [];
    return head + `<div class="dk-pane"><div class="dk-h">勝利</div>${dk.rewKind === "elite" ? `<p class="dk-p">最大HP+5</p>` : ""}
      ${r.length ? `<p class="dk-p">1枚えらんでデッキに入れる</p><div class="dk-pick">${r.map(id => `<button type="button" data-dk="take" data-id="${id}">${dkCardHtml(id)}</button>`).join("")}</div>` : `<p class="dk-p">ここで選べるのは、小判で買ったカードだけです。</p>`}
      <button type="button" class="dk-link" data-dk="skip">${r.length ? "入れない" : "次へ"}</button></div>`;
  }
  if (dk.scr === "rest") {
    const hl = Math.min(Math.round(dk.max * 0.3), dk.max - dk.hp);
    return head + `<div class="dk-pane"><div class="dk-h">休む</div><p class="dk-p">HPを${hl}回復する</p><button type="button" class="dk-go" data-dk="rest">休む</button></div>`;
  }
  if (dk.scr === "shrine") {
    return head + `<div class="dk-pane"><div class="dk-h">祠</div><p class="dk-p">外すカードを1枚えらぶ</p>
      <div class="dk-list">${dk.deck.map((id, i) => `<button type="button" data-dk="rm" data-i="${i}"${dk.deck.length <= 5 ? " disabled" : ""}>${dkCardHtml(id)}</button>`).join("")}</div>
      <button type="button" class="dk-link" data-dk="skip">外さない</button></div>`;
  }
  if (dk.scr === "deck") {
    return head + `<div class="dk-pane"><div class="dk-h">デッキ ${dk.deck.length}枚</div><div class="dk-list">${dk.deck.slice().sort().map(id => dkCardHtml(id)).join("")}</div><button type="button" class="dk-link" data-dk="back">もどる</button></div>`;
  }
  if (dk.scr === "end") {
    return `<div class="dk-pane dk-endp"><div class="dk-h big">${dk.win ? "制覇" : dk.floor + "階で力尽きた"}</div>
      <p class="dk-p">${dk.win ? DK_FLOORS + "階の塔の主をたおした" : "最高 " + Math.max(dkMeta().best, dk.floor) + "階"}</p>
      <button type="button" class="dk-go" data-dk="done">もどる</button></div>`;
  }
  return "";
}
function dkDraw() {
  const o = $("dk"); if (!o || o.hidden || !dk) return;
  const main = $("dkMain");
  main.className = "dk-main s-" + dk.scr;
  main.innerHTML = dk.scr === "battle" && dk.b ? dkBattleHtml() : dkScreenHtml();
  if (dk.scr === "battle" && dk.b) dkHandDom();
  requestAnimationFrame(dkFlush);
}
// 手札（メガポケの手札操作：長押しで拡大、上スワイプで使う、マウスはクリックで使う・右クリックで拡大）
function dkHandDom() {
  const row = $("dkHand"), B = dk.b; if (!row) return;
  const mid = (B.hand.length - 1) / 2;
  B.hand.forEach((id, hi) => {
    const c = DK_CARDS[id], playable = !dkBusy && c.c <= B.en;
    const div = document.createElement("div");
    div.className = "dk-hc" + (playable ? " playable" : "") + (dkPend === hi ? " pend" : "");
    const off = hi - mid;
    div.style.setProperty("--rot", `${off * 3}deg`); div.style.setProperty("--lift", `${Math.min(10, Math.abs(off) * 2.5)}px`); div.style.zIndex = hi + 1;
    div.innerHTML = dkCardHtml(id);
    const doPlay = () => { if (dkPend === hi) { dkPend = null; dkDraw(); return; } if (playable) dkPlay(hi); else if (!dkBusy) { toast("エネルギーが足りません"); sfx("ng"); } };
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
    if (w > 0 && avail > 0) { const step = Math.max(w * 0.32, Math.min(w * 0.9, (avail - w) / (cs.length - 1))); for (let i = 1; i < cs.length; i++) cs[i].style.marginLeft = (step - w) + "px"; }
  }
}
function dkView(id) {
  const v = $("dkView"); if (!v) return;
  if (!id) { v.hidden = true; return; }
  v.innerHTML = dkCardHtml(id, "zoom"); v.hidden = false;
}
function dkOpen() {
  let o = $("dk");
  if (!o) {
    o = document.createElement("div"); o.id = "dk"; o.setAttribute("role", "dialog"); o.setAttribute("aria-label", "カードの塔");
    o.innerHTML = '<div id="dkMain"></div><div id="dkView" class="dk-view" hidden></div><div id="dkFx" class="dk-fxl"></div>';
    document.body.appendChild(o);
  }
  o.hidden = false; document.body.classList.add("dk-on"); dkDraw();
}
function dkClose() { const o = $("dk"); if (o) o.hidden = true; document.body.classList.remove("dk-on"); dkView(null); dkSave(); if (typeof renderRPG === "function") renderRPG(); }

/* ---------- 入口（冒険タブの「カード」） ---------- */
function dkLobbyHtml() {
  dkLoad();
  const m = dkMeta(), kb = econ().koban, ids = Object.keys(DK_CARDS).filter(id => DK_CARDS[id].r > 0);
  const own = ids.filter(id => m.own[id]).length, cost = dkHpCost(m.hp);
  const shop = ids.sort((a, b) => DK_CARDS[a].r - DK_CARDS[b].r).map(id => {
    const has = m.own[id], p = DK_PRICE[DK_CARDS[id].r];
    return `<div class="dk-item${has ? " own" : ""}">${dkCardHtml(id)}${has ? `<span class="dk-owned">所持</span>` : `<button type="button" data-dk="buy" data-id="${id}"${kb < p ? " class=\"short\"" : ""}><i class="kb"></i>${p}</button>`}</div>`;
  }).join("");
  return `<div class="dk-lobby">
    <div class="dk-hero"><div><div class="dk-title">カードの塔</div><div class="dk-sub">小判でカードを買って、15階を目指す</div></div>
      <div class="dk-stats"><span><b>${m.best}</b>最高</span><span><b>${m.runs}</b>挑戦</span><span><b>${m.wins}</b>制覇</span></div>
      <button type="button" class="dk-go" data-dk="start">${dk ? "つづきから" : "はじめる"}</button>${dk ? `<button type="button" class="dk-link" data-dk="quit">最初からやり直す</button>` : ""}</div>
    <div class="dk-up"><div><b>体力</b><small>最大HP ${DK_HP0 + m.hp * DK_HP_STEP}${m.hp < DK_HP_MAX ? " → " + (DK_HP0 + (m.hp + 1) * DK_HP_STEP) : ""}</small></div>${m.hp >= DK_HP_MAX ? `<span class="dk-owned">最大</span>` : `<button type="button" data-dk="hpup"${kb < cost ? " class=\"short\"" : ""}><i class="kb"></i>${cost}</button>`}</div>
    <div class="dk-shead"><b>カード</b><small>${own}/${ids.length}</small></div>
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
  if (!dk) return;
  if (k === "close") return dkClose();
  if (k === "go") return dkGo(i);
  if (k === "end") return dkEndTurn();
  if (k === "cancel") { dkPend = null; return dkDraw(); }
  if (k === "foe") { if (dkPend != null && dk.b && dk.b.foes[i] && dk.b.foes[i].hp > 0) dkPlay(dkPend, i); return; }
  if (k === "take") { dk.deck.push(b.dataset.id); dkSnd("card"); return dkNext(); }
  if (k === "skip") return dkNext();
  if (k === "rest") { const hl = Math.min(Math.round(dk.max * 0.3), dk.max - dk.hp); dk.hp += hl; dkSnd("heal"); return dkNext(); }
  if (k === "rm") { if (dk.deck.length > 5) { dk.deck.splice(i, 1); dkSnd("swoosh"); } return dkNext(); }
  if (k === "deck") { dk.back = dk.scr; dk.scr = "deck"; return dkDraw(); }
  if (k === "back") { dk.scr = dk.back || "map"; return dkDraw(); }
  if (k === "done") { dk = null; dkSave(); return dkClose(); }
});
document.addEventListener("click", e => { if (e.target.closest("#dkView")) dkView(null); });
