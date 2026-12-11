// カードの塔の自動対戦（強さの調整用）。使い方：node site/tools/dk_sim.js [回数]
const fs = require("fs"), vm = require("vm"), path = require("path");
const dir = path.join(__dirname, "..", "js");
const src = ["deck_data.js", "deck_engine.js"].map(f => fs.readFileSync(path.join(dir, f), "utf8")).join("\n");
const ctx = { console, Math, JSON }; vm.createContext(ctx);
vm.runInContext(src + "\nthis.E = { DK_CARDS, DK_BOSSES, dkeBattle, dkePlay, dkeCanPlay, dkeNeedsTgt, dkeAlive, dkeEndTurn, dkeFoeAct, dkeRoundEnd, dkeRewards, dkeOpts, dkeFoeAtk, DK_FLOORS, DK_ISLES, DK_FREE, DK_PASS, dkPassOf, getQ: () => { const q = dkFxQ; dkFxQ = []; return q; } };", ctx);
const E = ctx.E, C = E.DK_CARDS;
const clone = o => JSON.parse(JSON.stringify(o));
function incoming(r) { let s = 0; for (const f of r.b.foes) if (f.hp > 0 && f.it && f.it.a) s += E.dkeFoeAtk(r, f, f.it.a) * (f.it.h || 1); return s; }
function value(r, inc) {
  const B = r.b; let v = 0;
  for (const f of B.foes) { if (f.hp <= 0) { v += 30; continue; } v -= f.hp; v += Math.min(f.psn, f.hp) * 1.1 + f.weak * 2 + f.vuln * 3 - f.str * 3 - f.blk * 0.5; }
  v += Math.min(B.blk, inc) * 1.6 + Math.max(0, B.blk - inc) * 0.1;
  v += (B.str + B.dex) * 6 + B.strTmp * 0.5 + Object.values(B.pw).reduce((a, x) => a + x, 0) * 9;
  v += r.hp * 1.2 + B.hand.filter(id => C[id].c >= 0).length * 1.5 + B.en * 2 + B.enNext * 3 + B.drawNext * 1.5 + B.blkNext * 0.8 - B.weak * 2 - B.fr * 2;
  return v;
}
function playTurn(r) {
  for (let g = 0; g < 30; g++) {
    const inc = incoming(r), base = value(r, inc); let best = null;
    r.b.hand.forEach((id, hi) => {
      if (!E.dkeCanPlay(r, id)) return;
      const tg = E.dkeNeedsTgt(C[id]) ? E.dkeAlive(r) : [null];
      for (const ti of tg) { const t = clone(r); E.dkePlay(t, hi, ti); E.getQ(); const v = value(t, inc) - base + (C[id].c === 0 ? 0.5 : 0); if (!best || v > best.v) best = { hi, ti, v }; }
    });
    if (!best || best.v <= 0) break;
    E.dkePlay(r, best.hi, best.ti); E.getQ();
    if (!E.dkeAlive(r).length) return;
  }
}
function battle(r, kind) {
  E.dkeBattle(r, kind); E.getQ();
  for (let t = 0; t < 60; t++) {
    playTurn(r);
    if (!E.dkeAlive(r).length) break;
    E.dkeEndTurn(r);
    for (let i = 0; i < r.b.foes.length; i++) { E.dkeFoeAct(r, i); if (r.hp <= 0) break; }
    E.getQ();
    if (r.hp <= 0) return false;
    if (!E.dkeAlive(r).length) break;
    E.dkeRoundEnd(r); E.getQ(); if (r.hp <= 0) return false;
  }
  r.b = null; return r.hp > 0;
}
function pickBest(rew, arch) { rew.sort((a, b) => ((C[b].g === arch) * 10 + C[b].r) - ((C[a].g === arch) * 10 + C[a].r)); return rew[0]; }
function run(own, arch, hpLv, isle) {
  const max = 60 + 5 * (hpLv || 0);
  const r = { isle, floor: 0, hp: max, max, deck: [...Array(5).fill("utsu"), ...Array(4).fill("mamoru"), "fumikomi"], seen: [], boss: E.DK_ISLES[isle].boss };
  let st = E.dkeRewards(own, false); if (st.length) r.deck.push(pickBest(st, arch));
  for (let f = 1; f <= E.DK_FLOORS; f++) {
    r.floor = f; const opts = E.dkeOpts(f);
    const has = k => opts.includes(k);
    let k;
    if (has("boss")) k = "boss";
    else if (has("rest") && r.hp < r.max * 0.55) k = "rest";
    else if (has("elite") && r.hp > r.max * 0.7) k = "elite";
    else if (has("chest")) k = "chest";
    else if (has("fight") && r.hp > r.max * 0.4) k = "fight";
    else if (has("event")) k = "event";
    else k = has("fight") ? "fight" : has("rest") ? "rest" : opts[0];
    if (k === "rest") { r.hp = Math.min(r.max, r.hp + Math.round(r.max * 0.3)); continue; }
    if (k === "shrine") { const j = r.deck.indexOf("utsu") >= 0 ? r.deck.indexOf("utsu") : r.deck.indexOf("mamoru"); if (j >= 0 && r.deck.length > 5) r.deck.splice(j, 1); continue; }
    if (k === "event") { if (r.hp < r.max * 0.6) r.hp = Math.min(r.max, r.hp + Math.round(r.max * 0.25)); else { const w = E.dkeRewards(own, false); if (w.length) r.deck.push(pickBest(w, arch)); } continue; }
    if (k === "chest") { const w = E.dkeRewards(own, true); if (w.length) r.deck.push(pickBest(w, arch)); continue; }
    if (!battle(r, k)) return { f, win: false };
    if (k === "boss") return { f, win: true };
    if (k === "elite") { r.max += 5; r.hp += 5; }
    const rew = E.dkeRewards(own, k === "elite");
    if (rew.length) r.deck.push(pickBest(rew, arch));
  }
  return { f: E.DK_FLOORS, win: false };
}
const N = +process.argv[2] || 200, all = Object.keys(C).filter(id => C[id].r > 0);
const free = [...E.DK_FREE], lv = n => all.filter(id => E.DK_FREE.includes(id) || (E.dkPassOf(id) && E.dkPassOf(id) <= n));
const arch = (g, rs) => all.filter(id => (C[id].g === g || C[id].g === "neu") && rs.includes(C[id].r));
// [名前, 島, カード, 体力Lv, 系統]
const S = [];
S.push(["最初の8", 0, free, 0, null], ["道10段", 0, lv(10), 0, null], ["道20段", 0, lv(20), 0, null]);
S.push(["道20段", 1, lv(20), 2, null]);
for (const g of ["psn", "str", "blk"]) S.push(["道20段+" + g + "2", 1, [...new Set([...lv(20), ...arch(g, [2])])], 3, g]);
for (const g of ["psn", "str", "blk"]) S.push([g + "の1,2", 2, [...new Set([...lv(20), ...arch(g, [1, 2])])], 5, g]);
for (const g of ["psn", "str", "blk", "exh", "spd"]) S.push([g + "全部", 2, [...new Set([...lv(20), ...arch(g, [1, 2, 3])])], 6, g]);
for (const g of ["psn", "str", "blk"]) S.push([g + "全部", 3, [...new Set([...lv(20), ...arch(g, [1, 2, 3])])], 8, g]);
for (const g of ["psn", "str", "blk", "exh", "spd"]) S.push([g + "全部HP最大", 3, [...new Set([...lv(20), ...arch(g, [1, 2, 3])])], 10, g]);
const only = process.argv[3];
for (const [name, isle, own, hp, g] of S) {
  if (only != null && +only !== isle) continue;
  let w = 0, fs2 = 0;
  for (let k = 0; k < N; k++) { const x = run(own, g, hp, isle); if (x.win) w++; fs2 += x.f; }
  console.log(("島" + (isle + 1)).padEnd(4), name.padEnd(14), "制覇", (100 * w / N).toFixed(0).padStart(3) + "%", " 平均到達", (fs2 / N).toFixed(1));
}
