/* ---------- カードの塔：戦いのしくみ ----------
   画面に依存しない（自動対戦 site/tools/dk_sim.js でも同じものを動かして強さを調整する）。
   r = 冒険の状態（dk）。r.b = いまの戦い。演出は dkFx(...) で積むだけ（画面側が再生する）。 */
const dkR = n => Math.floor(Math.random() * n);
const dkShuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = dkR(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
let dkFxQ = [];
const dkFx = (...a) => dkFxQ.push(a);
const DK_FLOORS = 10, DK_HP0 = 60, DK_HP_STEP = 5, DK_HP_MAX = 10, DK_FOE_MAX = 4;
const dkeA = f => 4 + f * 0.52;
const dkeHp = f => 12 + f * 3.3;
const dkeAlive = r => r.b.foes.map((f, i) => f.hp > 0 ? i : -1).filter(i => i >= 0);
const dkeRandFoe = r => { const a = dkeAlive(r); return a.length ? a[dkR(a.length)] : -1; };

/* ---------- 敵を作る ---------- */
function dkeDef(f) { return f.src === "b" ? DK_BOSSES[f.key] : f.src === "e" ? DK_ELITES[f.key] : DK_KINDS[f.key]; }
function dkeFoe(mon, src, key, hp, A, name) {
  const K = src === "b" ? DK_BOSSES[key] : src === "e" ? DK_ELITES[key] : DK_KINDS[key];
  hp = Math.round(hp);
  return {
    mon, name: name || DK_MON_JA[mon] || "？", src, key, hp, max: hp, A: Math.round(A), blk: 0, str: 0, weak: 0, vuln: 0, fr: 0, psn: 0,
    step: src === "n" ? dkR(K.moves(1).length) : 0, thorns: K.thorns || 0, curl: K.curl || 0, ritual: K.ritual || 0, enrage: K.enrage || 0,
    split: K.split ? 1 : 0, bombT: K.bomb || 0, big: src !== "n"
  };
}
function dkeEncounter(r, kind) {
  const I = DK_ISLES[r.isle || 0], f = r.floor, fe = f * 1.4, A = dkeA(fe) * I.a, H = dkeHp(fe) * I.h, foes = [];
  const pick = pool => { let c = pool.filter(m => !r.seen.includes(m)); if (!c.length) c = pool; const m = c[dkR(c.length)]; r.seen.push(m); return m; };
  const all = Array.from({ length: DK_MON_JA.length - 1 }, (_, i) => i + 1).filter(m => !DK_MINION.includes(m));
  if (kind === "boss") {
    const B = DK_BOSSES[r.boss];
    const b = dkeFoe(B.mon, "b", r.boss, B.hp * I.bh, 0, B.ja); b.am = I.ba; foes.push(b);
  } else if (kind === "elite") {
    const keys = Object.keys(DK_ELITES), k = keys[dkR(keys.length)], E = DK_ELITES[k], eh = (55 + fe * 4.5) * E.hp * I.h;
    foes.push(dkeFoe(E.mon, "e", k, eh, A * 1.2, E.ja));
    if (E.pair) { const g = dkeFoe(E.mon, "e", k, eh, A * 1.2, E.ja); g.step = 1; foes.push(g); }
  } else {
    const roll = Math.random();
    if (f >= 5 && roll < 0.15) { for (let k = 0; k < 3; k++) { const m = pick(DK_MINION); foes.push(dkeFoe(m, "n", "swarm", H * 0.34, A, DK_MON_JA[m])); } }
    else if (f >= 3 && roll < 0.5) { for (let k = 0; k < 2; k++) { const m = pick(all); foes.push(dkeFoe(m, "n", dkKindOf(m), H * 0.62, A * 0.72)); } }
    else { const m = pick(all); foes.push(dkeFoe(m, "n", dkKindOf(m), H + dkR(6), f <= 2 ? A * 0.85 : A)); }
  }
  return foes;
}
function dkeIntent(r, f) {
  if (f.splitNow) return { split: 1 };
  if (f.bombT === 1) return { a: f.A * 3, boom: 1 };
  const K = dkeDef(f), M = K.moves(f.A || 1), m = M[f.step % M.length];
  if (!f.am || f.am === 1) return m;
  const o = { ...m }; for (const k of ["a", "b", "heal"]) if (o[k]) o[k] = Math.round(o[k] * f.am);
  return o;
}
const dkeFoeAtk = (r, f, a) => Math.max(0, Math.floor((a + f.str) * (f.weak > 0 ? 0.75 : 1) * (r.b.vuln > 0 ? 1.5 : 1)));

/* ---------- 戦いの始まり・山札 ---------- */
function dkeBattle(r, kind) {
  const foes = dkeEncounter(r, kind);
  r.b = { kind, foes, hand: [], draw: dkShuffle(r.deck.slice()), disc: [], exh: [], exhN: 0, en: 0, blk: 0, str: 0, strTmp: 0, dex: 0, weak: 0, vuln: 0, fr: 0, psn: 0,
    pw: {}, played: 0, enNext: 0, drawNext: 0, blkNext: 0, enLoss: 0, turn: 0 };
  if (kind === "boss" && DK_BOSSES[r.boss].summonFirst) dkeSummon(r, DK_BOSSES[r.boss].summonFirst);
  dkeTurnStart(r);
}
function dkeDrawN(r, n) {
  const B = r.b; let got = 0;
  for (let k = 0; k < n; k++) {
    if (B.hand.length >= 10) break;
    if (!B.draw.length) { if (!B.disc.length) break; B.draw = dkShuffle(B.disc); B.disc = []; }
    B.hand.push(B.draw.pop()); got++;
  }
  if (typeof dkNew !== "undefined") dkNew += got;
}
function dkeAddCard(r, id, n, where) {
  const B = r.b;
  for (let k = 0; k < n; k++) {
    if (where === "hand" && B.hand.length < 10) { B.hand.push(id); if (typeof dkNew !== "undefined") dkNew++; }
    else if (where === "draw") B.draw.splice(dkR(B.draw.length + 1), 0, id);
    else B.disc.push(id);
  }
}
function dkeSummon(r, n) {
  const B = r.b;
  for (let k = 0; k < n; k++) {
    if (dkeAlive(r).length >= DK_FOE_MAX) break;
    const m = DK_MINION[dkR(DK_MINION.length)], I = DK_ISLES[r.isle || 0], f = dkeFoe(m, "n", "swarm", (12 + dkR(4)) * I.h, 6 * I.a, DK_MON_JA[m]);
    f.minion = 1; f.it = dkeIntent(r, f);
    B.foes.push(f); dkFx("info", B.foes.length - 1, "登場");
  }
}
function dkeTurnStart(r) {
  const B = r.b; B.turn++;
  if (!B.pw.barricade) B.blk = 0;
  if (B.psn > 0) { r.hp = Math.max(0, r.hp - B.psn); dkFx("psn", "me", B.psn); B.psn--; if (r.hp <= 0) return; }
  B.en = Math.max(0, 3 + (B.pw.enTurn || 0) + B.enNext - B.enLoss); B.enNext = 0; B.enLoss = 0;
  if (B.blkNext) { dkeGainBlk(r, B.blkNext, false); B.blkNext = 0; }
  if (B.pw.blkTurn) dkeGainBlk(r, B.pw.blkTurn, false);
  if (B.pw.strTurn) { B.str += B.pw.strTurn; dkFx("info", "me", "力+" + B.pw.strTurn); }
  if (B.pw.psnTurnAll) for (const i of dkeAlive(r)) B.foes[i].psn += B.pw.psnTurnAll;
  B.played = 0;
  dkeDrawN(r, 5 + (B.pw.drawTurn || 0) + B.drawNext); B.drawNext = 0;
  if (B.pw.shivTurn) dkeAddCard(r, "kogatana", B.pw.shivTurn, "hand");
  for (const f of B.foes) if (f.hp > 0) f.it = dkeIntent(r, f);
}

/* ---------- ダメージ・ブロック ---------- */
function dkeGainBlk(r, n, fromCard) {
  const B = r.b;
  if (fromCard) n = Math.floor((n + B.dex) * (B.fr > 0 ? 0.75 : 1));
  if (n <= 0) return;
  B.blk += n; dkFx("blk", "me", n);
  if (B.pw.blkDmg && !r.inBlkDmg) { r.inBlkDmg = 1; const i = dkeRandFoe(r); if (i >= 0) dkeHitFoe(r, i, B.pw.blkDmg, false); r.inBlkDmg = 0; }
}
const dkeAtkDmg = (r, base, f) => Math.max(0, Math.floor((base + r.b.str + r.b.strTmp) * (r.b.weak > 0 ? 0.75 : 1) * (f && f.vuln > 0 ? 1.5 : 1)));
function dkeHitFoe(r, i, n, isAtk) {
  const B = r.b, f = B.foes[i]; if (!f || f.hp <= 0) return 0;
  const bl = Math.min(f.blk, n); f.blk -= bl; const d = Math.min(f.hp, n - bl); f.hp -= d;
  dkFx("dmg", i, n - bl);
  if (f.curl && d > 0 && f.hp > 0) { f.blk += f.curl; dkFx("blk", i, f.curl); f.curl = 0; }
  if (isAtk) {
    if (f.thorns) dkeHurtMe(r, f.thorns, null, false);
    if (B.pw.psnOnHit && d > 0 && f.hp > 0) f.psn += B.pw.psnOnHit;
  }
  if (f.hp > 0 && f.hp * 2 <= f.max) {
    if (f.split && !f.splitNow) { f.splitNow = 1; f.it = { split: 1 }; }
    const K = dkeDef(f);
    if (K.phase && !f.phased) { f.phased = 1; if (K.phase.s) f.str += K.phase.s; if (K.phase.add) dkeAddCard(r, ...K.phase.add); dkFx("info", i, "本気になった"); }
  }
  if (f.hp <= 0) dkFx("ko", i);
  return d;
}
function dkeHurtMe(r, n, f, isAtk) {
  const B = r.b, bl = Math.min(B.blk, n); B.blk -= bl; const d = n - bl;
  r.hp = Math.max(0, r.hp - d); dkFx("dmg", "me", d);
  if (isAtk && B.pw.thorns && f && f.hp > 0) dkeHitFoe(r, B.foes.indexOf(f), B.pw.thorns, false);
  return d;
}
function dkeHeal(r, n) { const h = Math.max(0, Math.min(n, r.max - r.hp)); r.hp += h; if (h) dkFx("heal", "me", h); }
function dkeExhaust(r, id) {
  const B = r.b; B.exh.push(id); B.exhN++;
  if (B.pw.exhBlk) dkeGainBlk(r, B.pw.exhBlk, false);
  if (B.pw.exhDraw) dkeDrawN(r, B.pw.exhDraw);
  if (B.pw.exhDmg) for (const i of dkeAlive(r)) dkeHitFoe(r, i, B.pw.exhDmg, false);
}

/* ---------- カードを使う ---------- */
const DKE_TGT = new Set(["dmg", "weak", "vuln", "psn", "psnMul", "slam", "dmgPer", "ifT"]);
const dkeNeedsTgt = c => c.fx.some(o => DKE_TGT.has(o[0]));
const dkeCanPlay = (r, id) => { const c = DK_CARDS[id]; return !!c && c.c >= 0 && c.c <= r.b.en; };
function dkePlay(r, hi, ti) {
  const B = r.b, id = B.hand[hi], c = DK_CARDS[id];
  if (!c || c.c < 0 || c.c > B.en) return false;
  if (dkeNeedsTgt(c) && (ti == null || !B.foes[ti] || B.foes[ti].hp <= 0)) { const a = dkeAlive(r); if (!a.length) return false; ti = a[0]; }
  B.en -= c.c; B.hand.splice(hi, 1); B.played++;
  const ctx = { c, dealt: 0 };
  for (const o of c.fx) dkeOp(r, o, ti, ctx);
  if (c.t === "skl") for (const [i, f] of B.foes.entries()) if (f.hp > 0 && f.enrage) { f.str += f.enrage; dkFx("info", i, "力+" + f.enrage); }
  if (B.pw.cardDmg) { const i = dkeRandFoe(r); if (i >= 0) dkeHitFoe(r, i, B.pw.cardDmg, false); }
  if (c.t === "pow") {} else if (c.ex) dkeExhaust(r, id); else B.disc.push(id);
  return true;
}
function dkeOp(r, o, ti, ctx) {
  const B = r.b, [k, a, b, c] = o, T = ti != null ? B.foes[ti] : null, alive = () => dkeAlive(r);
  const hit = (i, base) => { const f = B.foes[i]; if (!f || f.hp <= 0) return; ctx.dealt += dkeHitFoe(r, i, ctx.c.t === "atk" ? dkeAtkDmg(r, base, f) : Math.floor(base * (f.vuln > 0 ? 1.5 : 1)), ctx.c.t === "atk"); };
  switch (k) {
    case "dmg": for (let h = 0; h < (b || 1); h++) hit(ti, a); break;
    case "dmgAll": for (let h = 0; h < (b || 1); h++) for (const i of alive()) hit(i, a); break;
    case "dmgRand": for (let h = 0; h < (b || 1); h++) { const i = dkeRandFoe(r); if (i >= 0) hit(i, a); } break;
    case "slam": hit(ti, B.blk); break;
    case "dmgPer": { const v = c === "psn" ? (T ? T.psn : 0) : c === "exh" ? B.exhN : Math.max(0, B.played - 1); hit(ti, a + b * v); break; }
    case "blk": dkeGainBlk(r, a, true); break;
    case "blkNext": B.blkNext += a; break;
    case "dblBlk": dkeGainBlk(r, B.blk, false); break;
    case "draw": dkeDrawN(r, a); break;
    case "en": B.en += a; dkFx("info", "me", "エネルギー+" + a); break;
    case "enNext": B.enNext += a; break;
    case "drawNext": B.drawNext += a; break;
    case "str": B.str += a; dkFx("info", "me", "力+" + a); break;
    case "strTmp": B.strTmp += a; dkFx("info", "me", "力+" + a); break;
    case "dex": B.dex += a; dkFx("info", "me", "堅さ+" + a); break;
    case "dblStr": if (B.str > 0) { B.str *= 2; dkFx("info", "me", "力" + B.str); } break;
    case "weak": if (T && T.hp > 0) { T.weak += a; dkFx("info", ti, "ひるみ" + a); } break;
    case "vuln": if (T && T.hp > 0) { T.vuln += a; dkFx("info", ti, "すき" + a); } break;
    case "weakAll": for (const i of alive()) B.foes[i].weak += a; break;
    case "vulnAll": for (const i of alive()) B.foes[i].vuln += a; break;
    case "psn": if (T && T.hp > 0) { T.psn += a; dkFx("info", ti, "毒" + a); } break;
    case "psnAll": for (const i of alive()) { B.foes[i].psn += a; dkFx("info", i, "毒" + a); } break;
    case "psnMul": if (T && T.hp > 0 && T.psn) { T.psn *= a; dkFx("info", ti, "毒" + T.psn); } break;
    case "psnMulAll": for (const i of alive()) B.foes[i].psn *= a; break;
    case "heal": dkeHeal(r, a); break;
    case "hurt": { const d = Math.min(a, r.hp - 1); r.hp -= d; if (d) dkFx("dmg", "me", d); break; }
    case "drain": dkeHeal(r, ctx.dealt); break;
    case "add": dkeAddCard(r, a, b, c); break;
    case "exhRand": for (let n = 0; n < a && B.hand.length; n++) { let j = B.hand.findIndex(x => DK_CARDS[x].t === "bad"); if (j < 0) j = dkR(B.hand.length); dkeExhaust(r, B.hand.splice(j, 1)[0]); } break;
    case "exhNonAtk": { const out = B.hand.filter(x => DK_CARDS[x].t !== "atk"); B.hand = B.hand.filter(x => DK_CARDS[x].t === "atk"); for (const x of out) dkeExhaust(r, x); if (out.length) dkeGainBlk(r, a * out.length, false); break; }
    case "pw": B.pw[a] = (B.pw[a] || 0) + b; break;
    case "ifT": if (T && T.hp > 0 && (a === "psn" ? T.psn > 0 : a === "vuln" ? T.vuln > 0 : T.hp * 2 <= T.max)) dkeOp(r, b, ti, ctx); break;
  }
}

/* ---------- ターンの終わり・敵の番 ---------- */
function dkeEndTurn(r) {
  const B = r.b, keep = [];
  for (const id of B.hand) {
    if (id === "yakedo") { dkeHurtMe(r, 2, null, false); B.disc.push(id); }
    else if (id === "memai") dkeExhaust(r, id);
    else keep.push(id);
  }
  B.disc.push(...keep); B.hand = [];
  if (B.pw.regen) dkeHeal(r, B.pw.regen);
  B.weak = Math.max(0, B.weak - 1); B.vuln = Math.max(0, B.vuln - 1); B.fr = Math.max(0, B.fr - 1); B.strTmp = 0;
}
// 敵1体の行動。戻り値：攻撃したか（演出用）
function dkeFoeAct(r, i) {
  const B = r.b, f = B.foes[i]; if (!f || f.hp <= 0) return null;
  f.blk = 0;
  if (f.psn > 0) {
    const d = Math.min(f.hp, f.psn); f.hp -= d; dkFx("psn", i, d); if (!B.pw.psnKeep) f.psn--;
    if (f.hp <= 0) { dkFx("ko", i); return null; }
  }
  const m = f.it || dkeIntent(r, f);
  if (m.split) {
    const cur = f.hp; f.hp = 0; f.split = 0; dkFx("info", i, "分裂");
    for (let k = 0; k < 2; k++) { if (dkeAlive(r).length >= DK_FOE_MAX) break; const g = dkeFoe(f.mon, "n", "splitter", cur, f.A * 0.7, f.name); g.split = 0; g.it = dkeIntent(r, g); B.foes.push(g); }
    return null;
  }
  if (m.s) { f.str += m.s; dkFx("info", i, "力+" + m.s); }
  if (m.sAll) for (const j of dkeAlive(r)) { B.foes[j].str += m.sAll; dkFx("info", j, "力+" + m.sAll); }
  if (m.b) { f.blk += m.b; dkFx("blk", i, m.b); }
  if (m.w) { B.weak += m.w; dkFx("info", "me", "ひるみ" + m.w); }
  if (m.v) { B.vuln += m.v; dkFx("info", "me", "すき" + m.v); }
  if (m.fr) { B.fr += m.fr; dkFx("info", "me", "もろい" + m.fr); }
  if (m.p) { B.psn += m.p; dkFx("info", "me", "毒" + m.p); }
  if (m.add) { dkeAddCard(r, ...m.add); dkFx("info", "me", "「" + DK_CARDS[m.add[0]].n + "」+" + m.add[1]); }
  if (m.heal) { const h = Math.min(m.heal, f.max - f.hp); f.hp += h; if (h) dkFx("heal", i, h); }
  if (m.healAll) for (const j of dkeAlive(r)) { const g = B.foes[j], h = Math.min(m.healAll, g.max - g.hp); g.hp += h; if (h) dkFx("heal", j, h); }
  if (m.summon) dkeSummon(r, m.summon);
  if (m.enLoss) { B.enLoss += m.enLoss; dkFx("info", "me", "エネルギー-" + m.enLoss); }
  if (m.charge) dkFx("info", i, "力をためている");
  let atk = false;
  if (m.a) {
    atk = true;
    for (let h = 0; h < (m.h || 1); h++) {
      const d = dkeHurtMe(r, dkeFoeAtk(r, f, m.a), f, true);
      if (m.drain && d) { const g = Math.min(d, f.max - f.hp); f.hp += g; }
      if (r.hp <= 0 || f.hp <= 0) break;
    }
  }
  if (m.boom) { f.hp = 0; dkFx("ko", i); }
  f.weak = Math.max(0, f.weak - 1); f.vuln = Math.max(0, f.vuln - 1); f.step++;
  return atk;
}
function dkeRoundEnd(r) {
  const B = r.b;
  for (const [i, f] of B.foes.entries()) {
    if (f.hp <= 0) continue;
    if (f.ritual) { f.str += f.ritual; dkFx("info", i, "力+" + f.ritual); }
    if (f.bombT > 1) f.bombT--;
  }
  dkeTurnStart(r);
}

/* ---------- 報酬 ---------- */
function dkeRewards(own, elite) {
  const pool = own.filter(id => DK_CARDS[id] && DK_CARDS[id].r > 0); if (!pool.length) return [];
  const W = [0, 6, 3, 1], out = [];
  const pickW = list => { let t = list.reduce((s, id) => s + W[DK_CARDS[id].r], 0), x = Math.random() * t; for (const id of list) { x -= W[DK_CARDS[id].r]; if (x <= 0) return id; } return list[list.length - 1]; };
  if (elite) { const hi = pool.filter(id => DK_CARDS[id].r >= 2); if (hi.length) out.push(hi[dkR(hi.length)]); }
  while (out.length < 3) { const rest = pool.filter(id => !out.includes(id)); if (!rest.length) break; out.push(pickW(rest)); }
  return dkShuffle(out);
}
function dkeOpts(f) {
  if (f >= DK_FLOORS) return ["boss"];
  if (f === 1) return ["fight", "event"];
  if (f === DK_FLOORS - 1) return ["rest", "shrine"];
  const pick = () => { const x = Math.random(); if (f >= 3 && x < 0.18) return "elite"; if (f >= 3 && x < 0.3) return "rest"; if (f >= 3 && x < 0.38) return "shrine"; if (x < 0.48) return "chest"; if (x < 0.62) return "event"; return "fight"; };
  const a = pick(); let b = pick(), g = 0;
  while (b === a && g++ < 20) b = pick();
  if (b === a) b = a === "fight" ? "event" : "fight";
  return [a, b];
}
