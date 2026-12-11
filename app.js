/* ===== 基本：日付・保存・計算 ===== */
const DAY_START_HOUR = 4;
const USER_NAME = "だいき";
const PLAN_START = "2026-10-27"; // ターゲット Part1〜2 を1日50語・30日で回す計画の初日
const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, "0");
const WD = ["日", "月", "火", "水", "木", "金", "土"];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hrs = min => (Math.round(min / 6) / 10).toFixed(1);
const trimH = min => String(Number((min / 60).toFixed(2)));
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function keyOf(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
function dayKey(t = Date.now()) { return keyOf(new Date(t - DAY_START_HOUR * 3600e3)); }
function parseDate(s) { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1); }
function addDays(k, n) { const d = parseDate(k); d.setDate(d.getDate() + n); return keyOf(d); }
function daysBetween(a, b) { return Math.round((parseDate(b) - parseDate(a)) / 864e5); }
function labelDay(k) { const d = parseDate(k); return (d.getMonth() + 1) + "/" + d.getDate() + "（" + WD[d.getDay()] + "）"; }
const dow = k => parseDate(k).getDay();

const DEFAULTS = {
  goalHours: 1100, startDate: "2026-10-03", deadline: "2027-02-15",
  exams: ["2026-11-29 東洋 年内入試", "2027-01-16 共通テスト", "2027-02-04 明治 全学部統一", "2027-02-05 法政 T日程", "2027-02-08 東洋 一般前期"].join("\n"),
  normal: ["06:30-07:00 起床・朝食", "07:00-09:00 英単語・英文法", "09:00-09:10 休憩", "09:10-12:10 英語長文", "12:10-13:00 昼食・休憩", "13:00-16:00 国語（現代文・古文）", "16:00-16:15 休憩", "16:15-19:15 政経（一問一答＋問題演習）", "19:15-20:15 夕食・風呂", "20:15-22:45 過去問・今日の復習", "22:45-23:30 就寝準備", "23:30-06:30 就寝"].join("\n"),
  refresh: ["06:30-07:00 起床・朝食", "07:00-09:00 英単語・英文法", "09:00-09:15 休憩", "09:15-12:15 英語長文", "12:15-13:00 昼食・休憩", "13:00-16:00 国語・政経", "16:00-18:00 ゲーム", "18:00-19:00 夕食・風呂", "19:00-22:30 今週の復習", "22:30-23:30 就寝準備", "23:30-06:30 就寝"].join("\n"),
  refreshDow: 0, sound: true, wordsPerDay: 50
};
function parseExams(text) {
  const out = [];
  for (const line of String(text || "").split("\n")) {
    const m = line.trim().match(/^(\d{4}-\d{1,2}-\d{1,2})(?:\s+(\d{1,2}):(\d{2}))?\s+(.+)$/);
    if (!m) continue;
    const d = parseDate(m[1]); d.setHours(m[2] ? +m[2] : 9, m[3] ? +m[3] : 0, 0, 0);
    if (!isNaN(d)) out.push({ at: d, label: m[4].trim(), key: keyOf(parseDate(m[1])) });
  }
  return out.sort((a, b) => a.at - b.at);
}
const kindOf = l => /ゲーム|game/i.test(l) ? "game" : /休憩|食|風呂|起床|就寝|休み|睡眠/.test(l) ? "rest" : "study";
const shiftM = m => m < DAY_START_HOUR * 60 ? m + 1440 : m;
function parseSchedule(text) {
  const out = [];
  for (const line of String(text || "").split("\n")) {
    const m = line.trim().match(/^(\d{1,2}):(\d{2})\s*[-–~〜ー]\s*(\d{1,2}):(\d{2})\s+(.+)$/);
    if (!m) continue;
    const s = shiftM(+m[1] * 60 + +m[2]); let e = shiftM(+m[3] * 60 + +m[4]); if (e <= s) e += 1440;
    out.push({ s, e, label: m[5].trim(), kind: kindOf(m[5]), text: pad(+m[1]) + ":" + m[2] + "–" + pad(+m[3]) + ":" + m[4] });
  }
  return out.sort((a, b) => a.s - b.s);
}
function sums(blocks) { let study = 0, game = 0; for (const b of blocks) { if (b.kind === "study") study += b.e - b.s; if (b.kind === "game") game += b.e - b.s; } return { study, game }; }

/* ---------- 状態 ---------- */
const S = {
  days: {}, timer: { running: false }, settings: { ...DEFAULTS }, quotes: [],
  words: { w: {}, cleared: {} }, kobun: { w: {}, cleared: {} }, seikei: { w: {}, cleared: {}, quiz: {} }, cloze: { correct: 0, total: 0 }, grammar: { units: {} },
  game: { owned: {}, partner: null, freeRolls: 0, outfits: { owned: [], equipped: {} }, claims: [], spend: [], gacha: 0 },
  tickets: { active: null, history: [] }, scores: [], rpg: {}, loaded: {}
};
const SUBJ = { en: "英語", ja: "国語", se: "政経" };
function modeOf(k) {
  const d = S.days[k];
  if (d && d.mode) return d.mode;
  return dow(k) === Number(S.settings.refreshDow ?? 0) ? "refresh" : "normal";
}
const targetFor = mode => sums(parseSchedule(mode === "refresh" ? S.settings.refresh : S.settings.normal)).study || 1;
function timerRunMin() {
  const t = S.timer; if (!t || !t.running || !t.startedAt) return 0;
  if (t.phase === "break") return 0;
  if (t.paused) return 0;
  const lim = t.durMin ? t.durMin : 1e9;
  return clamp((Date.now() - t.startedAt) / 60000, 0, lim);
}
function minOf(k) { let m = (S.days[k] && S.days[k].min) || 0; if (S.timer.running && S.timer.day === k) m += timerRunMin(); return m; }
function totalMin() { let a = 0; for (const k in S.days) a += (S.days[k] && S.days[k].min) || 0; return a + timerRunMin(); }

/* ---------- 計画（週ごとのフェーズ）と今日のノルマ ---------- */
const TOYO = "2026-11-29";
function phaseOf(k) {
  if (k < "2026-11-04") return { id: 1, name: "第1段階　中学文法を固める", from: "2026-10-27", to: "2026-11-03", tip: "中学文法を1週間で一気に。単元ごとに8割取れたら次へ。" };
  if (k < "2026-11-23") return { id: 2, name: "第2段階　ハイレベル＋過去問", from: "2026-11-04", to: "2026-11-22", tip: "ハイレベルは出る単元から。週2〜3回は本番形式を時間を計って。" };
  if (k <= TOYO) { const c = CRAM[k] || CRAM["2026-11-28"]; return { id: 3, name: "最終週　全対策（詰め込み）", from: "2026-11-23", to: TOYO, tip: "今日：" + c.theme + "　" + c.tip, cram: c }; }
  return { id: 4, name: "一般入試へ　積み上げ", from: addDays(TOYO, 1), to: "2027-02-15", tip: "単語Part3・長文・国語・政経を毎日。週1で過去問。" };
}
/* 最終週（11/23〜11/29）：まだ何もしていない前提で、出るところだけを1日ずつ詰め込む */
const CRAM = {
  "2026-11-23": { theme: "過去問で弱点を知る", tip: "最初に英語の過去問を時間を計って解き、どこで落としたかを見る。文法は時制〜受動態。", tasks: [
    ["past", "英語 過去問（時間を計る）＋答え合わせ", "回", 1, "en"], ["words", "英単語 即答100語", "語", 100, "en", "words"],
    ["gq", "文法：時制・完了・助動詞・仮定法・受動態", "問", 40, "en"], ["jodo", "古文 助動詞の意味を表で確認", "回", 1, "ja"],
    ["kanji", "漢字 20問", "問", 20, "ja"], ["kobun", "古文単語 即答50語", "語", 50, "ja", "kobun"]] },
  "2026-11-24": { theme: "文法の出るところ総ざらい①", tip: "不定詞・動名詞・分詞・分詞構文・関係詞・比較。英語の点はここで一番伸びる。", tasks: [
    ["gq", "文法：準動詞・関係詞・比較", "問", 60, "en"], ["words", "英単語 即答100語", "語", 100, "en", "words"],
    ["reading", "英語長文（時間を計る）", "題", 1, "en"], ["kanji", "漢字 20問", "問", 20, "ja"], ["kobun", "古文単語 即答50語", "語", 50, "ja", "kobun"]] },
  "2026-11-25": { theme: "英語 過去問2回目", tip: "別の日程の過去問を解く。前回の間違いと同じ型が出ていないか見る。文法は否定・倒置・接続詞・前置詞など残り。", tasks: [
    ["past", "英語 過去問2回目（時間を計る）＋答え合わせ", "回", 1, "en"], ["words", "英単語 即答100語", "語", 100, "en", "words"],
    ["gq", "文法：否定・倒置・接続詞・前置詞・品詞", "問", 40, "en"], ["kanji", "漢字 20問", "問", 20, "ja"], ["kobun", "古文単語 即答50語", "語", 50, "ja", "kobun"]] },
  "2026-11-26": { theme: "国語を時間内に", tip: "前回は5分オーバー。漢字・知識→古文→現代文の順で、迷ったら印をつけて飛ばす。助動詞は「で」「ぬ」「なり」の見分け。", tasks: [
    ["pastja", "国語 過去問（時間内に解き切る）", "回", 1, "ja"], ["jodo", "古文 助動詞の見分け（で・ぬ・なり）", "回", 1, "ja"],
    ["words", "英単語 即答100語", "語", 100, "en", "words"], ["fix", "文法 間違い直し", "問", 30, "en"], ["reading", "英語長文（時間を計る）", "題", 1, "en"]] },
  "2026-11-27": { theme: "本番リハーサル", tip: "英語→国語を、本番と同じ時間・同じ順番で通して解く。休憩もそろえる。", tasks: [
    ["past", "英語 本番と同じ時間で通し", "回", 1, "en"], ["idiom", "英熟語 32問（勉強→文法）", "問", 32, "en"], ["pastja", "国語 本番と同じ時間で通し", "回", 1, "ja"], ["kogo", "古文の助詞・敬語 24問（勉強→文法）", "問", 24, "ja"],
    ["fix", "間違えた問題の直し", "問", 30, "en"], ["words", "英単語 即答100語", "語", 100, "en", "words"]] },
  "2026-11-28": { theme: "間違いだけ見る・早く寝る", tip: "新しいことはやらない。今週間違えた単語・文法・漢字・助動詞だけ。持ち物をそろえて、日付が変わる前に寝る。", tasks: [
    ["fix", "今週の間違いだけ見直す", "問", 30, "en"], ["idiom", "英熟語 24問", "問", 24, "en"], ["kogo", "古文の品詞・助動詞 16問", "問", 16, "ja"], ["words", "英単語 総ざらいで即答500語", "語", 500, "en", "words"],
    ["kobun", "古文単語 即答30語", "語", 30, "ja", "kobun"], ["bag", "持ち物（受験票・時計・鉛筆・消しゴム）をそろえる", "回", 1, "ja"]] },
  "2026-11-29": { theme: "本番", tip: "朝は単語を軽く見るだけ。わからない問題は飛ばして、最後に戻る。", tasks: [
    ["words", "朝の単語 即答30語", "語", 30, "en", "words"], ["exam", "東洋 年内入試を受ける", "回", 1, "en"]] }
};
function baseTasks(k) {
  const p = phaseOf(k);
  if (p.id === 3) return p.cram.tasks.map(([id, name, unit, goal, subj, auto]) => ({ id, name, unit, goal, subj, ...(auto ? { auto } : {}) }));
  const wp = Number(S.settings.wordsPerDay) || 50, past = [1, 4, 6].includes(dow(k));
  const T = [{ id: "words", name: "英単語 即答" + wp + "語", unit: "語", goal: wp, auto: "words", subj: "en" }];
  if (p.id === 1) T.push({ id: "lecture", name: "中学文法の授業", unit: "講", goal: 2, subj: "en" });
  if (p.id === 2) T.push({ id: "lecture", name: "ハイレベル英文法の授業", unit: "講", goal: 2, subj: "en" });
  T.push({ id: "gq", name: p.id === 3 ? "文法 間違い直し" : "文法問題", unit: "問", goal: p.id === 3 ? 30 : 40, subj: "en" });
  T.push({ id: "reading", name: "英語長文", unit: "題", goal: p.id === 4 ? 2 : 1, subj: "en" });
  if ((p.id === 2 && past) || p.id === 3) T.push({ id: "past", name: "過去問・本番形式（時間を計る）", unit: "回", goal: 1, subj: "en" });
  T.push({ id: "kobun", name: "古文単語 即答30語", unit: "語", goal: 30, auto: "kobun", subj: "ja" });
  if (p.id === 4) T.push({ id: "seikei", name: "政経 一問一答 即答50問", unit: "問", goal: 50, auto: "seikei", subj: "se" }); // 政経は東洋の年内入試が終わってから
  return T;
}
function wordsTodayCount(k, store = "words") { return (((S[store] || {}).cleared || {})[k] || []).length; }
function tasksOf(k) {
  const d = S.days[k] || {}, cnt = d.tasks || {};
  const list = baseTasks(k).map(t => ({ ...t, count: t.auto ? wordsTodayCount(k, t.auto) : (cnt[t.id] || 0) }));
  for (const c of d.custom || []) list.push({ id: c.id, name: c.name, unit: c.unit || "", goal: c.goal || 1, count: cnt[c.id] || 0, custom: true });
  return list;
}
// 一度全クリアした日は、あとでノルマの中身を変えても全クリアのまま（d.ac）
const allClearNow = k => { const t = tasksOf(k); return t.length > 0 && t.every(x => x.count >= x.goal); };
const allClear = k => !!(S.days[k] && S.days[k].ac) || allClearNow(k);

/* ---------- 経済（記録から毎回計算するので、巻き戻らない） ---------- */
function econ() {
  const keys = Object.keys(S.days).sort();
  let tot = 0, pomos = 0, clears = 0, streak = 0, streakBonus = 0, prev = null;
  for (const k of keys) {
    const d = S.days[k] || {}; tot += d.min || 0; pomos += d.pomos || 0;
    const ok = allClear(k);
    if (ok) { clears++; streak = prev && addDays(prev, 1) === k ? streak + 1 : 1; streakBonus += Math.min(20, streak * 2); prev = k; }
  }
  tot += timerRunMin();
  const ticketEarn = Math.floor(tot / 6) + clears * 15 + streakBonus;
  const ticketSpent = (S.tickets.history || []).filter(h => !h.free).reduce((a, h) => a + (h.cost || 0), 0);
  let fast = 0; for (const st of [S.words, S.kobun, S.seikei]) for (const n in (st && st.w) || {}) fast += (st.w[n][1] || 0);
  const gramPass = Object.values(S.grammar.units || {}).filter(u => u.passed).length;
  const bests = scoreBests();
  const quizOk = Object.values((S.seikei && S.seikei.quiz) || {}).reduce((a, r) => a + (r[0] || 0), 0);
  // 小判の内訳（記録タブ・右上の小判を押すと見られる）
  const parts = [["ミッション", missionKoban()], ["ノルマ全クリア", clears * 20], ["ポモドーロ", pomos * 5], ["即答した単語", fast], ["穴埋め・政経の正解", (S.cloze.correct || 0) + quizOk],
    ["文法の合格", gramPass * 30], ["自己ベスト", bests * 40], ["体づくり", fitKoban()], ["冒険", rpgKoban()]];
  const kobanEarn = parts.reduce((a, p) => a + p[1], 0);
  const kobanSpent = (S.game.spend || []).reduce((a, x) => a + (x.cost || 0), 0);
  return { totalMin: tot, ticket: ticketEarn - ticketSpent, koban: kobanEarn - kobanSpent, clears, pomos, fast, gramPass, bests, parts, kobanEarn, kobanSpent };
}
function scoreBests() {
  const by = {}; let n = 0;
  for (const s of [...(S.scores || [])].sort((a, b) => (a.date || "").localeCompare(b.date || ""))) {
    const key = s.kind || "past", r = s.max ? s.score / s.max : 0;
    if (by[key] != null && r > by[key]) n++;
    by[key] = Math.max(by[key] ?? 0, r);
  }
  return n;
}
/** レベル：累計時間 h が n(n+5)/2 時間を超えるごとに上がる */
function levelOf(min) { const h = min / 60; let n = 1; while (h >= n * (n + 5) / 2) n++; const lo = (n - 1) * (n + 4) / 2, hi = n * (n + 5) / 2; return { lv: n, pct: clamp((h - lo) / (hi - lo), 0, 1), toNext: hi - h }; }
function streakNow() {
  const today = dayKey(); let k = minOf(today) >= targetFor(modeOf(today)) ? today : addDays(today, -1), n = 0;
  while (k >= S.settings.startDate && minOf(k) >= targetFor(modeOf(k)) && n < 999) { n++; k = addDays(k, -1); }
  return n;
}

/* ---------- 保存（クラウド、なければこの端末） ---------- */
let backend = null;
const listeners = new Set();
const onChange = fn => listeners.add(fn);
function emit() { for (const fn of listeners) { try { fn(); } catch (e) { console.warn(e); } } }
const CACHE = "kouryaku-cache-v2";
function cacheSave() { try { localStorage.setItem(CACHE, JSON.stringify({ days: S.days, settings: S.settings, quotes: S.quotes, words: S.words, kobun: S.kobun, seikei: S.seikei, cloze: S.cloze, grammar: S.grammar, game: S.game, tickets: S.tickets, scores: S.scores, rpg: S.rpg, timer: S.timer })); } catch (e) {} }
function cacheLoad() { try { const c = JSON.parse(localStorage.getItem(CACHE) || "null"); if (c) for (const k in c) if (c[k] != null) S[k] = k === "settings" ? { ...DEFAULTS, ...c[k] } : c[k]; } catch (e) {} }
function makeBackend(db) {
  const chains = {};
  const write = (path, fn) => (chains[path] = (chains[path] || Promise.resolve()).then(fn).catch(e => { console.warn(e); toast("保存できなかった。通信を確認して"); setSync("err"); }));
  const docs = { timer: "state/timer", settings: "settings/main", words: "learn/words", kobun: "learn/kobun", seikei: "learn/seikei", cloze: "learn/cloze", grammar: "learn/grammar", game: "game/yokai", tickets: "game/tickets", rpg: "game/rpg" };
  const local = !db;
  let store = {};
  if (local) { try { store = JSON.parse(localStorage.getItem("kouryaku-local-v2") || "{}"); } catch (e) {} }
  const persistLocal = () => { try { localStorage.setItem("kouryaku-local-v2", JSON.stringify(store)); } catch (e) {} };
  if (db) {
    const fail = e => { console.warn(e); setSync("err"); };
    db.collection("days").onSnapshot(s => { const d = {}; s.docs.forEach(x => { d[x.id] = x.data(); }); S.days = d; S.loaded.days = 1; emit(); }, fail);
    db.collection("quotes").onSnapshot(s => { S.quotes = s.docs.map(x => ({ id: x.id, ...x.data() })); emit(); }, fail);
    db.collection("scores").onSnapshot(s => { S.scores = s.docs.map(x => ({ id: x.id, ...x.data() })); emit(); }, fail);
    for (const [k, path] of Object.entries(docs)) db.doc(path).onSnapshot(s => {
      const v = s.exists ? s.data() : null;
      if (k === "settings") S.settings = { ...DEFAULTS, ...(v || {}) };
      else if (k === "timer") S.timer = v || { running: false };
      else if (v) S[k] = { ...S[k], ...JSON.parse(JSON.stringify(v)) };
      S.loaded[k] = 1; emit();
    }, fail);
  } else {
    setTimeout(() => { if (store.days) S.days = store.days; for (const k of Object.keys(docs)) if (store[k]) S[k] = k === "settings" ? { ...DEFAULTS, ...store[k] } : store[k]; if (store.quotes) S.quotes = store.quotes; if (store.scores) S.scores = store.scores; for (const k of NEED) S.loaded[k] = 1; emit(); }, 0);
  }
  return {
    kind: local ? "local" : "db",
    /** 1つの文書を丸ごと保存（画面の状態はすぐ変え、保存は順番に） */
    save(k, v) {
      if (k === "settings") S.settings = { ...DEFAULTS, ...v }; else S[k] = v;
      cacheSave(); emit();
      if (local) { store[k] = v; persistLocal(); return Promise.resolve(); }
      return write(docs[k], () => db.doc(docs[k]).set(JSON.parse(JSON.stringify(v))));
    },
    saveDay(key, v) {
      S.days = { ...S.days, [key]: v }; cacheSave(); emit();
      if (local) { store.days = S.days; persistLocal(); return Promise.resolve(); }
      return write("days/" + key, () => db.doc("days/" + key).set(JSON.parse(JSON.stringify(v))));
    },
    addTo(col, v) {
      const id = col[0] + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      S[col] = [...S[col], { id, ...v }]; cacheSave(); emit();
      if (local) { store[col] = S[col]; persistLocal(); return Promise.resolve(); }
      return write(col + "/" + id, () => db.doc(col + "/" + id).set(v));
    },
    delFrom(col, id) {
      S[col] = S[col].filter(x => x.id !== id); cacheSave(); emit();
      if (local) { store[col] = S[col]; persistLocal(); return Promise.resolve(); }
      return write(col + "/" + id, () => db.doc(col + "/" + id).delete());
    }
  };
}
function setSync(s) { const el = $("sync"); if (!el) return; el.dataset.s = s; el.title = s === "db" ? "同期済み" : s === "local" ? "この端末に保存" : s === "err" ? "保存エラー。再読み込みして" : "接続中"; }
function day(k = dayKey()) { return { date: k, min: 0, ...(S.days[k] || {}) }; }
function patchDay(k, fn) { const d = JSON.parse(JSON.stringify(day(k))); fn(d); if (!d.mode) d.mode = modeOf(k); return backend.saveDay(k, d); }
function patchDoc(name, fn) { const v = JSON.parse(JSON.stringify(S[name])); fn(v); return backend.save(name, v); }
const NEED = ["days", "timer", "settings", "words", "kobun", "seikei", "cloze", "grammar", "game", "tickets", "rpg"];
const allLoaded = () => NEED.every(k => S.loaded[k]);
function ready() { if (!backend || !allLoaded()) { toast("読み込み中…"); return false; } return true; }

/* ---------- 効果音・振動・お知らせ ---------- */
let AC = null;
function sfx(kind) {
  if (S.settings.sound === false) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const seq = { ok: [[880, .08], [1320, .12]], ng: [[220, .18]], coin: [[1568, .06], [2093, .1]], done: [[523, .12], [659, .12], [784, .12], [1047, .25]], tap: [[660, .04]], gacha: [[392, .1], [523, .1], [659, .1], [784, .1], [1047, .3]], bell: [[1047, .4], [1319, .5]] }[kind] || [[660, .05]];
    let t = AC.currentTime;
    for (const [f, d] of seq) { const o = AC.createOscillator(), g = AC.createGain(); o.type = kind === "ng" ? "sawtooth" : "triangle"; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d + 0.02); t += d * 0.9; }
  } catch (e) {}
  if (navigator.vibrate && ["done", "bell", "ng"].includes(kind)) { try { navigator.vibrate(kind === "ng" ? 60 : [80, 60, 120]); } catch (e) {} }
}
let toastT = 0;
// お知らせ：iPhone の通知のように上からスッと出す（重なったら下に並ぶ・上にはらうと消える）
function toast(msg) {
  msg = String(msg || ""); if (!msg) return;
  let box = $("notifs");
  if (!box) { box = document.createElement("div"); box.id = "notifs"; box.setAttribute("role", "status"); document.body.appendChild(box); }
  const kind = /小判|コイン/.test(msg) ? ["小判", "kb"] : /タイマー|ポモドーロ|計測/.test(msg) ? ["タイマー", "tm"] : /ミッション|達成|クリア/.test(msg) ? ["ミッション", "ms"] : /Lv\.|レベル|進化/.test(msg) ? ["レベルアップ", "lv"] : ["FLASH PASS", "fp"];
  const same = [...box.children].find(n => n.dataset.msg === msg && !n.classList.contains("out"));
  if (same) { same.classList.remove("bump"); void same.offsetWidth; same.classList.add("bump"); clearTimeout(same._t); same._t = setTimeout(() => ntfOut(same), 3400); return; }
  const n = document.createElement("div");
  n.className = "ntf k-" + kind[1]; n.dataset.msg = msg;
  n.innerHTML = `<i class="ntf-ic"><img src="fp-192.png" alt="" onerror="this.remove()"></i><div class="ntf-b"><div class="ntf-h"><b>${esc(kind[0])}</b><small>今</small></div><p>${esc(msg)}</p></div>`;
  box.prepend(n);
  while (box.children.length > 3) box.lastElementChild.remove();
  n._t = setTimeout(() => ntfOut(n), 3400);
  let y0 = null;
  n.addEventListener("touchstart", e => { y0 = e.touches[0].clientY; }, { passive: true });
  n.addEventListener("touchmove", e => { if (y0 == null) return; const dy = Math.min(0, e.touches[0].clientY - y0); n.style.transform = `translateY(${dy}px)`; n.style.opacity = 1 + dy / 120; }, { passive: true });
  n.addEventListener("touchend", e => { const dy = (e.changedTouches[0].clientY - (y0 == null ? 0 : y0)); y0 = null; if (dy < -25) ntfOut(n); else { n.style.transform = ""; n.style.opacity = ""; } });
  n.addEventListener("click", () => ntfOut(n));
}
function ntfOut(n) { if (!n || n.classList.contains("out")) return; clearTimeout(n._t); n.style.transform = ""; n.style.opacity = ""; n.classList.add("out"); setTimeout(() => n.remove(), 320); }

/* ===== 立体ドット（ボクセル）エンジン =====
   見えている面だけを作り、角や隙間に陰り（AO）を付ける。three.js（グローバル THREE）を使う */
const VCOL = new Map();
function vcolor(h) { let c = VCOL.get(h); if (!c) { c = new THREE.Color(h[0] === "*" ? h.slice(1) : h); VCOL.set(h, c); } return c; }
class Vox {
  constructor() { this.v = new Map(); this.anchors = { head: [0, 20, 0], hand: [8, 8, 2] }; }
  /** 座標を1つの数にまとめる（文字列より速い）。各軸 -512〜511 */
  key(x, y, z) { return ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512); }
  /** key を座標に戻す */
  static xyz(k) { const z = k % 1024, r = (k - z) / 1024, y = r % 1024; return [(r - y) / 1024 - 512, y - 512, z - 512]; }
  set(x, y, z, c) { const k = this.key(Math.round(x), Math.round(y), Math.round(z)); if (c == null) this.v.delete(k); else this.v.set(k, c); }
  get(x, y, z) { return this.v.get(this.key(x, y, z)); }
  has(x, y, z) { return this.v.has(this.key(x, y, z)); }
  box(x0, y0, z0, x1, y1, z1, c) { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) { const v = typeof c === "function" ? c(x, y, z) : c; if (v !== undefined) this.set(x, y, z, v); } }
  /** 楕円体。col は色か (x,y,z)=>色 */
  ell(cx, cy, cz, rx, ry, rz, col) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++) {
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 > 1) continue;
      const c = typeof col === "function" ? col(x, y, z) : col;
      if (c !== undefined) this.set(x, y, z, c); // undefined は「ここは塗らない」
    }
  }
  /** 縦の円柱（半径は高さで変えられる） */
  cyl(cx, cz, y0, y1, r, col) {
    for (let y = y0; y <= y1; y++) { const rr = typeof r === "function" ? r(y) : r;
      for (let x = Math.floor(cx - rr); x <= Math.ceil(cx + rr); x++) for (let z = Math.floor(cz - rr); z <= Math.ceil(cz + rr); z++)
        if ((x - cx) ** 2 + (z - cz) ** 2 <= rr * rr) this.set(x, y, z, typeof col === "function" ? col(x, y, z) : col); }
  }
  /** 正面（+z）から見た一番手前の z */
  front(x, y) { for (let z = 40; z >= -40; z--) if (this.has(x, y, z)) return z; return null; }
  /** 正面の表面に色を塗る（dz で手前へ出す） */
  paint(x, y, c, dz = 0) { const z = this.front(x, y); if (z != null) this.set(x, y, z + dz, c); }
  /** 左右対称に置く */
  sym(x, y, z, c) { this.set(x, y, z, c); this.set(-x - 1, y, z, c); }
  symBox(x0, y0, z0, x1, y1, z1, c) { this.box(x0, y0, z0, x1, y1, z1, c); this.box(-x1 - 1, y0, z0, -x0 - 1, y1, z1, c); }
  bounds() { let a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const k of this.v.keys()) { const p = Vox.xyz(k); for (let i = 0; i < 3; i++) { a[i] = Math.min(a[i], p[i]); b[i] = Math.max(b[i], p[i]); } } return { min: a, max: b }; }
  /** 面を作る。色が "*" で始まるボクセルは光る（影も陰りも付かない） */
  mesh() {
    const B = [{ pos: [], col: [], nor: [], idx: [] }, { pos: [], col: [], nor: [], idx: [] }];
    const V = this.v, solid = (x, y, z) => V.has(((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512));
    const F = [
      { n: [1, 0, 0], c: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] }, { n: [-1, 0, 0], c: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]] },
      { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] }, { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
      { n: [0, 0, 1], c: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]] }, { n: [0, 0, -1], c: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]] }];
    const shade = [0.64, 0.79, 0.9, 1];
    for (const [k, h] of this.v) {
      const [x, y, z] = Vox.xyz(k), base = vcolor(h), glow = h[0] === "*", b = B[glow ? 1 : 0];
      for (const f of F) {
        const ox = x + f.n[0], oy = y + f.n[1], oz = z + f.n[2];
        if (solid(ox, oy, oz)) continue;
        const s = b.pos.length / 3, ao = [];
        for (const c of f.c) {
          const t = [f.n[0] ? 0 : (c[0] ? 1 : -1), f.n[1] ? 0 : (c[1] ? 1 : -1), f.n[2] ? 0 : (c[2] ? 1 : -1)];
          const ax = [[t[0], 0, 0], [0, t[1], 0], [0, 0, t[2]]].filter(a => a[0] || a[1] || a[2]);
          const s1 = solid(ox + ax[0][0], oy + ax[0][1], oz + ax[0][2]) ? 1 : 0, s2 = solid(ox + ax[1][0], oy + ax[1][1], oz + ax[1][2]) ? 1 : 0;
          const cr = solid(ox + t[0], oy + t[1], oz + t[2]) ? 1 : 0;
          const a = glow ? 3 : s1 && s2 ? 0 : 3 - (s1 + s2 + cr); ao.push(a);
          b.pos.push(x + c[0], y + c[1], z + c[2]); b.nor.push(f.n[0], f.n[1], f.n[2]);
          const m = shade[a]; b.col.push(base.r * m, base.g * m, base.b * m);
        }
        if (ao[0] + ao[2] > ao[1] + ao[3]) b.idx.push(s, s + 1, s + 2, s, s + 2, s + 3); else b.idx.push(s + 1, s + 2, s + 3, s + 1, s + 3, s);
      }
    }
    const group = new THREE.Group();
    B.forEach((b, i) => {
      if (!b.idx.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(b.nor, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(b.col, 3));
      g.setIndex(b.idx);
      const mat = i ? new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0 });
      const mesh = new THREE.Mesh(g, mat); mesh.castShadow = !i; mesh.receiveShadow = !i; group.add(mesh);
    });
    return group;
  }
}

/** 1つの WebGL を使い回して、お化けを描く舞台。live=true でゆらゆら動く */
const Stage = (() => {
  let renderer = null, scene, cam, sun, floor, holder, cur = null, raf = 0, liveCanvas = null, ctx2d = null, t0 = 0, lastKey = "";
  function init() {
    if (renderer) return true;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    } catch (e) { return false; }
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    scene = new THREE.Scene();
    cam = new THREE.PerspectiveCamera(18, 1, 1, 1000);
    scene.add(new THREE.HemisphereLight(0xfff6e8, 0x8a8aa8, 1.3));
    sun = new THREE.DirectionalLight(0xffffff, 2.1); sun.position.set(30, 60, 40); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 5;
    Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 200 });
    scene.add(sun);
    floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.2 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    holder = new THREE.Group(); scene.add(holder);
    return true;
  }
  function place(vox, opt = {}) {
    if (cur) { holder.remove(cur.mesh); cur.mesh.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); }
    const mesh = vox.mesh(); holder.add(mesh);
    const b = vox.bounds(), size = [b.max[0] - b.min[0] + 1, b.max[1] - b.min[1] + 1, b.max[2] - b.min[2] + 1];
    const cx = (b.min[0] + b.max[0] + 1) / 2, cz = (b.min[2] + b.max[2] + 1) / 2;
    mesh.position.set(-cx, -b.min[1] + 1, -cz);
    const r = Math.max(size[0], size[1] * 1.05, size[2]);
    const az = opt.az ?? 0.45, el = opt.el ?? 0.36, dist = r * (opt.zoom ?? 4.3);
    cam.position.set(Math.sin(az) * Math.cos(el) * dist, size[1] / 2 + Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist);
    cam.lookAt(0, size[1] * 0.5, 0);
    cur = { mesh, base: -b.min[1] + 1 };
  }
  /** 一枚絵（data URL）。図鑑やガチャの一覧に使う */
  function snapshot(vox, w = 240, h = 240, opt = {}) {
    if (!init()) return "";
    renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    place(vox, opt); holder.rotation.y = opt.rot ?? 0;
    renderer.render(scene, cam);
    lastKey = "";
    return renderer.domElement.toDataURL("image/png");
  }
  /** ずっと動くお化け（ホームの相棒）。canvas に毎フレーム写す */
  function live(canvas, vox, key, opt = {}) {
    if (!init()) return false;
    liveCanvas = canvas; ctx2d = canvas.getContext("2d");
    if (key !== lastKey) { place(vox, opt); lastKey = key; }
    cancelAnimationFrame(raf); t0 = performance.now();
    const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const frame = t => {
      if (!liveCanvas || !liveCanvas.isConnected) return;
      const w = liveCanvas.clientWidth || 300, h = liveCanvas.clientHeight || 300, dpr = Math.min(2, window.devicePixelRatio || 1);
      if (liveCanvas.width !== Math.round(w * dpr) || liveCanvas.height !== Math.round(h * dpr)) { liveCanvas.width = Math.round(w * dpr); liveCanvas.height = Math.round(h * dpr); }
      renderer.setSize(liveCanvas.width, liveCanvas.height, false); cam.aspect = w / h; cam.updateProjectionMatrix();
      const s = (t - t0) / 1000;
      if (!reduce) { holder.rotation.y = Math.sin(s * 0.55) * 0.42; cur.mesh.position.y = cur.base + Math.sin(s * 2.1) * 0.45; }
      renderer.render(scene, cam);
      ctx2d.clearRect(0, 0, liveCanvas.width, liveCanvas.height); ctx2d.drawImage(renderer.domElement, 0, 0);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return true;
  }
  function stop() { cancelAnimationFrame(raf); liveCanvas = null; lastKey = ""; }
  function ok() { return init(); }
  return { snapshot, live, stop, ok };
})();

/* ===== キャラ名簿 =====
   build.py が minecraft/private/chars/chars.json と絵（chars/<id>.png など）から CHARS を作って埋め込む。
   1体の形：{ id, name, kana, rarity(1梅 2竹 3松 4伝説 5幻), line(進化の系統), stage(0,1,2), voice, desc, starter(最初の相棒なら true) } */
const ROSTER_VER = "chars-2"; // 名簿を総入れ替えしたら変える（仲間・相棒を一度まっさらにする）
const YOKAI = (typeof CHARS !== "undefined" ? CHARS : []).map(c => ({ kana: "", desc: "", voice: "cool", rarity: 1, stage: 0, line: c.id, ...c }));
const YK = Object.fromEntries(YOKAI.map(y => [y.id, y]));
const RARITY = { 1: { name: "梅", cls: "r1" }, 2: { name: "竹", cls: "r2" }, 3: { name: "松", cls: "r3" }, 4: { name: "伝説", cls: "r4" }, 5: { name: "幻", cls: "r5" } };
/** 次の進化（同じ系統の次の段階） */
const nextForm = id => { const y = YK[id]; return y ? YOKAI.find(z => z.line === y.line && z.stage === y.stage + 1) || null : null; };
const lineSize = line => YOKAI.filter(z => z.line === line).length;
/** 最初の相棒：starter が付いた子、なければ並の1段階目の先頭 */
const starterId = () => (YOKAI.find(y => y.starter) || YOKAI.find(y => y.stage === 0 && y.rarity === 1) || YOKAI[0] || {}).id || null;

/* ===== 着せ替え（小物。小さな立体ドットの札で表示）とセリフ ===== */
const OUTFITS = [
  { id: "hachimaki", name: "合格はちまき", slot: "head", price: 80, draw: (m, [x, y, z]) => { for (let a = 0; a < 40; a++) { const t = a / 40 * Math.PI * 2, r = 4.6; m.set(x + Math.cos(t) * r, y - 2, z + Math.sin(t) * r, "#f8f6f0"); } m.set(x, y - 2, z + 4.6, "#d8323a"); m.set(x + 1, y - 2, z + 4.6, "#d8323a"); m.set(x - 4.6, y - 3, z - 2, "#f8f6f0"); m.set(x - 5.4, y - 4, z - 2.6, "#f8f6f0"); } },
  { id: "gakubo", name: "学生帽", slot: "head", price: 120, draw: (m, [x, y, z]) => { m.cyl(x, z, y, y + 2, 3.6, "#1e1f2a"); m.box(Math.round(x - 2), y, Math.round(z + 3), Math.round(x + 2), y, Math.round(z + 5), "#1e1f2a"); m.set(x, y + 1, z + 3.7, "#e8c040"); } },
  { id: "crown", name: "合格の王冠", slot: "head", price: 300, draw: (m, [x, y, z]) => { m.cyl(x, z, y, y + 1, 3.2, "#e8b830"); for (let a = 0; a < 6; a++) { const t = a / 6 * Math.PI * 2; m.set(x + Math.cos(t) * 3, y + 2, z + Math.sin(t) * 3, "#f6d860"); } m.set(x, y + 1, z + 3.3, "#d8323a"); } },
  { id: "mugiwara", name: "麦わら帽子", slot: "head", price: 100, draw: (m, [x, y, z]) => { m.cyl(x, z, y, y, 6, "#e8cc78"); m.cyl(x, z, y + 1, y + 2, 3.2, "#d8b860"); m.cyl(x, z, y + 1, y + 1, 3.4, "#d8323a"); } },
  { id: "kitsunemen", name: "狐のお面", slot: "head", price: 150, draw: (m, [x, y, z]) => { m.box(Math.round(x + 2), y - 3, Math.round(z + 2), Math.round(x + 4), y, Math.round(z + 3), "#fbf8f0"); m.set(x + 2, y - 1, z + 4, "#d8323a"); m.set(x + 4, y - 1, z + 4, "#d8323a"); m.set(x + 2, y + 1, z + 2, "#fbf8f0"); m.set(x + 4, y + 1, z + 2, "#fbf8f0"); } },
  { id: "tsuno", name: "鬼の角", slot: "head", price: 90, draw: (m, [x, y, z]) => { for (const dx of [-2, 2]) for (let k = 0; k < 3; k++) m.set(x + dx + (dx > 0 ? k * 0.3 : -k * 0.3), y + k, z, k ? "#fff3cf" : "#f2e3b0"); } },
  { id: "kanzashi", name: "花かんざし", slot: "head", price: 110, draw: (m, [x, y, z]) => { m.ell(x + 3, y, z + 1, 1.2, 1.2, 1.2, "#f6a3c4"); m.set(x + 3, y, z + 2.4, "#f2e45a"); m.set(x + 4, y - 1, z, "#c84a6a"); m.set(x + 5, y - 2, z - 1, "#c84a6a"); } },
  { id: "tango", name: "単語帳", slot: "hand", price: 60, draw: (m, [x, y, z]) => { m.box(Math.round(x), Math.round(y), Math.round(z), Math.round(x) + 2, Math.round(y) + 3, Math.round(z), "#2a5aa8"); m.box(Math.round(x), Math.round(y), Math.round(z) + 1, Math.round(x) + 2, Math.round(y) + 3, Math.round(z) + 1, "#fbf8f0"); m.set(x + 1, y + 4, z, "#d8323a"); } },
  { id: "enpitsu", name: "鉛筆", slot: "hand", price: 50, draw: (m, [x, y, z]) => { for (let k = 0; k < 6; k++) m.set(x, y + k, z + 1, k === 5 ? "#3a3030" : k === 4 ? "#f0d0a0" : "#f2c230"); } },
  { id: "omamori", name: "合格祈願お守り", slot: "hand", price: 140, draw: (m, [x, y, z]) => { m.box(Math.round(x), Math.round(y), Math.round(z), Math.round(x) + 1, Math.round(y) + 2, Math.round(z), "#d8323a"); m.set(x, y + 3, z, "#e8c040"); m.set(x + 1, y + 1, z + 1, "#e8c040"); } },
  { id: "daruma", name: "だるま", slot: "hand", price: 160, draw: (m, [x, y, z]) => { m.ell(x + 0.5, y + 1.5, z + 0.5, 1.8, 2, 1.8, "#d8323a"); m.set(x, y + 2, z + 2, "#fbf8f0"); m.set(x + 1, y + 2, z + 2, "#fbf8f0"); m.set(x, y + 2, z + 2.6, INK); } },
  { id: "sensu", name: "扇子", slot: "hand", price: 90, draw: (m, [x, y, z]) => { for (let a = 0; a < 5; a++) for (let r = 1; r < 4; r++) { const t = Math.PI * (0.25 + a * 0.12); m.set(x + Math.cos(t) * r, y + Math.sin(t) * r, z + 1, a % 2 ? "#e85a5a" : "#fbf8f0"); } } }
];
const OK = Object.fromEntries(OUTFITS.map(o => [o.id, o]));
/* セリフ：型ごとに、スパルタ（ふだん）と、やさしい（頑張った日・点が伸びた日）。{h} 今日の勉強時間 {left} 目標まで {d} 本番まで {n} 名前 */
const VOICE = {
  kid: { spartan: ["まだ{h}時間しかやってないよ？それで本当に受かるの？", "{d}日しかないんだよ！ぼーっとしてる場合じゃないって！", "ねえ、スマホ見てる暇あったら単語1個でも覚えてよ！", "今日の目標まであと{left}時間。早くタイマー押して！", "サボったらぼく、消えちゃうからね。本気でやって！"], kind: ["すごいすごい！今日はめっちゃ頑張ったね！", "えへへ、ぼく、きみと一緒なら合格できる気がする！", "今日はよくやったよ。ちゃんと寝てね！"], morning: ["おはよ！今日の目標は{goal}時間だよ！", "おはよう！まずは単語からいこ！"] },
  elder: { spartan: ["ふん、{h}時間で満足しておるのか。そんな覚悟で受かると思うな。", "残り{d}日じゃ。一日の怠けは三日の遅れと心得よ。", "口を動かす前に手を動かせ。目標まであと{left}時間じゃ。", "わしが百年見てきた中で、ここで手を抜いた者は皆落ちた。", "眠いだと？試験は待ってはくれぬぞ。"], kind: ["うむ、今日はよう努めた。その積み重ねが合格への道じゃ。", "見事じゃ。今日のおぬしは昨日のおぬしより強い。", "よし、今日はもう休め。明日もまた続けるのじゃぞ。"], morning: ["朝じゃ。今日も{goal}時間、積み上げよ。", "起きたか。まずは単語じゃ。"] },
  samurai: { spartan: ["{h}時間とは片腹痛い。その刀、なまくらでござるか。", "本番まで{d}日。戦の前に休む侍などおらぬでござる。", "目標まであと{left}時間でござる。いざ、抜刀！", "迷いは剣を鈍らせる。机に向かうでござる！", "サボりは敵前逃亡と同じでござる。"], kind: ["見事な一日でござった！拙者、感服つかまつった。", "今日の勝ちは本物でござる。胸を張られよ。", "よく戦われた。今宵はゆるりと休まれよ。"], morning: ["おはようござる。本日の目標は{goal}時間でござる。", "朝稽古の時間でござる。まずは単語から！"] },
  cool: { spartan: ["{h}時間。話にならない。", "残り{d}日。今のままだと落ちる。それだけだ。", "目標まで{left}時間。言い訳はいらない。やれ。", "やる気がないなら、受験をやめろ。やるなら今すぐ机に向かえ。", "だいきの代わりに勉強してくれる奴はいない。"], kind: ["……悪くない。今日は認めてやる。", "結果が出たな。この調子を崩すな。", "今日はよくやった。休め。明日も同じ量だ。"], morning: ["今日の目標は{goal}時間。始めろ。", "起きたなら単語からだ。"] },
  lady: { spartan: ["あら、まだ{h}時間？その程度で合格できると思ってるのかしら。", "本番まで{d}日よ。甘えてる暇なんてないわ。", "目標まであと{left}時間。さっさと始めなさい。", "だらしないわね。背筋を伸ばして、ペンを持ちなさい。", "サボるような子、わたくしは面倒見ませんわよ。"], kind: ["ふふ、今日はなかなかやるじゃない。見直したわ。", "よく頑張ったわね。ご褒美に褒めてあげる。", "今日はもうおやすみなさい。明日も期待してるわ。"], morning: ["おはよう。今日の目標は{goal}時間よ。", "さあ、朝の単語から始めましょう。"] },
  yankee: { spartan: ["{h}時間だぁ？なめてんのか。受かる気あんのかよ。", "残り{d}日だぞ。ダラダラしてる場合じゃねえだろうが。", "目標まであと{left}時間。さっさとタイマー押せや。", "スマホ置け。話はそれからだ。", "そんなんじゃ受からねえぞ。気合い入れろ！"], kind: ["やるじゃねえか。今日のだいきは本物だ。", "へっ、ちゃんと結果出したな。見直したぜ。", "今日はもういい。しっかり寝て、明日もぶちかませ。"], morning: ["おう、起きたか。今日は{goal}時間だ。", "朝イチは単語だ。いくぞ。"] }
};

/* ===== ホーム ===== */
function nextExams() { const now = Date.now(); return parseExams(S.settings.exams).filter(e => e.at > now); }
function renderCountdown() {
  const ex = nextExams(), n = ex[0];
  if (!n) { $("cdName").textContent = "次の試験日が未設定"; $("cdD").textContent = "--"; $("cdHms").textContent = "--:--:--"; return; }
  let ms = n.at - Date.now(); const D = Math.floor(ms / 864e5); ms -= D * 864e5;
  const H = Math.floor(ms / 36e5); ms -= H * 36e5; const M = Math.floor(ms / 6e4); ms -= M * 6e4;
  $("cdName").textContent = n.label.replace(/（.*?）/g, ""); $("cdD").textContent = D; $("cdHms").textContent = pad(H) + ":" + pad(M) + ":" + pad(Math.floor(ms / 1000));
  const avg = (6 * targetFor("normal") + targetFor("refresh")) / 7;
  $("cdSub").textContent = labelDay(n.key) + " " + n.at.getHours() + ":" + pad(n.at.getMinutes()) + " 開始・残り約" + Math.round(avg * (n.at - Date.now()) / 864e5 / 60) + "時間。";
  const others = ex.slice(1, 3).map(e => `<span><b>D-${Math.ceil((e.at - Date.now()) / 864e5)}</b>${esc(e.label.replace(/（.*?）/g, ""))}</span>`).join("");
  if ($("cdOthers").dataset.v !== others) { $("cdOthers").innerHTML = others; $("cdOthers").dataset.v = others; }
}

/* 相棒のセリフ：頑張った日・点が伸びた日はやさしく、それ以外はスパルタ */
let lastLine = "";
function moodNow() {
  const k = dayKey(), tm = minOf(k), tg = targetFor(modeOf(k));
  const recentBest = (S.scores || []).some(s => s.best && daysBetween(s.date, k) <= 2);
  return tm >= tg || allClear(k) || recentBest ? "kind" : "spartan";
}
function pickLine(force) {
  const y = YK[S.game.partner] || { voice: "cool" }, v = VOICE[y.voice] || VOICE.cool;
  const k = dayKey(), tm = minOf(k), tg = targetFor(modeOf(k)), ex = nextExams()[0];
  const hour = new Date().getHours(), d = S.days[k] || {};
  let mood = moodNow(), pool = v[mood];
  if (!force && hour >= 5 && hour < 10 && tm < 30) { pool = v.morning; mood = "spartan"; }
  let line = pool[Math.floor(Math.random() * pool.length)], guard = 0;
  while (pool.length > 1 && line === lastLine && guard++ < 8) line = pool[Math.floor(Math.random() * pool.length)];
  lastLine = line;
  const txt = line.replace("{h}", hrs(tm)).replace("{left}", hrs(Math.max(0, tg - tm))).replace("{d}", ex ? Math.ceil((ex.at - Date.now()) / 864e5) : "?").replace("{goal}", trimH(tg)).replace("{n}", USER_NAME);
  $("bubble").textContent = txt; $("bubble").dataset.mood = mood;
}
let buddyKey = "";
function renderBuddy() {
  const id = S.game.partner, y = YK[id], img = $("buddyImg");
  $("buddyCanvas").hidden = true;
  if (!y) {
    $("bName").textContent = "相棒なし"; $("bRar").hidden = true; $("bLv").textContent = ""; $("evolveBtn").hidden = true; img.hidden = true; $("buddyGear").innerHTML = "";
    $("bEvo").textContent = YOKAI.length ? "図鑑から選ぶ" : "新しいキャラを準備中"; $("bEvoBar").style.width = "0%";
    if (!$("bubble").textContent) pickLine(); return;
  }
  const outfit = {}; // 着せ替えはやめた
  $("bName").textContent = y.name; $("bRar").hidden = false; $("bRar").textContent = RARITY[y.rarity].name; $("bRar").className = "rar " + RARITY[y.rarity].cls;
  const ex = expOf(id), lv = lvOf(ex), nf = nextForm(id), ready = canEvolve(id);
  $("bLv").textContent = "Lv." + lv;
  if (nf) { const need = (evolveLv(id) - 1) * LV_MIN; $("bEvo").textContent = ready ? "進化できる！" : "進化 Lv." + evolveLv(id) + "まで あとポモドーロ " + Math.ceil(Math.max(0, need - ex) / LV_MIN) + "回"; $("bEvoBar").style.width = clamp(100 * ex / need, 0, 100) + "%"; }
  else { $("bEvo").textContent = "最終形態　次のLvまで " + Math.ceil(LV_MIN - ex % LV_MIN) + "分"; $("bEvoBar").style.width = (100 * (ex % LV_MIN) / LV_MIN) + "%"; }
  $("evolveBtn").hidden = !ready; $("evolveBtn").dataset.id = id;
  const key = id + JSON.stringify(outfit);
  if (key !== buddyKey) { buddyKey = key; img.hidden = false; img.src = thumb(id); $("buddyGear").innerHTML = gearHtml(outfit); }
  if (!$("bubble").textContent) pickLine();
}


function renderPhase() {
  const k = dayKey(), p = phaseOf(k), total = daysBetween(p.from, p.to) + 1, i = clamp(daysBetween(p.from, k) + 1, 1, total);
  $("phName").textContent = p.name; $("phTip").textContent = p.tip; $("phDays").textContent = i + " / " + total + "日目";
}
function renderTasks() {
  const k = dayKey(), list = tasksOf(k), ul = $("taskList");
  const html = list.map(t => {
    const done = t.count >= t.goal, pct = clamp(100 * t.count / t.goal, 0, 100);
    const ctl = t.auto ? `<button type="button" data-go="learn" data-tab="${t.auto === "words" ? "words" : t.auto}">始める</button>` :
      `<button type="button" data-t="${t.id}" data-d="-1">−1</button><button type="button" data-t="${t.id}" data-d="1">＋1</button>` +
      (t.goal >= 10 ? `<button type="button" data-t="${t.id}" data-d="10">＋10</button>` : "") + (t.custom ? `<button type="button" data-del="${t.id}">消す</button>` : "");
    return `<li class="task${done ? " done" : ""}" data-s="${t.subj || ""}"><span class="nm">${esc(t.name)}<small>${t.subj ? SUBJ[t.subj] : "自分で足したタスク"}${t.auto ? "・自動カウント" : ""}</small></span>
      <span class="ct num">${t.count}<small>/${t.goal}${esc(t.unit)}</small></span><div class="bar-p"><i class="${done ? "ok" : ""}" style="width:${pct}%"></i></div><div class="ctl">${ctl}</div></li>`;
  }).join("");
  if (ul.dataset.v !== html) { ul.innerHTML = html; ul.dataset.v = html; }
  const ac = allClear(k);
  $("clearStamp").hidden = !ac;
  $("taskSum").textContent = "今日のノルマ一覧" + (ac ? "　全クリア！" : "");
  const tm = minOf(k), tg = targetFor(modeOf(k));
  $("homeTime").textContent = hrs(tm); $("homeTarget").textContent = "/ " + trimH(tg) + "時間"; $("homeClear").textContent = list.filter(t => t.count >= t.goal).length + "/" + list.length; $("homeTimeBar").style.width = clamp(100 * tm / tg, 0, 100) + "%"; $("homeTimeBar").className = tm >= tg ? "ok" : "";
  $("homeStreak").textContent = streakNow(); $("homeMode").textContent = modeOf(k) === "refresh" ? "リフレッシュ日" : "通常日";
}
function renderDayNotes() {
  const k = dayKey(), d = S.days[k] || {}, hour = new Date().getHours();
  const g = $("goalText"); if (document.activeElement !== g && g.value !== (d.goal || "")) g.value = d.goal || "";
  $("nightCard").hidden = !(hour >= 20 || hour < DAY_START_HOUR || d.review);
  const r = $("reviewText"); if (document.activeElement !== r && r.value !== (d.review || "")) r.value = d.review || "";
  for (const [id, key] of [["moodBtns", "mood"], ["energyBtns", "energy"]]) $(id).querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(Number(b.dataset.v) === d[key])));
  $("nightSum").textContent = "今日は " + hrs(minOf(k)) + "時間、ノルマ " + tasksOf(k).filter(t => t.count >= t.goal).length + "/" + tasksOf(k).length + "。";
}
/* 今やること：ノルマのうち、まだ終わっていない最初の1つと、そのやり方 */
const HOW = {
  words: "見た瞬間に意味が浮かぶまで",
  lecture: "授業を1講見る。",
  gq: "問題集か 勉強 › 文法",
  reading: "時間を計って1題。",
  past: "本番と同じ時間で解いて、答え合わせまで。",
  kobun: "見た瞬間に意味が浮かぶまで。",
  seikei: "一問一答。",
  pastja: "漢字・知識 → 古文 → 現代文の順。迷ったら飛ばす。",
  jodo: "意味と接続、「で」「ぬ」「なり」の見分け。",
  kanji: "勉強 › 漢字 で自動カウント",
  fix: "今週間違えた問題だけ。",
  bag: "受験票・時計・鉛筆・消しゴム・お金。",
  idiom: "勉強 › 文法 › 英熟語",
  kogo: "勉強 › 文法 › 古文",
  exam: "いってらっしゃい。"
};
function nextTask() { return tasksOf(dayKey()).find(t => t.count < t.goal) || null; }
function renderNext() {
  const k = dayKey(), list = tasksOf(k), t = nextTask(), done = list.filter(x => x.count >= x.goal).length;
  $("nextCount").textContent = done + " / " + list.length + " クリア";
  $("nextDots").innerHTML = list.map(x => `<i class="${x.count >= x.goal ? "ok" : t && x.id === t.id ? "now" : ""}"></i>`).join("");
  $("nextGuide").hidden = econ().totalMin > 0;
  const running = S.timer && S.timer.running, ctl = $("nextCtl");
  if (!t) {
    $("nextStep").textContent = "今日のノルマ";
    $("nextName").textContent = "全部クリア！"; $("nextProg").hidden = true; ctl.innerHTML = ""; ctl.dataset.v = ""; $("nextBtn").className = "big-btn";
    $("nextHow").textContent = "あとは時間を積むだけ。目標 " + trimH(targetFor(modeOf(k))) + "時間。";
    $("nextBtn").textContent = running ? "タイマーを見る" : "タイマーを始める"; $("nextBtn").dataset.k = "timer"; $("nextBtn").dataset.s = "en"; return;
  }
  $("nextStep").textContent = "次はこれ";
  $("nextName").textContent = t.name;
  $("nextProg").hidden = t.goal <= 1;
  $("nextNum").textContent = t.count + " / " + t.goal + t.unit; $("nextBar").style.width = clamp(100 * t.count / t.goal, 0, 100) + "%";
  $("nextHow").textContent = HOW[t.id] || "";
  $("nextBtn").className = t.auto ? "big-btn" : "btn ghost timer-btn";
  if (t.auto) { $("nextBtn").textContent = { words: "英単語を始める", kobun: "古文単語を始める", seikei: "政経を始める" }[t.auto] || "始める"; $("nextBtn").dataset.k = "learn:" + t.auto; ctl.innerHTML = ""; ctl.dataset.v = ""; }
  else {
    $("nextBtn").textContent = running ? "タイマー中" : "タイマー"; $("nextBtn").dataset.k = "timer"; $("nextBtn").dataset.s = t.subj || "en";
    const h = (t.goal >= 10 ? `<button type="button" class="sm" data-nt="${t.id}" data-nd="10">＋10</button>` : "") +
      `<button type="button" class="done-btn" data-nt="${t.id}" data-nv="${t.goal}">終わった</button>`;
    if (ctl.dataset.v !== h) { ctl.innerHTML = h; ctl.dataset.v = h; }
  }
}
function renderHome() { renderCountdown(); renderNext(); renderBuddy(); renderPassMini(); renderPhase(); renderTasks(); renderFit(); renderDayNotes(); renderActiveTicket("homeTicket"); }

function bindHome() {
  $("taskList").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.go) { if (b.dataset.tab) learnTab = b.dataset.tab; return go(b.dataset.go); }
    if (!ready()) return;
    const k = dayKey();
    if (b.dataset.del) return patchDay(k, d => { d.custom = (d.custom || []).filter(c => c.id !== b.dataset.del); });
    const id = b.dataset.t, dlt = Number(b.dataset.d), before = allClear(k);
    patchDay(k, d => { d.tasks = d.tasks || {}; d.tasks[id] = Math.max(0, (d.tasks[id] || 0) + dlt); }).then(() => {
      if (!before && allClear(k)) { sfx("done"); confetti(); toast("今日のノルマ全クリア！小判＋20・券＋15"); pickLine(true); } else sfx("tap");
    });
  });
  $("addTask").addEventListener("submit", e => {
    e.preventDefault(); if (!ready()) return;
    const name = $("atName").value.trim(), goal = Math.max(1, parseInt($("atGoal").value, 10) || 1); if (!name) return;
    patchDay(dayKey(), d => { d.custom = [...(d.custom || []), { id: "c" + Date.now().toString(36), name, goal, unit: $("atUnit").value.trim() }]; });
    $("atName").value = ""; $("atUnit").value = ""; toast("追加した");
  });
  let gT = 0;
  $("goalText").addEventListener("input", () => { clearTimeout(gT); gT = setTimeout(() => { if (ready()) patchDay(dayKey(), d => { d.goal = $("goalText").value.trim(); }); }, 700); });
  let rT = 0;
  $("reviewText").addEventListener("input", () => { clearTimeout(rT); rT = setTimeout(() => { if (ready()) patchDay(dayKey(), d => { d.review = $("reviewText").value.trim(); }); }, 700); });
  for (const [id, key] of [["moodBtns", "mood"], ["energyBtns", "energy"]]) $(id).addEventListener("click", e => { const b = e.target.closest("button"); if (!b || !ready()) return; patchDay(dayKey(), d => { d[key] = Number(b.dataset.v); }); sfx("tap"); });
  $("nextCtl").addEventListener("click", e => {
    const b = e.target.closest("button[data-nt]"); if (!b || !ready()) return;
    const k = dayKey(), id = b.dataset.nt, before = allClear(k);
    patchDay(k, d => { d.tasks = d.tasks || {}; d.tasks[id] = b.dataset.nv ? Math.max(Number(b.dataset.nv), d.tasks[id] || 0) : (d.tasks[id] || 0) + Number(b.dataset.nd); }).then(() => {
      const t = tasksOf(k).find(x => x.id === id), nx = nextTask();
      if (!before && allClear(k)) { sfx("done"); confetti(); toast("今日のノルマ全クリア！小判＋20・券＋15"); pickLine(true); }
      else if (t && t.count >= t.goal) { sfx("done"); toast("クリア！ 次は「" + (nx ? nx.name : "") + "」"); }
      else sfx("tap");
    });
  });
  $("nextBtn").onclick = e => {
    const b = e.currentTarget, kind = b.dataset.k || "";
    if (kind.startsWith("learn:")) { learnTab = kind.slice(6); return go("learn"); }
    go("timer");
    if (!(S.timer && S.timer.running)) { tSubj = b.dataset.s || "en"; timerStart(); }
  };
  $("talkBtn").onclick = () => { pickLine(true); sfx("tap"); };
  $("evolveBtn").onclick = e => evolve(e.currentTarget.dataset.id);
  $("bubble").onclick = () => pickLine(true);
}
function confetti() {
  if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const c = document.createElement("div"); c.className = "confetti";
  const cols = ["#e8892c", "#f6b25a", "#d6402c", "#1d8a5a", "#4a7fd0", "#b8860b"];
  for (let i = 0; i < 60; i++) { const s = document.createElement("i"); s.style.left = Math.random() * 100 + "%"; s.style.background = cols[i % cols.length]; s.style.animationDelay = Math.random() * 0.5 + "s"; s.style.animationDuration = 1.2 + Math.random() * 1 + "s"; c.append(s); }
  document.body.append(c); setTimeout(() => c.remove(), 2800);
}

/* ===== タイマー（ポモドーロ・科目別） ===== */
const PRESETS = { "25-5": [25, 5], "50-10": [50, 10], "90-15": [90, 15] };
const QUOTES = [
  ["為せば成る　為さねば成らぬ何事も", "上杉鷹山"], ["千里の道も一歩から", "老子"], ["天才とは、1%のひらめきと99%の努力である", "トーマス・エジソン"],
  ["あきらめたらそこで試合終了ですよ", "安西先生『SLAM DUNK』"], ["明日死ぬかのように生きよ。永遠に生きるかのように学べ。", "マハトマ・ガンディー"],
  ["It always seems impossible until it's done.", "ネルソン・マンデラ"], ["努力は必ず報われる。もし報われない努力があるのならば、それはまだ努力と呼べない。", "王貞治"],
  ["今日の1時間は、本番の1点になる。", "FLASH PASS"], ["才能の差より、続けた日数の差のほうがでかい。", "FLASH PASS"], ["やる気は待っても来ない。机に座った5分後に来る。", "FLASH PASS"],
  ["試験会場で頼れるのは、今日までに積んだものだけだ。", "FLASH PASS"], ["休憩は短く、戻るのは早く。", "FLASH PASS"]
];
let tSubj = "en", tPreset = "25-5";
function timerView() {
  const t = S.timer || {}, now = Date.now();
  if (!t.running) return { phase: "idle", left: PRESETS[tPreset][0] * 60000, total: PRESETS[tPreset][0] * 60000 };
  if (!t.phase) return { phase: "legacy", el: now - t.startedAt };
  if (t.paused) return { phase: t.phase, paused: true, left: t.leftMs, total: (t.fullMin || t.durMin) * 60000 };
  const total = t.durMin * 60000, el = now - t.startedAt;
  return { phase: t.phase, left: Math.max(0, total - el), total: (t.fullMin || t.durMin) * 60000, el };
}
/** 勉強した分を記録（科目別にも足す） */
function commitStudy(k, min, subj, pomo) {
  if (min <= 0 && !pomo) return Promise.resolve();
  const p = S.game.partner, before = p ? lvOf(expOf(p)) : 0;
  return patchDay(k, d => { d.min = Math.round(((d.min || 0) + min) * 10) / 10; d.subj = d.subj || {}; d.subj[subj] = Math.round(((d.subj[subj] || 0) + min) * 10) / 10; if (pomo) d.pomos = (d.pomos || 0) + 1; })
    .then(() => {
      // ポモドーロの時間は相棒の経験値にもなる
      if (!p || !YK[p] || min <= 0) return;
      return patchDoc("game", v => { v.owned = v.owned || {}; const o = v.owned[p] || { at: Date.now(), exp: 0 }; o.exp = Math.round(((o.exp || 0) + min) * 10) / 10; v.owned[p] = o; })
        .then(() => { const after = lvOf(expOf(p)); if (after > before) { sfx("done"); toast(YK[p].name + " が Lv." + after + " に上がった！" + (canEvolve(p) ? "　進化できる！" : "")); buddyKey = ""; } });
    });
}
let busy = false;
async function timerStart() {
  if (!ready() || busy) return; busy = true;
  const [w] = PRESETS[tPreset];
  try { await backend.save("timer", { running: true, phase: "work", startedAt: Date.now(), durMin: w, fullMin: w, subject: tSubj, preset: tPreset, day: dayKey() }); sfx("ok"); } finally { busy = false; }
}
async function timerPause() {
  const t = S.timer; if (!t.running || busy) return; busy = true;
  try {
    if (t.paused) { await backend.save("timer", { ...t, paused: false, startedAt: Date.now(), durMin: t.leftMs / 60000 }); }
    else {
      const el = (Date.now() - t.startedAt) / 60000, left = Math.max(0, t.durMin * 60000 - el * 60000);
      if (t.phase === "work") await commitStudy(t.day || dayKey(), Math.min(el, t.durMin), t.subject || "en", false);
      await backend.save("timer", { ...t, paused: true, leftMs: left });
    }
  } finally { busy = false; }
}
async function timerStop() {
  const t = S.timer; if (!t.running || busy) return; busy = true;
  try {
    let add = 0;
    if (!t.phase) add = (Date.now() - t.startedAt) / 60000;
    else if (t.phase === "work" && !t.paused) add = Math.min((Date.now() - t.startedAt) / 60000, t.durMin);
    if (add > 0) await commitStudy(t.day || dayKey(), add, t.subject || "en", false);
    await backend.save("timer", { running: false });
    if (add > 0.5) toast(hrs(add) + "時間 記録した。"); 
  } finally { busy = false; }
}
/** 毎秒：区切りが終わったら記録して、休憩へ／休憩が終わったら止める */
async function timerTick() {
  const t = S.timer; if (!t || !t.running || !t.phase || t.paused || busy) return;
  if (Date.now() - t.startedAt < t.durMin * 60000) return;
  busy = true;
  try {
    if (t.phase === "work") {
      await commitStudy(t.day || dayKey(), t.durMin, t.subject || "en", true);
      const [, b] = PRESETS[t.preset] || [25, 5];
      await backend.save("timer", { running: true, phase: "break", startedAt: Date.now(), durMin: b, fullMin: b, subject: t.subject, preset: t.preset, day: dayKey() });
      sfx("bell"); toast("1セット終わり！小判＋5。" + b + "分休憩。"); showBreakQuote();
    } else {
      await backend.save("timer", { running: false });
      sfx("bell"); toast("休憩終わり。次のセットを始めよう。");
    }
  } finally { busy = false; }
}
function showBreakQuote() {
  const mine = (S.quotes || []).map(q => [q.text, q.by || "自分"]);
  const pool = QUOTES.concat(mine, mine), q = pool[Math.floor(Math.random() * pool.length)];
  $("breakQuote").textContent = q[0]; $("breakBy").textContent = "— " + q[1];
}
function renderTimer() {
  const v = timerView(), t = S.timer || {};
  const ring = $("ring"), C = 2 * Math.PI * 46;
  let label, clock, frac;
  if (v.phase === "legacy") { const s = Math.floor(v.el / 1000); clock = Math.floor(s / 3600) + ":" + pad(Math.floor(s / 60) % 60) + ":" + pad(s % 60); label = "計測中"; frac = 1; }
  else { const s = Math.ceil(v.left / 1000); clock = pad(Math.floor(s / 60)) + ":" + pad(s % 60); frac = v.total ? v.left / v.total : 1; label = v.phase === "work" ? (v.paused ? "一時停止中" : SUBJ[t.subject || "en"] + "を勉強中") : v.phase === "break" ? (v.paused ? "一時停止中" : "休憩中") : "準備OK"; }
  $("tClock").textContent = clock; $("tPhase").textContent = label; ring.dataset.phase = v.phase;
  $("ringArc").style.strokeDasharray = C; $("ringArc").style.strokeDashoffset = C * (1 - frac);
  $("ringArc").style.stroke = v.phase === "break" ? "var(--good)" : "var(--lantern)";
  const running = !!t.running;
  $("tStart").hidden = running; $("tPause").hidden = !running || !t.phase; $("tStop").hidden = !running;
  $("tPause").textContent = t.paused ? "再開" : "一時停止";
  $("breakBox").hidden = v.phase !== "break";
  if (v.phase === "break" && !$("breakQuote").textContent) showBreakQuote();
  document.querySelectorAll("#subjChips button").forEach(b => { b.setAttribute("aria-pressed", String(b.dataset.s === (running ? t.subject : tSubj))); b.disabled = running; });
  document.querySelectorAll("#presetChips button").forEach(b => { b.setAttribute("aria-pressed", String(b.dataset.p === (running ? t.preset : tPreset))); b.disabled = running; });
  const k = dayKey(), d = S.days[k] || {}, sub = { ...(d.subj || {}) };
  if (t.running && t.phase === "work" && !t.paused) sub[t.subject] = (sub[t.subject] || 0) + timerRunMin();
  if (t.running && !t.phase) sub.en = (sub.en || 0) + timerRunMin();
  const max = Math.max(60, ...Object.values(sub).map(Number));
  $("subjBars").innerHTML = Object.entries(SUBJ).map(([s, n]) => `<div><span>${n}</span><div class="bar-p"><i style="width:${100 * (sub[s] || 0) / max}%"></i></div><span class="num dot">${hrs(sub[s] || 0)}h</span></div>`).join("");
  const tg = targetFor(modeOf(k)), done = minOf(k);
  $("timerToday").textContent = hrs(minOf(k)) + " / " + trimH(tg) + "h";
  $("timerBar").style.width = Math.min(100, tg ? 100 * done / tg : 0) + "%"; $("timerBar").classList.toggle("ok", done >= tg);
}
function bindTimer() {
  $("subjChips").onclick = e => { const b = e.target.closest("button"); if (b && !b.disabled) { tSubj = b.dataset.s; renderTimer(); } };
  $("presetChips").onclick = e => { const b = e.target.closest("button"); if (b && !b.disabled) { tPreset = b.dataset.p; renderTimer(); } };
  $("tStart").onclick = timerStart; $("tPause").onclick = timerPause; $("tStop").onclick = timerStop;
}

/* ===== 文法の確認問題（単元ごとに8問・4択） =====
   形：[問題文, [選択肢4つ], 正解の番号(0始まり), ひとこと解説]　「（　）」が空所 */
const GQ = {
  /* ---------- 中学文法 ---------- */
  jh0: [ // be動詞と一般動詞
    ["My brother （　） a high school student.", ["am", "is", "are", "be"], 1, "主語が3人称単数 → is"],
    ["They （　） in the library now.", ["is", "am", "are", "be"], 2, "主語が複数 → are"],
    ["Ken （　） soccer every day.", ["play", "plays", "playing", "is play"], 1, "3人称単数・現在 → 動詞に -s"],
    ["（　） you like music?", ["Are", "Is", "Do", "Does"], 2, "一般動詞の疑問文 → Do / Does"],
    ["She （　） have a car.", ["don't", "doesn't", "isn't", "aren't"], 1, "3人称単数の否定 → doesn't + 原形"],
    ["（　） your sister a nurse?", ["Do", "Does", "Is", "Are"], 2, "nurse は名詞 → be動詞の疑問文"],
    ["My father （　） to work by bus.", ["go", "goes", "going", "is go"], 1, "3人称単数 → goes"],
    ["We （　） not busy today.", ["do", "does", "is", "are"], 3, "busy は形容詞 → be動詞の否定"]
  ],
  jh1: [ // 時制（現在・過去・未来）
    ["I （　） to Kyoto last summer.", ["go", "went", "have gone", "will go"], 1, "last summer → 過去形"],
    ["It （　） rain tomorrow.", ["will", "is", "was", "did"], 0, "tomorrow → will + 原形"],
    ["She （　） her homework an hour ago.", ["finishes", "finished", "will finish", "has finished"], 1, "ago → 過去形（現在完了とは使わない）"],
    ["Water （　） at 100℃.", ["boil", "boils", "boiled", "will boil"], 1, "不変の真理 → 現在形"],
    ["We are going to （　） our grandmother next week.", ["visit", "visits", "visited", "visiting"], 0, "be going to + 原形"],
    ["（　） you see the movie yesterday?", ["Do", "Does", "Did", "Will"], 2, "yesterday → Did"],
    ["He didn't （　） breakfast this morning.", ["eat", "ate", "eats", "eaten"], 0, "didn't + 原形"],
    ["I （　） up at six every morning.", ["get", "got", "will get", "getting"], 0, "習慣 → 現在形"]
  ],
  jh2: [ // 進行形
    ["Look! The baby （　）.", ["sleeps", "is sleeping", "slept", "sleep"], 1, "今まさに → 現在進行形"],
    ["I （　） TV when you called me.", ["watch", "am watching", "was watching", "watched"], 2, "過去のある時点で進行中 → 過去進行形"],
    ["What （　） you doing now?", ["do", "are", "were", "did"], 1, "now → 現在進行形 are you doing"],
    ["She （　） a red dress today.", ["wears", "is wearing", "wear", "wore"], 1, "一時的な状態 → 進行形"],
    ["I （　） the answer.", ["know", "am knowing", "was knowing", "knowing"], 0, "know は状態動詞 → 進行形にしない"],
    ["They were （　） in the river then.", ["swim", "swam", "swimming", "swims"], 2, "be + -ing（swim → swimming）"],
    ["We （　） for Tokyo tomorrow morning.", ["leave", "are leaving", "left", "were leaving"], 1, "確定した近い予定 → 現在進行形"],
    ["This book （　） to me.", ["belongs", "is belonging", "belong", "was belonging"], 0, "belong は状態動詞"]
  ],
  jh3: [ // 現在完了
    ["I have （　） this movie three times.", ["see", "saw", "seen", "seeing"], 2, "have + 過去分詞（経験）"],
    ["She has lived here （　） 2015.", ["for", "since", "from", "in"], 1, "起点 → since"],
    ["We have known each other （　） ten years.", ["for", "since", "during", "ago"], 0, "期間 → for"],
    ["Have you ever （　） to Hokkaido?", ["go", "went", "been", "gone"], 2, "経験の「行ったことがある」→ have been to"],
    ["He has just （　） his lunch.", ["finish", "finished", "finishing", "finishes"], 1, "完了 just"],
    ["I （　） my key, so I can't open the door.", ["lose", "have lost", "losing", "am losing"], 1, "結果（今もない）→ 現在完了"],
    ["Have you finished your homework （　）?", ["already", "yet", "ever", "since"], 1, "疑問文の「もう」→ yet"],
    ["When （　） you arrive in Japan?", ["have", "did", "has", "do"], 1, "When は現在完了と使えない → 過去形"]
  ],
  jh4: [ // 助動詞
    ["You （　） be quiet in the library.", ["must", "can't", "need", "may to"], 0, "義務 → must"],
    ["（　） I use your pen?", ["Must", "May", "Should", "Will to"], 1, "許可を求める → May I ～?"],
    ["You don't （　） to come tomorrow.", ["must", "have", "should", "can"], 1, "don't have to = ～する必要はない"],
    ["She （　） speak three languages.", ["can", "cans", "can to", "is can"], 0, "助動詞 + 原形・-s はつかない"],
    ["It's late. You （　） go to bed.", ["should", "will be", "are", "had"], 0, "助言 → should"],
    ["He （　） be tired. He worked all day.", ["must", "can", "may not", "needn't"], 0, "強い推量「～に違いない」→ must"],
    ["（　） you open the window?", ["Will", "Must", "Shall", "May"], 0, "依頼 → Will / Can you ～?"],
    ["（　） we go shopping?", ["Shall", "Will", "Must", "Do"], 0, "提案 → Shall we ～?"]
  ],
  jh5: [ // 命令文・感嘆文
    ["（　） careful.", ["Be", "Are", "Is", "Being"], 0, "命令文は原形から（be動詞なら Be）"],
    ["（　） run in the hallway.", ["Not", "Don't", "No", "Doesn't"], 1, "否定の命令 → Don't + 原形"],
    ["（　） beautiful flower this is!", ["How", "What", "What a", "How a"], 2, "What a + 形容詞 + 名詞!"],
    ["（　） fast he runs!", ["What", "How", "What a", "So"], 1, "How + 形容詞/副詞!"],
    ["（　） play tennis after school.", ["Let's", "Let", "Shall", "Lets"], 0, "誘い → Let's + 原形"],
    ["Please （　） me your name.", ["tell", "tells", "telling", "to tell"], 0, "Please + 原形"],
    ["（　） kind you are!", ["What", "How", "What a", "Very"], 1, "名詞がない → How"],
    ["Hurry up, （　） you'll miss the bus.", ["and", "or", "but", "so"], 1, "命令文, or ～ = さもないと"]
  ],
  jh6: [ // 受け身
    ["This bridge was （　） ten years ago.", ["build", "built", "building", "builds"], 1, "be + 過去分詞"],
    ["English is （　） in many countries.", ["speak", "spoke", "spoken", "speaking"], 2, "speak の過去分詞は spoken"],
    ["The room is cleaned （　） her every day.", ["by", "with", "of", "from"], 0, "行為者 → by"],
    ["The mountain is covered （　） snow.", ["by", "with", "at", "in"], 1, "be covered with"],
    ["I was surprised （　） the news.", ["at", "with", "to", "of"], 0, "be surprised at"],
    ["（　） this letter written by Tom?", ["Did", "Was", "Does", "Has"], 1, "受け身の疑問文 → be動詞を前へ"],
    ["He is known （　） everyone in this town.", ["by", "to", "for", "as"], 1, "be known to 〈人〉 = ～に知られている"],
    ["The concert will （　） held next Sunday.", ["be", "is", "been", "being"], 0, "助動詞 + be + 過去分詞"]
  ],
  jh7: [ // 不定詞
    ["I want （　） a doctor.", ["be", "to be", "being", "been"], 1, "want to ～（名詞的用法）"],
    ["I have a lot of homework （　）.", ["do", "to do", "doing", "done"], 1, "形容詞的用法「やるべき宿題」"],
    ["She went to the store （　） some milk.", ["buy", "to buy", "buying", "bought"], 1, "副詞的用法（目的）"],
    ["I was happy （　） the news.", ["hear", "to hear", "hearing", "heard"], 1, "感情の原因 → to 不定詞"],
    ["It is difficult （　） me to read this book.", ["of", "for", "to", "by"], 1, "It is ～ for 〈人〉 to …"],
    ["It is kind （　） you to help me.", ["of", "for", "to", "with"], 0, "人の性質を表す形容詞 → of 〈人〉"],
    ["Do you know how （　） this machine?", ["use", "to use", "using", "used"], 1, "how to ～ = ～のしかた"],
    ["My mother told me （　） my room.", ["clean", "to clean", "cleaning", "cleaned"], 1, "tell 〈人〉 to ～"]
  ],
  jh8: [ // 動名詞
    ["I enjoyed （　） with you.", ["talk", "to talk", "talking", "talked"], 2, "enjoy の後は動名詞"],
    ["He finished （　） the report.", ["write", "to write", "writing", "written"], 2, "finish の後は動名詞"],
    ["（　） English is fun.", ["Learn", "Learning", "Learned", "Learns"], 1, "主語になる動名詞"],
    ["Thank you for （　） me.", ["help", "to help", "helping", "helped"], 2, "前置詞の後は動名詞"],
    ["She is good at （　） the piano.", ["play", "to play", "playing", "played"], 2, "be good at -ing"],
    ["Stop （　）. The baby is sleeping.", ["talk", "talking", "to talk", "talked"], 1, "stop -ing = ～するのをやめる"],
    ["I'm looking forward to （　） you.", ["see", "seeing", "saw", "be seen"], 1, "look forward to -ing（to は前置詞）"],
    ["How about （　） out for dinner?", ["go", "going", "to go", "went"], 1, "How about -ing?"]
  ],
  jh9: [ // 比較
    ["Tom is （　） than Ken.", ["tall", "taller", "tallest", "more tall"], 1, "比較級 + than"],
    ["This is the （　） book of the three.", ["interesting", "more interesting", "most interesting", "interestinger"], 2, "長い語の最上級 → most"],
    ["She runs as （　） as her brother.", ["fast", "faster", "fastest", "more fast"], 0, "as + 原級 + as"],
    ["Mt. Fuji is the highest mountain （　） Japan.", ["of", "in", "than", "at"], 1, "場所・範囲 → in"],
    ["He is the tallest （　） the five boys.", ["in", "of", "than", "at"], 1, "複数の仲間 → of"],
    ["This bag is （　） than that one.", ["good", "better", "best", "more good"], 1, "good の比較級は better"],
    ["Which do you like （　）, tea or coffee?", ["good", "well", "better", "best"], 2, "2つのうち → better"],
    ["My room is not as （　） as yours.", ["big", "bigger", "biggest", "more big"], 0, "not as ～ as … = …ほど～ない"]
  ],
  jh10: [ // 関係代名詞
    ["I have a friend （　） lives in Osaka.", ["who", "which", "whose", "what"], 0, "先行詞が人・主格 → who"],
    ["This is the book （　） I bought yesterday.", ["who", "which", "whose", "what"], 1, "先行詞がもの・目的格 → which / that"],
    ["I know a girl （　） father is a pilot.", ["who", "which", "whose", "that"], 2, "所有格 → whose"],
    ["The man （　） is standing there is my uncle.", ["which", "who", "whose", "what"], 1, "先行詞が人 → who"],
    ["This is the only picture （　） I have.", ["who", "whose", "that", "what"], 2, "the only がつく → that が好まれる"],
    ["（　） he said is true.", ["That", "Which", "What", "Who"], 2, "先行詞なし「～すること」→ what"],
    ["The dog （　） is running there is mine.", ["who", "which", "whose", "what"], 1, "先行詞が動物 → which"],
    ["The cake she made （　） delicious.", ["was", "were", "is being", "be"], 0, "主語は The cake（目的格の関係代名詞の省略）"]
  ],
  jh11: [ // 間接疑問・付加疑問
    ["Do you know where she （　）?", ["lives", "does live", "do live", "living"], 0, "間接疑問 → 疑問詞 + 主語 + 動詞"],
    ["I don't know what time （　）.", ["is it", "it is", "does it", "it does"], 1, "語順は主語 + 動詞"],
    ["You are a student, （　）?", ["aren't you", "don't you", "are you", "isn't it"], 0, "肯定文 → 否定の付加疑問"],
    ["She can swim, （　）?", ["can she", "can't she", "doesn't she", "isn't she"], 1, "助動詞 can → can't she"],
    ["He didn't come, （　）?", ["did he", "didn't he", "does he", "was he"], 0, "否定文 → 肯定の付加疑問"],
    ["Tell me why you （　） late.", ["were", "were you", "did", "was you"], 0, "間接疑問の中は平叙文の語順"],
    ["Let's go, （　）?", ["shall we", "will you", "don't we", "do we"], 0, "Let's ～, shall we?"],
    ["I wonder if it （　） tomorrow.", ["rains", "will rain", "rained", "raining"], 1, "名詞節の if（～かどうか）→ 未来は will"]
  ],
  jh12: [ // 文型（SVO・SVOC）
    ["The news made me （　）.", ["happy", "happily", "happiness", "to happy"], 0, "make O C（C は形容詞）"],
    ["We call him （　）.", ["Ken", "to Ken", "as Ken", "for Ken"], 0, "call O C"],
    ["She looks （　）.", ["sadly", "sad", "sadness", "to sad"], 1, "look + 形容詞（SVC）"],
    ["My father gave （　） a watch.", ["me", "to me", "my", "for me"], 0, "give 〈人〉〈物〉（SVOO）"],
    ["He bought a bag （　） his wife.", ["to", "for", "of", "at"], 1, "buy 〈物〉 for 〈人〉"],
    ["I showed my picture （　） her.", ["to", "for", "of", "with"], 0, "show 〈物〉 to 〈人〉"],
    ["Please keep the door （　）.", ["open", "opening", "opens", "to open"], 0, "keep O C"],
    ["This soup tastes （　）.", ["well", "good", "nicely", "goodly"], 1, "taste + 形容詞"]
  ],
  jh13: [ // 接続詞・前置詞
    ["I was tired, （　） I went to bed early.", ["but", "so", "or", "because"], 1, "結果 → so"],
    ["（　） it was raining, we went out.", ["Because", "Though", "If", "When"], 1, "逆接 → Though / Although"],
    ["I'll call you （　） I get home.", ["when", "while", "until", "since"], 0, "～したら → when（中は現在形）"],
    ["Wait here （　） I come back.", ["by", "until", "since", "during"], 1, "～まで（継続）→ until"],
    ["Finish this （　） Friday.", ["until", "by", "in", "for"], 1, "～までに（期限）→ by"],
    ["I study （　） night.", ["in", "on", "at", "for"], 2, "at night"],
    ["He was born （　） May 5.", ["in", "on", "at", "for"], 1, "日付 → on"],
    ["I fell asleep （　） the movie.", ["while", "during", "for", "when"], 1, "名詞の前 → during（while は節）"]
  ],

  /* ---------- ハイレベル英文法 ---------- */
  hl0: [ // 時制
    ["I'll tell him when he （　） back.", ["comes", "will come", "came", "has come"], 0, "時の副詞節の中は未来でも現在形"],
    ["If it （　） tomorrow, the game will be canceled.", ["rains", "will rain", "rained", "rain"], 0, "条件の副詞節 → 現在形"],
    ["I don't know if he （　） tomorrow.", ["comes", "will come", "came", "come"], 1, "名詞節の if → will を使う"],
    ["By the time we arrived, the train （　）.", ["left", "has left", "had left", "leaves"], 2, "過去のある時点より前 → 過去完了"],
    ["She （　） in Tokyo for ten years next April.", ["lives", "has lived", "will have lived", "lived"], 2, "未来のある時点までの継続 → 未来完了"],
    ["He （　） the piano since he was five.", ["plays", "played", "has been playing", "is playing"], 2, "現在まで続く動作 → 現在完了進行形"],
    ["The train （　） at 9:00 tomorrow.", ["leaves", "left", "has left", "had left"], 0, "時刻表的な確定した予定 → 現在形"],
    ["I （　） this book when you came in.", ["read", "was reading", "have read", "am reading"], 1, "過去の一時点で進行中"]
  ],
  hl1: [ // 完了形
    ["I （　） the book before I saw the movie.", ["read", "have read", "had read", "was reading"], 2, "先に起きた過去 → 過去完了"],
    ["It （　） three years since he died.", ["is", "has been", "had been", "was"], 1, "It has been 〈期間〉 since ～"],
    ["I （　） finished the work by the time you come back.", ["have", "had", "will have", "would"], 2, "未来の時点までに完了 → 未来完了"],
    ["She said that she （　） lost her bag.", ["has", "had", "have", "was"], 1, "時制の一致（前の過去）→ had"],
    ["I （　） to Paris twice.", ["went", "have been", "have gone", "was"], 1, "経験 → have been to"],
    ["He （　） to Paris. He isn't here now.", ["has been", "has gone", "went", "had been"], 1, "行ってしまった（今いない）→ has gone"],
    ["We （　） for an hour when the bus finally came.", ["waited", "have waited", "had been waiting", "are waiting"], 2, "過去の時点まで続いた動作 → 過去完了進行形"],
    ["I have never seen such a beautiful sunset （　）.", ["ago", "before", "since", "yet"], 1, "経験 → before"]
  ],
  hl2: [ // 助動詞
    ["He （　） have been sick. He looked pale.", ["must", "can't", "should", "need"], 0, "must have p.p. = ～したに違いない"],
    ["She （　） have said such a thing. She's too kind.", ["must", "can't", "should", "would"], 1, "can't have p.p. = ～したはずがない"],
    ["You （　） have studied harder.", ["should", "must", "can", "will"], 0, "should have p.p. = ～すべきだったのに"],
    ["You （　） better go now.", ["had", "would", "should", "have"], 0, "had better + 原形"],
    ["I would rather stay home （　） go out.", ["to", "than", "but", "or"], 1, "would rather A than B"],
    ["You （　） well be surprised.", ["may", "must", "can", "should"], 0, "may well ～ = ～するのももっともだ"],
    ["He （　） often go fishing when he was young.", ["would", "should", "must", "might"], 0, "過去の習慣 → would"],
    ["There （　） to be a castle here.", ["used", "would", "should", "use"], 0, "used to = 以前は～だった（状態）"]
  ],
  hl3: [ // 仮定法
    ["If I （　） rich, I would buy a house.", ["am", "were", "will be", "had been"], 1, "仮定法過去 → were"],
    ["If I had known it, I （　） you.", ["will tell", "would tell", "would have told", "had told"], 2, "仮定法過去完了 → would have p.p."],
    ["I wish I （　） fly.", ["can", "could", "will", "may"], 1, "I wish + 仮定法過去"],
    ["I wish I （　） harder last year.", ["studied", "have studied", "had studied", "would study"], 2, "過去の後悔 → had p.p."],
    ["（　） your help, I couldn't finish it.", ["Without", "With", "Unless", "If"], 0, "Without ～ = ～がなければ"],
    ["It's time you （　） to bed.", ["go", "went", "will go", "going"], 1, "It's time + 仮定法過去"],
    ["He talks as if he （　） everything.", ["knows", "knew", "will know", "has known"], 1, "as if + 仮定法過去"],
    ["（　） I you, I would accept the offer.", ["Were", "Was", "If", "Had"], 0, "If の省略 → 倒置 Were I you"]
  ],
  hl4: [ // 態（受動態）
    ["The work must （　） by tomorrow.", ["finish", "be finished", "finished", "be finishing"], 1, "助動詞 + be + p.p."],
    ["The house is （　） built now.", ["been", "being", "be", "to be"], 1, "進行形の受け身 → be being p.p."],
    ["He was made （　） the room.", ["clean", "to clean", "cleaning", "cleaned"], 1, "使役 make の受け身 → to 不定詞"],
    ["She was seen （　） the building.", ["enter", "to enter", "entered", "enters"], 1, "知覚動詞の受け身 → to 不定詞"],
    ["I was spoken （　） by a stranger.", ["to", "by", "to by", "with"], 2, "群動詞 speak to → be spoken to by"],
    ["The baby was taken care （　） by her aunt.", ["for", "of", "with", "to"], 1, "take care of の受け身"],
    ["This book has （　） translated into many languages.", ["be", "being", "been", "was"], 2, "完了形の受け身 → have been p.p."],
    ["I am interested （　） history.", ["at", "in", "with", "on"], 1, "be interested in"]
  ],
  hl5: [ // 不定詞
    ["He seems （　） ill.", ["be", "to be", "being", "been"], 1, "seem to ～"],
    ["He seems to （　） ill yesterday.", ["be", "have been", "being", "was"], 1, "述語より前のこと → 完了不定詞"],
    ["I got up early （　） to miss the train.", ["so as not", "not so as", "in order", "so that not"], 0, "so as not to ～ = ～しないように"],
    ["This box is too heavy for me （　）.", ["carry", "to carry", "to carry it", "carrying"], 1, "too ～ to …（目的語は主語と同じなので it 不要）"],
    ["She was kind enough （　） me the way.", ["show", "to show", "showing", "showed"], 1, "形容詞 + enough to ～"],
    ["I have nothing to write （　）.", ["on", "about", "with", "by"], 2, "write with（ペンなど）"],
    ["He awoke （　） himself famous.", ["find", "to find", "finding", "found"], 1, "結果の不定詞 awoke to find"],
    ["To tell the （　）, I don't like him.", ["true", "truth", "truly", "trust"], 1, "独立不定詞 to tell the truth"]
  ],
  hl6: [ // 動名詞
    ["I remember （　） him before.", ["meet", "to meet", "meeting", "met"], 2, "remember -ing = （過去に）～したことを覚えている"],
    ["Remember （　） the letter.", ["post", "to post", "posting", "posted"], 1, "remember to ～ = 忘れずに～する"],
    ["I'm sure of his （　） the exam.", ["pass", "passing", "to pass", "passed"], 1, "所有格 + 動名詞（意味上の主語）"],
    ["There is no （　） what will happen.", ["know", "knowing", "to know", "known"], 1, "There is no -ing = ～できない"],
    ["It is no use （　） over spilt milk.", ["cry", "crying", "to cry", "cried"], 1, "It is no use -ing"],
    ["I'm used to （　） up early.", ["get", "getting", "got", "be got"], 1, "be used to -ing = ～に慣れている"],
    ["He is ashamed of （　） lazy when young.", ["being", "having been", "be", "to be"], 1, "述語より前 → 完了動名詞"],
    ["I feel like （　） a walk.", ["take", "taking", "to take", "took"], 1, "feel like -ing = ～したい気がする"]
  ],
  hl7: [ // 分詞
    ["Look at the （　） baby.", ["sleep", "sleeping", "slept", "to sleep"], 1, "能動「眠っている」→ 現在分詞"],
    ["I had my hair （　）.", ["cut", "cutting", "to cut", "cuts"], 0, "have O p.p. = ～してもらう"],
    ["The movie was very （　）.", ["excite", "excited", "exciting", "excites"], 2, "物が人をわくわくさせる → exciting"],
    ["I was （　） at the news.", ["surprise", "surprising", "surprised", "to surprise"], 2, "人が驚かされる → surprised"],
    ["I heard my name （　）.", ["call", "calling", "called", "to call"], 2, "名前は呼ばれる → p.p."],
    ["I saw him （　） the street.", ["cross", "crossed", "to cross", "be crossed"], 0, "知覚動詞 + O + 原形"],
    ["He sat on the bench, （　） a book.", ["read", "reading", "to read", "was reading"], 1, "付帯状況の分詞"],
    ["Keep the door （　）.", ["lock", "locking", "locked", "to lock"], 2, "ドアは鍵をかけられた状態 → p.p."]
  ],
  hl8: [ // 分詞構文
    ["（　） tired, I went to bed early.", ["Be", "Being", "Been", "To be"], 1, "理由の分詞構文"],
    ["（　） from a distance, the rock looks like a face.", ["Seeing", "Seen", "See", "To see"], 1, "岩は見られる → 過去分詞"],
    ["（　） my homework, I went out.", ["Finishing", "Having finished", "Finished", "To finish"], 1, "先に終えた → 完了分詞構文"],
    ["The weather （　） fine, we went hiking.", ["being", "been", "was", "is"], 0, "独立分詞構文（主語が違う）"],
    ["（　） speaking, he is a good man.", ["General", "Generally", "Generous", "Generality"], 1, "慣用 Generally speaking"],
    ["She was reading with her legs （　）.", ["cross", "crossing", "crossed", "to cross"], 2, "with + O + p.p.（脚は組まれる）"],
    ["（　） what to say, she kept silent.", ["Not knowing", "Knowing not", "Don't knowing", "No knowing"], 0, "分詞構文の否定は not を分詞の前に"],
    ["（　） the station, I met an old friend.", ["Walk to", "Walking to", "Walked to", "To walked"], 1, "時の分詞構文"]
  ],
  hl9: [ // 関係代名詞
    ["This is the house （　） I was born in.", ["which", "where", "what", "whose"], 0, "前置詞 in の目的語 → which"],
    ["I have a friend, （　） lives in London.", ["who", "that", "which", "whom"], 0, "非制限用法（, の後）は that 不可"],
    ["He said nothing, （　） made her angry.", ["that", "which", "what", "who"], 1, "前の文全体を受ける , which"],
    ["（　） is important is to keep trying.", ["That", "Which", "What", "It"], 2, "先行詞を含む what"],
    ["The man （　） I thought was honest lied to me.", ["who", "whom", "which", "whose"], 0, "連鎖関係代名詞（I thought をはさむ主格）"],
    ["This is all （　） I have.", ["what", "that", "which", "who"], 1, "all が先行詞 → that"],
    ["He is not （　） he used to be.", ["that", "which", "what", "who"], 2, "what he used to be = 昔の彼"],
    ["There are some students （　） parents work here.", ["who", "whose", "whom", "that"], 1, "所有格 whose"]
  ],
  hl10: [ // 関係副詞
    ["This is the town （　） I grew up.", ["which", "where", "when", "why"], 1, "場所 + SV（完全文）→ where"],
    ["I remember the day （　） we first met.", ["which", "where", "when", "how"], 2, "時 → when"],
    ["That's the reason （　） I was late.", ["why", "which", "where", "how"], 0, "理由 → why"],
    ["This is （　） he solved the problem.", ["the way how", "how", "which", "what"], 1, "the way how は不可 → how か the way"],
    ["This is the town （　） I visited last year.", ["where", "which", "when", "what"], 1, "visit の目的語が欠けている → which"],
    ["Spring is the season （　） flowers bloom.", ["which", "when", "where", "why"], 1, "時 → when"],
    ["We went to Kyoto, （　） we stayed for a week.", ["which", "where", "when", "that"], 1, "非制限の where"],
    ["Do you know the reason （　） she gave?", ["why", "which", "where", "when"], 1, "give の目的語が欠けている → which"]
  ],
  hl11: [ // 比較
    ["He is （　） taller than I.", ["very", "much", "more", "so"], 1, "比較級の強調 → much / far"],
    ["The （　） you study, the better your grades will be.", ["much", "more", "most", "many"], 1, "the 比較級, the 比較級"],
    ["This box is three times as （　） as that one.", ["heavy", "heavier", "heaviest", "heavily"], 0, "倍数 + as 原級 as"],
    ["No other student in the class is （　） than Ken.", ["tall", "taller", "tallest", "most tall"], 1, "No other ～ 比較級 than = 最上級の意味"],
    ["He is not so much a scholar （　） a writer.", ["as", "than", "but", "or"], 0, "not so much A as B = AというよりB"],
    ["I have no more than 500 yen. = I have （　） 500 yen.", ["only", "at least", "at most", "as many as"], 0, "no more than = only"],
    ["She is superior （　） me in English.", ["than", "to", "for", "at"], 1, "superior to（than は使わない）"],
    ["This is by （　） the best movie I've seen.", ["much", "far", "very", "more"], 1, "最上級の強調 → by far"]
  ],
  hl12: [ // 否定
    ["Not all the students （　） the answer.", ["knew", "didn't know", "knows", "not knew"], 0, "部分否定 Not all = 全員が～わけではない"],
    ["He is （　） a liar.", ["not", "no", "never", "nothing"], 2, "never = 決して～ない"],
    ["I could （　） understand what he said.", ["hard", "hardly", "harder", "hardest"], 1, "hardly = ほとんど～ない"],
    ["It was not （　） I got home that I realized it.", ["when", "until", "since", "before"], 1, "It was not until ～ that … = ～して初めて…"],
    ["He is the last person （　） tell a lie.", ["to", "who", "that", "for"], 0, "the last person to ～ = 最も～しそうにない人"],
    ["She is anything （　） honest.", ["but", "of", "for", "than"], 0, "anything but = 決して～ない"],
    ["You cannot be （　） careful when driving.", ["so", "too", "very", "enough"], 1, "cannot ～ too … = いくら…してもしすぎない"],
    ["Hardly （　） he arrived when it began to rain.", ["did", "had", "was", "has"], 1, "Hardly had S p.p. when ～（倒置）"]
  ],
  hl13: [ // 倒置・強調・省略
    ["Never （　） I seen such a sight.", ["have", "did", "had", "has"], 0, "否定語が文頭 → 倒置 have I seen"],
    ["It was Tom （　） broke the window.", ["what", "who", "which", "whom"], 1, "強調構文 It was ～ who/that …"],
    ["Little （　） he know what would happen.", ["does", "did", "had", "was"], 1, "Little did he know"],
    ["\"I like cats.\" \"So （　） I.\"", ["am", "do", "does", "like"], 1, "So + do + S = Sもそうだ"],
    ["\"I can't swim.\" \"Neither （　） I.\"", ["can", "can't", "do", "am"], 0, "Neither + 助動詞 + S"],
    ["I do （　） you're right.", ["think", "thinks", "thought", "thinking"], 0, "動詞の強調 do + 原形"],
    ["While （　） in Paris, I met him.", ["stay", "staying", "stayed", "to stay"], 1, "接続詞の後の S + be の省略"],
    ["Only then （　） I understand the meaning.", ["do", "did", "had", "was"], 1, "Only + 副詞句 が文頭 → 倒置"]
  ],
  hl14: [ // 接続詞
    ["I'll lend you the money （　） you pay me back.", ["unless", "as long as", "though", "in case"], 1, "as long as = ～する限り（条件）"],
    ["Take an umbrella （　） it rains.", ["in case", "unless", "so that", "though"], 0, "in case = ～するといけないから"],
    ["He spoke slowly （　） everyone could understand.", ["so that", "such that", "in order", "as if"], 0, "so that S can ～ = ～できるように"],
    ["It was （　） a hot day that we stayed home.", ["so", "such", "very", "too"], 1, "such a 形容詞 + 名詞 that"],
    ["You won't pass （　） you study harder.", ["if", "unless", "because", "while"], 1, "unless = ～しない限り"],
    ["（　） I got home, it started raining.", ["As soon as", "Unless", "Even if", "So that"], 0, "～するとすぐ"],
    ["Whether you like it （　） not, you must go.", ["or", "and", "nor", "but"], 0, "whether A or not"],
    ["（　） he is young, he is very wise.", ["Although", "Because", "Unless", "So"], 0, "譲歩 → Although"]
  ],
  hl15: [ // 前置詞
    ["I'll be back （　） an hour.", ["in", "after", "for", "since"], 0, "今から～後 → in"],
    ["He is good （　） math.", ["in", "at", "on", "for"], 1, "be good at"],
    ["She is proud （　） her son.", ["of", "for", "at", "with"], 0, "be proud of"],
    ["This bridge is made （　） wood.", ["from", "of", "by", "into"], 1, "材料がそのまま → of"],
    ["Wine is made （　） grapes.", ["from", "of", "by", "with"], 0, "原料が変化 → from"],
    ["I agree （　） you.", ["to", "with", "on", "for"], 1, "agree with 〈人〉"],
    ["He died （　） cancer.", ["of", "from", "by", "with"], 0, "病気で → die of"],
    ["The train arrived （　） time.", ["on", "in", "at", "by"], 0, "on time = 時間どおりに"]
  ],
  hl16: [ // 名詞・冠詞
    ["I need some （　）.", ["advices", "advice", "an advice", "advise"], 1, "advice は不可算名詞"],
    ["He gave me a piece of （　）.", ["informations", "information", "an information", "informed"], 1, "information は不可算"],
    ["There are a lot of （　） in the room.", ["furnitures", "furniture", "a furniture", "furniture's"], 1, "furniture は不可算（a piece of で数える）"],
    ["She plays （　） piano well.", ["a", "the", "—", "an"], 1, "楽器 → the"],
    ["I go to school by （　） bus.", ["a", "the", "—", "an"], 2, "by + 交通手段は無冠詞"],
    ["He is （　） honest man.", ["a", "an", "the", "—"], 1, "母音の音で始まる → an"],
    ["We have a lot of （　） today.", ["homeworks", "homework", "a homework", "homeworking"], 1, "homework は不可算"],
    ["Twice （　） week I go swimming.", ["the", "a", "an", "per the"], 1, "～につき → a"]
  ],
  hl17: [ // 代名詞
    ["I have two pens. One is red, and （　） is blue.", ["another", "the other", "other", "others"], 1, "2つのうち残りの1つ → the other"],
    ["Some like summer, and （　） like winter.", ["the other", "another", "others", "other"], 2, "ある人々・別の人々 → others"],
    ["This cake is good. Can I have （　）?", ["other", "another", "the other", "others"], 1, "もう1つ → another"],
    ["The climate of Japan is milder than （　） of Canada.", ["it", "that", "this", "one"], 1, "前の名詞の繰り返し（単数）→ that"],
    ["I lost my umbrella, so I bought a new （　）.", ["it", "one", "that", "this"], 1, "同じ種類の別のもの → one"],
    ["（　） of the two girls is my sister.", ["Either", "Both", "All", "Every"], 0, "2人のうちどちらか → Either（単数扱い）"],
    ["Help （　） to the cake.", ["you", "your", "yourself", "yours"], 2, "help oneself to ～ = 自由に取って食べる"],
    ["（　） student has a computer.", ["All", "Every", "Both", "Most"], 1, "Every + 単数名詞"]
  ],
  hl18: [ // 形容詞・副詞
    ["There is （　） water in the bottle.", ["few", "a few", "little", "many"], 2, "不可算 + ほとんどない → little"],
    ["I have （　） friends in Tokyo.", ["a little", "a few", "little", "much"], 1, "可算 + 少しある → a few"],
    ["He worked （　）.", ["hard", "hardly", "hardness", "harder than"], 0, "hard = 熱心に（hardly はほとんど～ない）"],
    ["I have been busy （　）.", ["late", "lately", "later", "latest"], 1, "lately = 最近"],
    ["She is （　） to win the game.", ["likely", "possible", "probably", "easy"], 0, "be likely to ～"],
    ["It is （　） for him to finish it today.", ["impossible", "unable", "incapable", "capable"], 0, "It is impossible for 〈人〉 to ～"],
    ["I bought a （　） car.", ["Japanese new", "new Japanese", "Japanese a new", "newly Japanese"], 1, "形容詞の順番：新旧 → 国籍"],
    ["He is （　） to come.", ["sure", "surely", "sureness", "assured of"], 0, "be sure to ～ = きっと～する"]
  ],
  hl19: [ // 疑問文・特殊構文
    ["（　） do you think he is?", ["Who", "Do you know who", "Whom", "Whose"], 0, "Do you think の文は疑問詞が文頭"],
    ["（　） do you go to the dentist?", ["How long", "How often", "How much", "How many"], 1, "頻度 → How often"],
    ["（　） did it take to get there?", ["How long", "How far", "How often", "What time"], 0, "かかった時間 → How long"],
    ["What do you think （　） this plan?", ["about", "of", "for", "with"], 1, "What do you think of ～?"],
    ["What （　） you come here?", ["made", "brought", "caused", "let"], 0, "What made you ～? = なぜ～したの"],
    ["The bad weather prevented us （　） going out.", ["from", "of", "to", "for"], 0, "prevent O from -ing"],
    ["This song reminds me （　） my childhood.", ["of", "about", "to", "for"], 0, "remind A of B"],
    ["（　） is no doubt that he will win.", ["It", "There", "That", "This"], 1, "There is no doubt that ～"]
  ]
};

/* ===== 勉強：単語（即答できるまで）・穴埋め4択・文法トラッカー ===== */
const FAST_MS = 2000;
const TW = (typeof TARGET_WORDS !== "undefined" ? TARGET_WORDS : []);
const TWI = new Map(TW.map((w, i) => [w[2], i]));
const KO = (typeof KOBUN !== "undefined" ? KOBUN : []);
// 図や表が無いと解けない政経の問題（データに図・表が入っていない）
const SQZ_NOFIG = new Set(["17-05", "18-01", "18-02", "18-03", "18-04", "18-05", "18-06", "18-07", "20-07", "21-06", "22-01", "23-01", "26-02", "26-06", "27-01", "27-05", "29-02", "31-06", "32-04", "35-02", "35-05", "35-07", "36-01", "41-09", "42-04", "43-01", "43-05", "43-07", "44-03", "44-04", "45-06", "47-07", "48-04", "49-01"]);
const SQA = (typeof SEIKEI_QA !== "undefined" ? SEIKEI_QA : []), SQZ = (typeof SEIKEI_QUIZ !== "undefined" ? SEIKEI_QUIZ : []).filter(q => !SQZ_NOFIG.has(q.id));
const lines = m => String(m).split(/[；;]/).map(s => s.trim()).filter(Boolean).map((s, i) => "①②③④⑤⑥⑦⑧"[i] + s).join("　");
const circled = i => "①②③④⑤⑥⑦⑧⑨"[i] || "・";
/** 単語帳：英単語（ターゲット1900）と古文単語（重要古文単語315）を同じ仕組みで回す。
    items は { id, q(見出し html), sub(補足 html), a(意味 html), ex(例文 html) } */
const DECKS = {
  en: {
    store: "words", per: 50, start: PLAN_START, unit: "語", title: "ターゲット1900 Part1〜2", rule: "英単語を見て",
    items: TW.map(w => ({ id: w[2], q: esc(w[0]), kana: w[5] || "", a: esc(lines(w[1])), ex: w[3] ? esc(w[3].replace(/\{\{c1::(.*?)\}\}/, "$1")) + "<br>" + esc(w[4] || "") : "" }))
  },
  ko: {
    store: "kobun", per: 30, mid: true, start: PLAN_START, unit: "語", title: "重要古文単語315", rule: "古語を見て",
    // 中身はAnkiの書き出しを変換した、ふりがな（ruby）と赤字（b）だけの html
    items: KO.map(w => ({ id: w.n, q: w.word, sub: [w.kanji, w.pos].filter(Boolean).join("　"), a: w.mean.map((m, i) => circled(i) + m).join("<br>"), ex: (w.rel || []).length ? "関連語：" + w.rel.map(r => r.word + "（" + r.mean + "）").join("　") : "" }))
  },
  se: {
    store: "seikei", per: 50, start: PLAN_START, unit: "問", title: "政経 一問一答", rule: "問題を読んで", limit: 6000, small: true,
    items: SQA.map(w => ({ id: w.id, q: esc(w.q), sub: esc(w.unit), a: esc(w.a) }))
  }
};
for (const d of Object.values(DECKS)) d.index = new Map(d.items.map((x, i) => [x.id, i]));
let learnTab = "words", wSet = { en: null, ko: null, se: null };
const deckOfTab = () => learnTab === "kobun" ? "ko" : learnTab === "seikei" ? "se" : "en";
const limitOf = dk => DECKS[dk].limit || FAST_MS;
const dayIdx = (dk, k = dayKey()) => { const D = DECKS[dk]; return clamp(daysBetween(D.start, k), 0, Math.max(0, Math.ceil(D.items.length / D.per) - 1)); };
const setOf = (dk, i) => { const D = DECKS[dk]; return D.items.slice(i * D.per, i * D.per + D.per); };
/* ---- 単語 ---- */
let sess = null; // {deck, queue:[id], mode, t0, phase:'ask'|'judge'|'miss', cur}
function clearedToday(dk) { return new Set(((S[DECKS[dk].store].cleared || {})[dayKey()] || [])); }
function startWords(dk, mode) {
  const D = DECKS[dk], st = S[D.store];
  if (!D.items.length) { toast("単語データが入っていない。"); return; }
  const done = clearedToday(dk);
  let nums;
  if (mode === "weak") { const upto = (dayIdx(dk) + 1) * D.per; nums = D.items.slice(0, upto).filter(w => { const s = (st.w || {})[w.id]; return s && (s[2] || 0) > 0 && (s[0] || 0) < 3; }).map(w => w.id).slice(0, D.per); if (!nums.length) { toast("苦手な単語はまだない。"); return; } }
  else if (mode === "sweep") { const sw = st.w || {}; nums = D.items.filter(w => !done.has(w.id) && ((sw[w.id] || [])[0] || 0) < 3).map(w => w.id); if (!nums.length) { toast("全部、定着ずみ！"); return; } }
  else if (mode === "quick") { const upto = Math.max(D.per, (Math.max(dayIdx(dk), wSet[dk] ?? 0) + 1) * D.per); nums = D.items.slice(0, upto).map(w => w.id); }
  else nums = setOf(dk, wSet[dk] ?? dayIdx(dk)).map(w => w.id).filter(n => !done.has(n));
  if (!nums.length) { toast("この" + D.per + "語は今日もう全部即答できた。"); return; }
  for (let i = nums.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [nums[i], nums[j]] = [nums[j], nums[i]]; }
  sess = { deck: dk, queue: nums, mode, total: nums.length, cleared: 0, tries: 0, due: {}, lv: {} };
  if (mode === "quick") { sess.until = Date.now() + quickMin * 60000; sess.label = quickMin + "分モード"; }
  nextWord(); renderLearn();
}
let limitT = 0;
function nextWord() {
  clearTimeout(limitT);
  if (!sess) return renderLearn();
  if (sess.until && Date.now() >= sess.until) { const n = sess.cleared, t = sess.tries - 1; sess = null; sfx("done"); confetti(); toast("時間！ " + t + "問中 " + n + "語を即答"); renderLearn(); return; }
  if (!sess.queue.length) { const n = sess.cleared; sess = null; sfx("done"); confetti(); toast(n + "語、全部即答できた！"); renderLearn(); return; }
  // 出し直し待ちの語は、時間が来るまで後回し（全部待ちなら一番早いものを出す）
  const now = Date.now(), due = sess.due || {};
  let i = sess.queue.findIndex(id => !(due[id] > now));
  if (i < 0) { i = 0; sess.queue.forEach((id, j) => { if (due[id] < due[sess.queue[i]]) i = j; }); }
  if (i > 0) sess.queue.unshift(sess.queue.splice(i, 1)[0]);
  sess.cur = sess.queue[0]; sess.phase = "ask"; sess.t0 = performance.now(); sess.tries++;
  renderFlash();
  limitT = setTimeout(() => { if (sess && sess.phase === "ask") answerWord(false, true); }, limitOf(sess.deck) + 1200);
}
function answerWord(recalled, timeout) {
  if (!sess || sess.phase !== "ask") return;
  clearTimeout(limitT);
  sess.ms = performance.now() - sess.t0;
  if (recalled) { sess.phase = "judge"; } else { sess.phase = "miss"; sess.why = timeout ? "時間切れ" : "わからない"; record(false, false); sess.lv[sess.cur] = 0; sfx("ng"); }
  renderFlash();
}
function judgeWord(ok) {
  if (!sess || sess.phase !== "judge") return;
  const fast = ok && sess.ms <= limitOf(sess.deck);
  const n = sess.cur, missed = sess.lv[n] != null;
  if (fast && missed && sess.lv[n] < 1) { record(true, false); sess.lv[n]++; requeue(STEP_MS[1]); sfx("coin"); } // 間違えた語は、即答できても5分後にもう一回
  else if (fast) { record(true, true); sess.queue.shift(); sess.cleared++; sfx("coin"); }
  else { record(ok, false); if (!ok) sess.lv[n] = 0; requeue(ok ? SLOW_MS : STEP_MS[0]); sfx(ok ? "tap" : "ng"); }
  if (!ok) { sess.phase = "miss"; sess.why = "違った"; renderFlash(); return; }
  if (!fast) toast("正解。でも" + (sess.ms / 1000).toFixed(1) + "秒。即答できるまで出題");
  nextWord();
}
/* 出し直しは語数ではなく時間で（忘れかけた頃に出す）。間違い→1分後、そこで即答→5分後、遅い正解→2分後 */
const STEP_MS = [60e3, 300e3], SLOW_MS = 120e3;
function requeue(ms) { const n = sess.queue.shift(); sess.due[n] = Date.now() + (ms || STEP_MS[0]); sess.queue.push(n); }
function missNext() { if (sess && sess.phase === "miss") { if (sess.queue[0] === sess.cur) requeue(STEP_MS[0]); nextWord(); } }
function record(ok, fast) {
  const n = sess.cur, k = dayKey();
  patchDoc(DECKS[sess.deck].store, v => {
    v.w = v.w || {}; v.cleared = v.cleared || {};
    const s = v.w[n] || [0, 0, 0, ""];
    if (fast) { s[0] = Math.min(5, (s[0] || 0) + 1); s[1] = (s[1] || 0) + 1; v.cleared[k] = [...new Set([...(v.cleared[k] || []), n])]; }
    else if (!ok) { s[0] = 0; s[2] = (s[2] || 0) + 1; }
    s[3] = k; v.w[n] = s;
  });
}
function renderFlash() {
  const box = $("flash"); if (!sess || deckOfTab() !== sess.deck) { box.hidden = true; return; }
  box.hidden = false;
  const D = DECKS[sess.deck], w = D.items[D.index.get(sess.cur)], left = sess.queue.length;
  if (sess.phase === "ask" && sess.spoken !== sess.cur + ":" + sess.tries) { sess.spoken = sess.cur + ":" + sess.tries; if (sess.deck === "en") speakWord(w.q); }
  const rest = sess.until ? Math.max(0, Math.ceil((sess.until - Date.now()) / 1000)) : 0;
  let h = `<div class="qprog"><span${sess.until ? ' id="qmRest"' : ""}>${sess.until ? "残り " + Math.floor(rest / 60) + ":" + pad(rest % 60) : "残り " + left + "語"}</span><span>${sess.mode === "weak" ? "苦手の復習" : sess.mode === "quick" ? sess.label : sess.mode === "sweep" ? "総ざらい" : D.per + D.unit}・即答 ${sess.cleared}${sess.until ? "語" : "/" + sess.total}</span></div>`;
  const lim = limitOf(sess.deck);
  h += `<div class="no">No.${esc(w.id)}</div><div class="word${D.small ? " small" : D.mid ? " mid" : ""}">${w.q}</div>` + (w.kana ? `<div class="kana">${esc(w.kana)}</div>` : "");
  const ans = `<div class="mean">${w.a}</div>${w.sub ? `<div class="ex">${w.sub}</div>` : ""}${w.ex ? `<div class="ex">${w.ex}</div>` : ""}`;
  if (sess.phase === "ask") {
    h += `<div class="limit go"><i style="animation-duration:${lim}ms"></i></div><div class="note">${D.small ? "答えを思い浮かべてタップ" : "意味を思い浮かべてタップ"}（${lim / 1000}秒）</div>
      <div class="pair"><button class="big-btn" type="button" data-a="yes">浮かんだ</button><button class="big-btn ng" type="button" data-a="no">わからない</button></div>`;
  } else if (sess.phase === "judge") {
    h += ans + `<div class="note">思い浮かべた答えは合ってた？　${(sess.ms / 1000).toFixed(1)}秒${sess.ms <= lim ? "（即答）" : "（遅い）"}</div>
      <div class="pair"><button class="big-btn ink" type="button" data-j="1">○ 合ってた</button><button class="big-btn ng" type="button" data-j="0">× 違った</button></div>`;
  } else {
    h += `<div class="note" style="color:var(--seal);font-weight:700">${esc(sess.why)}。もう一度出る。</div>` + ans + `<button class="big-btn ink" type="button" data-n="1">次へ</button>`;
  }
  h += `<button class="btn ghost sm" type="button" data-q="1" style="justify-self:center">やめる</button>`;
  box.innerHTML = h;
}
/* ---- 穴埋め4択 ---- */
let cz = null; // {qs:[{i, choices:[i], ans}], n, ok, picked}
function clozeParts(s) { const m = String(s).match(/^(.*?)([A-Za-z]*)\{\{c1::(.*?)\}\}([A-Za-z]*)(.*)$/); return m ? { pre: m[1], hit: m[2] + m[3] + m[4], post: m[5] } : null; }
function startCloze() {
  const upto = Math.max(50, (dayIdx("en") + 1) * 50), pool = TW.slice(0, upto).filter(w => w[3] && clozeParts(w[3]));
  if (pool.length < 4) { toast("例文のある単語が足りない。"); return; }
  const weight = w => { const s = (S.words.w || {})[w[2]]; return 1 + (s ? (s[2] || 0) * 2 - (s[0] || 0) * 0.3 : 1); };
  const qs = [], used = new Set();
  while (qs.length < 10 && used.size < pool.length) {
    let tot = 0; for (const w of pool) if (!used.has(w[2])) tot += Math.max(0.2, weight(w));
    let r = Math.random() * tot, pick = null; for (const w of pool) { if (used.has(w[2])) continue; r -= Math.max(0.2, weight(w)); if (r <= 0) { pick = w; break; } }
    pick = pick || pool.find(w => !used.has(w[2])); used.add(pick[2]);
    const others = []; while (others.length < 3) { const o = pool[Math.floor(Math.random() * pool.length)]; if (o[2] !== pick[2] && !others.includes(o)) others.push(o); }
    const choices = [pick, ...others].sort(() => Math.random() - 0.5);
    qs.push({ w: pick, choices, ans: choices.indexOf(pick) });
  }
  cz = { qs, n: 0, ok: 0, picked: null }; renderCloze();
}
function renderCloze() {
  const box = $("clozeBox"); if (!cz) { box.hidden = true; return; }
  box.hidden = false;
  if (cz.n >= cz.qs.length) { box.innerHTML = `<div class="flash"><div class="word dot">${cz.ok} / ${cz.qs.length}</div><div class="note">正解1問ごとに小判＋1</div><button class="big-btn" type="button" data-cz="again">もう10問</button><button class="btn ghost" type="button" data-cz="end">終わる</button></div>`; return; }
  const q = cz.qs[cz.n], p = clozeParts(q.w[3]);
  let h = `<div class="qprog"><span>${cz.n + 1} / ${cz.qs.length}</span><span>正解 ${cz.ok}</span></div><div class="cloze">${esc(p.pre)}<span class="blank">${cz.picked == null ? "？" : esc(p.hit)}</span>${esc(p.post)}</div><div class="note">${esc(q.w[4] || "")}</div><div class="choices">`;
  q.choices.forEach((c, i) => { const cls = cz.picked == null ? "" : i === q.ans ? "right" : i === cz.picked ? "wrong" : ""; h += `<button type="button" class="${cls}" data-c="${i}" ${cz.picked != null ? "disabled" : ""}>${esc(c[0])}</button>`; });
  h += `</div>`;
  if (cz.picked != null) h += `<div class="mean" style="font-size:14px">${esc(q.w[0])}${q.w[5] ? "（" + esc(q.w[5]) + "）" : ""}：${esc(lines(q.w[1]))}</div><button class="big-btn ink" type="button" data-cz="next">次へ</button>`;
  box.innerHTML = h;
}
function pickCloze(i) {
  if (!cz || cz.picked != null) return;
  const q = cz.qs[cz.n]; cz.picked = i; const ok = i === q.ans; if (ok) cz.ok++;
  sfx(ok ? "coin" : "ng");
  patchDoc("cloze", v => { v.total = (v.total || 0) + 1; if (ok) v.correct = (v.correct || 0) + 1; });
  if (!ok) patchDoc("words", v => { v.w = v.w || {}; const s = v.w[q.w[2]] || [0, 0, 0, ""]; s[2] = (s[2] || 0) + 1; s[0] = 0; v.w[q.w[2]] = s; });
  renderCloze();
}
/* ---- 文法トラッカー ---- */
const GRAMMAR = {
  jh: { name: "中学文法", units: ["be動詞と一般動詞", "時制（現在・過去・未来）", "進行形", "現在完了", "助動詞", "命令文・感嘆文", "受け身", "不定詞", "動名詞", "比較", "関係代名詞", "間接疑問・付加疑問", "文型（SVO・SVOC）", "接続詞・前置詞"] },
  hl: { name: "ハイレベル英文法", units: ["時制", "完了形", "助動詞", "仮定法", "態（受動態）", "不定詞", "動名詞", "分詞", "分詞構文", "関係代名詞", "関係副詞", "比較", "否定", "倒置・強調・省略", "接続詞", "前置詞", "名詞・冠詞", "代名詞", "形容詞・副詞", "疑問文・特殊構文"] }
};
let openUnit = "";
function renderGrammar() {
  const U = S.grammar.units || {};
  for (const g of Object.keys(GRAMMAR)) {
    const html = GRAMMAR[g].units.map((name, i) => {
      const id = g + i, u = U[id] || {}, b = u.best, pc = b ? Math.round(100 * b[0] / b[1]) : null;
      return `<li class="unit${u.passed ? " pass" : ""}"><span><b style="font-size:14px">${esc(name)}</b>${u.passed ? ' <span class="rar r1" style="color:var(--good)">合格</span>' : ""}<br><span class="note">${u.tries ? "挑戦 " + u.tries + "回" : "まだ記録なし"}</span></span>
      <span class="row" style="flex-wrap:nowrap"><button class="btn pri sm" type="button" data-gs="${id}">確認問題</button><button class="btn sm" type="button" data-u="${id}">${pc == null ? "手で記録" : "<span class='pc'>" + pc + "%</span>"}</button></span>
      ${openUnit === id ? `<form data-uf="${id}"><input class="field num" id="uo-${id}" type="number" min="0" inputmode="numeric" placeholder="正解"><span>/</span><input class="field num" id="ut-${id}" type="number" min="1" inputmode="numeric" placeholder="問題数"><button class="btn pri sm" type="submit">保存</button><span class="note">8割で合格（小判＋30・お化けが仲間に）</span></form>` : ""}</li>`;
    }).join("");
    const el = $("units-" + g); if (el.dataset.v !== html) { el.innerHTML = html; el.dataset.v = html; }
    const passed = GRAMMAR[g].units.filter((_, i) => (U[g + i] || {}).passed).length;
    $("gsum-" + g).textContent = passed + " / " + GRAMMAR[g].units.length + " 単元 合格";
  }
}
/* ---- 単元の確認問題（8問・4択）。終わると点数をそのまま記録 ---- */
let gq = null;
function startGQ(id, keys) {
  if (keys) { // 間違えた問題だけ（「間違い」タブから）
    const qs = keys.map(k => { const [u, j] = k.split(":"), q = (GQ[u] || [])[Number(j)]; if (!q) return null; const order = [0, 1, 2, 3].sort(() => Math.random() - 0.5); return { q: q[0], c: order.map(i => q[1][i]), ans: order.indexOf(q[2]), ex: q[3], key: k }; }).filter(Boolean).sort(() => Math.random() - 0.5).slice(0, 10);
    if (!qs.length) return toast("間違えた文法問題はない。");
    gq = { id: "miss", review: true, qs, n: 0, ok: 0, picked: null }; learnTab = "grammar"; renderLearn(); $("gqBox").scrollIntoView({ block: "start", behavior: "smooth" }); return;
  }
  const src = (typeof GQ !== "undefined" && GQ[id]) || [];
  if (!src.length) { toast("この単元の問題はまだない。"); return; }
  const qs = src.map((q, j) => { const order = [0, 1, 2, 3].sort(() => Math.random() - 0.5); return { q: q[0], c: order.map(i => q[1][i]), ans: order.indexOf(q[2]), ex: q[3], key: id + ":" + j }; }).sort(() => Math.random() - 0.5);
  gq = { id, qs, n: 0, ok: 0, picked: null }; openUnit = ""; renderGQ(); $("gqBox").scrollIntoView({ block: "start", behavior: "smooth" });
}
function gqName(id) { if (id === "miss") return "間違えた問題の復習"; return GRAMMAR[id.slice(0, 2)].units[Number(id.slice(2))]; }
function renderGQ() {
  const box = $("gqBox"); if (!gq) { box.hidden = true; return; }
  box.hidden = false;
  if (gq.n >= gq.qs.length) {
    const pass = gq.ok / gq.qs.length >= 0.8;
    box.innerHTML = `<div class="flash"><div class="eyebrow">${esc(gqName(gq.id))}</div><div class="word dot">${gq.ok} / ${gq.qs.length}</div><div class="note">${pass ? "合格！記録した。" : "8割に届かず。もう一回"}</div><button class="big-btn" type="button" data-gq="again">もう一回</button><button class="btn ghost" type="button" data-gq="end">閉じる</button></div>`; return;
  }
  const q = gq.qs[gq.n];
  let h = `<div class="qprog"><span>${esc(gqName(gq.id))}　${gq.n + 1} / ${gq.qs.length}</span><span>正解 ${gq.ok}</span></div><div class="cloze">${esc(q.q).replace("（　）", '<span class="blank">' + (gq.picked == null ? "？" : esc(q.c[q.ans])) + "</span>")}</div><div class="choices">`;
  q.c.forEach((c, i) => { const cls = gq.picked == null ? "" : i === q.ans ? "right" : i === gq.picked ? "wrong" : ""; h += `<button type="button" class="${cls}" data-gc="${i}" ${gq.picked != null ? "disabled" : ""}>${esc(c)}</button>`; });
  h += `</div>`;
  if (gq.picked != null) h += `<div class="mean" style="font-size:14px">${esc(q.ex)}</div><button class="big-btn ink" type="button" data-gq="next">次へ</button>`;
  box.innerHTML = h;
}
function pickGQ(i) {
  if (!gq || gq.picked != null) return;
  const q = gq.qs[gq.n]; gq.picked = i; if (i === q.ans) gq.ok++;
  // 間違えた問題はノートに残し、復習で正解したら消す
  if (q.key) patchDoc("grammar", v => { v.miss = v.miss || {}; if (i !== q.ans) v.miss[q.key] = (v.miss[q.key] || 0) + 1; else if (gq.review) delete v.miss[q.key]; }).catch(() => {});
  sfx(i === q.ans ? "ok" : "ng"); renderGQ();
}
function nextGQ() {
  gq.n++; gq.picked = null;
  if (gq.n >= gq.qs.length && !gq.review) saveUnit(gq.id, gq.ok, gq.qs.length);
  renderGQ();
}
function saveUnit(id, ok, tot) {
  const before = !!((S.grammar.units || {})[id] || {}).passed;
  patchDoc("grammar", v => { v.units = v.units || {}; const u = v.units[id] || { tries: 0 }; u.tries = (u.tries || 0) + 1; if (!u.best || ok / tot > u.best[0] / u.best[1]) u.best = [ok, tot]; if (ok / tot >= 0.8) u.passed = true; v.units[id] = u; })
    .then(() => { if (!before && ok / tot >= 0.8) { sfx("done"); confetti(); toast("合格！小判＋30"); checkUnlocks(); } else sfx(ok / tot >= 0.8 ? "ok" : "tap"); });
}
/* ---- 政経 演習（共通テスト形式の選択問題） ---- */
let qz = null, qzUnit = "";
function startQuiz() {
  const hid = (S.seikei.hide || {});
  let pool = SQZ.filter(q => (!qzUnit || q.unit === qzUnit) && !hid[q.id]);
  if (!pool.length) { toast("問題が入っていない。"); return; }
  const st = (S.seikei.quiz || {});
  pool = pool.map(q => [q, Math.random() + ((st[q.id] || [0, 0])[0] ? 0.6 : 0)]).sort((a, b) => a[1] - b[1]).map(x => x[0]).slice(0, 10);
  qz = { qs: pool, n: 0, ok: 0, picked: null }; renderQuiz();
}
function renderQuiz() {
  const box = $("quizBox"), st = S.seikei.quiz || {};
  const sel = $("qzUnit"); if (!sel.options.length) { sel.add(new Option("全単元から", "")); for (const u of [...new Set(SQZ.map(q => q.unit))]) sel.add(new Option(u, u)); }
  sel.value = qzUnit;
  const done = Object.values(st).filter(v => v[0] > 0).length;
  $("qzStats").textContent = "正解したことがある問題 " + done + " / " + SQZ.length + "";
  $("qzStart").hidden = !!qz;
  if (!qz) { box.hidden = true; return; }
  box.hidden = false;
  if (qz.n >= qz.qs.length) { box.innerHTML = `<div class="flash"><div class="word dot">${qz.ok} / ${qz.qs.length}</div><button class="big-btn" type="button" data-qz="again">もう10問</button><button class="btn ghost" type="button" data-qz="end">終わる</button></div>`; return; }
  const q = qz.qs[qz.n];
  let h = `<div class="qprog"><span>${qz.n + 1} / ${qz.qs.length}　${esc(q.unit)}</span><span>正解 ${qz.ok}</span></div><div class="cloze" style="font-size:15px">${esc(q.q)}</div><div class="ex" style="white-space:pre-wrap;font-size:14px;color:var(--ink)">${esc(q.sel)}</div><div class="choices" style="grid-template-columns:repeat(${q.n > 4 ? 4 : q.n},1fr)">`;
  for (let i = 1; i <= q.n; i++) { const cls = qz.picked == null ? "" : i === q.ans ? "right" : i === qz.picked ? "wrong" : ""; h += `<button type="button" class="${cls}" data-qc="${i}" style="text-align:center" ${qz.picked != null ? "disabled" : ""}>${"①②③④⑤⑥⑦⑧"[i - 1]}</button>`; }
  h += `</div>`;
  if (qz.picked != null) h += `<div class="mean" style="font-size:14px;font-weight:400"><b>正解 ${"①②③④⑤⑥⑦⑧"[q.ans - 1]}</b>　${esc(q.ex)}</div><button class="big-btn ink" type="button" data-qz="next">次へ</button>`;
  h += `<button class="btn ghost" type="button" data-qz="hide" style="margin-top:8px;font-size:12px">図が無いと解けないので、もう出さない</button>`;
  box.innerHTML = h;
}
function pickQuiz(i) {
  if (!qz || qz.picked != null) return;
  const q = qz.qs[qz.n], ok = i === q.ans; qz.picked = i; if (ok) qz.ok++;
  sfx(ok ? "coin" : "ng");
  patchDoc("seikei", v => { v.quiz = v.quiz || {}; const r = v.quiz[q.id] || [0, 0]; v.quiz[q.id] = [r[0] + (ok ? 1 : 0), r[1] + 1]; });
  renderQuiz();
}
function renderLearn() {
  document.querySelectorAll("#learnSeg button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.t === learnTab)));
  for (const t of ["words", "cloze", "grammar", "other"]) $("lt-" + t).hidden = !(t === learnTab || (t === "words" && (learnTab === "kobun" || learnTab === "seikei")) || (t === "other" && learnTab === "seikei"));
  if (learnTab === "seikei") renderQuiz();
  if (learnTab === "words" || learnTab === "kobun" || learnTab === "seikei") {
    const dk = deckOfTab(), D = DECKS[dk], st = S[D.store], i = wSet[dk] ?? dayIdx(dk), set = setOf(dk, i), done = clearedToday(dk), n = set.filter(w => done.has(w.id)).length;
    const days = Math.ceil(D.items.length / D.per);
    $("wEyebrow").textContent = D.title + "　" + D.per + D.unit + "ずつ " + days + "ブロック";
    $("wRule").innerHTML = "<b>" + limitOf(dk) / 1000 + "秒</b>で浮かばなければもう一度。";
    $("wGo").textContent = "この" + D.per + D.unit + "を始める";
    $("wTitle").textContent = "No." + (set[0] ? Number(set[0].id) : "") + "〜" + (set[set.length - 1] ? Number(set[set.length - 1].id) : "");
    $("wProg").textContent = "今日即答 " + n + " / " + set.length; $("wBar").style.width = (100 * n / Math.max(1, set.length)) + "%"; $("wBar").className = n >= set.length ? "ok" : "";
    const known = Object.values(st.w || {}).filter(s => (s[0] || 0) >= 3).length, weak = Object.values(st.w || {}).filter(s => (s[2] || 0) > 0 && (s[0] || 0) < 3).length;
    $("wStats").textContent = "定着 " + known + " ／ 苦手 " + weak + " ／ 全" + D.items.length + D.unit;
    let bh = "";
    for (let d = 0; d < days; d++) {
      const bs = setOf(dk, d), kn = bs.filter(w => ((st.w || {})[w.id] || [])[0] >= 3).length, pct = Math.round(100 * kn / Math.max(1, bs.length));
      bh += `<button type="button" role="option" data-blk="${d}" aria-selected="${d === i}" class="${pct >= 100 ? "full" : ""}" style="--p:${pct}%"><b>${bs[0] ? Number(bs[0].id) : ""}</b><small>〜${bs.length ? Number(bs[bs.length - 1].id) : ""}</small></button>`;
    }
    const bl = $("wBlocks"); if (bl.dataset.v !== bh) { bl.innerHTML = bh; bl.dataset.v = bh; }
    $("wStartBox").hidden = !!sess && sess.deck === dk; renderFlash();
  }
  if (learnTab === "cloze") { $("czStart").hidden = !!cz; const c = S.cloze || {}; $("czStats").textContent = "これまで " + (c.correct || 0) + " / " + (c.total || 0) + " 問正解"; renderCloze(); }
  if (learnTab === "grammar") { renderGrammar(); renderGQ(); }

}
function bindLearn() {
  $("learnSeg").onclick = e => { const b = e.target.closest("button"); if (!b) return; learnTab = b.dataset.t; renderLearn(); };
  $("wGo").onclick = () => { if (ready()) startWords(deckOfTab(), "day"); };
  $("wWeak").onclick = () => { if (ready()) startWords(deckOfTab(), "weak"); };
  $("wBlocks").onclick = e => { const b = e.target.closest("[data-blk]"); if (!b) return; wSet[deckOfTab()] = Number(b.dataset.blk); renderLearn(); sfx("tap"); };
  $("flash").onclick = e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.a) answerWord(b.dataset.a === "yes");
    else if (b.dataset.j) judgeWord(b.dataset.j === "1");
    else if (b.dataset.n) missNext();
    else if (b.dataset.q) { clearTimeout(limitT); sess = null; renderLearn(); }
  };
  document.addEventListener("keydown", e => {
    if (currentView !== "learn" || !sess || deckOfTab() !== sess.deck || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
    if (sess.phase === "ask" && (e.key === " " || e.key === "Enter")) { e.preventDefault(); answerWord(true); }
    else if (sess.phase === "ask" && e.key === "Escape") answerWord(false);
    else if (sess.phase === "judge" && (e.key === "1" || e.key === "o" || e.key === "Enter")) judgeWord(true);
    else if (sess.phase === "judge" && (e.key === "2" || e.key === "x")) judgeWord(false);
    else if (sess.phase === "miss" && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); missNext(); }
  });
  $("czStart").onclick = () => { if (ready()) startCloze(); };
  $("gqBox").onclick = e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.gc) pickGQ(Number(b.dataset.gc)); else if (b.dataset.gq === "next") nextGQ(); else if (b.dataset.gq === "again") startGQ(gq.id); else if (b.dataset.gq === "end") { gq = null; renderGQ(); } };
  $("qzStart").onclick = () => { if (ready()) startQuiz(); };
  $("qzUnit").onchange = e => { qzUnit = e.target.value; };
  $("quizBox").onclick = e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.qz === "hide") { const q = qz && qz.qs[qz.n]; if (!q) return; patchDoc("seikei", v => { v.hide = { ...(v.hide || {}), [q.id]: 1 }; }); toast("この問題はもう出しません"); sfx("tap"); qz.qs.splice(qz.n, 1); qz.picked = null; renderQuiz(); return; } if (b.dataset.qc) pickQuiz(Number(b.dataset.qc)); else if (b.dataset.qz === "next") { qz.n++; qz.picked = null; renderQuiz(); } else if (b.dataset.qz === "again") startQuiz(); else if (b.dataset.qz === "end") { qz = null; renderQuiz(); } };
  $("clozeBox").onclick = e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.c) pickCloze(Number(b.dataset.c)); else if (b.dataset.cz === "next") { cz.n++; cz.picked = null; renderCloze(); } else if (b.dataset.cz === "again") startCloze(); else if (b.dataset.cz === "end") { cz = null; renderLearn(); } };
  for (const g of Object.keys(GRAMMAR)) {
    $("units-" + g).addEventListener("click", e => { const s = e.target.closest("button[data-gs]"); if (s) { if (ready()) startGQ(s.dataset.gs); return; } const b = e.target.closest("button[data-u]"); if (!b) return; openUnit = openUnit === b.dataset.u ? "" : b.dataset.u; renderGrammar(); const f = document.getElementById("uo-" + openUnit); if (f) f.focus(); });
    $("units-" + g).addEventListener("submit", e => { e.preventDefault(); if (!ready()) return; const id = e.target.dataset.uf, ok = parseInt($("uo-" + id).value, 10), tot = parseInt($("ut-" + id).value, 10); if (!(tot > 0) || !(ok >= 0) || ok > tot) { toast("正解数と問題数を入れて。"); return; } openUnit = ""; saveUnit(id, ok, tot); });
  }
}

/* ===== 古文の助動詞（全部）：10単元 × 8問・4択 =====
   形は GQ と同じ：[問題文, [選択肢4つ], 正解の番号, ひとこと解説]。【】が問われている部分。 */
GRAMMAR.kb = { name: "古文 助動詞", units: ["る・らる", "す・さす・しむ", "ず・じ・まじ", "む・むず・けむ・らむ", "べし", "まし・めり・なり（伝聞推定）", "き・けり", "つ・ぬ・たり・り", "なり・たり（断定）・ごとし・まほし・たし", "識別（ぬ・ね・に・なり・る・らむ・で）"] };
Object.assign(GQ, {
  kb0: [
    ["「物に襲は【るる】心地して」の意味は？", ["受身", "尊敬", "自発", "可能"], 0, "物に（〜によって）襲われる → 受身"],
    ["「ふるさとのこと思ひ出で【らる】」の意味は？", ["受身", "尊敬", "自発", "可能"], 2, "思ふ・思ひ出づ・嘆く など心の動き＋る・らる → 自発（自然と〜される）"],
    ["「冬はいかなる所にも住ま【る】」（徒然草）の意味は？", ["受身", "尊敬", "自発", "可能"], 3, "冬はどんな所にでも住むことができる → 可能"],
    ["「恐ろしくて寝も寝【られ】ず」の意味は？", ["受身", "尊敬", "自発", "可能"], 3, "下に打消（ず）→ 可能（寝ることができない）"],
    ["「仰せ【らる】」の意味は？", ["受身", "尊敬", "自発", "可能"], 1, "仰す（おっしゃる）＋らる → 尊敬。身分の高い人の動作"],
    ["「る」が付くのは？", ["四段・ナ変・ラ変の未然形", "すべての動詞の連用形", "終止形", "それ以外の動詞の未然形"], 0, "る＝四段・ナ変・ラ変の未然形（a段）。らる＝それ以外の未然形"],
    ["「る・らる」の意味の覚え方「うそじか」の「じ」は？", ["自発", "受身", "尊敬", "可能"], 0, "受身・尊敬・自発・可能"],
    ["平安時代の「る・らる」が可能になるのは、たいていどんなとき？", ["下に打消があるとき", "主語が一人称のとき", "和歌の中", "下に「給ふ」があるとき"], 0, "「〜れず」「〜られず」の形で「〜できない」"]
  ],
  kb1: [
    ["「妻の嫗にあづけて養は【す】」（竹取物語）の意味は？", ["使役", "尊敬", "受身", "自発"], 0, "嫗に（相手）養わせる → 使役"],
    ["「帝、驚か【せ】給ふ」の「せ」の意味は？", ["使役", "尊敬", "受身", "完了"], 1, "す＋給ふ で、させる相手がいない → 尊敬（二重尊敬）"],
    ["「御随身に弓を射【させ】給ふ」の意味は？", ["使役", "尊敬", "受身", "自発"], 0, "「御随身に」＝させる相手がいる → 使役"],
    ["「す・さす・しむ」が尊敬になりやすいのは？", ["下に「給ふ」などがあり、させる相手がいないとき", "下に打消があるとき", "主語が一人称のとき", "和歌の中"], 0, "せ給ふ・させ給ふ は多くが尊敬"],
    ["「す」が付くのは？", ["四段・ナ変・ラ変の未然形", "連用形", "終止形", "体言"], 0, "す＝四段・ナ変・ラ変の未然形。さす＝それ以外の未然形"],
    ["「しむ」の意味は？", ["使役・尊敬", "受身・可能", "推量・意志", "完了・存続"], 0, "す・さす・しむ は 使役・尊敬"],
    ["「人に歌を詠ま【せ】けり」の意味は？", ["使役", "尊敬", "受身", "打消"], 0, "人に詠ませた → 使役"],
    ["「さす」が付くのは？", ["四段・ナ変・ラ変以外の動詞の未然形", "四段の已然形", "連体形", "終止形"], 0, "見る→見さす、受く→受けさす"]
  ],
  kb2: [
    ["「京には見え【ぬ】鳥なれば」（伊勢物語）の「ぬ」は？", ["打消「ず」の連体形", "完了「ぬ」の終止形", "完了「ぬ」の連体形", "断定"], 0, "見え（未然形）＋ぬ → 打消。下に名詞「鳥」→ 連体形"],
    ["「ず」の已然形（本活用）は？", ["ね", "ぬ", "ず", "ざら"], 0, "ず・ず・ず・ぬ・ね。「こそ〜ね」でよく出る"],
    ["「じ」の意味は？", ["打消推量・打消意志", "推量・意志", "完了・存続", "希望"], 0, "じ＝「む」の打消。〜ないだろう・〜まい"],
    ["「われはさらに行か【じ】」の意味は？", ["打消意志", "打消推量", "推量", "完了"], 0, "主語が一人称（われ）→ 打消意志（行くまい）"],
    ["「まじ」の意味でないものは？", ["完了", "打消推量", "不可能推量", "禁止"], 0, "まじ＝「べし」の打消。打消推量・打消意志・不可能・打消当然・禁止"],
    ["「まじ」が付くのは？", ["終止形（ラ変型には連体形）", "未然形", "連用形", "体言"], 0, "べし と同じ接続"],
    ["「秋にはをさをさ劣る【まじけれ】」（徒然草）の意味は？", ["打消推量", "打消意志", "禁止", "完了"], 0, "（冬枯れの景色は）秋にはほとんど劣らないだろう → 打消推量"],
    ["「じ」が付くのは？", ["未然形", "連用形", "終止形", "已然形"], 0, "む・じ は未然形に付く"]
  ],
  kb3: [
    ["「香炉峰の雪いかなら【む】」（枕草子）の意味は？", ["推量", "意志", "適当", "仮定"], 0, "雪はどうだろう → 推量（主語が三人称）"],
    ["「われこそ死な【め】」の意味は？", ["意志", "推量", "勧誘", "婉曲"], 0, "主語が一人称 → 意志（死のう）"],
    ["主語が二人称のとき「む」は主に？", ["適当・勧誘", "意志", "推量", "婉曲"], 0, "「〜したほうがいい・〜しないか」。こそ〜め／なむや の形が多い"],
    ["「思は【む】子を法師になしたらむこそ」（枕草子）の「む」は？", ["婉曲", "意志", "推量", "勧誘"], 0, "む＋名詞（子）→ 仮定・婉曲（〜ような）"],
    ["「京や住み憂かり【けむ】」（伊勢物語）の意味は？", ["過去の原因推量", "現在推量", "意志", "推量"], 0, "けむ＝過去推量・過去の原因推量（〜たのだろうか）"],
    ["「子泣く【らむ】」（山上憶良）の意味は？", ["現在推量", "過去推量", "意志", "完了"], 0, "今ごろ子どもが泣いているだろう → 現在推量"],
    ["「らむ」が付くのは？", ["終止形（ラ変型には連体形）", "未然形", "連用形", "已然形"], 0, "らむ・べし・まじ・めり・なり（伝聞推定）は終止形"],
    ["「むず」と同じ意味を持つ助動詞は？", ["む", "べし", "まし", "けむ"], 0, "むず＝「むとす」が縮まった形。意味は む と同じ"]
  ],
  kb4: [
    ["「家の作りやうは、夏をむねとす【べし】」（徒然草）の意味は？", ["適当", "推量", "可能", "命令"], 0, "〜するのがよい → 適当"],
    ["「羽なければ、空をも飛ぶ【べから】ず」（方丈記）の意味は？", ["可能", "当然", "意志", "推量"], 0, "下に打消 → 不可能（飛ぶことができない）"],
    ["「べし」の意味の覚え方「スイカトメテ」の「ト」は？", ["当然", "推量", "適当", "命令"], 0, "推量・意志・可能・当然・命令・適当"],
    ["「べし」が付くのは？", ["終止形（ラ変型には連体形）", "未然形", "連用形", "体言"], 0, "ラ変の「あり」には「あるべし」"],
    ["主語が一人称の「べし」は主に？", ["意志", "推量", "命令", "適当"], 0, "〜しよう・〜するつもりだ"],
    ["主語が三人称の「べし」は主に？", ["推量", "意志", "命令", "可能"], 0, "〜だろう・〜にちがいない"],
    ["「べからず」の意味として合うものは？", ["〜できない・〜してはならない", "〜したい", "〜させる", "〜たそうだ"], 0, "不可能・禁止・打消当然"],
    ["相手に向かって強く言う「べし」の意味は？", ["命令", "可能", "推量", "婉曲"], 0, "〜せよ"]
  ],
  kb5: [
    ["「まし」の代表的な意味は？", ["反実仮想", "完了", "断定", "希望"], 0, "もし〜だったら…だろうに"],
    ["「世の中に絶えて桜のなかりせば春の心はのどけから【まし】」の意味は？", ["反実仮想", "推量", "意志", "ためらい"], 0, "せば〜まし の形 → 反実仮想（在原業平）"],
    ["「〜ましかば〜まし」の意味は？", ["もし〜ならば、〜だろうに", "〜してしまった", "〜にちがいない", "〜したい"], 0, "ましかば・せば・未然形＋ば → 〜まし"],
    ["「めり」の意味は？", ["推定・婉曲", "伝聞・推定", "断定・存在", "過去・詠嘆"], 0, "目で見て「〜ようだ」"],
    ["「なり（伝聞推定）」は何による推定？", ["耳（音・声）", "目", "におい", "夢"], 0, "音や声を聞いて「〜ようだ」、人から聞いて「〜そうだ」"],
    ["「秋の野に人まつ虫の声す【なり】」の意味は？", ["推定", "断定", "存在", "伝聞"], 0, "虫の声が聞こえる → 聴覚による推定"],
    ["「男もす【なる】日記といふものを」（土佐日記）の意味は？", ["伝聞", "断定", "存在", "推定"], 0, "終止形「す」＋なる。男も書くと聞いている → 伝聞"],
    ["「めり・なり（伝聞推定）」が付くのは？", ["終止形（ラ変型には連体形）", "体言・連体形", "未然形", "連用形"], 0, "あるめり → あめり・あんめり のように撥音便になることも多い"]
  ],
  kb6: [
    ["「き」の意味は？", ["過去（自分の体験）", "伝聞過去・詠嘆", "完了", "推量"], 0, "自分が見たり体験したりした過去"],
    ["「けり」の意味は？", ["過去（伝聞）・詠嘆", "完了・強意", "推量", "存続"], 0, "人から聞いた過去・「〜だなあ」と気づく詠嘆"],
    ["「今は昔、竹取の翁といふものあり【けり】」の意味は？", ["過去（伝聞）", "詠嘆", "完了", "推量"], 0, "物語の語り出し → 伝聞過去"],
    ["「見渡せば花も紅葉もなかり【けり】」（藤原定家）の意味は？", ["詠嘆", "過去", "完了", "推量"], 0, "和歌の中の けり → 詠嘆（〜だなあ）"],
    ["「き」の連体形は？", ["し", "しか", "せ", "き"], 0, "せ・○・き・し・しか"],
    ["「き」の已然形は？", ["しか", "し", "せ", "けれ"], 0, "「こそ〜しか」でよく出る"],
    ["「き」が付くのは？", ["連用形（カ変・サ変は特別）", "未然形", "終止形", "体言"], 0, "来し（こし）・せし のように カ変・サ変は未然形にも付く"],
    ["和歌や会話文の中の「けり」は主に？", ["詠嘆", "伝聞過去", "完了", "推量"], 0, "今気づいた感動。「〜だったのだなあ」"]
  ],
  kb7: [
    ["「つ・ぬ」の意味は？", ["完了・強意", "過去・詠嘆", "推量・意志", "打消"], 0, "〜た・〜てしまった。下に推量があると強意"],
    ["「髪もいみじく長くなり【な】む」（更級日記）の「な」は？", ["強意", "完了", "打消", "断定"], 0, "な（ぬ の未然形）＋む → 強意（きっと〜だろう）"],
    ["「秋来【ぬ】と目にはさやかに見えねども」の「ぬ」は？", ["完了", "打消", "断定", "強意"], 0, "来（連用形 き）＋ぬ → 完了（秋が来た）"],
    ["完了の「たり」の意味は？", ["存続・完了", "断定", "過去", "推量"], 0, "〜ている・〜た"],
    ["「り」が付くのは？", ["サ変の未然形・四段の已然形", "連用形", "終止形", "体言"], 0, "「サミシイ」：サ変未然・四段已然（e段）"],
    ["「人々の書け【る】もの」の「る」は？", ["完了・存続の「り」", "受身の「る」", "自発の「る」", "動詞の一部"], 0, "書け（四段の已然形・e段）＋る → り の連体形"],
    ["「つ・ぬ」が付くのは？", ["連用形", "未然形", "終止形", "已然形"], 0, "連用形＋ぬ は完了"],
    ["「花咲き【ぬ】」の「ぬ」は？", ["完了", "打消", "断定", "推量"], 0, "咲き（連用形）＋ぬ → 完了。咲か（未然形）＋ぬ なら打消"]
  ],
  kb8: [
    ["「なり（断定）」が付くのは？", ["体言・連体形", "終止形", "未然形", "連用形"], 0, "終止形に付く なり は伝聞推定"],
    ["「月の都の人【なり】」（竹取物語）の意味は？", ["断定", "存在", "推定", "伝聞"], 0, "体言（人）＋なり → 断定（〜である）"],
    ["「駿河【なる】宇津の山辺」（伊勢物語）の意味は？", ["存在", "断定", "伝聞", "推定"], 0, "場所＋なる＋名詞 → 存在（〜にある）"],
    ["「たり（断定）」が付くのは？", ["体言", "連用形", "未然形", "已然形"], 0, "完了の たり は連用形に付く"],
    ["「ごとし」の意味は？", ["比況（〜のようだ）", "希望", "断定", "推量"], 0, "例示（たとえば〜など）の意味もある"],
    ["「まほし」の意味は？", ["希望", "推量", "比況", "完了"], 0, "〜したい"],
    ["「たし」の意味は？", ["希望", "完了", "断定", "可能"], 0, "〜したい。中世以降によく使われる"],
    ["「まほし」が付くのは？", ["未然形", "連用形", "終止形", "体言"], 0, "見まほし（見たい）"]
  ],
  kb9: [
    ["「知ら【ぬ】人」の「ぬ」は？", ["打消", "完了", "断定", "動詞の一部"], 0, "知ら（未然形）＋ぬ → 打消「ず」"],
    ["「色こそ見え【ね】」の「ね」は？", ["打消「ず」の已然形", "完了「ぬ」の命令形", "終助詞", "断定"], 0, "こそ の結びで已然形 → 打消"],
    ["「静か【なり】」の「なり」は？", ["形容動詞の一部", "断定", "伝聞推定", "動詞"], 0, "「静かなり」で1語の形容動詞"],
    ["「死【に】けり」の「に」は？", ["ナ変動詞の一部", "完了「ぬ」の連用形", "断定「なり」の連用形", "格助詞"], 0, "死ぬ・往ぬ はナ変動詞。死に＝連用形"],
    ["「花咲き【に】けり」の「に」は？", ["完了「ぬ」の連用形", "断定「なり」の連用形", "格助詞", "ナ変動詞の一部"], 0, "連用形＋に＋けり・き → 完了"],
    ["四段の已然形（e段）に付く「る」は？", ["完了・存続の「り」", "受身の「る」", "尊敬の「る」", "自発の「る」"], 0, "a段（未然形）に付けば る、e段に付けば り"],
    ["「咲け【らむ】」の「らむ」は？", ["完了「り」の未然形＋推量「む」", "現在推量「らむ」", "動詞の一部", "打消"], 0, "現在推量の らむ は終止形（咲く）に付く"],
    ["「物も言は【で】」の「で」は？", ["打消の接続助詞（〜ないで）", "断定", "格助詞", "完了"], 0, "未然形＋で → 〜ないで"]
  ]
});

/* ===== 漢字ドリル（入試によく出る書き取り・読み）：12単元 × 8問・4択 =====
   書き取りは、同じ読みのまぎらわしい漢字から選ぶ形（東洋などの選択式に合わせる）。 */
GRAMMAR.kj = { name: "漢字", units: ["書き取り①", "書き取り②", "書き取り③", "書き取り④", "書き取り⑤", "書き取り⑥", "同音異義語①", "同音異義語②", "同訓異字", "読み①", "読み②", "読み③"] };
Object.assign(GQ, {
  kj0: [
    ["主張に【ムジュン】がある。", ["矛盾", "矛循", "無盾", "矛巡"], 0, "矛（ほこ）と盾（たて）の故事から"],
    ["責任を【テンカ】する。", ["転嫁", "転化", "添加", "点火"], 0, "罪や責任を他人になすりつける＝転嫁"],
    ["【カンキュウ】をつけて話す。", ["緩急", "緩級", "感急", "完急"], 0, "ゆるやかさと速さ"],
    ["社会に【ケイショウ】を鳴らす。", ["警鐘", "継承", "敬称", "軽傷"], 0, "危険を知らせる鐘＝警鐘"],
    ["伝統を【ケイショウ】する。", ["継承", "警鐘", "継紹", "係承"], 0, "受け継ぐ＝継承"],
    ["【キセイ】の事実として扱う。", ["既成", "既製", "帰省", "規制"], 0, "すでにでき上がっている＝既成（既製は既製品）"],
    ["交通を【キセイ】する。", ["規制", "既製", "寄生", "帰省"], 0, "決まりで制限する＝規制"],
    ["【カクシン】をついた意見。", ["核心", "確信", "革新", "隔心"], 0, "物事の中心＝核心"]
  ],
  kj1: [
    ["技術の【カクシン】が進む。", ["革新", "核心", "確信", "覚醒"], 0, "古いものを改めて新しくする＝革新"],
    ["勝利を【カクシン】する。", ["確信", "革新", "核心", "隔心"], 0, "固く信じる＝確信"],
    ["【センサイ】な感覚を持つ。", ["繊細", "繊才", "先細", "洗細"], 0, "細やかで鋭い＝繊細"],
    ["【ヘンケン】を捨てる。", ["偏見", "編見", "変見", "片見"], 0, "かたよった見方＝偏見"],
    ["【ケンキョ】な態度。", ["謙虚", "兼虚", "険虚", "謙許"], 0, "ひかえめで素直＝謙虚"],
    ["【キョウセイ】的に参加させる。", ["強制", "矯正", "共生", "強請"], 0, "むりにさせる＝強制"],
    ["歯並びを【キョウセイ】する。", ["矯正", "強制", "共生", "教正"], 0, "正しく直す＝矯正"],
    ["自然と【キョウセイ】する。", ["共生", "強制", "矯正", "協生"], 0, "ともに生きる＝共生"]
  ],
  kj2: [
    ["【ジュンタク】な資金。", ["潤沢", "準沢", "純沢", "潤択"], 0, "豊富にある＝潤沢"],
    ["【ハアク】する。", ["把握", "把屋", "派握", "覇握"], 0, "しっかり理解する＝把握"],
    ["【ケイハツ】活動を行う。", ["啓発", "啓髪", "継発", "警発"], 0, "知識を広め気づかせる＝啓発"],
    ["【モサク】を続ける。", ["模索", "模策", "模作", "摸作"], 0, "手さぐりで探す＝模索"],
    ["【ダキョウ】案を出す。", ["妥協", "妥脅", "打協", "堕協"], 0, "ゆずり合ってまとめる＝妥協"],
    ["【ショウアク】する。", ["掌握", "賞握", "掌屋", "称握"], 0, "手の中におさめる＝掌握"],
    ["【カンカ】できない問題。", ["看過", "観過", "干過", "勧過"], 0, "見すごす＝看過"],
    ["【タイダ】な生活。", ["怠惰", "怠堕", "態惰", "退惰"], 0, "なまけること＝怠惰"]
  ],
  kj3: [
    ["【キハク】な人間関係。", ["希薄", "気薄", "稀迫", "希迫"], 0, "うすい＝希薄"],
    ["【ケンチョ】な違いがある。", ["顕著", "健著", "顕緒", "検著"], 0, "はっきり目立つ＝顕著"],
    ["【ソゼイ】制度。", ["租税", "粗税", "組税", "祖税"], 0, "税金＝租税"],
    ["【ボウトウ】で述べる。", ["冒頭", "暴頭", "帽頭", "冒投"], 0, "はじめの部分＝冒頭"],
    ["【ジョジョ】に慣れる。", ["徐々", "除々", "序々", "叙々"], 0, "ゆっくり＝徐々に"],
    ["【ハンザツ】な手続き。", ["煩雑", "範雑", "反雑", "販雑"], 0, "わずらわしくごたごたする＝煩雑"],
    ["【ヨウイ】に解ける。", ["容易", "用意", "要意", "容意"], 0, "たやすい＝容易"],
    ["【ソウダイ】な計画。", ["壮大", "荘大", "総大", "装大"], 0, "大きくりっぱ＝壮大"]
  ],
  kj4: [
    ["【ケイキ】が回復する。", ["景気", "契機", "計器", "継起"], 0, "経済の状態＝景気"],
    ["失敗を【ケイキ】に努力する。", ["契機", "景気", "計器", "刑期"], 0, "きっかけ＝契機"],
    ["【トクメイ】で投書する。", ["匿名", "特名", "督名", "得名"], 0, "名前をかくす＝匿名"],
    ["【ヒヘイ】した経済。", ["疲弊", "疲幣", "被弊", "皮弊"], 0, "つかれ弱る＝疲弊"],
    ["【カヘイ】の価値。", ["貨幣", "貨弊", "可幣", "化幣"], 0, "お金＝貨幣"],
    ["【ギセイ】を払う。", ["犠牲", "儀牲", "犠性", "議牲"], 0, "いけにえ・損害＝犠牲"],
    ["【センデン】する。", ["宣伝", "専伝", "宣典", "選伝"], 0, "広く知らせる＝宣伝"],
    ["【コウリョ】に入れる。", ["考慮", "考虜", "効慮", "向慮"], 0, "よく考える＝考慮"]
  ],
  kj5: [
    ["【キョウジュ】する。", ["享受", "教授", "享授", "共受"], 0, "受け入れて味わう＝享受"],
    ["大学の【キョウジュ】。", ["教授", "享受", "教受", "享授"], 0, "大学の先生＝教授"],
    ["【ゲンミツ】に言えば。", ["厳密", "原密", "厳蜜", "現密"], 0, "細かいところまできびしい＝厳密"],
    ["【ジンソク】な対応。", ["迅速", "迅即", "尽速", "陣速"], 0, "とても速い＝迅速"],
    ["【フヘン】的な真理。", ["普遍", "不変", "普辺", "負遍"], 0, "すべてに当てはまる＝普遍"],
    ["【フヘン】の愛。", ["不変", "普遍", "不偏", "不辺"], 0, "変わらない＝不変"],
    ["【ブンセキ】する。", ["分析", "分折", "文析", "分積"], 0, "析（さく）は木へん。折（おる）と区別"],
    ["【カイダク】する。", ["快諾", "回諾", "会諾", "快託"], 0, "気持ちよく引き受ける＝快諾"]
  ],
  kj6: [
    ["【イガイ】な結果。", ["意外", "以外", "遺骸", "意概"], 0, "思いがけない＝意外"],
    ["実験の【タイショウ】。", ["対象", "対照", "対称", "大将"], 0, "目標になるもの＝対象"],
    ["二つを【タイショウ】する。", ["対照", "対象", "対称", "対症"], 0, "照らし合わせる＝対照"],
    ["左右【タイショウ】の図形。", ["対称", "対照", "対象", "退庄"], 0, "つり合う＝対称"],
    ["【カイホウ】感を味わう。", ["解放", "開放", "快方", "介抱"], 0, "束縛から自由にする＝解放"],
    ["窓を【カイホウ】する。", ["開放", "解放", "快方", "会報"], 0, "開け放つ＝開放"],
    ["病気が【カイホウ】に向かう。", ["快方", "解放", "開放", "介抱"], 0, "よくなっていく＝快方"],
    ["【ホショウ】する（損害をうめる）。", ["補償", "保証", "保障", "歩哨"], 0, "損害をつぐなう＝補償。保証は請け合う、保障は守る"]
  ],
  kj7: [
    ["品質を【ホショウ】する。", ["保証", "補償", "保障", "補正"], 0, "まちがいないと請け合う＝保証"],
    ["安全を【ホショウ】する。", ["保障", "保証", "補償", "保章"], 0, "守る＝保障（社会保障・安全保障）"],
    ["【シコウ】錯誤。", ["試行", "施行", "思考", "志向"], 0, "ためしにやってみる＝試行"],
    ["ブランド【シコウ】が強い。", ["志向", "思考", "試行", "嗜好"], 0, "心がある方向に向かう＝志向"],
    ["法律を【シコウ】する。", ["施行", "試行", "思考", "志向"], 0, "実際に行う＝施行（せこう とも読む）"],
    ["【イギ】を申し立てる。", ["異議", "意義", "異義", "威儀"], 0, "反対の意見＝異議"],
    ["人生の【イギ】。", ["意義", "異議", "異義", "威儀"], 0, "価値・意味＝意義"],
    ["【ツイキュウ】する（責任を）。", ["追及", "追求", "追究", "追給"], 0, "責任は追及、利益は追求、真理は追究"]
  ],
  kj8: [
    ["利益を【ツイキュウ】する。", ["追求", "追及", "追究", "追休"], 0, "手に入れようと求める＝追求"],
    ["真理を【ツイキュウ】する。", ["追究", "追求", "追及", "追窮"], 0, "深くきわめる＝追究"],
    ["会議の時間を【ハカ】る。", ["計る", "測る", "量る", "図る"], 0, "時間・数＝計る"],
    ["体重を【ハカ】る。", ["量る", "測る", "計る", "図る"], 0, "重さ・かさ＝量る"],
    ["問題の解決を【ハカ】る。", ["図る", "計る", "測る", "諮る"], 0, "くわだてる＝図る"],
    ["【ツト】めて冷静にふるまう。", ["努めて", "勤めて", "務めて", "勉めて"], 0, "努力する＝努める"],
    ["議長を【ツト】める。", ["務める", "努める", "勤める", "勉める"], 0, "役目を受け持つ＝務める"],
    ["会社に【ツト】める。", ["勤める", "務める", "努める", "勉める"], 0, "勤務する＝勤める"]
  ],
  kj9: [
    ["「【頻繁】に起こる」の読みは？", ["ひんぱん", "ひんぱつ", "ほんぱん", "ひんばん"], 0, "しきりに・たびたび"],
    ["「【遂行】する」の読みは？", ["すいこう", "ついこう", "すいぎょう", "とげこう"], 0, "最後までやりとげる"],
    ["「【漸次】改善する」の読みは？", ["ぜんじ", "ざんじ", "せんじ", "しんじ"], 0, "だんだん"],
    ["「【脆弱】な体制」の読みは？", ["ぜいじゃく", "きじゃく", "ぜつじゃく", "ちじゃく"], 0, "もろくて弱い"],
    ["「【凡例】を読む」の読みは？", ["はんれい", "ぼんれい", "ぼんれつ", "はんれつ"], 0, "本の初めの使い方の説明"],
    ["「【相殺】する」の読みは？", ["そうさい", "そうさつ", "あいさい", "そうせつ"], 0, "差し引いてなくす"],
    ["「【遵守】する」の読みは？", ["じゅんしゅ", "そんしゅ", "じゅんしゅう", "しゅんしゅ"], 0, "決まりに従い守る"],
    ["「【破綻】する」の読みは？", ["はたん", "はじょう", "はてい", "はせん"], 0, "うまくいかなくなる"]
  ],
  kj10: [
    ["「【所謂】」の読みは？", ["いわゆる", "しょい", "ところいう", "いうところ"], 0, "世間で言う"],
    ["「【寡黙】な人」の読みは？", ["かもく", "かもつ", "ぐもく", "かぼく"], 0, "口数が少ない"],
    ["「【端緒】をつかむ」の読みは？", ["たんしょ", "たんちょ", "はしお", "たんお"], 0, "糸口（たんちょ とも）"],
    ["「【示唆】に富む」の読みは？", ["しさ", "じさ", "しさく", "しそ"], 0, "それとなく教える"],
    ["「【逐一】報告する」の読みは？", ["ちくいち", "ついいち", "すいいち", "じくいち"], 0, "一つ一つ順に"],
    ["「【斡旋】する」の読みは？", ["あっせん", "かんせん", "あつせん", "あっしゅう"], 0, "間に入って世話をする"],
    ["「【憧憬】の念」の読みは？", ["しょうけい", "どうけい", "しょうきょう", "とうけい"], 0, "あこがれ（どうけい とも読まれる）"],
    ["「【老舗】の店」の読みは？", ["しにせ", "ろうほ", "ろうみせ", "しにみせ"], 0, "古くから続く店"]
  ],
  kj11: [
    ["「【漠然】とした不安」の読みは？", ["ばくぜん", "ばくねん", "まくぜん", "ばっぜん"], 0, "ぼんやりした"],
    ["「【踏襲】する」の読みは？", ["とうしゅう", "とうしゅ", "ふしゅう", "とうしょう"], 0, "前のやり方を受け継ぐ"],
    ["「【枚挙】にいとまがない」の読みは？", ["まいきょ", "ばいきょ", "まいこ", "まいよ"], 0, "数えきれないほど多い"],
    ["「【贖罪】」の読みは？", ["しょくざい", "とくざい", "ぞくざい", "しょざい"], 0, "罪をつぐなう"],
    ["「【恣意】的な判断」の読みは？", ["しい", "じい", "しき", "しいい"], 0, "自分勝手な"],
    ["「【畏敬】の念」の読みは？", ["いけい", "おけい", "がいけい", "いきょう"], 0, "おそれうやまう"],
    ["「【乖離】する」の読みは？", ["かいり", "じょうり", "かり", "けいり"], 0, "そむき離れる"],
    ["「【敷衍】する」の読みは？", ["ふえん", "ふこう", "しきえん", "ふぎょう"], 0, "おし広げて説明する"]
  ]
});

/* ===== 英熟語（12単元）と古文の品詞（9単元）：8問ずつ・4択 =====
   形は GQ と同じ：[問題文, [選択肢4つ], 正解の番号, ひとこと解説]。選択肢は出すときに並べ替える。 */
GRAMMAR.id = { name: "英熟語", units: ["動詞＋副詞①", "動詞＋前置詞", "be＋形容詞＋前置詞", "前置詞のかたまり", "動詞＋A＋前置詞＋B", "決まった言い方", "動詞＋副詞②", "言いかえ（同じ意味）", "副詞のかたまり", "make・take・have など", "構文", "会話の決まり文句"] };
GRAMMAR.kh = { name: "古文の品詞", units: ["動詞の活用の種類", "活用形と「ば」", "形容詞・形容動詞", "格助詞・接続助詞", "係助詞・係り結び", "副助詞・終助詞", "敬語の種類", "敬意の向き", "呼応の副詞"] };
Object.assign(GQ, {
  id0: [
    ["She takes （　） her mother.", ["after", "over", "off", "in"], 0, "take after＝（親に）似ている"],
    ["I can't put up （　） his rudeness.", ["with", "for", "on", "at"], 0, "put up with＝がまんする（＝tolerate）"],
    ["We have to carry （　） the plan.", ["out", "away", "off", "up"], 0, "carry out＝実行する"],
    ["The game was called （　） because of the rain.", ["off", "out", "up", "on"], 0, "call off＝中止する（＝cancel）"],
    ["He came （　） a good idea.", ["up with", "across", "out of", "down to"], 0, "come up with＝思いつく"],
    ["I came （　） an old friend at the station.", ["across", "up with", "over", "into"], 0, "come across＝偶然出会う・見つける"],
    ["Look （　） the word in your dictionary.", ["up", "after", "into", "for"], 0, "look up＝（辞書で）調べる"],
    ["Don't give （　） your dream.", ["up", "in", "off", "out"], 0, "give up＝あきらめる"]
  ],
  id1: [
    ["Smoking may result （　） cancer.", ["in", "from", "of", "to"], 0, "A result in B＝AがBという結果になる"],
    ["His success resulted （　） hard work.", ["from", "in", "on", "with"], 0, "A result from B＝AはBから生じる（向きに注意）"],
    ["Who will look （　） the baby?", ["after", "up", "into", "over"], 0, "look after＝世話をする（＝take care of）"],
    ["I'm looking forward to （　） you.", ["seeing", "see", "saw", "be seen"], 0, "look forward to ～ing。to の後は動名詞"],
    ["He turned （　） the offer.", ["down", "up", "in", "over"], 0, "turn down＝断る（＝reject）"],
    ["The rumor turned （　） to be true.", ["out", "up", "down", "off"], 0, "turn out (to be)＝～だとわかる"],
    ["The fire broke （　） last night.", ["out", "down", "up", "into"], 0, "break out＝（戦争・火事などが）起こる"],
    ["We ran （　） of gas.", ["out", "away", "off", "over"], 0, "run out of＝～を切らす"]
  ],
  id2: [
    ["She is good （　） cooking.", ["at", "in", "for", "of"], 0, "be good at＝～が得意"],
    ["I'm afraid （　） dogs.", ["of", "at", "with", "for"], 0, "be afraid of＝～がこわい"],
    ["He is proud （　） his son.", ["of", "for", "with", "about"], 0, "be proud of＝～を誇りに思う（＝take pride in）"],
    ["The town is famous （　） its hot springs.", ["for", "as", "of", "with"], 0, "be famous for＝～で有名。famous as は「～として有名」"],
    ["This desk is made （　） wood.", ["of", "from", "into", "by"], 0, "材料が見た目でわかる＝of。原料が変化する（ワイン←ぶどう）＝from"],
    ["Butter is made （　） milk.", ["from", "of", "into", "with"], 0, "原料が変化して見えない＝from"],
    ["She is familiar （　） the subject.", ["with", "to", "for", "of"], 0, "人 be familiar with 物＝人が物をよく知っている"],
    ["The song is familiar （　） everyone.", ["to", "with", "for", "at"], 0, "物 be familiar to 人＝物が人によく知られている"]
  ],
  id3: [
    ["（　） spite of the rain, we went out.", ["In", "On", "At", "For"], 0, "in spite of＝～にもかかわらず（＝despite）"],
    ["（　） of the rain, the game was put off.", ["Because", "Since", "Though", "Despite"], 0, "because of＝～のために（理由）"],
    ["He passed （　） to his teacher's help.", ["thanks", "because", "instead", "in spite"], 0, "thanks to＝～のおかげで"],
    ["（　） addition to English, he speaks French.", ["In", "On", "By", "With"], 0, "in addition to＝～に加えて"],
    ["Instead （　） going out, we stayed home.", ["of", "for", "from", "to"], 0, "instead of＝～の代わりに"],
    ["According （　） the news, it will snow.", ["to", "with", "for", "on"], 0, "according to＝～によれば"],
    ["He spoke on （　） of the class.", ["behalf", "top", "purpose", "means"], 0, "on behalf of＝～を代表して"],
    ["He crossed the river by （　） of a boat.", ["means", "hand", "help", "use"], 0, "by means of＝～を使って"]
  ],
  id4: [
    ["The rain prevented us （　） going out.", ["from", "of", "to", "with"], 0, "prevent / keep / stop A from ～ing＝Aが～するのを妨げる"],
    ["He robbed me （　） my wallet.", ["of", "from", "with", "off"], 0, "rob 人 of 物＝人から物を奪う"],
    ["Please remind me （　） the meeting.", ["of", "for", "to", "with"], 0, "remind A of B＝AにBを思い出させる"],
    ["The school provides students （　） lunch.", ["with", "for", "to", "of"], 0, "provide 人 with 物（＝provide 物 for 人）"],
    ["She thanked him （　） his help.", ["for", "of", "with", "on"], 0, "thank 人 for ～＝～のことで人に感謝する"],
    ["They blamed him （　） the accident.", ["for", "of", "on", "to"], 0, "blame 人 for ～＝～を人のせいにする"],
    ["Compare this picture （　） that one.", ["with", "for", "of", "by"], 0, "compare A with B＝AとBを比べる"],
    ["I congratulate you （　） your success.", ["on", "for", "of", "with"], 0, "congratulate 人 on ～＝～のことで人を祝う"]
  ],
  id5: [
    ["It goes （　） saying that health is important.", ["without", "with", "for", "on"], 0, "It goes without saying that ～＝～は言うまでもない"],
    ["There is no （　） crying over spilt milk.", ["use", "need", "way", "point to"], 0, "It is no use ～ing／There is no use ～ing＝～してもむだだ"],
    ["I couldn't help （　） at the joke.", ["laughing", "laugh", "to laugh", "laughed"], 0, "cannot help ～ing＝～せずにはいられない"],
    ["He is （　） to come. Don't worry.", ["sure", "worth", "busy", "used"], 0, "be sure to＝きっと～する"],
    ["I make it a rule （　） jog every morning.", ["to", "for", "of", "that"], 0, "make it a rule to＝～することにしている"],
    ["It is no （　） that he passed. He studied hard.", ["wonder", "doubt", "use", "matter"], 0, "It is no wonder that ～＝～は不思議ではない"],
    ["He was on the （　） of leaving when the phone rang.", ["point", "time", "place", "end"], 0, "be on the point of ～ing＝今にも～しようとしている（＝be about to）"],
    ["I don't feel （　） going out tonight.", ["like", "to", "for", "as"], 0, "feel like ～ing＝～したい気がする"]
  ],
  id6: [
    ["Please hand （　） your report by Friday.", ["in", "out", "over", "on"], 0, "hand in＝提出する（＝submit, turn in）"],
    ["I'll pick you （　） at seven.", ["up", "out", "off", "on"], 0, "pick up＝車で迎えに行く・拾い上げる"],
    ["We must get （　） of bad habits.", ["rid", "out", "away", "free"], 0, "get rid of＝取り除く"],
    ["He gets （　） well with his classmates.", ["along", "over", "through", "up"], 0, "get along with＝うまくやっていく"],
    ["The plane took （　） on time.", ["off", "out", "up", "over"], 0, "take off＝離陸する・（服を）脱ぐ"],
    ["Hold （　） a minute, please.", ["on", "in", "off", "out"], 0, "Hold on.＝（電話で）切らずに待つ"],
    ["I'll see you （　） at the airport.", ["off", "out", "up", "over"], 0, "see 人 off＝人を見送る"],
    ["They put （　） the meeting until Monday.", ["off", "out", "on", "up"], 0, "put off＝延期する（＝postpone）"]
  ],
  id7: [
    ["put off とほぼ同じ意味は？", ["postpone", "cancel", "continue", "start"], 0, "延期する"],
    ["call off とほぼ同じ意味は？", ["cancel", "postpone", "phone", "shout"], 0, "中止する"],
    ["look up to とほぼ同じ意味は？", ["respect", "despise", "search", "visit"], 0, "尊敬する。反対は look down on（＝despise）"],
    ["look down on とほぼ同じ意味は？", ["despise", "respect", "examine", "admire"], 0, "見下す・軽蔑する"],
    ["make up for とほぼ同じ意味は？", ["compensate for", "invent", "prepare", "decide"], 0, "埋め合わせる"],
    ["take part in とほぼ同じ意味は？", ["participate in", "separate", "take after", "divide"], 0, "参加する"],
    ["stand for とほぼ同じ意味は？", ["represent", "tolerate", "stand up", "support"], 0, "表す。我慢する（tolerate）の意味もあるが、まずは「表す」"],
    ["come about とほぼ同じ意味は？", ["happen", "arrive", "return", "agree"], 0, "起こる（＝occur, take place）"]
  ],
  id8: [
    ["I met her by （　）.", ["chance", "luck", "purpose", "means"], 0, "by chance＝偶然に（＝by accident）"],
    ["（　） all, he didn't come.", ["After", "Above", "At", "In"], 0, "after all＝結局"],
    ["He broke the window on （　）.", ["purpose", "chance", "time", "duty"], 0, "on purpose＝わざと"],
    ["I see him （　） and then.", ["now", "here", "then", "once"], 0, "now and then＝時々（＝sometimes）"],
    ["We eat out once （　） a while.", ["in", "for", "at", "on"], 0, "once in a while＝時々"],
    ["He left Japan for （　）.", ["good", "well", "fine", "nice"], 0, "for good＝永久に"],
    ["In （　）, he is a nice person.", ["fact", "true", "deed", "real"], 0, "in fact＝実際は"],
    ["It will take at （　） an hour.", ["least", "less", "last", "little"], 0, "at least＝少なくとも。at most＝せいぜい"]
  ],
  id9: [
    ["You should make （　） of this chance.", ["use", "fun", "way", "hand"], 0, "make use of＝利用する"],
    ["Please take （　） of my dog.", ["care", "part", "place", "turn"], 0, "take care of＝世話をする"],
    ["They made （　） of his strange hat and laughed.", ["fun", "sense", "sure", "way"], 0, "make fun of＝からかう"],
    ["We take （　） for granted that water is free.", ["it", "that", "this", "them"], 0, "take it for granted that ～＝～を当然と思う"],
    ["This sentence doesn't make （　）.", ["sense", "use", "fun", "way"], 0, "make sense＝意味が通じる"],
    ["He took advantage （　） my kindness.", ["of", "for", "on", "in"], 0, "take advantage of＝利用する・つけこむ"],
    ["I have （　） to do with the case.", ["nothing", "none", "no", "not"], 0, "have nothing to do with＝～と関係がない"],
    ["Pay （　） to the teacher.", ["attention", "notice", "care", "mind"], 0, "pay attention to＝～に注意を払う"]
  ],
  id10: [
    ["He is not a doctor （　） a nurse.", ["but", "and", "or", "so"], 0, "not A but B＝AではなくB"],
    ["She speaks not only English but （　） Chinese.", ["also", "too", "as well", "either"], 0, "not only A but also B＝AだけでなくBも"],
    ["He plays the guitar as well （　） the piano.", ["as", "so", "than", "like"], 0, "A as well as B＝BだけでなくAも"],
    ["He is no （　） than a child.", ["more", "most", "better", "other"], 0, "no more than＝～にすぎない（＝only）"],
    ["（　） soon as he arrived, it began to rain.", ["As", "So", "Too", "Very"], 0, "as soon as＝～するとすぐに"],
    ["He studied hard （　） that he could pass.", ["so", "such", "as", "too"], 0, "so that S can ～＝～できるように（目的）"],
    ["I was too tired （　） walk.", ["to", "for", "that", "and"], 0, "too ～ to …＝～すぎて…できない"],
    ["It was not until he was 30 （　） he started to study.", ["that", "when", "which", "and"], 0, "It is not until A that B＝Aになって初めてB"]
  ],
  id11: [
    ["\"Thank you.\" \"You're （　）.\"", ["welcome", "right", "sure", "fine"], 0, "どういたしまして"],
    ["\"Do you mind if I open the window?\" \"（　） at all.\"", ["Not", "No", "Yes", "Sure"], 0, "mind は「いやがる」。Not at all.＝全然かまいません"],
    ["Help yourself （　） the cake.", ["to", "with", "for", "on"], 0, "help yourself to ～＝～を自由に取って食べてね"],
    ["Make yourself at （　）.", ["home", "house", "ease", "rest"], 0, "くつろいでね"],
    ["I'm sick （　） his complaints.", ["of", "with", "about", "for"], 0, "be sick of＝～にうんざりしている（＝be tired of）"],
    ["I'm sorry （　） being late.", ["for", "of", "to", "at"], 0, "be sorry for ～＝～をすまなく思う"],
    ["How about （　） out for dinner?", ["going", "go", "to go", "went"], 0, "How about ～ing?＝～するのはどう？"],
    ["Would you mind （　） the door?", ["opening", "to open", "open", "opened"], 0, "Would you mind ～ing?＝～していただけますか（mind の後は動名詞）"]
  ],
  kh0: [
    ["「書く」の活用の種類は？", ["四段", "上二段", "下二段", "ラ変"], 0, "「ず」を付けて「書かず」＝a段 → 四段"],
    ["「見る」の活用の種類は？", ["上一段", "上二段", "四段", "下一段"], 0, "上一段は「ひいきにみゐる」（干る・射る・着る・似る・煮る・見る・居る・率る など）"],
    ["「蹴る」の活用の種類は？", ["下一段", "四段", "上一段", "ラ変"], 0, "下一段は「蹴る」1語だけ"],
    ["「来（く）」の活用の種類は？", ["カ変", "サ変", "四段", "上二段"], 0, "カ変は「来」1語（こ・き・く・くる・くれ・こ（よ））"],
    ["「おはす」の活用の種類は？", ["サ変", "カ変", "ラ変", "下二段"], 0, "サ変は「す」「おはす」"],
    ["「死ぬ」の活用の種類は？", ["ナ変", "四段", "下二段", "上二段"], 0, "ナ変は「死ぬ」「往ぬ（去ぬ）」の2語"],
    ["「あり」の活用の種類は？", ["ラ変", "四段", "上一段", "サ変"], 0, "ラ変は「あり・をり・はべり・いまそかり」。終止形が i段になる"],
    ["「起く」の活用の種類は？", ["上二段", "下二段", "四段", "上一段"], 0, "「起きず」＝i段 → 上二段（上一段の語ではないので）"]
  ],
  kh1: [
    ["「受く」の活用の種類は？", ["下二段", "上二段", "四段", "下一段"], 0, "「受けず」＝e段 → 下二段"],
    ["上一段動詞でないものは？", ["落つ", "見る", "着る", "射る"], 0, "落つ は上二段（落ちず）"],
    ["係助詞「こそ」の結びの活用形は？", ["已然形", "連体形", "終止形", "命令形"], 0, "ぞ・なむ・や・か → 連体形、こそ → 已然形"],
    ["係助詞「ぞ・なむ・や・か」の結びの活用形は？", ["連体形", "已然形", "未然形", "終止形"], 0, "こそ だけが已然形"],
    ["「已然形＋ば」の意味は？", ["確定条件（～ので・～と）", "仮定条件（もし～ならば）", "逆接（～けれども）", "打消"], 0, "已然形は「すでにそうなっている」形"],
    ["「未然形＋ば」の意味は？", ["仮定条件（もし～ならば）", "確定条件（～ので）", "逆接", "並列"], 0, "未然形は「まだそうなっていない」形"],
    ["四段動詞「書く」の已然形は？", ["書け", "書か", "書き", "書く"], 0, "か・き・く・く・け・け"],
    ["下二段動詞「受く」の連体形は？", ["受くる", "受く", "受けよ", "受くれ"], 0, "け・け・く・くる・くれ・けよ"]
  ],
  kh2: [
    ["形容詞の活用の種類は？", ["ク活用・シク活用", "ナリ活用・タリ活用", "四段・二段", "ラ変・ナ変"], 0, "形容動詞はナリ・タリ"],
    ["「うつくし」の活用の種類は？", ["シク活用", "ク活用", "ナリ活用", "タリ活用"], 0, "「なる」を付けて「うつくしくなる」→ しく → シク活用"],
    ["「高し」の活用の種類は？", ["ク活用", "シク活用", "ナリ活用", "四段"], 0, "「高くなる」→ く → ク活用"],
    ["形容動詞の活用の種類は？", ["ナリ活用・タリ活用", "ク活用・シク活用", "上一段・下一段", "サ変・カ変"], 0, "静かなり（ナリ）、堂々たり（タリ）"],
    ["「あはれなり」の活用の種類は？", ["ナリ活用", "タリ活用", "シク活用", "ラ変"], 0, "～なり の形容動詞"],
    ["「堂々たり」の活用の種類は？", ["タリ活用", "ナリ活用", "ク活用", "四段"], 0, "漢語＋たり → タリ活用"],
    ["形容詞の補助活用（から・かり・かる・かれ）は主にどんなときに使う？", ["下に助動詞が付くとき", "文の終わり", "下に名詞が付くとき", "係り結び"], 0, "高からず・高かりけり のように助動詞に続く"],
    ["形容詞「をかし」の意味は？", ["趣がある", "おかしい（変だ）", "悲しい", "恐ろしい"], 0, "古文の をかし は「趣がある・かわいらしい」"]
  ],
  kh3: [
    ["「白き鳥の、はしと脚と赤き」の「の」は？", ["同格（～で）", "主格（～が）", "連体修飾（～の）", "比喩（～のように）"], 0, "白い鳥で、くちばしと脚が赤い鳥 → 同格"],
    ["「月の出づる」の「の」は？", ["主格（～が）", "同格", "連体修飾", "比喩"], 0, "月が出る → 主格"],
    ["接続助詞「ど・ども」の意味は？", ["逆接確定（～けれども）", "順接確定（～ので）", "逆接仮定（たとえ～ても）", "反復"], 0, "已然形に付く"],
    ["接続助詞「とも」の意味は？", ["逆接仮定（たとえ～ても）", "逆接確定", "順接仮定", "並列"], 0, "終止形に付く"],
    ["接続助詞「つつ」の意味は？", ["反復・継続（～しながら）", "逆接", "打消", "原因"], 0, "連用形に付く"],
    ["「人して惟光召させて」の「して」は？", ["使役の対象（～に命じて）", "場所", "時間", "比較"], 0, "格助詞 して＝手段・使役の対象・共同"],
    ["「徒歩より詣でけり」（徒然草）の「より」は？", ["手段（～で）", "起点（～から）", "比較（～より）", "経由"], 0, "歩いてお参りした → 手段"],
    ["接続助詞「ものの・ものを・ものから」の意味は？", ["逆接確定（～けれども）", "順接仮定", "並列", "願望"], 0, "連体形に付く"]
  ],
  kh4: [
    ["係り結びが「流れる（消える）」のは？", ["結びの語に接続助詞が付いて文が続くとき", "文末が終止形のとき", "係助詞が二つあるとき", "会話文のとき"], 0, "～こそ…已然形＋ど、… のように続くと結びは成立しない"],
    ["係助詞「や・か」の意味は？", ["疑問・反語", "強意", "詠嘆", "願望"], 0, "～か。反語は「～か、いや～ない」"],
    ["「やは・かは」は主にどの意味になる？", ["反語", "疑問", "強意", "推量"], 0, "反語になりやすい"],
    ["係助詞「ぞ・なむ・こそ」の意味は？", ["強意", "疑問", "反語", "詠嘆"], 0, "訳には出さないことが多い"],
    ["「こそ～已然形、」で文が続くときの意味は？", ["逆接（～けれども）", "順接", "仮定", "並列"], 0, "こそ～已然形、… は逆接で訳す"],
    ["「花ぞ昔の香ににほひ【ける】」の「ける」の活用形は？", ["連体形", "已然形", "終止形", "連用形"], 0, "ぞ の結び → 連体形"],
    ["係助詞でないものは？", ["が", "ぞ", "なむ", "こそ"], 0, "が は格助詞"],
    ["文末の「～とぞ。」の後で省略されているのは？", ["言ふ（言ひける）", "あり", "見ゆ", "思ふ"], 0, "「～と言い伝えている」の意味で結びが省略される"]
  ],
  kh5: [
    ["「蛍ばかりの光【だに】なし」の「だに」は？", ["類推（～さえ）", "限定（だけ）", "添加（～までも）", "強意"], 0, "軽いものを挙げて重いものを想像させる"],
    ["副助詞「すら」の意味は？", ["類推（～さえ）", "添加（～までも）", "限定", "程度"], 0, "だに と同じく類推"],
    ["副助詞「さへ」の意味は？", ["添加（～までも）", "類推", "限定", "比較"], 0, "さらに加わる"],
    ["副助詞「ばかり」の意味は？", ["程度・限定（～ほど・～だけ）", "添加", "類推", "強意"], 0, "～くらい・～だけ"],
    ["未然形＋終助詞「なむ」の意味は？", ["他への願望（～してほしい）", "強意", "推量", "自己の願望"], 0, "連用形＋なむ は「な（ぬ）＋む」なので区別"],
    ["終助詞「ばや」の意味は？", ["自己の願望（～したい）", "他への願望", "禁止", "詠嘆"], 0, "未然形に付く"],
    ["「な～そ」の意味は？", ["禁止（～するな）", "願望", "詠嘆", "疑問"], 0, "な行きそ＝行くな"],
    ["終助詞「かな」の意味は？", ["詠嘆（～だなあ）", "疑問", "禁止", "願望"], 0, "体言・連体形に付く"]
  ],
  kh6: [
    ["「給ふ」（四段）の敬語の種類は？", ["尊敬", "謙譲", "丁寧", "なし"], 0, "お～になる。下二段の給ふ は謙譲"],
    ["補助動詞「～て侍り」の「侍り」の種類は？", ["丁寧", "尊敬", "謙譲", "なし"], 0, "補助動詞の 侍り・候ふ は丁寧（～です・～ます）"],
    ["「申す」の敬語の種類は？", ["謙譲", "尊敬", "丁寧", "なし"], 0, "申し上げる"],
    ["「のたまふ」の意味は？", ["おっしゃる", "申し上げる", "いらっしゃる", "差し上げる"], 0, "尊敬語"],
    ["「奉る」（差し上げる）の種類は？", ["謙譲", "尊敬", "丁寧", "なし"], 0, "「お召しになる」の意味のときは尊敬"],
    ["補助動詞「候ふ」の種類は？", ["丁寧", "謙譲", "尊敬", "なし"], 0, "～です・～ます"],
    ["「おはす」の意味は？", ["いらっしゃる", "申し上げる", "お仕えする", "差し上げる"], 0, "尊敬語（あり・行く・来の尊敬）"],
    ["「参る」（参上する）の種類は？", ["謙譲", "尊敬", "丁寧", "なし"], 0, "「召し上がる」の意味のときは尊敬"]
  ],
  kh7: [
    ["尊敬語は誰への敬意？", ["動作をする人（主語）", "動作を受ける人", "聞き手・読み手", "作者自身"], 0, "主語を高める"],
    ["謙譲語は誰への敬意？", ["動作を受ける人", "動作をする人", "聞き手・読み手", "作者自身"], 0, "動作の相手（～に・～を）を高める"],
    ["丁寧語は誰への敬意？", ["聞き手・読み手", "動作をする人", "動作を受ける人", "第三者"], 0, "会話文なら聞き手、地の文なら読者"],
    ["地の文の敬語は誰からの敬意？", ["作者（書き手）", "話し手", "主人公", "読者"], 0, "会話文の中なら話し手から"],
    ["会話文の敬語は誰からの敬意？", ["話し手", "作者", "聞き手", "主語"], 0, "かぎかっこの中は話している人から"],
    ["「せ給ふ」「させ給ふ」が使われるのは主に？", ["最高敬語（天皇・中宮などへ）", "丁寧語", "謙譲語", "自分の動作"], 0, "二重尊敬。とても身分の高い人"],
    ["「奏す」は誰に申し上げる？", ["天皇（上皇）", "中宮・皇太子", "大臣", "友人"], 0, "絶対敬語"],
    ["「啓す」は誰に申し上げる？", ["中宮・皇太子", "天皇", "大臣", "家来"], 0, "絶対敬語"]
  ],
  kh8: [
    ["「え～ず」の意味は？", ["～できない", "決して～ない", "～するな", "まさか～ないだろう"], 0, "不可能"],
    ["「よも～じ」の意味は？", ["まさか～ないだろう", "～できない", "少しも～ない", "～するな"], 0, "じ は打消推量"],
    ["「さらに～ず」の意味は？", ["まったく～ない", "まさか～ない", "～するな", "なんとかして"], 0, "全否定"],
    ["「つゆ～ず」の意味は？", ["少しも～ない", "～できない", "まさか～ない", "～したい"], 0, "つゆ＝露のように少し"],
    ["「いかで～ばや」の意味は？", ["なんとかして～したい", "どうして～か", "決して～ない", "～するな"], 0, "いかで＋願望＝なんとかして"],
    ["「よに～ず」の意味は？", ["決して～ない", "まったく～ない", "～できない", "～するな"], 0, "よに＝けっして"],
    ["「おほかた～ず」の意味は？", ["まったく～ない", "だいたい～ない", "～できない", "～したい"], 0, "おほかた＋打消＝全否定"],
    ["「たえて～ず」の意味は？", ["まったく～ない", "～できない", "決して～するな", "まさか"], 0, "たえて＋打消＝全否定"]
  ]
});

/* ===== 漢字ラッシュ：落ちてくる入試漢字を、地面に着く前に読む（オリジナルのミニゲーム） =====
   読みモード：ひらがなで打つ。書きモード：漢字ドリル（GQ.kj0〜8）から4択で素早く選ぶ。
   形：[漢字, 読み（別の読みは | で区切る）, 意味] */
const KR_WORDS = [
  ["頻繁", "ひんぱん", "しきりに"], ["遂行", "すいこう", "やりとげる"], ["漸次", "ぜんじ", "だんだん"], ["脆弱", "ぜいじゃく", "もろく弱い"], ["凡例", "はんれい", "使い方の説明"],
  ["相殺", "そうさい", "差し引いてなくす"], ["遵守", "じゅんしゅ", "守る"], ["破綻", "はたん", "うまくいかなくなる"], ["所謂", "いわゆる", "世に言う"], ["寡黙", "かもく", "口数が少ない"],
  ["端緒", "たんしょ|たんちょ", "いとぐち"], ["示唆", "しさ", "それとなく示す"], ["逐一", "ちくいち", "一つ一つ"], ["斡旋", "あっせん", "とりもつ"], ["憧憬", "しょうけい|どうけい", "あこがれ"],
  ["老舗", "しにせ", "古くからの店"], ["漠然", "ばくぜん", "ぼんやり"], ["踏襲", "とうしゅう", "受け継ぐ"], ["枚挙", "まいきょ", "数え上げる"], ["恣意", "しい", "自分勝手"],
  ["畏敬", "いけい", "おそれうやまう"], ["乖離", "かいり", "そむき離れる"], ["敷衍", "ふえん", "おし広げる"], ["語彙", "ごい", "ことばの集まり"], ["措置", "そち", "取り計らい"],
  ["暫定", "ざんてい", "仮に決める"], ["捏造", "ねつぞう", "でっちあげ"], ["杜撰", "ずさん", "いいかげん"], ["稀有", "けう", "めったにない"], ["委嘱", "いしょく", "任せる"],
  ["怠惰", "たいだ", "なまける"], ["拘泥", "こうでい", "こだわる"], ["顕著", "けんちょ", "目立つ"], ["蓋然", "がいぜん", "おそらくそうであること"], ["瑣末", "さまつ", "ささい"],
  ["拮抗", "きっこう", "張り合う"], ["忖度", "そんたく", "おしはかる"], ["齟齬", "そご", "くいちがい"], ["形骸", "けいがい", "中身のない形"], ["羨望", "せんぼう", "うらやむ"],
  ["矜持", "きょうじ", "誇り"], ["吟味", "ぎんみ", "よく調べる"], ["均衡", "きんこう", "つり合い"], ["欠如", "けつじょ", "欠けている"], ["厳か", "おごそか", "重々しい"],
  ["健気", "けなげ", "よく頑張る"], ["潔い", "いさぎよい", "未練がない"], ["著しい", "いちじるしい", "目立つ"], ["夥しい", "おびただしい", "非常に多い"], ["慮る", "おもんぱかる|おもんばかる", "よく考える"],
  ["賄う", "まかなう", "やりくりする"], ["培う", "つちかう", "育てる"], ["携わる", "たずさわる", "関わる"], ["憤る", "いきどおる", "怒る"], ["顧みる", "かえりみる", "ふり返る"],
  ["諮る", "はかる", "意見を聞く"], ["促す", "うながす", "せきたてる"], ["遮る", "さえぎる", "じゃまをする"], ["損なう", "そこなう", "傷つける"], ["委ねる", "ゆだねる", "任せる"],
  ["免れる", "まぬかれる|まぬがれる", "のがれる"], ["蔑む", "さげすむ", "見下す"], ["阻む", "はばむ", "さまたげる"], ["紡ぐ", "つむぐ", "糸をつくる"], ["貪る", "むさぼる", "ほしがる"],
  ["翻す", "ひるがえす", "裏返す"], ["怠る", "おこたる", "なまける"], ["企てる", "くわだてる", "計画する"], ["覆す", "くつがえす", "ひっくり返す"], ["唆す", "そそのかす", "けしかける"],
  ["緩和", "かんわ", "ゆるめる"], ["隠蔽", "いんぺい", "かくす"], ["遍在", "へんざい", "どこにでもある"], ["偏在", "へんざい", "かたよってある"], ["弛緩", "しかん", "ゆるむ"],
  ["暫く", "しばらく", "少しの間"], ["専ら", "もっぱら", "そればかり"], ["況して", "まして", "なおさら"], ["予め", "あらかじめ", "前もって"], ["徐に", "おもむろに", "ゆっくり"],
  ["悉く", "ことごとく", "すべて"], ["屢々", "しばしば", "たびたび"], ["俄か", "にわか", "急に"], ["敢えて", "あえて", "わざわざ"], ["仮令", "たとえ", "もし"],
  ["定款", "ていかん", "会社の決まり"], ["凝固", "ぎょうこ", "固まる"], ["献立", "こんだて", "料理の予定"], ["反古", "ほご", "役に立たないもの"], ["言質", "げんち", "あとで証拠になる言葉"],
  ["遊説", "ゆうぜい", "演説して回る"], ["流布", "るふ", "広まる"], ["建立", "こんりゅう", "寺などを建てる"], ["境内", "けいだい", "寺社の敷地"], ["功徳", "くどく", "よい行い"],
  ["会釈", "えしゃく", "軽いおじぎ"], ["出納", "すいとう", "お金の出し入れ"], ["発端", "ほったん", "始まり"], ["相克", "そうこく", "対立して争う"], ["生粋", "きっすい", "まじりけがない"],
  ["市井", "しせい", "まち・世間"], ["疾病", "しっぺい", "病気"], ["由緒", "ゆいしょ", "いわれ"], ["造詣", "ぞうけい", "深い知識"], ["真摯", "しんし", "まじめ"],
  ["軋轢", "あつれき", "争い・不和"], ["逡巡", "しゅんじゅん", "ためらう"], ["躊躇", "ちゅうちょ", "ためらう"], ["傀儡", "かいらい", "あやつり人形"], ["嗜好", "しこう", "好み"],
  ["拘束", "こうそく", "自由をうばう"], ["覇権", "はけん", "支配する力"], ["抑揚", "よくよう", "声の上げ下げ"], ["払拭", "ふっしょく", "ぬぐい去る"], ["喚起", "かんき", "呼び起こす"],
  ["凌駕", "りょうが", "上回る"], ["俯瞰", "ふかん", "高い所から見下ろす"], ["揶揄", "やゆ", "からかう"], ["鑑みる", "かんがみる", "照らし合わせて考える"], ["否めない", "いなめない", "否定できない"]
];
const KR_BEST = "kr-rush-best";
let KR = null;
function krBest(mode) { try { return Number(JSON.parse(localStorage.getItem(KR_BEST) || "{}")[mode] || 0); } catch (e) { return 0; } }
function krSaveBest(mode, v) { try { const o = JSON.parse(localStorage.getItem(KR_BEST) || "{}"); if (v > (o[mode] || 0)) { o[mode] = v; localStorage.setItem(KR_BEST, JSON.stringify(o)); return true; } } catch (e) {} return false; }
const krNorm = s => String(s).trim().replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)).replace(/\s/g, "");
function krPick() {
  if (KR.mode === "read") { const w = KR_WORDS[Math.floor(Math.random() * KR_WORDS.length)]; return { q: w[0], ans: w[1].split("|"), mean: w[2] }; }
  const units = Object.keys(GQ).filter(k => /^kj[0-8]$/.test(k)), u = GQ[units[Math.floor(Math.random() * units.length)]], q = u[Math.floor(Math.random() * u.length)];
  const order = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
  return { q: q[0], c: order.map(i => q[1][i]), a: order.indexOf(q[2]), mean: q[3], right: q[1][q[2]] };
}
function krStart(mode) {
  KR = { mode, score: 0, combo: 0, maxCombo: 0, life: 3, n: 0, ok: 0, over: false, miss: [] };
  krNext(); renderKR(); sfx("ok");
  if (mode === "read") { const i = $("krIn"); if (i) i.focus(); }
}
function krDur() { return Math.max(3200, (KR.mode === "read" ? 9000 : 6500) - KR.ok * 180); } // 正解するほど速く落ちる
function krNext() { KR.cur = krPick(); KR.t0 = performance.now(); KR.dur = krDur(); KR.n++; KR.fb = null; }
function krCount() { if (backend && allLoaded() && tasksOf(dayKey()).some(t => t.id === "kanji")) patchDay(dayKey(), d => { d.tasks = d.tasks || {}; d.tasks.kanji = (d.tasks.kanji || 0) + 1; }).catch(() => {}); }
function krHit() {
  krCount();
  KR.ok++; KR.combo++; KR.maxCombo = Math.max(KR.maxCombo, KR.combo);
  const left = Math.max(0, 1 - (performance.now() - KR.t0) / KR.dur);
  KR.score += 100 + Math.round(left * 100) + Math.min(KR.combo, 20) * 10;
  KR.fb = { ok: true, t: performance.now() }; sfx(KR.combo % 5 === 0 ? "coin" : "ok");
  krNext(); renderKR();
}
function krMissed(why) {
  krCount();
  KR.combo = 0; KR.life--; KR.fb = { ok: false, t: performance.now(), q: KR.cur.q, ans: KR.mode === "read" ? KR.cur.ans[0] : KR.cur.right, mean: KR.cur.mean };
  KR.miss.push(KR.fb); sfx("ng");
  if (KR.life <= 0) { KR.over = true; KR.newBest = krSaveBest(KR.mode, KR.score); renderKR(); return; }
  krNext(); renderKR();
}
function krInput(v) {
  if (!KR || KR.over || KR.mode !== "read") return;
  const t = krNorm(v); if (!t) return;
  if (KR.cur.ans.some(a => krNorm(a) === t)) { const i = $("krIn"); i.value = ""; krHit(); i.focus({ preventScroll: true }); }
}
function krLoop() {
  if (!KR || KR.over || currentView !== "learn" || learnTab !== "kanji") return;
  const p = (performance.now() - KR.t0) / KR.dur, el = $("krDrop");
  if (el) el.style.transform = `translateY(${Math.min(1, p) * 190}px)`;
  const bar = $("krTime"); if (bar) bar.style.width = Math.max(0, 100 - p * 100) + "%";
  if (p >= 1) krMissed("time");
}
setInterval(krLoop, 50);
function renderKR() {
  const box = $("rushBox"); if (!box) return;
  if (!KR) {
    box.dataset.mode = "";
    box.innerHTML = `<div class="head"><div><div class="eyebrow">ミニゲーム</div><h2>漢字ラッシュ</h2></div></div>
      <p class="note" style="margin:0">落ちてくる入試漢字を、地面に着く前に答える。正解が続くほど速くなる。ライフは3つ。</p>
      <div class="kr-modes"><button type="button" class="kr-mode" data-kr="read"><b>読み</b><small>ひらがなで打つ・${KR_WORDS.length}語</small><span>ベスト ${krBest("read")}</span></button>
      <button type="button" class="kr-mode" data-kr="write"><b>書き</b><small>4つから選ぶ・漢字ドリルから</small><span>ベスト ${krBest("write")}</span></button></div>`;
    return;
  }
  if (KR.over) {
    box.dataset.mode = "";
    box.innerHTML = `<div class="kr-over"><div class="eyebrow">ゲームオーバー</div><b class="num">${KR.score.toLocaleString()}</b><span>${KR.newBest ? "ベスト更新！" : "ベスト " + krBest(KR.mode).toLocaleString()}</span>
      <div class="kr-stats"><span>正解 ${KR.ok}</span><span>最大コンボ ${KR.maxCombo}</span></div>
      ${KR.miss.length ? `<ul class="kr-miss">${KR.miss.map(m => `<li><b>${esc(m.q.replace(/【|】/g, ""))}</b><span>${esc(m.ans)}</span><small>${esc(m.mean)}</small></li>`).join("")}</ul>` : ""}
      <div class="row"><button type="button" class="big-btn" data-kr="${KR.mode}" style="flex:1">もう一回</button><button type="button" class="btn" data-kr="menu">もどる</button></div></div>`;
    return;
  }
  // ゲーム中は入力欄を作り直さない（キーボードが閉じないように）。上の部分だけ書きかえる
  if (!box.querySelector(".kr-play") || box.dataset.mode !== KR.mode) {
    box.dataset.mode = KR.mode;
    box.innerHTML = `<div class="kr-play"><div class="kr-hud" id="krHud"></div><div class="bar-p kr-tb"><i id="krTime" style="width:100%"></i></div>
      <div class="kr-field" id="krField"></div>
      ${KR.mode === "read" ? `<input class="field kr-in" id="krIn" lang="ja" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="よみをひらがなで" enterkeyhint="done">` : `<div class="kr-choices" id="krCh"></div>`}
      <button type="button" class="linkbtn" data-kr="quit">やめる</button></div>`;
    if (KR.mode === "read") { const i = $("krIn"); i.addEventListener("input", () => krInput(i.value)); i.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); krInput(i.value); } }); }
  }
  const c = KR.cur, fb = KR.fb;
  $("krHud").innerHTML = `<span class="kr-life">${"●".repeat(Math.max(0, KR.life))}<i>${"●".repeat(3 - Math.max(0, KR.life))}</i></span><b class="num">${KR.score.toLocaleString()}</b><span class="kr-combo${KR.combo >= 5 ? " hot" : ""}">${KR.combo ? KR.combo + " コンボ" : ""}</span>`;
  $("krField").innerHTML = `<div class="kr-drop" id="krDrop"><span>${KR.mode === "read" ? esc(c.q) : esc(c.q).replace(/【(.*?)】/, "<em>$1</em>")}</span></div><div class="kr-ground"></div>
    ${fb && !fb.ok ? `<div class="kr-fb ng">${esc(fb.q.replace(/【|】/g, ""))} → ${esc(fb.ans)}</div>` : fb ? `<div class="kr-fb ok">○</div>` : ""}`;
  if (KR.mode === "write") $("krCh").innerHTML = c.c.map((x, i) => `<button type="button" data-krc="${i}">${esc(x)}</button>`).join("");
}
function bindKR() {
  $("rushBox").addEventListener("click", e => {
    const b = e.target.closest("[data-kr],[data-krc]"); if (!b) return;
    if (b.dataset.krc != null) { if (!KR || KR.over) return; if (Number(b.dataset.krc) === KR.cur.a) krHit(); else krMissed("wrong"); return; }
    const k = b.dataset.kr;
    if (k === "menu" || k === "quit") { if (k === "quit" && KR && !KR.over) krSaveBest(KR.mode, KR.score); KR = null; renderKR(); return; }
    krStart(k);
  });
}

/* ===== 漢字ラッシュ：追加の語（最初の語と合わせて500語） ===== */
KR_WORDS.push(
  ["迂回", "うかい", "遠回り"],
  ["鬱屈", "うっくつ", "気が晴れない"],
  ["会得", "えとく", "理解して身につける"],
  ["婉曲", "えんきょく", "遠回し"],
  ["横溢", "おういつ", "あふれる"],
  ["汚濁", "おだく", "よごれる"],
  ["懐古", "かいこ", "昔をなつかしむ"],
  ["改竄", "かいざん", "書きかえる"],
  ["回顧", "かいこ", "ふり返る"],
  ["攪拌", "かくはん", "かきまぜる"],
  ["寡占", "かせん", "少数が支配する"],
  ["割愛", "かつあい", "省く"],
  ["渇望", "かつぼう", "強く望む"],
  ["過渡期", "かとき", "移り変わる時期"],
  ["可塑", "かそ", "形を変えられる"],
  ["含蓄", "がんちく", "深い意味"],
  ["勘案", "かんあん", "考え合わせる"],
  ["感慨", "かんがい", "しみじみした思い"],
  ["監修", "かんしゅう", "とりまとめる"],
  ["緩衝", "かんしょう", "衝撃をやわらげる"],
  ["完遂", "かんすい", "やりとげる"],
  ["寛容", "かんよう", "心が広い"],
  ["肝要", "かんよう", "大切"],
  ["管轄", "かんかつ", "受け持ち"],
  ["喚声", "かんせい", "さけび声"],
  ["規範", "きはん", "手本・決まり"],
  ["忌避", "きひ", "いやがって避ける"],
  ["欺瞞", "ぎまん", "だます"],
  ["詭弁", "きべん", "こじつけ"],
  ["脚光", "きゃっこう", "注目"],
  ["杞憂", "きゆう", "取り越し苦労"],
  ["驚愕", "きょうがく", "ひどく驚く"],
  ["享楽", "きょうらく", "楽しむ"],
  ["虚構", "きょこう", "作り事"],
  ["拠点", "きょてん", "よりどころ"],
  ["均質", "きんしつ", "むらがない"],
  ["緊迫", "きんぱく", "張りつめる"],
  ["空疎", "くうそ", "中身がない"],
  ["屈指", "くっし", "指折り"],
  ["傾倒", "けいとう", "夢中になる"],
  ["啓蒙", "けいもう", "教え導く"],
  ["怪訝", "けげん", "ふしぎそう"],
  ["懸念", "けねん", "心配"],
  ["嫌悪", "けんお", "ひどく嫌う"],
  ["喧騒", "けんそう", "さわがしい"],
  ["謙遜", "けんそん", "へりくだる"],
  ["顕在", "けんざい", "はっきり現れる"],
  ["見地", "けんち", "立場"],
  ["倹約", "けんやく", "節約"],
  ["絢爛", "けんらん", "きらびやか"],
  ["厳格", "げんかく", "きびしい"],
  ["巧妙", "こうみょう", "たくみ"],
  ["恒久", "こうきゅう", "いつまでも"],
  ["交錯", "こうさく", "入りまじる"],
  ["更迭", "こうてつ", "役目を代える"],
  ["荒廃", "こうはい", "荒れはてる"],
  ["酷似", "こくじ", "とてもよく似る"],
  ["誇示", "こじ", "見せびらかす"],
  ["固執", "こしつ|こしゅう", "こだわる"],
  ["鼓舞", "こぶ", "はげます"],
  ["混沌", "こんとん", "入りまじっている"],
  ["困憊", "こんぱい", "疲れきる"],
  ["猜疑", "さいぎ", "うたがう"],
  ["采配", "さいはい", "指図"],
  ["錯覚", "さっかく", "思いちがい"],
  ["殺伐", "さつばつ", "すさんだ"],
  ["些細", "ささい", "わずか"],
  ["暫時", "ざんじ", "しばらく"],
  ["斬新", "ざんしん", "新しい"],
  ["恣意的", "しいてき", "自分勝手な"],
  ["自縄自縛", "じじょうじばく", "自分で自分をしばる"],
  ["示威", "じい", "力を示す"],
  ["自負", "じふ", "自信"],
  ["嗜虐", "しぎゃく", "いじめを好む"],
  ["至極", "しごく", "このうえなく"],
  ["市況", "しきょう", "市場の様子"],
  ["失墜", "しっつい", "失う"],
  ["執拗", "しつよう", "しつこい"],
  ["疾駆", "しっく", "速く走る"],
  ["自明", "じめい", "明らか"],
  ["釈明", "しゃくめい", "言い訳"],
  ["惹起", "じゃっき", "引き起こす"],
  ["収斂", "しゅうれん", "まとまる"],
  ["終焉", "しゅうえん", "終わり"],
  ["羞恥", "しゅうち", "はずかしさ"],
  ["執着", "しゅうちゃく|しゅうじゃく", "こだわる"],
  ["粛清", "しゅくせい", "取りしまる"],
  ["殉職", "じゅんしょく", "仕事中に亡くなる"],
  ["冗長", "じょうちょう", "むだに長い"],
  ["譲歩", "じょうほ", "ゆずる"],
  ["抄録", "しょうろく", "抜き書き"],
  ["焦燥", "しょうそう", "いらだつ"],
  ["招聘", "しょうへい", "招く"],
  ["所作", "しょさ", "ふるまい"],
  ["叙述", "じょじゅつ", "述べる"],
  ["序列", "じょれつ", "順番"],
  ["思慮", "しりょ", "よく考える"],
  ["辛辣", "しんらつ", "手きびしい"],
  ["真髄", "しんずい", "いちばん大事なところ"],
  ["浸透", "しんとう", "しみこむ"],
  ["森羅万象", "しんらばんしょう", "あらゆるもの"],
  ["垂涎", "すいぜん", "とても欲しがる"],
  ["趨勢", "すうせい", "なりゆき"],
  ["清廉", "せいれん", "心がきれい"],
  ["脆い", "もろい", "こわれやすい"],
  ["静謐", "せいひつ", "静かで落ち着いた"],
  ["生殺与奪", "せいさつよだつ", "思いのまま"],
  ["折衷", "せっちゅう", "よいところを合わせる"],
  ["摂理", "せつり", "自然の法則"],
  ["刹那", "せつな", "ほんの一瞬"],
  ["戦慄", "せんりつ", "ふるえるほどこわい"],
  ["詮索", "せんさく", "細かく調べる"],
  ["扇動", "せんどう", "あおる"],
  ["漸進", "ぜんしん", "少しずつ進む"],
  ["喪失", "そうしつ", "失う"],
  ["荘厳", "そうごん", "重々しくおごそか"],
  ["遡及", "そきゅう", "さかのぼる"],
  ["素朴", "そぼく", "かざりけがない"],
  ["粗野", "そや", "あらっぽい"],
  ["退廃", "たいはい", "くずれる"],
  ["台頭", "たいとう", "勢いを増す"],
  ["堕落", "だらく", "身を持ちくずす"],
  ["耽溺", "たんでき", "おぼれる"],
  ["端的", "たんてき", "はっきり"],
  ["秩序", "ちつじょ", "決まった順序"],
  ["緻密", "ちみつ", "細かい"],
  ["嫡子", "ちゃくし", "あととり"],
  ["抽象", "ちゅうしょう", "共通点を取り出す"],
  ["稚拙", "ちせつ", "へた"],
  ["超越", "ちょうえつ", "こえる"],
  ["嘲笑", "ちょうしょう", "あざ笑う"],
  ["沈潜", "ちんせん", "深く考える"],
  ["陳腐", "ちんぷ", "ありふれた"],
  ["追随", "ついずい", "あとに続く"],
  ["痛快", "つうかい", "胸がすく"],
  ["通暁", "つうぎょう", "くわしく知る"],
  ["体裁", "ていさい", "見た目"],
  ["諦観", "ていかん", "あきらめて見る"],
  ["丁重", "ていちょう", "ていねい"],
  ["適宜", "てきぎ", "その場に合わせて"],
  ["転嫁", "てんか", "なすりつける"],
  ["典型", "てんけい", "代表例"],
  ["恬淡", "てんたん", "欲がない"],
  ["陶酔", "とうすい", "うっとりする"],
  ["淘汰", "とうた", "選び分ける"],
  ["洞察", "どうさつ", "見ぬく"],
  ["唐突", "とうとつ", "だしぬけ"],
  ["透徹", "とうてつ", "すみきっている"],
  ["特異", "とくい", "特別にちがう"],
  ["篤志", "とくし", "親切な心"],
  ["吐露", "とろ", "うちあける"],
  ["貪欲", "どんよく", "欲が深い"],
  ["内包", "ないほう", "中にふくむ"],
  ["難渋", "なんじゅう", "苦労する"],
  ["捏ねる", "こねる", "練る"],
  ["念頭", "ねんとう", "心の中"],
  ["把持", "はじ", "しっかり持つ"],
  ["媒介", "ばいかい", "なかだち"],
  ["背反", "はいはん", "そむく"],
  ["白眉", "はくび", "いちばんすぐれたもの"],
  ["剥奪", "はくだつ", "うばう"],
  ["派生", "はせい", "分かれて生じる"],
  ["煩悶", "はんもん", "もだえ苦しむ"],
  ["汎用", "はんよう", "いろいろに使える"],
  ["反芻", "はんすう", "くり返し考える"],
  ["卑近", "ひきん", "身近"],
  ["卑屈", "ひくつ", "いじける"],
  ["微細", "びさい", "とても細かい"],
  ["否応", "いやおう", "よしあし"],
  ["敏捷", "びんしょう", "すばやい"],
  ["風刺", "ふうし", "遠回しに批判"],
  ["俯く", "うつむく", "下を向く"],
  ["不朽", "ふきゅう", "いつまでも残る"],
  ["払底", "ふってい", "なくなる"],
  ["普請", "ふしん", "建築"],
  ["不遜", "ふそん", "えらそう"],
  ["物色", "ぶっしょく", "さがす"],
  ["不撓不屈", "ふとうふくつ", "くじけない"],
  ["扶養", "ふよう", "養う"],
  ["奮起", "ふんき", "ふるい立つ"],
  ["紛糾", "ふんきゅう", "もめる"],
  ["分別", "ふんべつ", "よしあしの判断"],
  ["閉塞", "へいそく", "とじふさがる"],
  ["辟易", "へきえき", "うんざり"],
  ["変遷", "へんせん", "移り変わり"],
  ["萌芽", "ほうが", "めばえ"],
  ["彷彿", "ほうふつ", "ありありと思い出す"],
  ["冒涜", "ぼうとく", "けがす"],
  ["奔放", "ほんぽう", "自由気まま"],
  ["翻弄", "ほんろう", "もてあそぶ"],
  ["摩擦", "まさつ", "こすれる・もめごと"],
  ["蔓延", "まんえん", "広がる"],
  ["未曾有", "みぞう", "これまでにない"],
  ["冥利", "みょうり", "ありがたさ"],
  ["無垢", "むく", "けがれがない"],
  ["矛先", "ほこさき", "攻撃の向き"],
  ["名残", "なごり", "残っている気配"],
  ["明瞭", "めいりょう", "はっきり"],
  ["網羅", "もうら", "すべて集める"],
  ["黙認", "もくにん", "見のがす"],
  ["模倣", "もほう", "まねる"],
  ["揶揄う", "からかう", "ひやかす"],
  ["悠長", "ゆうちょう", "のんびり"],
  ["融通", "ゆうずう", "やりくり"],
  ["猶予", "ゆうよ", "先にのばす"],
  ["擁護", "ようご", "守る"],
  ["要諦", "ようてい", "大切なところ"],
  ["余韻", "よいん", "あとに残る味わい"],
  ["羅列", "られつ", "並べる"],
  ["濫用", "らんよう", "むやみに使う"],
  ["履行", "りこう", "実行する"],
  ["隆盛", "りゅうせい", "さかん"],
  ["流暢", "りゅうちょう", "すらすら"],
  ["稜線", "りょうせん", "山の尾根"],
  ["吝嗇", "りんしょく", "けち"],
  ["累積", "るいせき", "つみ重なる"],
  ["励行", "れいこう", "きちんと行う"],
  ["連綿", "れんめん", "長く続く"],
  ["狼狽", "ろうばい", "うろたえる"],
  ["露呈", "ろてい", "あらわになる"],
  ["論駁", "ろんばく", "言い返す"],
  ["賄賂", "わいろ", "不正なお金"],
  ["欺く", "あざむく", "だます"],
  ["嘲る", "あざける", "ばかにする"],
  ["焦る", "あせる", "いらだつ"],
  ["誂える", "あつらえる", "注文して作らせる"],
  ["侮る", "あなどる", "見くびる"],
  ["危ぶむ", "あやぶむ", "心配する"],
  ["操る", "あやつる", "思うように動かす"],
  ["抗う", "あらがう", "さからう"],
  ["著す", "あらわす", "本を書く"],
  ["憐れむ", "あわれむ", "かわいそうに思う"],
  ["営む", "いとなむ", "行う"],
  ["挑む", "いどむ", "立ち向かう"],
  ["戒める", "いましめる", "注意する"],
  ["忌む", "いむ", "きらって避ける"],
  ["癒す", "いやす", "治す"],
  ["訝る", "いぶかる", "あやしむ"],
  ["伺う", "うかがう", "聞く・訪ねる"],
  ["承る", "うけたまわる", "つつしんで聞く"],
  ["疎い", "うとい", "よく知らない"],
  ["潤う", "うるおう", "豊かになる"],
  ["憂える", "うれえる", "心配する"],
  ["拝む", "おがむ", "手を合わせる"],
  ["臆する", "おくする", "おじける"],
  ["陥る", "おちいる", "落ちこむ"],
  ["衰える", "おとろえる", "弱る"],
  ["脅かす", "おびやかす", "おどす"],
  ["赴く", "おもむく", "向かう"],
  ["及ぼす", "およぼす", "影響を与える"],
  ["省みる", "かえりみる", "反省する"],
  ["掲げる", "かかげる", "高くあげる"],
  ["拘わる", "かかわる", "関係する"],
  ["翳す", "かざす", "上にあげる"],
  ["庇う", "かばう", "守る"],
  ["絡む", "からむ", "まとわりつく"],
  ["究める", "きわめる", "深く研究する"],
  ["悔やむ", "くやむ", "残念に思う"],
  ["企む", "たくらむ", "悪いことを計画する"],
  ["汲む", "くむ", "すくい取る"],
  ["蔑ろ", "ないがしろ", "軽く見る"],
  ["凝らす", "こらす", "集中させる"],
  ["遡る", "さかのぼる", "もとへ戻る"],
  ["諭す", "さとす", "言い聞かせる"],
  ["慕う", "したう", "恋しく思う"],
  ["虐げる", "しいたげる", "いじめる"],
  ["凌ぐ", "しのぐ", "たえる・上回る"],
  ["渋る", "しぶる", "ためらう"],
  ["退く", "しりぞく", "後ろへ下がる"],
  ["据える", "すえる", "置く"],
  ["廃れる", "すたれる", "はやらなくなる"],
  ["澄ます", "すます", "すきとおらせる"],
  ["背く", "そむく", "さからう"],
  ["蓄える", "たくわえる", "ためる"],
  ["携える", "たずさえる", "持つ"],
  ["奉る", "たてまつる", "差し上げる"],
  ["賜る", "たまわる", "いただく"],
  ["費やす", "ついやす", "使う"],
  ["償う", "つぐなう", "うめあわせる"],
  ["慎む", "つつしむ", "ひかえめにする"],
  ["募る", "つのる", "集める・ひどくなる"],
  ["貫く", "つらぬく", "やり通す"],
  ["滞る", "とどこおる", "はかどらない"],
  ["弔う", "とむらう", "死者をいたむ"],
  ["和む", "なごむ", "やわらぐ"],
  ["倣う", "ならう", "まねる"],
  ["賑わう", "にぎわう", "人が多い"],
  ["担う", "になう", "引き受ける"],
  ["鈍る", "にぶる", "にぶくなる"],
  ["労う", "ねぎらう", "感謝していたわる"],
  ["妬む", "ねたむ", "うらやむ"],
  ["臨む", "のぞむ", "向かい合う"],
  ["罵る", "ののしる", "悪口を言う"],
  ["育む", "はぐくむ", "育てる"],
  ["憚る", "はばかる", "遠慮する"],
  ["翻る", "ひるがえる", "裏返る"],
  ["耽る", "ふける", "夢中になる"],
  ["隔てる", "へだてる", "間に置く"],
  ["綻びる", "ほころびる", "ほどける・笑顔になる"],
  ["施す", "ほどこす", "与える"],
  ["紛れる", "まぎれる", "入りまじる"],
  ["勝る", "まさる", "すぐれる"],
  ["惑う", "まどう", "迷う"],
  ["見繕う", "みつくろう", "適当に選ぶ"],
  ["報いる", "むくいる", "お返しする"],
  ["蝕む", "むしばむ", "少しずつ悪くする"],
  ["催す", "もよおす", "行う"],
  ["和らぐ", "やわらぐ", "おだやかになる"],
  ["緩む", "ゆるむ", "ゆるくなる"],
  ["装う", "よそおう", "身なりを整える・ふりをする"],
  ["甦る", "よみがえる", "生き返る"],
  ["煩わしい", "わずらわしい", "面倒"],
  ["慌ただしい", "あわただしい", "いそがしい"],
  ["卑しい", "いやしい", "品がない"],
  ["恭しい", "うやうやしい", "ていねい"],
  ["麗しい", "うるわしい", "美しい"],
  ["羨ましい", "うらやましい", "ねたましい"],
  ["疎ましい", "うとましい", "いやだ"],
  ["芳しい", "かんばしい", "においがよい"],
  ["清々しい", "すがすがしい", "さわやか"],
  ["拙い", "つたない", "へた"],
  ["乏しい", "とぼしい", "少ない"],
  ["儚い", "はかない", "もろい"],
  ["甚だしい", "はなはだしい", "程度がひどい"],
  ["紛らわしい", "まぎらわしい", "まちがえやすい"],
  ["空しい", "むなしい", "中身がない"],
  ["忙しない", "せわしない", "落ち着かない"],
  ["瑞々しい", "みずみずしい", "新鮮"],
  ["頗る", "すこぶる", "とても"],
  ["殊に", "ことに", "とりわけ"],
  ["凡そ", "およそ", "だいたい"],
  ["概ね", "おおむね", "だいたい"],
  ["甚だ", "はなはだ", "とても"],
  ["努々", "ゆめゆめ", "決して"],
  ["偶々", "たまたま", "偶然"],
  ["予て", "かねて", "前から"],
  ["漸く", "ようやく", "やっと"],
  ["却って", "かえって", "逆に"],
  ["寧ろ", "むしろ", "どちらかと言えば"],
  ["自ずから", "おのずから", "自然に"],
  ["須く", "すべからく", "当然"],
  ["態々", "わざわざ", "特別に"],
  ["流石", "さすが", "やはり"],
  ["生憎", "あいにく", "都合が悪く"],
  ["所以", "ゆえん", "わけ"],
  ["蓋し", "けだし", "思うに"],
  ["縦令", "たとい", "もし"],
  ["宛ら", "さながら", "まるで"],
  ["徒に", "いたずらに", "むだに"],
  ["夙に", "つとに", "早くから"],
  ["忽ち", "たちまち", "すぐに"],
  ["頻りに", "しきりに", "何度も"],
  ["咄嗟", "とっさ", "とっさに"],
  ["山車", "だし", "祭りの車"],
  ["為替", "かわせ", "お金の交換"],
  ["田舎", "いなか", "地方"],
  ["時雨", "しぐれ", "秋冬のにわか雨"],
  ["五月雨", "さみだれ", "梅雨の雨"],
  ["竹刀", "しない", "剣道の刀"],
  ["足袋", "たび", "和服用の靴下"],
  ["雪崩", "なだれ", "雪がくずれる"],
  ["吹雪", "ふぶき", "強い雪"],
  ["息吹", "いぶき", "いきおい"],
  ["乳母", "うば", "母代わり"],
  ["海原", "うなばら", "広い海"],
  ["神楽", "かぐら", "神に奉る舞"],
  ["河岸", "かし|かわぎし", "川岸の市場"],
  ["玄人", "くろうと", "専門家"],
  ["素人", "しろうと", "専門家でない人"],
  ["心地", "ここち", "気持ち"],
  ["早乙女", "さおとめ", "田植えの娘"],
  ["桟敷", "さじき", "見物席"],
  ["数寄屋", "すきや", "茶室"],
  ["草履", "ぞうり", "はきもの"],
  ["太刀", "たち", "大きな刀"],
  ["読経", "どきょう", "お経を読む"],
  ["仲人", "なこうど", "結婚の世話人"],
  ["波止場", "はとば", "港"],
  ["日和", "ひより", "天気"],
  ["紅葉", "もみじ|こうよう", "色づいた葉"]
);

/* ===== お化け：図鑑・ガチャ・着せ替え・券 ===== */
const GACHA_COST = 60, DUP_BACK = 20;
/** ガチャに出るのは進化前の子だけ。確率（%）：梅60・竹32・松8 */
const GACHA_BASE_ODDS = [[3, 8], [2, 32], [1, 60]];
const TICKETS = [
  { kind: "game", min: 30, name: "ゲーム30分券" }, { kind: "game", min: 60, name: "ゲーム1時間券" },
  { kind: "video", min: 30, name: "動画30分券" }, { kind: "video", min: 60, name: "動画1時間券" }
];
const REFRESH_FREE = 120;
let yokaiTab = "pass";
/** キャラの絵。まだ絵がない子は「？」の札 */
const NO_ART = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text x="50" y="66" font-size="54" text-anchor="middle" fill="#9a9db5">？</text></svg>');
const thumb = id => (YK[id] && YK[id].img) || NO_ART;
const owned = id => !!(S.game.owned || {})[id];
/** イラストのお化けには、着けている小物を小さな札で添える */
const gearIcons = new Map();
function gearIcon(oid) {
  if (!gearIcons.has(oid)) { const t = new Vox(); try { OK[oid].draw(t, [0, 0, 0]); } catch (e) {} gearIcons.set(oid, t.v.size ? Stage.snapshot(t, 96, 96, { zoom: 3 }) : ""); }
  return gearIcons.get(oid);
}
function gearHtml(eq) { return Object.values(eq || {}).filter(o => OK[o]).map(o => `<span class="gear"><img alt="" src="${gearIcon(o)}"><small>${esc(OK[o].name)}</small></span>`).join(""); }

/* ---- 図鑑 ---- */
let thumbQ = [], thumbT = 0;
function renderDex() {
  if (!YOKAI.length) { $("dexCount").textContent = "準備中"; $("dexBar").style.width = "0%"; $("dexGrid").innerHTML = '<p class="note" style="grid-column:1/-1">新しいキャラは準備中</p>'; $("dexGrid").dataset.v = ""; return; }
  const own = S.game.owned || {}, n = YOKAI.filter(y => own[y.id]).length;
  $("dexCount").textContent = n + " / " + YOKAI.length + " 体";
  $("dexBar").style.width = (100 * n / YOKAI.length) + "%";
  const html = YOKAI.map(y => {
    const has = !!own[y.id];
    return `<button type="button" data-y="${y.id}" data-r="${y.rarity}" class="${has ? "" : "lock"}">${y.id === S.game.partner ? '<span class="cur">相棒</span>' : ""}<img alt="" loading="lazy" src="${thumb(y.id)}"><span>${has ? esc(y.name) : "？？？"}</span></button>`;
  }).join("");
  const g = $("dexGrid"); if (g.dataset.v !== html) { g.innerHTML = html; g.dataset.v = html; }
}
function openYokai(id) {
  const y = YK[id], has = owned(id), line = YOKAI.filter(z => z.line === y.line).sort((a, b) => a.stage - b.stage);
  const evo = line.length > 1 ? `<div class="evo">${line.map((z, i) => (i ? '<span class="arrow">→</span>' : "") + `<img alt="${owned(z.id) ? esc(z.name) : "？？？"}" src="${thumb(z.id)}" style="${owned(z.id) ? "" : "filter:brightness(0) opacity(.2)"}">`).join("")}</div>` : "";
  const o = (S.game.owned || {})[id] || {};
  const voiceName = { kid: "元気な子ども", elder: "古風な長老", samurai: "侍ことば", cool: "クール", lady: "お嬢さま", yankee: "ヤンキー" }[y.voice] || y.voice;
  let h = `<div class="head"><div><div class="eyebrow">${esc(y.kana)}</div><h2>${has ? esc(y.name) : "？？？"}</h2></div><span class="rar ${RARITY[y.rarity].cls}">${RARITY[y.rarity].name}</span></div>
    <div class="aura ${has ? RARITY[y.rarity].cls : ""}"><img class="big" alt="" src="${thumb(id)}" style="${has ? "" : "filter:brightness(0) opacity(.2)"}"></div>
    <p style="margin:0">${has ? esc(y.desc) : y.stage > 0 ? "進化前の「" + esc((YOKAI.find(z => z.line === y.line && z.stage === y.stage - 1) || {}).name || "") + "」を相棒にして、ポモドーロでLv." + EVOLVE_LV[y.rarity] + "まで育てると進化する。ガチャには出ない。" : "未発見"}</p>
    ${has ? `<div class="lvrow"><b class="dot">Lv.${lvOf(expOf(id))}</b>${nextForm(id) ? `<div class="bar-p"><i style="width:${clamp(100 * expOf(id) / ((evolveLv(id) - 1) * LV_MIN), 0, 100)}%"></i></div><small>進化 Lv.${evolveLv(id)}</small>` : `<small>最終形態</small>`}</div>` : ""}
    ${has ? `<div class="note">しゃべり方：${voiceName}${line.length > 1 ? "　・" + (y.stage + 1) + "段階目 / " + line.length : "　・進化しない"}${o.at ? "　・" + labelDay(dayKey(o.at)) + "に仲間入り" : ""}</div>` : ""}${evo}`;
  if (has && canEvolve(id)) h += `<button class="big-btn evolve-btn" type="button" data-evolve="${id}">進化させる！</button>`;
  if (has && id !== S.game.partner) h += `<button class="big-btn${canEvolve(id) ? " ink" : ""}" type="button" data-partner="${id}">相棒にする</button>`;
  else if (id === S.game.partner) h += `<div class="note" style="text-align:center">相棒。ポモドーロ1セットでLv.1アップ</div>`;
  h += `<button class="btn ghost" type="button" data-close="1">閉じる</button>`;
  openSheet(h);
}
function openSheet(html) { const s = $("sheet"); $("sheetIn").innerHTML = html; s.hidden = false; }
function closeSheet() { $("sheet").hidden = true; $("sheetIn").innerHTML = ""; }
function setPartner(id) {
  if (!ready() || !owned(id)) return;
  patchDoc("game", g => { g.partner = id; });
  buddyKey = ""; $("bubble").textContent = ""; sfx("ok"); toast(YK[id].name + "が相棒になった。"); closeSheet();
}

/* ---- 文法の単元合格ごとに、ガチャ無料券1枚 ---- */
let unlocking = false;
function checkUnlocks() {
  if (unlocking || !backend || !allLoaded() || !YOKAI.length || S.game.roster !== ROSTER_VER) return;
  const claims = new Set(S.game.claims || []), want = Object.entries(S.grammar.units || {}).filter(([id, u]) => u.passed && !claims.has("g:" + id)).map(([id]) => "g:" + id);
  if (!want.length) return;
  unlocking = true;
  patchDoc("game", v => { v.claims = [...(v.claims || []), ...want]; v.freeRolls = (v.freeRolls || 0) + want.length; }).finally(() => { unlocking = false; });
  toast("文法合格のごほうび：ガチャ無料券 ×" + want.length);
}
function reveal(list) {
  sfx("gacha"); confetti();
  const h = `<div class="gacha"><div class="eyebrow">${list.length > 1 ? list.length + "体が仲間になった" : list[0].evo ? "進化" : "新しい仲間"}</div>
    ${list.map(x => `<div class="box ${RARITY[x.y.rarity].cls}"><img alt="" src="${thumb(x.y.id)}"></div><h2>${esc(x.y.name)}</h2><div class="note">${esc(x.why)}　<span class="rar ${RARITY[x.y.rarity].cls}">${RARITY[x.y.rarity].name}</span></div>`).join("")}
    <button class="big-btn" type="button" data-close="1">やったね</button></div>`;
  openSheet(h);
  buddyKey = "";
}

/* ---- ガチャ ---- */
let rolling = false;
function rollGacha() {
  if (!ready() || rolling) return;
  if (!YOKAI.length) { toast("準備中"); return; }
  const free = (S.game.freeRolls || 0) > 0;
  if (!free && econ().koban < GACHA_COST) { toast("小判が足りない。あと" + (GACHA_COST - econ().koban) + "枚。"); sfx("ng"); return; }
  const base = YOKAI.filter(y => y.stage === 0);
  let r = Math.random() * 100, rar = 1; for (const [t, p] of GACHA_BASE_ODDS) { if (r < p) { rar = t; break; } r -= p; }
  let pool = base.filter(y => y.rarity === rar);
  while (!pool.length && rar > 1) { rar--; pool = base.filter(y => y.rarity === rar); }
  if (!pool.length) pool = base;
  const y = pool[Math.floor(Math.random() * pool.length)]; rar = y.rarity;
  const dup = owned(y.id);
  rolling = true;
  patchDoc("game", v => {
    if (free) { v.freeRolls = Math.max(0, (v.freeRolls || 0) - 1); if (dup) v.spend = [...(v.spend || []), { kind: "gacha", id: y.id, cost: -DUP_BACK, at: Date.now() }]; }
    else v.spend = [...(v.spend || []), { kind: "gacha", id: y.id, cost: dup ? GACHA_COST - DUP_BACK : GACHA_COST, at: Date.now() }];
    v.gacha = (v.gacha || 0) + 1;
    if (!dup) { v.owned = v.owned || {}; v.owned[y.id] = { at: Date.now(), exp: 0, from: "gacha" }; }
  });
  const box = $("gachaBox"); box.innerHTML = '<span class="lan">？</span>'; box.classList.remove("shake"); void box.offsetWidth; box.classList.add("shake"); sfx("tap");
  setTimeout(() => {
    rolling = false; box.classList.remove("shake"); box.classList.remove("r2", "r3", "r4", "r5"); if (rar > 1) box.classList.add("r" + rar); box.innerHTML = `<img alt="${esc(y.name)}" src="${thumb(y.id)}">`;
    sfx(rar >= 4 ? "done" : "gacha"); if (rar >= 3) confetti();
    $("gachaRes").innerHTML = `<b style="font-family:var(--display);font-weight:400;font-size:20px">${esc(y.name)}</b> <span class="rar ${RARITY[rar].cls}">${RARITY[rar].name}</span><div class="note">${dup ? "もう持っていた。小判" + DUP_BACK + "枚もどってきた。" : esc(y.desc)}</div>`;
    renderYokai();
  }, 1300);
}

/* ---- 着せ替え ---- */
function renderOutfits() {
  const own = new Set((S.game.outfits || {}).owned || []), eq = (S.game.outfits || {}).equipped || {}, k = econ().koban;
  $("outfitPrev").src = thumb(S.game.partner);
  $("outfitGear").innerHTML = gearHtml(eq);
  $("outfitName").textContent = YK[S.game.partner] ? YK[S.game.partner].name + "の着せ替え" : "着せ替え";
  const html = OUTFITS.map(o => {
    const has = own.has(o.id), on = eq[o.slot] === o.id;
    return `<div class="outfit"><b>${esc(o.name)}</b><span class="note">${o.slot === "head" ? "頭" : "手"}${has ? "・持っている" : "・小判 " + o.price}</span>
      ${has ? `<button class="btn ${on ? "ink" : ""} sm" type="button" data-wear="${o.id}">${on ? "外す" : "着ける"}</button>` : `<button class="btn pri sm" type="button" data-buy="${o.id}" ${k < o.price ? "disabled" : ""}>買う</button>`}</div>`;
  }).join("");
  const g = $("outfitGrid"); if (g.dataset.v !== html) { g.innerHTML = html; g.dataset.v = html; }
}
function buyOutfit(id) {
  const o = OK[id]; if (!ready() || !o) return;
  if (econ().koban < o.price) { toast("小判が足りない。"); return; }
  patchDoc("game", v => { v.outfits = v.outfits || { owned: [], equipped: {} }; v.outfits.owned = [...new Set([...(v.outfits.owned || []), id])]; v.outfits.equipped = { ...(v.outfits.equipped || {}), [o.slot]: id }; v.spend = [...(v.spend || []), { kind: "outfit", id, cost: o.price, at: Date.now() }]; });
  buddyKey = ""; sfx("coin"); toast(o.name + "を買った。");
}
function wearOutfit(id) {
  const o = OK[id]; if (!ready() || !o) return;
  patchDoc("game", v => { v.outfits = v.outfits || { owned: [], equipped: {} }; const e = { ...(v.outfits.equipped || {}) }; if (e[o.slot] === id) delete e[o.slot]; else e[o.slot] = id; v.outfits.equipped = e; });
  buddyKey = ""; sfx("tap");
}

/* ---- 券 ---- */
/** リフレッシュの無料枠：休みの曜日の前日19時から、その日の終わりまで */
function refreshWindow() {
  const k = dayKey(), rd = Number(S.settings.refreshDow ?? 0), h = new Date().getHours();
  if (modeOf(k) === "refresh") return k;
  if (dow(k) === (rd + 6) % 7 && h >= 19) return addDays(k, 1);
  return null;
}
function freeLeft(wk) { return REFRESH_FREE - (S.tickets.history || []).filter(x => x.free && x.wk === wk).reduce((a, x) => a + x.min, 0); }
function useTicket(kind, min, free) {
  if (!ready()) return;
  const wk = refreshWindow();
  if (free) { if (!wk) return; min = Math.min(min, freeLeft(wk)); if (min <= 0) { toast("今週の無料枠はもう使い切った。"); return; } }
  else if (econ().ticket < min) { toast("券ポイントが足りない。あと" + (min - econ().ticket) + "。1時間勉強で10ポイント。"); sfx("ng"); return; }
  const now = Date.now(), a = S.tickets.active;
  patchDoc("tickets", v => {
    v.history = [...(v.history || []), { kind, min, cost: free ? 0 : min, free: !!free, wk: free ? wk : null, at: now }];
    v.active = a && a.endsAt > now && a.kind === kind ? { ...a, endsAt: a.endsAt + min * 60000, min: a.min + min } : { kind, min, startedAt: now, endsAt: now + min * 60000 };
  });
  sfx("coin"); toast((kind === "game" ? "ゲーム" : "動画") + min + "分、スタート。時間が来たら鳴らす。");
}
function renderActiveTicket(id) {
  const el = $(id); if (!el) return;
  const a = S.tickets.active;
  if (!a || !a.endsAt) { el.hidden = true; return; }
  const left = a.endsAt - Date.now();
  el.hidden = false;
  if (left <= 0) { el.innerHTML = `<div class="eyebrow" style="color:#c9c7f0">${a.kind === "game" ? "ゲーム" : "動画"}券</div><div class="clock">時間切れ</div><div class="row"><span>終わりの時間。勉強に戻ろう。</span><button class="btn pri sm" type="button" data-endtix="1">戻る</button></div>`; return; }
  const s = Math.ceil(left / 1000);
  el.innerHTML = `<div class="eyebrow" style="color:#c9c7f0">${a.kind === "game" ? "ゲーム" : "動画"}券 使用中</div><div class="clock">${Math.floor(s / 3600) ? Math.floor(s / 3600) + ":" : ""}${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}</div><div class="row"><span class="note" style="color:#c9c7f0">${new Date(a.endsAt).getHours()}:${pad(new Date(a.endsAt).getMinutes())} まで</span><button class="btn pri sm" type="button" data-endtix="1" style="margin-left:auto">早めに終わる</button></div>`;
}
let tixRang = 0;
function ticketTick() {
  const a = S.tickets.active; if (!a || !a.endsAt) return;
  if (Date.now() >= a.endsAt && tixRang !== a.endsAt) { tixRang = a.endsAt; sfx("bell"); toast("時間終了。勉強に戻ろう"); }
}
function endTicket() { if (ready()) patchDoc("tickets", v => { v.active = null; }); }
function renderTix() {
  const e = econ(), wk = refreshWindow();
  $("tixPts").textContent = e.ticket;
  $("tixGrid").innerHTML = TICKETS.map(t => `<button type="button" data-tk="${t.kind}" data-min="${t.min}" ${e.ticket < t.min ? "disabled style='opacity:.5'" : ""}><b>${t.name}</b><span>${t.min} ポイント</span></button>`).join("");
  const fl = wk ? freeLeft(wk) : 0;
  $("tixFree").hidden = !wk;
  if (wk) $("tixFreeTxt").textContent = "リフレッシュの無料枠 残り " + fl + "分（土曜19時〜日曜）";
  $("tixFreeBtns").innerHTML = wk && fl > 0 ? `<button class="btn pri" type="button" data-free="game">ゲームに使う</button><button class="btn" type="button" data-free="video">動画に使う</button>` : "";
  renderActiveTicket("tixActive");
  const hist = [...(S.tickets.history || [])].reverse().slice(0, 12);
  $("tixHist").innerHTML = hist.length ? hist.map(x => `<li><span>${labelDay(dayKey(x.at))} ${new Date(x.at).getHours()}:${pad(new Date(x.at).getMinutes())}　${x.kind === "bonus" ? "百鬼の道の報酬" : (x.kind === "game" ? "ゲーム" : "動画") + " " + x.min + "分"}</span><span class="num dot">${x.free ? "無料枠" : x.cost < 0 ? "＋" + -x.cost : "−" + x.cost}</span></li>`).join("") : '<li><span class="note">まだ使っていない</span></li>';
}

function renderYokai() {
  document.querySelectorAll("#yokaiSeg button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.t === yokaiTab)));
  for (const t of ["pass", "dex", "gacha", "outfit", "tix"]) $("yt-" + t).hidden = t !== yokaiTab;
  if (yokaiTab === "pass") renderPass();
  $("yKoban").textContent = econ().koban;
  const fr = S.game.freeRolls || 0;
  $("gachaBtn").disabled = !YOKAI.length || (!fr && econ().koban < GACHA_COST) || rolling;
  $("gachaBtn").innerHTML = fr ? "無料券で回す（のこり " + fr + "枚）" : "小判 " + GACHA_COST + " 枚で回す";
  if (!YOKAI.length) $("gachaRes").innerHTML = '<div class="note">準備中</div>';
  if (yokaiTab === "dex") renderDex();
  if (yokaiTab === "outfit") renderOutfits();
  if (yokaiTab === "tix") renderTix();
}
function bindYokai() {
  $("yokaiSeg").onclick = e => { const b = e.target.closest("button"); if (!b) return; yokaiTab = b.dataset.t; renderYokai(); if (yokaiTab === "pass") scrollPassToNow(); };
  bindPass();
  $("dexGrid").onclick = e => { const b = e.target.closest("button[data-y]"); if (b) openYokai(b.dataset.y); };
  $("sheet").onclick = e => {
    if (e.target === $("sheet") || e.target.closest("[data-close]")) return closeSheet();
    const ev = e.target.closest("[data-evolve]"); if (ev) return evolve(ev.dataset.evolve);
    const b = e.target.closest("[data-partner]"); if (b) setPartner(b.dataset.partner);
  };
  $("gachaBtn").onclick = rollGacha;
  $("outfitGrid").onclick = e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.buy) buyOutfit(b.dataset.buy); else if (b.dataset.wear) wearOutfit(b.dataset.wear); };
  $("tixGrid").onclick = e => { const b = e.target.closest("button[data-tk]"); if (b) useTicket(b.dataset.tk, Number(b.dataset.min), false); };
  $("tixFreeBtns").onclick = e => { const b = e.target.closest("button[data-free]"); if (b) useTicket(b.dataset.free, REFRESH_FREE, true); };
  document.addEventListener("click", e => { if (e.target.closest("[data-endtix]")) endTicket(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("sheet").hidden) closeSheet(); });
}

/* ===== 百鬼の道（勉強時間で進むバトルパス）と、ポモドーロでの育成・進化 ===== */
const LV_MIN = 25;                        // ポモドーロ1セット（25分）でレベル1つ
const EVOLVE_LV = { 3: 8, 4: 12, 5: 16 }; // 進化後の珍しさごとの必要レベル（松・伝説・幻）
const PASS_STEP = 10;                     // 10時間ごとに1段
const lvOf = exp => Math.min(99, Math.floor((exp || 0) / LV_MIN) + 1);
const expOf = id => (((S.game.owned || {})[id] || {}).exp || 0);
const evolveLv = id => { const nf = nextForm(id); return nf ? EVOLVE_LV[nf.rarity] || 10 : null; };
const canEvolve = id => { const nf = nextForm(id); return !!nf && !owned(nf.id) && lvOf(expOf(id)) >= evolveLv(id); };

/** 報酬の並び。yokai は進化前の子だけ（進化形は育てないと手に入らない） */
const PASS = [
  { k: "koban", n: 100 }, { k: "ticket", n: 30 }, { k: "yokai", id: "kogitsune" }, { k: "koban", n: 100 }, { k: "roll", n: 1 },
  { k: "koban", n: 150 }, { k: "ticket", n: 60 }, { k: "yokai", id: "mizuchi" }, { k: "koban", n: 100 }, { k: "roll", n: 2 },
  { k: "koban", n: 200 }, { k: "ticket", n: 60 }, { k: "yokai", id: "tabineko" }, { k: "koban", n: 100 }, { k: "roll", n: 1 },
  { k: "koban", n: 250 }, { k: "ticket", n: 90 }, { k: "yokai", id: "kooni" }, { k: "koban", n: 100 }, { k: "roll", n: 2 },
  { k: "koban", n: 300 }, { k: "ticket", n: 90 }, { k: "koban", n: 100 }, { k: "yokai", id: "karasu" }, { k: "roll", n: 2 },
  { k: "koban", n: 400 }, { k: "ticket", n: 120 }, { k: "koban", n: 100 }, { k: "roll", n: 3 }, { k: "yokai", id: "gasha" }
];
/** 30段のあとは、20時間ごとに小判300 */
const tierHours = t => t <= PASS.length ? t * PASS_STEP : PASS.length * PASS_STEP + (t - PASS.length) * 20;
const rewardOf = t => t <= PASS.length ? PASS[t - 1] : { k: "koban", n: 300 };
function passTier() { const h = econ().totalMin / 60; let t = 0; while (h >= tierHours(t + 1) && t < 999) t++; return t; }
const claimedTier = t => (S.game.claims || []).includes("bp:" + t);
function unclaimed() { const out = []; for (let t = 1; t <= passTier(); t++) if (!claimedTier(t)) out.push(t); return out; }

function rewardLabel(r) {
  if (r.k === "koban") return "小判 " + r.n + "枚";
  if (r.k === "ticket") return "券ポイント " + r.n;
  if (r.k === "roll") return "ガチャ無料券 ×" + r.n;
  if (r.k === "outfit") return (OK[r.id] || {}).name || "小物";
  if (r.k === "yokai") return (YK[r.id] || {}).name || "仲間";
  return "";
}
function rewardIcon(r, big) {
  const cls = "ricon" + (big ? " big" : "");
  if (r.k === "koban") return `<span class="${cls} koban-i"><i></i></span>`;
  if (r.k === "ticket") return `<span class="${cls} ticket-i"><i></i></span>`;
  if (r.k === "roll") return `<span class="${cls} roll-i"><i></i></span>`;
  if (r.k === "outfit") return `<span class="${cls} outfit-i"><img alt="" src="${gearIcon(r.id)}"></span>`;
  if (r.k === "yokai") { const y = YK[r.id]; return `<span class="${cls} yokai-i ${y ? RARITY[y.rarity].cls : ""}"><img alt="" src="${thumb(r.id)}"></span>`; }
  return "";
}

/** 受け取る（まとめて） */
let claiming = false;
function claimTiers(list) {
  if (!ready() || claiming || !list.length) return;
  claiming = true;
  const now = Date.now(), got = [];
  let tix = 0;
  patchDoc("game", v => {
    v.claims = v.claims || []; v.owned = v.owned || {}; v.spend = v.spend || []; v.outfits = v.outfits || { owned: [], equipped: {} };
    for (const t of list) {
      if (v.claims.includes("bp:" + t)) continue;
      let r = rewardOf(t);
      if (r.k === "yokai" && v.owned[r.id]) r = { k: "koban", n: 200, was: r.id }; // もう持っていたら小判に
      if (r.k === "outfit" && (v.outfits.owned || []).includes(r.id)) r = { k: "koban", n: 100 };
      if (r.k === "koban") v.spend.push({ kind: "pass", tier: t, cost: -r.n, at: now });
      if (r.k === "ticket") tix += r.n;
      if (r.k === "roll") v.freeRolls = (v.freeRolls || 0) + r.n;
      if (r.k === "outfit") v.outfits.owned = [...new Set([...(v.outfits.owned || []), r.id])];
      if (r.k === "yokai") v.owned[r.id] = { at: now, exp: 0, from: "pass" };
      v.claims.push("bp:" + t); got.push({ t, r });
    }
  }).then(() => tix ? patchDoc("tickets", v => { v.history = [...(v.history || []), { kind: "bonus", min: 0, cost: -tix, at: now }]; }) : null)
    .finally(() => { claiming = false; });
  if (!got.length) return;
  sfx(got.some(g => g.r.k === "yokai") ? "gacha" : "coin"); confetti();
  const main = got.find(g => g.r.k === "yokai");
  openSheet(`<div class="gacha"><div class="eyebrow">百鬼の道　${got.length}段ぶんの報酬</div>
    ${main ? `<div class="box ${RARITY[YK[main.r.id].rarity].cls}"><img alt="" src="${thumb(main.r.id)}"></div><h2>${esc(YK[main.r.id].name)}が仲間になった</h2>` : ""}
    <div class="rgot">${got.map(g => `<div>${rewardIcon(g.r)}<span><small>${g.t}段</small>${esc(rewardLabel(g.r))}${g.r.was ? "（持っていたので）" : ""}</span></div>`).join("")}</div>
    <button class="big-btn" type="button" data-close="1">受け取った</button></div>`);
}

/** 進化：相棒が必要レベルに届いたら、ボタンで進化させる */
function evolve(id) {
  if (!ready() || !canEvolve(id)) return;
  const y = YK[id], nf = nextForm(id), now = Date.now();
  patchDoc("game", v => { v.owned = v.owned || {}; v.owned[nf.id] = { at: now, exp: 0, from: "evolve" }; v.partner = nf.id; });
  sfx("done"); confetti(); setTimeout(confetti, 600);
  openSheet(`<div class="gacha evolve"><div class="eyebrow">進化</div>
    <div class="evo-anim"><img class="from" alt="" src="${thumb(id)}"><img class="to" alt="" src="${thumb(nf.id)}"></div>
    <h2>${esc(y.name)} は ${esc(nf.name)} に進化した！</h2><div class="note"><span class="rar ${RARITY[nf.rarity].cls}">${RARITY[nf.rarity].name}</span>　${esc(nf.desc)}</div>
    <button class="big-btn" type="button" data-close="1">よし</button></div>`);
  buddyKey = "";
}

/* ---- 画面 ---- */
let passAll = false;
function renderPass() {
  const t = passTier(), h = econ().totalMin / 60, nextH = tierHours(t + 1), prevH = tierHours(t), un = unclaimed();
  $("passTier").textContent = t;
  $("passNext").textContent = "次の段まで " + Math.max(0, nextH - h).toFixed(1) + "時間（累計 " + h.toFixed(1) + "h）";
  $("passBar").style.width = clamp(100 * (h - prevH) / (nextH - prevH), 0, 100) + "%";
  $("passClaimAll").hidden = !un.length; $("passClaimAll").textContent = "まとめて受け取る（" + un.length + "）";
  const last = Math.max(PASS.length, t + 3), firstUn = un.length ? Math.min(...un) : t + 1;
  const from = 1, to = last;
  let html = "";
  for (let i = from; i <= to; i++) {
    const r = rewardOf(i), reached = i <= t, got = claimedTier(i), cur = i === t + 1;
    const st = got ? "got" : reached ? "ready" : cur ? "next" : "lock";
    html += `<li class="tier ${st}${r.k === "yokai" ? " big" : ""}" data-tier="${i}">
      <span class="node">${got ? "✓" : i}</span>
      <div class="rcard">${rewardIcon(r, r.k === "yokai")}<div><small>${tierHours(i)}時間${cur ? '<em class="here-b">いまここ</em>' : ""}</small><b>${esc(rewardLabel(r))}</b>${cur ? `<div class="bar-p"><i style="width:${clamp(100 * (h - prevH) / (nextH - prevH), 0, 100)}%"></i></div>` : ""}</div>
      ${st === "ready" ? `<button class="btn pri sm" type="button" data-claim="${i}">受け取る</button>` : st === "got" ? `<span class="note">受取済</span>` : ""}</div></li>`;
  }
  const el = $("passTrack"); if (el.dataset.v !== html) { el.innerHTML = html; el.dataset.v = html; }
  // 道の灯り：いまの段まで光らせる
  requestAnimationFrame(() => { const at = el.querySelector(".here") || el.querySelector(".tier.got:last-of-type"); el.style.setProperty("--lit", (at ? at.offsetTop + 12 : 0) + "px"); });
}
function scrollPassToNow() { const el = document.querySelector("#passTrack .here") || document.querySelector("#passTrack .ready"); if (el) el.scrollIntoView({ block: "center" }); }
/** ホームの小さな道しるべ */
function renderPassMini() {
  const t = passTier(), h = econ().totalMin / 60, nextH = tierHours(t + 1), prevH = tierHours(t), un = unclaimed().length, r = rewardOf(t + 1);
  $("pmTier").textContent = t;
  $("pmNext").innerHTML = `${rewardIcon(r)}<span><small>次の報酬　あと${Math.max(0, nextH - h).toFixed(1)}h</small><b>${esc(rewardLabel(r))}</b></span>`;
  $("pmBar").style.width = clamp(100 * (h - prevH) / (nextH - prevH), 0, 100) + "%";
  $("pmClaim").hidden = !un; $("pmClaim").textContent = "受け取れる報酬 " + un;
}
function bindPass() {
  $("passTrack").addEventListener("click", e => { if (e.target.closest("[data-passall]")) { passAll = !passAll; return renderPass(); } const b = e.target.closest("[data-claim]"); if (b) claimTiers([Number(b.dataset.claim)]); });
  $("passClaimAll").onclick = () => claimTiers(unclaimed());
  $("pmClaim").onclick = () => { yokaiTab = "pass"; go("yokai"); setTimeout(scrollPassToNow, 50); };
  $("passMini").addEventListener("click", e => { if (!e.target.closest("#pmClaim")) { yokaiTab = "pass"; go("yokai"); setTimeout(scrollPassToNow, 50); } });
}

/* ===== 記録：数字・グラフ・成績・気分・バッジ・設定 ===== */
let selDay = null;
function avgRecent(n = 7) { const k = dayKey(); let a = 0; for (let i = 1; i <= n; i++) a += minOf(addDays(k, -i)); return a / n; }
function renderStats() {
  const e = econ(), L = levelOf(e.totalMin), goal = Number(S.settings.goalHours) || 1100, k = dayKey();
  const left = Math.max(0, goal * 60 - e.totalMin), dl = Math.max(1, daysBetween(k, S.settings.deadline) + 1), av = avgRecent(7);
  const reach = av > 0 ? addDays(k, Math.ceil(left / av)) : null;
  $("stats").innerHTML = [
    ["累計", hrs(e.totalMin) + "<small>h / " + goal + "h</small>"], ["必要ペース", (left / dl / 60).toFixed(1) + "<small>h/日</small>"],
    ["直近7日", hrs(av) + "<small>h/日</small>"], ["連続", streakNow() + "<small>日</small>"]
  ].map(([t, v]) => `<div><dt>${t}</dt><dd>${v}</dd></div>`).join("");
}
/** 直近30日の棒グラフ（目標を線で） */
function renderBars() {
  const k = dayKey(), W = 600, H = 170, pb = 22, pt = 10, n = 30, bw = W / n;
  const ds = []; for (let i = n - 1; i >= 0; i--) { const d = addDays(k, -i); ds.push({ d, m: minOf(d), t: targetFor(modeOf(d)) }); }
  const max = Math.max(600, ...ds.map(x => Math.max(x.m, x.t))), y = v => pt + (H - pb - pt) * (1 - v / max);
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="直近30日の勉強時間">`;
  for (const h of [2, 4, 6, 8, 10]) if (h * 60 <= max) s += `<line x1="0" x2="${W}" y1="${y(h * 60)}" y2="${y(h * 60)}" stroke="var(--line)" stroke-width="1"/><text x="2" y="${y(h * 60) - 3}" font-size="10" fill="var(--muted)">${h}h</text>`;
  ds.forEach((x, i) => {
    const ok = x.m >= x.t, bx = i * bw + 2;
    s += `<rect x="${bx}" y="${y(x.m)}" width="${bw - 4}" height="${Math.max(0, H - pb - y(x.m))}" rx="3" fill="${ok ? "var(--good)" : x.d === k ? "var(--lantern)" : "var(--night2)"}"><title>${labelDay(x.d)} ${hrs(x.m)}h</title></rect>`;
    s += `<line x1="${bx - 1}" x2="${bx + bw - 3}" y1="${y(x.t)}" y2="${y(x.t)}" stroke="var(--seal)" stroke-width="2" opacity=".55"/>`;
    if (i % 5 === 4 || i === n - 1) s += `<text x="${bx + (bw - 4) / 2}" y="${H - 6}" font-size="10" text-anchor="middle" fill="var(--muted)">${parseDate(x.d).getMonth() + 1}/${parseDate(x.d).getDate()}</text>`;
  });
  $("bars").innerHTML = s + "</svg>";
}
/** 累計の予測：実績・今のペースの延長・目標ライン */
function renderForecast() {
  const st = S.settings.startDate, dl = S.settings.deadline, goal = (Number(S.settings.goalHours) || 1100) * 60, k = dayKey();
  const N = Math.max(1, daysBetween(st, dl)), W = 600, H = 190, pl = 34, pb = 22, pt = 12;
  const x = d => pl + (W - pl - 6) * clamp(daysBetween(st, d) / N, 0, 1), y = v => pt + (H - pb - pt) * (1 - v / goal);
  let acc = 0, pts = [];
  for (let d = st; d <= k; d = addDays(d, 1)) { acc += minOf(d); pts.push([x(d), y(Math.min(acc, goal))]); }
  const av = avgRecent(7), proj = Math.min(goal * 1.2, acc + av * Math.max(0, daysBetween(k, dl)));
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${(goal / 60)}時間への予測">`;
  for (const f of [0.25, 0.5, 0.75, 1]) s += `<line x1="${pl}" x2="${W - 6}" y1="${y(goal * f)}" y2="${y(goal * f)}" stroke="var(--line)"/><text x="${pl - 4}" y="${y(goal * f) + 3}" font-size="10" text-anchor="end" fill="var(--muted)">${Math.round(goal * f / 60)}</text>`;
  s += `<line x1="${x(st)}" y1="${y(0)}" x2="${x(dl)}" y2="${y(goal)}" stroke="var(--seal)" stroke-dasharray="5 5" opacity=".6"/>`;
  s += `<polyline points="${pts.map(p => p.join(",")).join(" ")}" fill="none" stroke="var(--night2)" stroke-width="3" stroke-linejoin="round"/>`;
  s += `<line x1="${x(k)}" y1="${y(Math.min(acc, goal))}" x2="${x(dl)}" y2="${y(Math.min(proj, goal))}" stroke="var(--lantern)" stroke-width="2.5" stroke-dasharray="2 5" stroke-linecap="round"/>`;
  s += `<circle cx="${x(k)}" cy="${y(Math.min(acc, goal))}" r="5" fill="var(--lantern)"/>`;
  for (const e of parseExams(S.settings.exams)) if (e.key >= st && e.key <= dl) s += `<line x1="${x(e.key)}" x2="${x(e.key)}" y1="${pt}" y2="${H - pb}" stroke="var(--muted)" opacity=".35"/>`;
  s += `<text x="${x(st)}" y="${H - 6}" font-size="10" fill="var(--muted)">${labelDay(st)}</text><text x="${W - 6}" y="${H - 6}" font-size="10" text-anchor="end" fill="var(--muted)">${labelDay(dl)}</text></svg>`;
  $("forecast").innerHTML = s;
  $("fcNote").textContent = "このままだと約" + Math.round(proj / 60) + "時間。" + (proj >= goal ? "届く。" : "あと" + Math.round((goal - proj) / 60) + "時間足りない。");
}
function renderHeat() {
  const st = S.settings.startDate, dl = S.settings.deadline, k = dayKey();
  let h = ""; for (let i = 0; i < dow(st); i++) h += '<button class="pad" disabled tabindex="-1"></button>';
  for (let d = st; d <= dl; d = addDays(d, 1)) {
    const m = minOf(d), r = m / targetFor(modeOf(d));
    const l = d > k ? "" : m <= 0 ? "" : r >= 1 ? "l5" : r >= .75 ? "l4" : r >= .5 ? "l3" : r >= .25 ? "l2" : "l1";
    h += `<button type="button" data-d="${d}" class="${l}${d === k ? " today" : ""}${d === selDay ? " sel" : ""}" ${d > k ? "disabled" : ""} aria-label="${labelDay(d)} ${hrs(m)}時間" title="${labelDay(d)} ${hrs(m)}h"></button>`;
  }
  const el = $("heat"); if (el.dataset.v !== h) { el.innerHTML = h; el.dataset.v = h; }
  $("dayEdit").hidden = !selDay;
  if (selDay) {
    const d = S.days[selDay] || {};
    $("deTitle").textContent = labelDay(selDay) + "　" + hrs(minOf(selDay)) + "時間" + (d.goal ? "　目標：" + d.goal : "");
    if (document.activeElement !== $("deMin")) $("deMin").value = Math.round(d.min || 0);
    $("deMode").value = modeOf(selDay);
    $("deReview").textContent = d.review ? "振り返り：" + d.review : "";
  }
}
/* ---- 成績 ---- */
const SKIND = { past: "過去問", mock: "模試", drill: "本番形式の演習" };
function renderScores() {
  const list = [...(S.scores || [])].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  $("scoreList").innerHTML = list.length ? list.map(s => `<li><span>${esc(labelDay(s.date))} ${SKIND[s.kind] || ""}　${esc(s.name || "")}${s.best ? ' <span class="rar r3">自己ベスト</span>' : ""}</span><span class="row" style="flex-wrap:nowrap"><b class="num dot">${s.score}/${s.max}</b><button class="btn ghost sm" type="button" data-del="${s.id}">消す</button></span></li>`).join("") : '<li><span class="note">まだ記録なし</span></li>';
  const asc = [...(S.scores || [])].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  if (asc.length < 2) { $("scoreChart").innerHTML = ""; return; }
  const W = 600, H = 140, p = 18, x = i => p + (W - 2 * p) * i / (asc.length - 1), y = r => p + (H - 2 * p) * (1 - r);
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="得点率の推移">`;
  for (const f of [0.5, 0.7, 0.8]) s += `<line x1="${p}" x2="${W - p}" y1="${y(f)}" y2="${y(f)}" stroke="var(--line)"/><text x="${W - p}" y="${y(f) - 3}" font-size="10" text-anchor="end" fill="var(--muted)">${f * 100}%</text>`;
  for (const kd of Object.keys(SKIND)) {
    const idx = asc.map((s, i) => [s, i]).filter(([s]) => (s.kind || "past") === kd); if (!idx.length) continue;
    const col = kd === "past" ? "var(--night2)" : kd === "mock" ? "var(--lantern)" : "var(--good)";
    s += `<polyline fill="none" stroke="${col}" stroke-width="2.5" points="${idx.map(([s, i]) => x(i) + "," + y(s.score / s.max)).join(" ")}"/>`;
    s += idx.map(([s, i]) => `<circle cx="${x(i)}" cy="${y(s.score / s.max)}" r="${s.best ? 5 : 3.5}" fill="${col}"><title>${esc(s.name || SKIND[kd])} ${Math.round(100 * s.score / s.max)}%</title></circle>`).join("");
  }
  $("scoreChart").innerHTML = s + "</svg>";
}
function addScore() {
  if (!ready()) return;
  const score = Number($("scScore").value), max = Number($("scMax").value), kind = $("scKind").value, date = $("scDate").value || dayKey();
  if (!(max > 0) || !(score >= 0) || score > max) { toast("点数と満点を入れて。"); return; }
  const prev = (S.scores || []).filter(s => (s.kind || "past") === kind).reduce((a, s) => Math.max(a, s.score / s.max), -1);
  const best = prev >= 0 && score / max > prev;
  backend.addTo("scores", { date, kind, name: $("scName").value.trim(), score, max, best, at: Date.now() }).then(() => {
    if (best) { sfx("done"); confetti(); toast("自己ベスト更新！小判＋40"); $("bubble").textContent = ""; } else { sfx("ok"); toast("記録した。"); }
  });
  $("scScore").value = ""; $("scName").value = "";
}
/* ---- 気分と体力 ---- */
function renderMood() {
  const k = dayKey(), W = 600, H = 110, n = 14, cw = W / n;
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="直近14日の気分と体力">`;
  const yy = v => 10 + (H - 34) * (1 - (v - 1) / 4);
  const ser = (key, col) => { let pts = []; for (let i = n - 1; i >= 0; i--) { const d = S.days[addDays(k, -i)] || {}; if (d[key]) pts.push([(n - 1 - i) * cw + cw / 2, yy(d[key])]); } return pts.length ? `<polyline fill="none" stroke="${col}" stroke-width="2.5" points="${pts.map(p => p.join(",")).join(" ")}"/>` + pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="${col}"/>`).join("") : ""; };
  s += ser("mood", "var(--lantern)") + ser("energy", "var(--sky)");
  for (let i = 0; i < n; i += 2) { const d = addDays(k, -(n - 1 - i)); s += `<text x="${i * cw + cw / 2}" y="${H - 6}" font-size="10" text-anchor="middle" fill="var(--muted)">${parseDate(d).getMonth() + 1}/${parseDate(d).getDate()}</text>`; }
  $("moodChart").innerHTML = s + "</svg>";
}
/* ---- バッジ ---- */
function badgeList() {
  const e = econ(), own = Object.keys(S.game.owned || {}).length, words = Object.values(S.words.w || {}).filter(s => (s[0] || 0) >= 3).length;
  const maxDay = Math.max(0, ...Object.keys(S.days).map(minOf)), st = streakNow();
  const jh = GRAMMAR.jh.units.every((_, i) => ((S.grammar.units || {})["jh" + i] || {}).passed), hl = GRAMMAR.hl.units.every((_, i) => ((S.grammar.units || {})["hl" + i] || {}).passed);
  return [
    ["はじめの一歩", "累計10時間", e.totalMin >= 600], ["百時間の壁", "累計100時間", e.totalMin >= 6000], ["三百の修羅", "累計300時間", e.totalMin >= 18000],
    ["千の灯", "累計1000時間", e.totalMin >= 60000], ["完走", "累計" + S.settings.goalHours + "時間", e.totalMin >= S.settings.goalHours * 60],
    ["10時間の日", "1日に10時間", maxDay >= 600], ["三日坊主卒業", "連続達成3日", st >= 3], ["一週間の鬼", "連続達成7日", st >= 7],
    ["全クリ職人", "ノルマ全クリア10日", e.clears >= 10], ["ポモ50", "ポモドーロ50セット", e.pomos >= 50],
    ["即答100", "100語を3回以上即答", words >= 100], ["即答1000", "1000語を3回以上即答", words >= 1000], ["Part1〜2制覇", "1500語を3回以上即答", words >= 1500],
    ["中学文法マスター", "中学文法 全単元合格", jh], ["ハイレベル修了", "ハイレベル 全単元合格", hl],
    ["自己ベスト", "過去問・模試で自己ベスト", e.bests >= 1], ["百鬼夜行", "お化け25体", own >= 25], ["妖怪博士", "お化け50体", own >= 50]
  ];
}
function renderBadges() { renderMissions(); if (!$("badges")) return; const b = badgeList(); $("badgeSum").textContent = b.filter(x => x[2]).length + " / " + b.length; $("badges").innerHTML = b.map(([n, d, g]) => `<div class="badge${g ? " got" : ""}"><b>${g ? "★ " : "☆ "}${n}</b><span>${d}</span></div>`).join(""); }
/* ---- 言葉・設定・バックアップ ---- */
function renderQuotes() { $("quoteList").innerHTML = (S.quotes || []).length ? S.quotes.map(q => `<li><span>${esc(q.text)}${q.by ? `<span class="note">　— ${esc(q.by)}</span>` : ""}</span><button class="btn ghost sm" type="button" data-q="${q.id}">消す</button></li>`).join("") : '<li><span class="note">休憩中に表示する言葉</span></li>'; }
function fillSettings() {
  const s = S.settings;
  for (const [id, key] of [["setExams", "exams"], ["setNormal", "normal"], ["setRefresh", "refresh"], ["setGoal", "goalHours"], ["setStart", "startDate"], ["setDeadline", "deadline"], ["setWords", "wordsPerDay"], ["setDow", "refreshDow"]]) if (document.activeElement !== $(id)) $(id).value = s[key] ?? "";
  $("setSound").checked = s.sound !== false; $("setAuto").checked = s.autoTimer !== false; $("setTts").checked = s.tts !== false;
  const n = sums(parseSchedule(s.normal)), r = sums(parseSchedule(s.refresh));
  $("setSum").textContent = "通常日 勉強" + trimH(n.study) + "h ／ リフレッシュ日 勉強" + trimH(r.study) + "h・ゲーム" + trimH(r.game) + "h";
}
function saveSettings(e) {
  e.preventDefault(); if (!ready()) return;
  const v = { ...S.settings, exams: $("setExams").value, normal: $("setNormal").value, refresh: $("setRefresh").value, goalHours: Number($("setGoal").value) || 1100, startDate: $("setStart").value || DEFAULTS.startDate, deadline: $("setDeadline").value || DEFAULTS.deadline, wordsPerDay: clamp(Number($("setWords").value) || 50, 10, 200), refreshDow: Number($("setDow").value), sound: $("setSound").checked, autoTimer: $("setAuto").checked, tts: $("setTts").checked };
  backend.save("settings", v).then(() => { toast("設定を保存した。"); sfx("ok"); });
}
async function backup() {
  const dl = await claude.use("downloads").catch(() => null);
  const data = JSON.stringify({ exportedAt: new Date().toISOString(), days: S.days, settings: S.settings, quotes: S.quotes, words: S.words, cloze: S.cloze, grammar: S.grammar, game: S.game, tickets: S.tickets, scores: S.scores, rpg: S.rpg }, null, 1);
  if (!dl) { toast("この画面ではファイル保存が使えない。"); return; }
  try { await dl.save({ filename: "kouryaku-backup-" + dayKey() + ".json", data }); toast("バックアップを保存した。"); } catch (e) { toast("保存しなかった。"); }
}
function renderRecord() { renderStats(); renderBars(); renderForecast(); renderHeat(); renderScores(); renderMood(); renderFitRecord(); renderBadges(); renderQuotes(); fillSettings(); }
function bindRecord() {
  $("heat").onclick = e => { const b = e.target.closest("button[data-d]"); if (!b) return; selDay = selDay === b.dataset.d ? null : b.dataset.d; renderHeat(); };
  $("deSave").onclick = () => { if (!ready() || !selDay) return; const m = clamp(Number($("deMin").value) || 0, 0, 1440); patchDay(selDay, d => { const diff = m - (d.min || 0); d.min = m; if (diff) { d.subj = d.subj || {}; d.subj.en = Math.max(0, (d.subj.en || 0) + diff); } d.mode = $("deMode").value; }); toast(labelDay(selDay) + "を直した。"); };
  $("scDate").value = dayKey();
  $("scoreForm").onsubmit = e => { e.preventDefault(); addScore(); };
  $("scoreList").onclick = e => { const b = e.target.closest("[data-del]"); if (b && ready()) backend.delFrom("scores", b.dataset.del); };
  $("quoteForm").onsubmit = e => { e.preventDefault(); if (!ready()) return; const text = $("qText").value.trim(); if (!text) return; backend.addTo("quotes", { text, by: $("qBy").value.trim(), at: Date.now() }); $("qText").value = ""; $("qBy").value = ""; toast("言葉を足した。"); };
  $("quoteList").onclick = e => { const b = e.target.closest("[data-q]"); if (b && ready()) backend.delFrom("quotes", b.dataset.q); };
  $("setForm").onsubmit = saveSettings;
  $("backupBtn").onclick = backup;
}

/* ===== 体づくり（ChatGPTと決めた計画）=====
   筋トレ週3（自重4種目をセットで数える）＋有酸素週3（歩く・走る・泳ぐ 20〜30分）＋間食100kcal＋体重。
   筋トレを4回やりきるごとに、1セットの回数が少し上がる。 */
const FIT = [
  { id: "squat", name: "スクワット", how: "お尻を後ろに引いて、太ももが床と平行まで。ひざはつま先と同じ向き。", sets: 3, base: 15, step: 2, max: 25, unit: "回" },
  { id: "push", name: "腕立て伏せ", how: "体を一直線に。きつい日は膝をついてOK。8〜12回できる形で。", sets: 2, base: 8, step: 1, max: 15, unit: "回" },
  { id: "plank", name: "プランク", how: "ひじとつま先で、頭からかかとまでまっすぐ。お尻を上げない。", sets: 3, base: 20, step: 5, max: 60, unit: "秒" },
  { id: "deadbug", name: "デッドバグ", how: "仰向けで手足を上げ、反対の手と足をゆっくり伸ばす。腰を床から浮かせない。", sets: 2, base: 10, step: 2, max: 16, unit: "回（左右）" }
];
const POSTURE = [
  { id: "chin", name: "あご引き", how: "背すじを伸ばし、あごを水平に後ろへ引く。二重あごを作る感じで5秒×10回。" },
  { id: "wall", name: "壁で腕の上げ下げ", how: "壁に背中・お尻・頭をつけ、ひじと手の甲も壁につけたまま腕を上下に10回。" },
  { id: "chest", name: "胸のストレッチ", how: "ドアの枠に腕をかけて、胸を前に出す。左右30秒ずつ。" }
];
const POSTURE_KOBAN = 3;
const CARDIO = [{ id: "walk", name: "ウォーキング" }, { id: "run", name: "走る・歩く交互" }, { id: "swim", name: "水泳" }];
const FIT_START = "2026-11-06";
const FIT_WEEK = 3, CARDIO_WEEK = 3, CARDIO_MIN = 20, SNACK_KCAL = 100;
const FIT_KOBAN = 10, CARDIO_KOBAN = 5;

function fitOf(k) { return (S.days[k] && S.days[k].fit) || {}; }
/** 筋トレをやりきった日か（その時点の目標で判定して ok を記録に残す） */
function fitOk(k) { return !!fitOf(k).ok; }
function cardioMin(k) { const c = fitOf(k).cardio || {}; return CARDIO.reduce((a, x) => a + (c[x.id] || 0), 0); }
function postureOk(k) { const q = fitOf(k).posture || {}; return POSTURE.every(x => q[x.id]); }
function cardioOk(k) { return cardioMin(k) >= CARDIO_MIN; }
function fitStage(k) { let n = 0; for (const d in S.days) if (d < k && fitOk(d)) n++; return { stage: Math.floor(n / 4), done: n, toNext: 4 - (n % 4) }; }
function fitReps(k) { const s = fitStage(k).stage, r = {}; for (const x of FIT) r[x.id] = Math.min(x.max, x.base + x.step * s); return r; }
function weekKeys(k) { const st = addDays(k, -((dow(k) + 6) % 7)); return Array.from({ length: 7 }, (_, i) => addDays(st, i)); }
function fitMonth(k) {
  const m = Math.floor(Math.max(0, daysBetween(FIT_START, k)) / 30) + 1;
  if (m <= 1) return { m, name: "1か月目　運動の習慣をつくる", tip: "回数よりフォーム。ゆっくり、正しい形で。" };
  if (m <= 3) return { m, name: m + "か月目　筋力と体力を伸ばす", tip: "回数が少しずつ上がる。有酸素は走る時間を増やしていく。" };
  return { m, name: m + "か月目　見た目を変える", tip: "筋肉を増やしながら体脂肪を落とす。食事を減らしすぎない。" };
}
function fitKoban() { let n = 0; for (const k in S.days) { if (fitOk(k)) n += FIT_KOBAN; if (cardioOk(k)) n += CARDIO_KOBAN; if (postureOk(k)) n += POSTURE_KOBAN; } return n; }
let fitShow = false;
const fitHas = k => { const f = fitOf(k); return !!(f.sets && Object.values(f.sets).some(Boolean)); };

function renderFit() {
  const k = dayKey(), f = fitOf(k), r = fitReps(k), st = fitStage(k), wk = weekKeys(k), mo = fitMonth(k);
  const sW = wk.filter(fitOk).length, cW = wk.filter(cardioOk).length;
  // 筋トレは2日続けない（前の日にやっていたら今日は休み）
  const rest = fitOk(addDays(k, -1)) && !fitHas(k);
  $("fitHead").textContent = fitOk(k) ? "筋トレ完了" : rest ? "今日は筋トレを休む日" : sW >= FIT_WEEK ? "今週の筋トレは達成" : "今日の筋トレ";
  $("fitWeek").textContent = "筋トレ " + sW + "/" + FIT_WEEK + "・有酸素 " + cW + "/" + CARDIO_WEEK;
  $("fitPhase").innerHTML = "<b>" + esc(mo.name) + "</b><span class=\"note\">" + esc(mo.tip) + "</span>";
  const sets = f.sets || {};
  const html = FIT.map(x => {
    const n = sets[x.id] || 0, done = n >= x.sets;
    const dots = Array.from({ length: x.sets }, (_, i) => `<button type="button" class="setb${i < n ? " on" : ""}" data-f="${x.id}" data-i="${i}" aria-label="${x.name} ${i + 1}セット目">${i + 1}</button>`).join("");
    return `<li class="task${done ? " done" : ""}" data-s="fit"><span class="nm">${x.name}<small>${x.how}</small></span>
      <span class="ct num">${r[x.id]}<small>${x.unit}×${x.sets}</small></span><div class="ctl sets">${dots}</div></li>`;
  }).join("");
  const ul = $("fitList"); if (ul.dataset.v !== html) { ul.innerHTML = html; ul.dataset.v = html; }
  const hide = rest && !fitHas(k) && !fitShow;
  $("fitList").hidden = hide;
  $("fitNote").textContent = fitOk(k) ? "明日は休み。"
    : rest ? "今日は有酸素だけでいい。"
    : "あと" + st.toNext + "回で回数アップ";
  $("fitForce").hidden = !hide;
  const q = f.posture || {}, pn = POSTURE.filter(x => q[x.id]).length;
  $("postureSum").textContent = pn + " / " + POSTURE.length + (pn === POSTURE.length ? "　できた" : "");
  $("postureSum").className = "num" + (pn === POSTURE.length ? " ok" : "");
  const ph = POSTURE.map(x => `<li class="task${q[x.id] ? " done" : ""}" data-s="fit"><span class="nm">${x.name}<small>${x.how}</small></span><button type="button" class="setb chk${q[x.id] ? " on" : ""}" data-p="${x.id}" aria-label="${x.name}をやった">${q[x.id] ? "済" : "やった"}</button></li>`).join("");
  const pl = $("postureList"); if (pl.dataset.v !== ph) { pl.innerHTML = ph; pl.dataset.v = ph; }
  const c = f.cardio || {}, cm = cardioMin(k);
  $("cardioSum").textContent = cm + " / " + CARDIO_MIN + "分" + (cm >= CARDIO_MIN ? "　できた" : "");
  $("cardioSum").className = "num" + (cm >= CARDIO_MIN ? " ok" : "");
  const ch = CARDIO.map(x => `<div class="crow"><span>${x.name}<b class="num">${c[x.id] || 0}分</b></span><span class="ctl"><button type="button" data-c="${x.id}" data-d="-5">−5</button><button type="button" data-c="${x.id}" data-d="10">＋10</button><button type="button" data-c="${x.id}" data-d="30">＋30</button></span></div>`).join("");
  const cl = $("cardioList"); if (cl.dataset.v !== ch) { cl.innerHTML = ch; cl.dataset.v = ch; }
  $("snackBtns").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(f.snack === (b.dataset.v === "1"))));
}
function renderFitRecord() {
  const k = dayKey(), cells = [];
  for (let i = 27; i >= 0; i--) { const d = addDays(k, -i); cells.push(`<i class="${fitOk(d) ? "on" : ""}${cardioOk(d) ? " cd" : ""}" title="${labelDay(d)}"></i>`); }
  let sess = 0, pday = 0, cmin = 0, snackOk = 0, snackN = 0; const ws = [];
  for (const d of Object.keys(S.days).sort()) { const f = fitOf(d); if (fitOk(d)) sess++; if (postureOk(d)) pday++; cmin += cardioMin(d); if (f.snack != null) { snackN++; if (f.snack) snackOk++; } if (f.weight) ws.push([d, f.weight, f.bf, f.bfSrc]); }
  const last = ws[ws.length - 1], first = ws[0];
  const diff = last && first && last !== first ? (last[1] - first[1]).toFixed(1) : null;
  $("fitRec").innerHTML = `<div class="fitgrid">${cells.join("")}</div>
    <dl class="stats" style="margin:0">
    <div><dt>筋トレ</dt><dd>${sess}<small>回</small></dd></div><div><dt>有酸素</dt><dd>${cmin}<small>分</small></dd></div><div><dt>体重</dt><dd>${last ? last[1] : "—"}<small>kg${diff != null ? "（" + (diff > 0 ? "+" : "") + diff + "）" : ""}</small></dd></div>
    ${bodyStats(ws)}</dl>`;
  renderBodyChart(ws);
  if (document.activeElement !== $("wtIn")) $("wtIn").value = fitOf(k).weight || "";
  if (document.activeElement !== $("bfIn")) $("bfIn").value = fitOf(k).bf || "";
  if (fitOf(k).bfSrc) $("bfSrc").value = fitOf(k).bfSrc;
}
function bindFit() {
  const award = (k, wasS, wasC) => {
    if (!wasS && fitOk(k)) { sfx("done"); confetti(); toast("筋トレ完了！小判＋" + FIT_KOBAN); }
    else if (!wasC && cardioOk(k)) { sfx("coin"); toast("有酸素" + CARDIO_MIN + "分クリア！小判＋" + CARDIO_KOBAN); }
    else sfx("tap");
  };
  $("fitList").addEventListener("click", e => {
    const b = e.target.closest("button[data-f]"); if (!b || !ready()) return;
    const k = dayKey(), id = b.dataset.f, i = Number(b.dataset.i), wasS = fitOk(k), wasC = cardioOk(k);
    patchDay(k, d => {
      d.fit = d.fit || {}; d.fit.sets = d.fit.sets || {};
      const n = d.fit.sets[id] || 0; d.fit.sets[id] = i < n ? i : i + 1; // 押したセットまで済み。済みを押すとそこまで戻す
      d.fit.ok = FIT.every(x => (d.fit.sets[x.id] || 0) >= x.sets);
    }).then(() => award(k, wasS, wasC));
  });
  $("cardioList").addEventListener("click", e => {
    const b = e.target.closest("button[data-c]"); if (!b || !ready()) return;
    const k = dayKey(), wasS = fitOk(k), wasC = cardioOk(k);
    patchDay(k, d => { d.fit = d.fit || {}; d.fit.cardio = d.fit.cardio || {}; d.fit.cardio[b.dataset.c] = Math.max(0, (d.fit.cardio[b.dataset.c] || 0) + Number(b.dataset.d)); }).then(() => award(k, wasS, wasC));
  });
  $("postureList").addEventListener("click", e => {
    const b = e.target.closest("button[data-p]"); if (!b || !ready()) return;
    const k = dayKey(), was = postureOk(k);
    patchDay(k, d => { d.fit = d.fit || {}; d.fit.posture = d.fit.posture || {}; d.fit.posture[b.dataset.p] = !d.fit.posture[b.dataset.p]; }).then(() => {
      if (!was && postureOk(k)) { sfx("coin"); toast("姿勢リセット完了！小判＋" + POSTURE_KOBAN); } else sfx("tap");
    });
  });
  $("snackBtns").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b || !ready()) return;
    patchDay(dayKey(), d => { d.fit = d.fit || {}; d.fit.snack = b.dataset.v === "1"; }); sfx("tap");
  });
  $("fitForce").onclick = () => { fitShow = true; renderFit(); };
  $("wtSave").onclick = () => {
    if (!ready()) return; const w = Math.round(Number($("wtIn").value) * 10) / 10;
    if (!(w > 30 && w < 200)) return toast("体重をkgで入れて。");
    const raw = $("bfIn").value.trim(), bf = raw === "" ? null : Math.round(Number(raw) * 10) / 10;
    if (bf != null && !(bf >= 3 && bf <= 60)) return toast("体脂肪率は3〜60の%で入れて。");
    patchDay(dayKey(), d => { d.fit = d.fit || {}; d.fit.weight = w; if (bf != null) { d.fit.bf = bf; d.fit.bfSrc = $("bfSrc").value; } else { delete d.fit.bf; delete d.fit.bfSrc; } });
    toast(bf != null ? "体重と体脂肪率を記録した。" : "体重を記録した。");
  };
}

/* ---- 体脂肪率：脂肪量と除脂肪量（筋肉・骨・水分など）を計算して、流れを見る ---- */
function bodyStats(ws) {
  const b = ws.filter(x => x[2] != null); if (!b.length) return "";
  const last = b[b.length - 1], first = b[0], fat = w => w[1] * w[2] / 100, lean = w => w[1] - fat(w);
  const d = (a, c) => { const v = (a - c).toFixed(1); return v > 0 ? "+" + v : v; };
  const ch = b.length > 1 ? `（最初から 脂肪${d(fat(last), fat(first))}kg・除脂肪${d(lean(last), lean(first))}kg）` : "";
  return `<div><dt>体脂肪率（${last[3] === "inbody" ? "InBody" : "家庭用"}）</dt><dd>${last[2]}<small>%</small></dd></div>
    <div><dt>脂肪量／除脂肪量</dt><dd>${fat(last).toFixed(1)}<small>kg／</small>${lean(last).toFixed(1)}<small>kg</small></dd></div>
    ${ch ? `<div style="grid-column:1/-1"><dt>変化</dt><dd style="font-size:14px">${ch}</dd></div>` : ""}`;
}
function renderBodyChart(ws) {
  const el = $("bodyChart"); if (!el) return;
  const pts = ws.slice(-16); if (pts.length < 2) { el.innerHTML = ""; return; }
  const W = 320, H = 120, P = 22, n = pts.length, X = i => P + (W - 2 * P) * i / (n - 1);
  const line = (vals, lo, hi, color) => { const ok = vals.map((v, i) => v == null ? null : [X(i), H - P - (H - 2 * P) * (v - lo) / Math.max(0.1, hi - lo)]).filter(Boolean); return ok.length > 1 ? `<polyline points="${ok.map(p => p.join(",")).join(" ")}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>` + ok.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="${color}"/>`).join("") : ""; };
  const wv = pts.map(p => p[1]), bv = pts.map(p => p[2] == null ? null : p[2]), bb = bv.filter(v => v != null);
  const wlo = Math.min(...wv) - 0.5, whi = Math.max(...wv) + 0.5, blo = bb.length ? Math.min(...bb) - 1 : 0, bhi = bb.length ? Math.max(...bb) + 1 : 1;
  // 7日平均：その日までの7日間に測った体重の平均（毎日の上下に振り回されないように）
  const avg = pts.map(p => { const win = ws.filter(q => q[0] <= p[0] && daysBetween(q[0], p[0]) < 7); return win.reduce((a, q) => a + q[1], 0) / win.length; });
  const avgLine = line(avg, wlo, whi, "var(--ink)").replace("<polyline ", '<polyline stroke-dasharray="4 4" opacity=".55" ');
  el.innerHTML = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="体重と体脂肪率の変化">${line(wv, wlo, whi, "var(--lantern)")}${avgLine}${line(bv, blo, bhi, "var(--seal)")}
    <text x="${P}" y="12" font-size="10" fill="var(--muted)">${labelDay(pts[0][0])}</text><text x="${W - P}" y="12" font-size="10" fill="var(--muted)" text-anchor="end">${labelDay(pts[n - 1][0])}</text></svg>
    <div class="note"><span style="color:var(--lantern)">●</span> 体重　<span style="opacity:.6">┅</span> 7日平均　<span style="color:var(--seal)">●</span> 体脂肪率</div>`;
}

/* ===== 英語RPG『Aster Ⅰ』（オリジナル） =====
   全12章＋序章の長編。英文はターゲット1900（Part1〜2）の単語を中心に書く。
   画面では、文の中のターゲット単語を自動で見つけて下線を引き、「訳」で意味を出す（rpg.js）。

   節の書き方
   { bg, who, en, ja }                      せりふ・地の文（who が null なら地の文。bg で背景を切りかえ）
   { choice: {en, ja}, opts: [{ en, ja, go, flag }] }
   { battle: { name, ja, bg }, vocab: 2, qs: [{ en, ja, opts: [[英, 日]...], a, tip }] }
       vocab：その章で出てきたターゲット単語から、意味を答える問題を何問足すか
   { label } { go } { if: flag, go } { end: true }

   レン：赤髪・緑の目・アップバング（だいきの好み）。髪は妹が消えたあとに染めた（昔の写真では黒髪）。
   ミオは「赤が似合う」と言っていた → 再会の場面で回収する。

   全体の流れ（予定）
   序章 番号のない列車（駅）／1 忘れていく村（村・地下室）／2 ささやきの森の遺跡（遺跡）
   3 水晶の洞窟（洞窟）：鉱夫ガロと、彼が忘れた娘／4 王都の地下水路（地下水路）
   5 白い城（城）：忘却こそ救いだと説く王の布告／6 灯の回廊（城の広間・夜の広間）
   7 大図書館（図書館）：「忘却」が始まった本当の理由／8 港の倉庫と浜辺（港・浜辺）
   9 沈んだ書庫（海の底）／10 嵐の空（嵐）／11 炎の門（地下の門）
   12 忘却の女王（玉座の間）／終章 ふたたび夕暮れの駅で */

const RPG_CAST = {
  ren: { name: "Ren", ja: "レン", face: "ren" },
  lina: { name: "Lina", ja: "リナ", face: "lina" },
  conductor: { name: "Conductor", ja: "車掌", face: "conductor" },
  elder: { name: "Elder Bram", ja: "ブラム長老", face: "elder" },
  knight: { name: "The Hollow Knight", ja: "空ろの騎士" },
  child: { name: "Little Boy", ja: "小さな男の子" },
  baker: { name: "Baker", ja: "パン屋" },
  mio: { name: "Mio", ja: "ミオ", face: "mio" },
  voice: { name: "???", ja: "？？？" }
};

const RPG_CHAPTERS = [
/* ───────────────────────── 序章 ───────────────────────── */
{ id: "p0", title: "Prologue: The Train with No Number", ja: "序章　番号のない列車", nodes: [
  { bg: "station", who: null, en: "The sun was going down, and the platform was almost empty.", ja: "日が沈みかけていて、ホームにはほとんど人がいなかった。" },
  { bg: "cg_photo", who: null, en: "Ren sat on a bench, holding an old photograph. In it, he was smiling next to a girl whose face had completely disappeared.", ja: "レンは古い写真を手に、ベンチに座っていた。写真の中の彼は笑っていて、その隣には顔がすっかり消えてしまった少女がいた。" },
  { face: "sad", who: "ren", en: "\"Mio...\"", ja: "「ミオ……」" },
  { who: null, en: "In the photo, his hair was still black. A few months after she disappeared, he had dyed it bright red.", ja: "写真の中の彼の髪は、まだ黒かった。妹がいなくなって数か月後、彼は髪を鮮やかな赤に染めたのだ。" },
  { face: "sad", who: "ren", en: "\"You always said red would suit me, like the hero in your favorite game. Well, I finally did it... So come back and laugh at me.\"", ja: "「おまえ、ずっと言ってたよな。好きなゲームの主人公みたいに、赤が似合うって。……やっと染めたぞ。だから帰ってきて、笑えよ。」" },
  { who: null, en: "A year ago, his younger sister had vanished. What was worse, everyone else had forgotten that she had ever existed.", ja: "1年前、妹が姿を消した。さらに悪いことに、ほかのだれもが、彼女がこの世にいたことさえ忘れてしまった。" },
  { who: null, en: "Her room was now used for storage. Her name was no longer on the class list. Even his parents looked confused whenever he mentioned her.", ja: "彼女の部屋は今では物置になっている。クラス名簿にも名前はない。両親でさえ、彼が妹の話をするたびに戸惑った顔をした。" },
  { bg: "station", face: "sad", who: "ren", en: "\"Am I the only person in the world who still remembers you?\"", ja: "「おまえを覚えているのは、世界で俺だけなのか？」" },
  { who: null, en: "Just then, a bell rang. It was a sound that did not appear on any timetable.", ja: "ちょうどそのとき、ベルが鳴った。どの時刻表にも載っていない音だった。" },
  { bg: "cg_train", who: null, en: "A silver train with no number on its side slowly approached the station and stopped in front of him.", ja: "車体に番号のない銀色の列車が、ゆっくりと駅に近づき、彼の目の前で止まった。" },
  { who: "conductor", en: "\"If you still remember her, get on board. This train does not wait for those who hesitate.\"", ja: "「まだ彼女を覚えているなら、お乗りなさい。この列車は、ためらう者を待ちません。」" },
  { choice: { en: "What will Ren do?", ja: "レンはどうする？" }, opts: [
    { en: "Get on without saying a word.", ja: "何も言わずに乗る。", go: "board" },
    { en: "\"Wait. Where does this train go?\"", ja: "「待ってくれ。この列車はどこへ行くんだ？」", go: "ask" }
  ] },
  { label: "ask" },
  { who: "conductor", en: "\"To the place where forgotten things end up. Whether you can return depends entirely on you.\"", ja: "「忘れられたものが行き着く場所へ。戻ってこられるかどうかは、すべてあなたしだいです。」" },
  { label: "board" },
  { bg: "train", who: null, en: "Ren took a deep breath and stepped inside. The doors closed behind him without a sound.", ja: "レンは深く息を吸って、中へ足を踏み入れた。扉は音もなく閉まった。" },
  { who: null, en: "Outside the window, the town melted into gold, then into darkness, and finally into a sky full of unfamiliar stars.", ja: "窓の外で、町は金色に溶け、やがて暗闇になり、最後には見たことのない星でいっぱいの空に変わった。" },
  { who: "conductor", en: "\"Before we arrive, I must check your ticket. Here, a ticket is a memory. Show me that yours is real.\"", ja: "「到着の前に、切符を拝見します。ここでは、切符とは記憶のこと。あなたの記憶が本物だと示してください。」" },
  { battle: { name: "Ticket Check", ja: "検札" }, vocab: 1, qs: [
    { en: "Why was Ren holding the photograph?", ja: "レンはなぜ写真を持っていた？", opts: [["He wanted to sell it.", "売りたかったから。"], ["It was the only proof of his sister.", "妹がいた唯一の証だったから。"], ["He found it on the bench.", "ベンチで拾ったから。"], ["The conductor gave it to him.", "車掌にもらったから。"]], a: 1, tip: "ほかの人はみんな妹を忘れている。写真は、妹がいたことを示す数少ないもの。" },
    { en: "What happened to Mio's room?", ja: "ミオの部屋はどうなった？", opts: [["It became a storage room.", "物置になった。"], ["It was locked.", "鍵がかけられた。"], ["Ren moved into it.", "レンが使うようになった。"], ["It was destroyed.", "壊された。"]], a: 0, tip: "\"Her room was now used for storage.\" storage＝保管、物置。" }
  ] },
  { who: "conductor", en: "\"Very well. Your memory is clear and strong. Welcome to Aster, the land of forgotten things.\"", ja: "「けっこう。あなたの記憶ははっきりしていて、強い。ようこそアスターへ。忘れられたものたちの国へ。」" },
  { end: true }
] },

/* ───────────────────────── 第1章 ───────────────────────── */
{ id: "c1", title: "Chapter 1: The Village That Forgets", ja: "第1章　忘れていく村", nodes: [
  { bg: "village", who: null, en: "When Ren woke up, he was lying on a stone road in the middle of a quiet village.", ja: "目を覚ますと、レンは静かな村の真ん中で、石畳の道に横たわっていた。" },
  { who: null, en: "The sky was clear and the trees were green, but something about the place felt wrong.", ja: "空は晴れ、木々は緑だった。でも、この場所の何かがおかしい気がした。" },
  { who: "baker", en: "\"Good morning! Would you like some bread? It costs... it costs... I'm sorry, I can't seem to remember.\"", ja: "「おはよう！パンはいかが？お値段は……ええと……ごめんなさい、どうしても思い出せなくて。」" },
  { who: null, en: "Nearby, two children were playing together. Suddenly, one of them stopped and stared at the other.", ja: "近くで、二人の子どもがいっしょに遊んでいた。突然、ひとりが手を止めて、もうひとりをじっと見つめた。" },
  { who: "child", en: "\"Excuse me... who are you? Why am I holding your hand?\"", ja: "「ねえ……きみ、だれ？なんでぼく、きみと手をつないでるの？」" },
  { who: "voice", en: "\"Don't be scared. It happens every day now. People lose a little more of themselves each morning.\"", ja: "「こわがらないで。今では毎日起きていることなの。人は毎朝、自分を少しずつ失っていくの。」" },
  { who: null, en: "A girl about Ren's age was standing behind him. She was holding a small lantern shaped like an open book.", ja: "レンと同じくらいの年の少女が、うしろに立っていた。開いた本の形をした小さなランタンを持っている。" },
  { face: "smile", who: "lina", en: "\"I'm Lina, an apprentice at the Great Library of Aster. And you... you're not from here, are you?\"", ja: "「わたしはリナ。アスター大図書館の見習いよ。それにあなた……ここの人じゃないでしょう？」" },
  { face: "surprised", who: "ren", en: "\"How did you know?\"", ja: "「どうしてわかった？」" },
  { face: "smile", who: "lina", en: "\"Your memory is shining. I can see it in my lantern. People here have lost that kind of light.\"", ja: "「あなたの記憶が光ってるの。わたしのランタンに映って見える。ここの人たちは、もうそういう光をなくしてしまったから。」" },
  { who: null, en: "Ren showed her the photograph and explained everything: his sister, the faceless picture, and the train with no number.", ja: "レンは写真を見せて、すべてを説明した。妹のこと、顔の消えた写真のこと、そして番号のない列車のこと。" },
  { who: "lina", en: "\"Then she might be in Aster. Everything the world forgets eventually comes here, whether it is an object, a place, or a person.\"", ja: "「それなら、彼女はアスターにいるかもしれない。世界が忘れたものは、物でも場所でも人でも、いずれはここにたどり着くの。」" },
  { face: "sad", who: "lina", en: "\"But Aster is in danger, too. A year ago, something we call the Fading began. Memories turn into gray dust and simply blow away.\"", ja: "「でも、アスターも危ないの。1年前、わたしたちが『色あせ』と呼んでいるものが始まった。記憶が灰色の粉になって、そのまま吹き飛んでしまうの。」" },
  { face: "surprised", who: "ren", en: "\"A year ago... That's exactly when Mio disappeared.\"", ja: "「1年前……ちょうどミオが消えたときだ。」" },
  { who: "lina", en: "\"Then perhaps the two are connected. Come with me. Elder Bram knows more about the Fading than anyone.\"", ja: "「なら、その二つはつながっているのかもしれない。いっしょに来て。ブラム長老なら、色あせについてだれよりもくわしいわ。」" },
  { bg: "cellar", who: null, en: "The elder's house had a cellar lit by a single torch. An old man was sitting in the corner, holding a wooden box tightly.", ja: "長老の家には、たいまつ一本で照らされた地下室があった。老人が隅に座って、木の箱をしっかりと抱えていた。" },
  { who: "elder", en: "\"Lina? Is that you? I put something precious in this box, but I can't recall what it was.\"", ja: "「リナか？わしはこの箱に大切なものを入れたのじゃが、それが何だったか思い出せんのだ。」" },
  { who: "lina", en: "\"Elder, please try. We need to know where the Fading started.\"", ja: "「長老、思い出してみて。色あせがどこで始まったのか、知る必要があるの。」" },
  { who: null, en: "Before the old man could answer, the torch flickered. The shadows on the wall began to move by themselves.", ja: "老人が答える前に、たいまつの火がゆらいだ。壁の影が、ひとりでに動き始めた。" },
  { face: "surprised", who: "lina", en: "\"A Hollow! It's a monster made from abandoned memories. Ren, stay behind me!\"", ja: "「ホロウよ！捨てられた記憶から生まれた化け物。レン、わたしのうしろに！」" },
  { who: "ren", en: "\"No way. I'm not going to stand behind anyone while you fight alone.\"", ja: "「冗談じゃない。きみがひとりで戦ってるのに、だれかのうしろに隠れてなんかいられるか。」" },
  { who: "lina", en: "\"Then listen. Hollows are weak against true words. Answer what they ask with the right meaning, and they will lose their shape.\"", ja: "「じゃあ聞いて。ホロウは本当の言葉に弱いの。問いかけに正しい意味で答えれば、形を保てなくなる。」" },
  { battle: { name: "Cellar Hollow", ja: "地下室のホロウ", foe: "hollow", drop: 1 }, vocab: 2, qs: [
    { en: "Why couldn't the baker tell Ren the price of the bread?", ja: "パン屋はなぜパンの値段を言えなかった？", opts: [["She did not want to sell it.", "売りたくなかったから。"], ["She had forgotten it.", "忘れてしまったから。"], ["The bread was free.", "パンは無料だったから。"], ["Ren had no money.", "レンがお金を持っていなかったから。"]], a: 1, tip: "\"I can't seem to remember.\" can't seem to ～＝どうしても～できないようだ。" },
    { en: "According to Lina, what happens to everything the world forgets?", ja: "リナによると、世界が忘れたものはどうなる？", opts: [["It disappears forever.", "永遠に消える。"], ["It eventually comes to Aster.", "いずれアスターにやって来る。"], ["It turns into a train.", "列車に変わる。"], ["It goes back to its owner.", "持ち主のもとに戻る。"]], a: 1, tip: "eventually＝最終的に、いずれは。" }
  ] },
  { who: null, en: "The shadow let out a long sigh and broke into gray dust. For a moment, the cellar was silent.", ja: "影は長いため息をつき、灰色の粉になって崩れた。しばらくのあいだ、地下室は静まり返っていた。" },
  { who: null, en: "Then the elder slowly opened the wooden box. Inside was a tiny pair of children's shoes.", ja: "やがて長老は、ゆっくりと木の箱を開けた。中には小さな子ども用の靴が入っていた。" },
  { who: "elder", en: "\"These belonged to my grandson... I remember now. He used to run to me every evening, laughing.\"", ja: "「これは孫の靴じゃ……今、思い出した。あの子は毎晩、笑いながらわしのところへ駆けてきたものじゃ。」" },
  { who: "elder", en: "\"I would rather feel this pain than lose him again. Thank you, young man.\"", ja: "「もう一度あの子を失うくらいなら、この痛みを感じているほうがいい。ありがとう、若いの。」" },
  { who: "elder", en: "\"The Fading started at the old shrine in the Whispering Forest. A knight guards it now, but he no longer remembers whom he serves.\"", ja: "「色あせは、ささやきの森の古いほこらで始まった。今は騎士がそこを守っておるが、自分がだれに仕えておるのか、もう覚えてはおらん。」" },
  { bg: "cg_fountain", who: null, en: "That night, Ren and Lina sat by the fountain in the empty square.", ja: "その夜、レンとリナは、だれもいない広場の噴水のそばに座っていた。" },
  { face: "sad", who: "lina", en: "\"Can I ask you something? Remembering your sister must hurt. Why don't you just let her go?\"", ja: "「ひとつ聞いてもいい？妹さんを覚えているのは、つらいはずよね。どうして手放してしまわないの？」" },
  { choice: { en: "How does Ren answer?", ja: "レンはどう答える？" }, opts: [
    { en: "\"Because if I forget her too, she will really be gone.\"", ja: "「俺まで忘れたら、あいつは本当にいなくなってしまうから。」", go: "c1a", flag: "promise" },
    { en: "\"I tried. But my heart refused to let her go.\"", ja: "「やってみたさ。でも、心がどうしても手放そうとしなかった。」", go: "c1b" }
  ] },
  { label: "c1a" },
  { face: "smile", who: "lina", en: "\"...Then I'll help you keep her. That's a promise.\"", ja: "「……なら、わたしが手伝う。彼女を失わないように。約束する。」" },
  { go: "c1end" },
  { label: "c1b" },
  { face: "smile", who: "lina", en: "\"Hearts are stubborn like that. I think yours is right.\"", ja: "「心って、そういうところが頑固なのよね。でも、あなたの心は正しいと思う。」" },
  { label: "c1end" },
  { bg: "village_night", who: null, en: "Lina's lantern flickered for a moment, as if it were tired. She quickly covered it with her sleeve.", ja: "リナのランタンが、疲れたように一瞬ゆらいだ。彼女はすぐに袖でそれを隠した。" },
  { end: true }
] },

/* ───────────────────────── 第2章 ───────────────────────── */
{ id: "c2", title: "Chapter 2: Ruins of the Whispering Forest", ja: "第2章　ささやきの森の遺跡", nodes: [
  { bg: "forest", who: null, en: "Deep in the forest stood the remains of an ancient shrine, covered with moss and climbing plants.", ja: "森の奥深くに、苔とつる草におおわれた古いほこらの跡が立っていた。" },
  { who: null, en: "As they walked, the leaves seemed to whisper words in a language Ren almost understood.", ja: "歩いていると、木の葉がささやいているように聞こえた。レンにはほとんどわかりそうな言葉で。" },
  { who: "lina", en: "\"The trees are repeating memories that people have abandoned. Try not to listen too closely, or you might get lost in them.\"", ja: "「木々は、人々が捨てた記憶をくり返しているの。あまり聞き入らないで。迷いこんでしまうかもしれないから。」" },
  { face: "sad", who: "voice", en: "\"Ren... Don't look for me... It's better this way...\"", ja: "「レン……わたしを探さないで……このほうがいいの……」" },
  { face: "surprised", who: "ren", en: "\"Mio? Mio! Was that you?\"", ja: "「ミオ？ミオ！今のはおまえか？」" },
  { face: "surprised", who: "lina", en: "\"Ren, wait! The forest imitates voices to confuse travelers!\"", ja: "「レン、待って！森は旅人をまどわすために声をまねるのよ！」" },
  { choice: { en: "What does Ren do?", ja: "レンはどうする？" }, opts: [
    { en: "Run toward the voice.", ja: "声のほうへ走る。", go: "run" },
    { en: "Stop and trust Lina.", ja: "立ち止まって、リナを信じる。", go: "trust", flag: "trust" }
  ] },
  { label: "run" },
  { who: null, en: "Ren ran between the trees until his breath ran out. There was no one there, only an old ribbon caught on a branch.", ja: "レンは息が切れるまで木々のあいだを走った。だれもいなかった。枝に古いリボンが引っかかっているだけだった。" },
  { who: null, en: "He recognized it at once. It was the blue ribbon he had given Mio on her tenth birthday.", ja: "彼にはすぐにわかった。ミオの10歳の誕生日に、彼が贈った青いリボンだった。", flag: "ribbon" },
  { face: "sad", who: "lina", en: "\"Ren! Don't ever run off like that again... But that ribbon proves she really came this way.\"", ja: "「レン！二度とあんなふうに走っていかないで……でも、そのリボンは、彼女が本当にこの道を通った証拠ね。」" },
  { go: "gate" },
  { label: "trust" },
  { who: null, en: "Ren clenched his fists and stayed where he was. Slowly, the voice faded into the wind.", ja: "レンはこぶしを握りしめ、その場にとどまった。声はゆっくりと風の中に消えていった。" },
  { face: "smile", who: "lina", en: "\"Thank you for trusting me. I know how much you wanted to follow it.\"", ja: "「信じてくれてありがとう。あの声を追いかけたかった気持ち、よくわかる。」" },
  { label: "gate" },
  { bg: "ruins", who: null, en: "At the center of the ruins was a dark archway. In front of it stood a knight in rusted armor, holding a broken sword.", ja: "遺跡の中心に、暗いアーチがあった。その前に、さびた鎧の騎士が折れた剣を持って立っていた。" },
  { who: "knight", en: "\"Stop. I was ordered to protect this place. No one may pass.\"", ja: "「止まれ。わたしはこの場所を守るよう命じられた。だれも通さぬ。」" },
  { who: "lina", en: "\"Who gave you that order, Sir Knight?\"", ja: "「騎士さま、その命令はだれから受けたのですか？」" },
  { who: "knight", en: "\"Who...? I... I do not know. I only know that I must not fail again.\"", ja: "「だれ……？わたしは……わからぬ。ただ、二度と失敗してはならぬ、それだけはわかる。」" },
  { who: "ren", en: "\"Again? Then you failed someone before. Who was it?\"", ja: "「二度と？じゃあ、前にだれかを守れなかったんだな。それはだれだ？」" },
  { who: null, en: "The knight's helmet shook violently. Gray dust poured out of the gaps in his armor.", ja: "騎士のかぶとが激しく揺れた。鎧のすき間から、灰色の粉があふれ出した。" },
  { who: "knight", en: "\"Do not ask me that! Leave, or I will make you forget your own name!\"", ja: "「それを聞くな！立ち去れ。さもなくば、おまえ自身の名前を忘れさせてやる！」" },
  { battle: { name: "The Hollow Knight", ja: "空ろの騎士", boss: true, foe: "hknight", drop: 13 }, vocab: 3, qs: [
    { en: "Why did Lina tell Ren not to listen to the trees too closely?", ja: "リナはなぜ、木々の声に聞き入らないように言った？", opts: [["The trees were dangerous animals.", "木々が危険な動物だったから。"], ["He might get lost in abandoned memories.", "捨てられた記憶の中で迷うかもしれないから。"], ["The trees were telling lies about Mio.", "木々がミオについてうそをついていたから。"], ["They had no time to rest.", "休む時間がなかったから。"]], a: 1, tip: "\"or you might get lost in them\" ＝ さもないと、その中で迷うかもしれない。命令文＋or は「さもないと」。" },
    { en: "What does the knight know for certain?", ja: "騎士がはっきりわかっていることは？", opts: [["The name of his king.", "王の名前。"], ["Where the Fading began.", "色あせが始まった場所。"], ["That he must not fail again.", "二度と失敗してはならないこと。"], ["Who Ren is.", "レンがだれか。"]], a: 2, tip: "\"I only know that I must not fail again.\" only know ＝それしかわからない。" },
    { en: "In \"Gray dust poured out of the gaps,\" the word \"poured\" is closest to ___.", ja: "\"poured\" にいちばん近い意味は？", opts: [["flowed out", "流れ出た"], ["froze", "凍った"], ["rose slowly", "ゆっくり上がった"], ["disappeared", "消えた"]], a: 0, tip: "pour＝注ぐ、どっと流れ出る。" }
  ] },
  { who: null, en: "The broken sword fell from the knight's hand. He dropped to one knee, and his voice became calm and human.", ja: "折れた剣が騎士の手から落ちた。彼は片ひざをつき、その声は落ち着いた、人間らしいものになった。" },
  { who: "knight", en: "\"Now I remember. I served a young girl who came here a year ago. She was crying, and she asked me to guard the door so that no one would follow her.\"", ja: "「今、思い出した。わたしは1年前ここに来た少女に仕えていた。彼女は泣いていて、だれも追ってこないよう、扉を守ってほしいとわたしに頼んだのだ。」" },
  { who: "ren", en: "\"A girl... about this tall? With a quiet voice?\"", ja: "「少女……このくらいの背の？静かな声の？」" },
  { if: "ribbon", go: "kribbon" },
  { who: "knight", en: "\"Yes. She said her brother was the only one who would keep searching for her, and that she could not bear to be found.\"", ja: "「そうだ。彼女は言った。自分を探し続けるのは兄だけだろう、そして、見つけられることには耐えられない、と。」" },
  { go: "kend" },
  { label: "kribbon" },
  { who: "knight", en: "\"Yes... she wore a blue ribbon like the one in your hand. She said her brother gave it to her, and that she could not bear to be found by him.\"", ja: "「ああ……きみが持っているような青いリボンをつけていた。兄にもらったのだと言っていた。そして、その兄に見つけられることには耐えられない、と。」" },
  { label: "kend" },
  { face: "sad", who: "ren", en: "\"Why? Why would she run away from me?\"", ja: "「なぜだ？なぜ俺から逃げなきゃいけないんだ？」" },
  { who: "knight", en: "\"That, I cannot answer. But she went toward the Crystal Caves, and then to the capital. Please... protect her better than I did.\"", ja: "「それには答えられぬ。だが彼女は水晶の洞窟へ、そして王都へ向かった。どうか……わたしよりも、うまく彼女を守ってやってくれ。」" },
  { bg: "cg_knight", who: null, en: "The knight smiled for the first time, and his armor turned into soft light that rose slowly into the trees.", ja: "騎士は初めてほほえんだ。そして彼の鎧は、やわらかな光になって、ゆっくりと木々のあいだへ昇っていった。" },
  { who: null, en: "Where he had been kneeling, a small crystal was left on the ground. Inside it, a faint image of a girl was walking away.", ja: "彼がひざをついていた場所に、小さな水晶が残されていた。その中では、少女のかすかな姿が、遠ざかるように歩いていた。" },
  { face: "sad", who: "lina", en: "\"A Memory Shard. It holds a piece of someone's past. Ren... I think it's hers.\"", ja: "「記憶のかけらよ。だれかの過去のひとかけらが入ってる。レン……これ、彼女のものだと思う。」" },
  { if: "trust", go: "c2trust" },
  { go: "c2fin" },
  { label: "c2trust" },
  { face: "smile", who: "lina", en: "\"And Ren... back in the forest, you chose to trust me. I won't forget that.\"", ja: "「それとね、レン……森で、あなたはわたしを信じてくれた。そのこと、忘れないから。」" },
  { label: "c2fin" },
  { who: "ren", en: "\"She didn't vanish by accident. She left on purpose... and I'm going to find out why.\"", ja: "「あいつは偶然消えたんじゃない。自分の意志で去ったんだ……その理由を、俺は必ず突き止める。」" },
  { end: true }
] }
];

/* ===== モンスターとアイテム（絵はモケモさんの素材。minecraft/private/rpg_mon・rpg_item、公開しない） ===== */
const RPG_MON_NAMES = ["", "Drool Slime", "Shadow Bat", "Ash Wolf", "Skull Bull", "Chest Mimic", "Storm Wraith", "Iron Gargoyle", "Moss Imp", "Shell Goblin", "Spine Beetle",
  "Deep Kraken", "Gear Spider", "Frost Shark", "Void Jelly", "Jade Wyvern", "Crystal Fang", "Bubble Orb", "Ember Totem", "Gift Golem", "Frosted Wing",
  "Leaf Sprite", "Watcher Owl", "Vine Serpent", "Ruby Heart", "Fire Lizard", "Axe Boar", "Plume Griffin", "Stone Elephant", "Hat Mole", "Mint Ghost",
  "Rust Tank", "Cap Rabbit", "Thorn Hedgehog", "Wind Eel", "Cloud Toad", "Rock Owl", "Azure Drake", "Lava Toad", "Tide Jelly", "Magma Slime",
  "Root Witch", "Gator Frog", "Mushroom Sage", "Wave Spirit", "Bloom Turtle", "Stump Ent", "Petal Fairy", "Garden Ogre", "Violet Hydra", "Pig Brute",
  "Little Ghost", "Blue Raven", "Mud Dome", "Armor Crab", "Maw Plant", "Gulp Fish", "Moss Lizard", "Leaf Mantis", "Bandage Bunny", "Red Demon",
  "Phantom Weaver", "Thunder Moth", "Mushroom Mage", "Crow Knight", "Elder Treant", "Star Bear", "Gold Whale", "Glass Wolf", "Lantern Fish", "Clay Golem",
  "Cinder Cat", "Night Drake", "Drill Snail", "Bone Priestess", "Frost Wisp", "Shell Hermit", "Ember Worm", "Moss Caterpillar", "Neon Mantis", "Crimson Beast",
  "Pine Frog King", "Ice Serpent", "Rose Dryad", "Emerald Gargoyle", "Blade Lizard", "Moon Witch", "Flame Tail", "Blue Dragon", "Horn Beetle", "Vine Kraken",
  "Twin Toad", "Flame Bird", "Crystal Monolith", "Frost Golem", "Scale Beast", "Fox Kit", "Rock Slug", "Bell Camel", "Iron Knight", "Thunder Lion",
  "Glacier Titan", "Clockwork Mask", "Hammer Bear", "Scarecrow", "Puppet Doll", "War Drum", "Fluff Beast", "Signal Head", "Basket Cat", "Carrot Rabbit"];
const RPG_ITEMS = {
  1: { name: "Healing Herb", ja: "薬草", use: "戦いでハートを1つ回復できる" },
  13: { name: "Memory Shard", ja: "記憶のかけら", use: "だれかの過去が少しだけ見える" },
  25: { name: "White Feather", ja: "白い羽", use: "軽くて、ほんのり温かい" },
  41: { name: "Field Carrot", ja: "畑のにんじん", use: "甘い。村の子どもの好物" },
  60: { name: "Old Branch", ja: "古い枝", use: "ささやきの森の枝。かすかに声がする" },
  73: { name: "Beast Skull", ja: "獣の頭骨", use: "強い魔物を倒したあかし" }
};

/* ===== 『Aster Ⅰ』第3章〜第12章と終章（オリジナル） =====
   章の中は { label: "cN_xxx" } で場面に区切ってある（game_data.js の GSCENES が切り出して流す）。
   ミオが消えた理由：親友のハルを事故で亡くし、「自分のせいだ」と思いつめた。だれも自分のことで悲しまないように、
   世界から自分を消してほしいと願った。その願いがアスターに届き、彼女は「忘却の女王」になった。彼女の悲しみが「色あせ」を広げている。
   リナの秘密：リナ自身も、ずっと昔に元の世界から忘れられた人。ランタンは自分の記憶を燃やして光っている。最後に、その光で皆の記憶を取り戻す。 */
Object.assign(RPG_CAST, {
  garo: { name: "Garo", ja: "ガロ", face: "garo" },
  ella: { name: "Ella", ja: "エラ", face: "ella" },
  king: { name: "King Aldric", ja: "アルドリック王", face: "king" },
  captain: { name: "Captain Varos", ja: "ヴァロス隊長" },
  herald: { name: "The Gray Herald", ja: "灰色の使者" },
  sailor: { name: "Old Sailor", ja: "老水夫" },
  queen: { name: "Queen of Oblivion", ja: "忘却の女王", face: "queen" }
});

RPG_CHAPTERS.push(
/* ───────────────────────── 第3章 ───────────────────────── */
{ id: "c3", title: "Chapter 3: The Crystal Caves", ja: "第3章　水晶の洞窟", nodes: [
  { label: "c3_enter" },
  { bg: "cave", who: null, en: "Behind the ruined gate, a tunnel led deep into the mountain. The walls were covered with crystals that glowed a pale blue.", ja: "崩れた門の奥には、山の深くへ続くトンネルがあった。壁は青白く光る水晶でおおわれていた。" },
  { who: "lina", face: "surprised", en: "\"These are memory crystals. When people forget something, the memory sinks into the earth and slowly turns to stone.\"", ja: "「これは記憶の水晶よ。人が何かを忘れると、その記憶は地面にしみこんで、ゆっくり石になるの。」" },
  { who: "ren", en: "\"So this whole cave is made of things people have forgotten?\"", ja: "「じゃあ、この洞窟全部が、人が忘れたものでできてるのか？」" },
  { who: "lina", face: "sad", en: "\"Yes. Somewhere in here, there may even be a memory of your sister.\"", ja: "「そう。このどこかに、妹さんの記憶だってあるかもしれない。」" },
  { label: "c3_camp" },
  { who: null, en: "In a wide chamber, an old dwarf was swinging a pickaxe at the wall. Next to him lay a pile of crystals and a half-finished traveling coat.", ja: "広い空洞で、年老いたドワーフが壁にツルハシを振るっていた。そばには水晶の山と、作りかけの旅の上着が置いてあった。" },
  { who: "garo", en: "\"Visitors? Hmph. If you've come to steal crystals, you'll have to get past my axe first.\"", ja: "「客か？ふん。水晶を盗みに来たのなら、まずはわしの斧を越えてもらおうか。」" },
  { who: "lina", en: "\"We're not thieves. We're looking for a girl who passed through here a year ago.\"", ja: "「わたしたちは泥棒じゃありません。1年前にここを通った女の子を探しているんです。」" },
  { who: "garo", en: "\"A girl...? There was one. She cried in front of the deepest crystal for a whole night. I couldn't stand it, so I gave her my lamp.\"", ja: "「女の子……？いたな。いちばん奥の水晶の前で、ひと晩じゅう泣いておった。見ていられなくて、わしのランプを貸してやったんじゃ。」" },
  { who: "ren", face: "surprised", en: "\"That has to be Mio! Where did she go?\"", ja: "「それ、ミオにちがいない！どこへ行ったんだ？」" },
  { who: "garo", en: "\"Deeper. Toward the Heart Crystal, where the oldest memories sleep. But a guardian lives there now, and it attacks anyone who comes near.\"", ja: "「もっと奥じゃ。いちばん古い記憶が眠る『心臓の水晶』のほうへな。だが今はそこに番人がいて、近づく者をだれでも襲う。」" },
  { who: "ren", en: "\"Then I'll go anyway.\"", ja: "「それでも行く。」" },
  { who: "garo", en: "\"...You remind me of someone. I can't remember who. Bah. Fine, I'll come with you. Somebody has to keep you two alive.\"", ja: "「……おまえを見ていると、だれかを思い出す。だれだったかは思い出せんが。ちっ。いいだろう、ついていってやる。だれかがおまえたちを死なせんようにせねばな。」" },
  { who: null, en: "Garo picked up his axe and the unfinished coat. He folded the coat carefully, as if it were precious, and put it in his bag.", ja: "ガロは斧と、作りかけの上着を手に取った。上着を大切なもののようにていねいにたたんで、袋にしまった。", flag: "garo_joined" },
  { label: "c3_boss" },
  { who: null, en: "At the bottom of the cave stood a giant crystal shaped like a beating heart. In front of it, the ice began to move and rise.", ja: "洞窟の底には、脈打つ心臓のような形の巨大な水晶があった。その前で、氷が動き、立ち上がり始めた。" },
  { who: "garo", en: "\"The guardian! Stay sharp, both of you!\"", ja: "「番人だ！ふたりとも、気を抜くな！」" },
  { battle: { name: "Glacier Titan", ja: "氷河の巨人", mon: 101, boss: true }, vocab: 2, qs: [] },
  { who: null, en: "The titan cracked and collapsed. In the falling ice, Ren's school uniform had been torn to pieces.", ja: "巨人はひび割れ、崩れ落ちた。降りそそぐ氷の中で、レンの学生服はぼろぼろに裂けていた。" },
  { who: "garo", en: "\"Your clothes are ruined. Here... take this coat. I was making it for someone, but I can't remember who it was for.\"", ja: "「服がだめになったな。ほれ……この上着を着ろ。だれかのために作っていたんじゃが、それがだれだったか思い出せんのじゃ。」" },
  { who: null, en: "When Ren put on the coat, the Heart Crystal shone. Inside it, images floated: a small girl laughing on Garo's shoulders.", ja: "レンが上着をはおると、心臓の水晶が輝いた。その中に映像が浮かんだ。ガロの肩車で笑う、小さな女の子の姿だった。", flag: "ren_coat" },
  { who: "garo", en: "\"...Ella. My daughter, Ella. How could I have forgotten you?\"", ja: "「……エラ。わしの娘、エラじゃ。どうして、おまえを忘れておったんじゃ。」" },
  { who: "garo", en: "\"She left for the capital years ago to work at the Great Library. I promised I'd finish this coat before she came home.\"", ja: "「何年も前に、大図書館で働くために王都へ行ったんじゃ。あの子が帰ってくるまでに、この上着を仕上げると約束したのに。」" },
  { who: "lina", face: "sad", en: "\"Then let's go to the capital together. Your daughter and Ren's sister may both be there.\"", ja: "「なら、いっしょに王都へ行きましょう。娘さんも、レンの妹さんも、きっとそこにいるわ。」" },
  { who: null, en: "Lina smiled, but her lantern flickered again. This time, for a moment, it went completely dark.", ja: "リナはほほえんだ。でもランタンがまたゆらいだ。今度は一瞬、完全に消えてしまった。" },
  { end: true }
] },

/* ───────────────────────── 第4章 ───────────────────────── */
{ id: "c4", title: "Chapter 4: Under the Capital", ja: "第4章　王都の地下水路", nodes: [
  { label: "c4_enter" },
  { bg: "canal", who: null, en: "The gates of the capital were shut. Guards turned away everyone except people who came to give up their memories.", ja: "王都の門は閉ざされていた。衛兵たちは、記憶を差し出しに来た人以外は、だれも中へ入れなかった。" },
  { who: "garo", en: "\"There's an old waterway under the walls. Miners like me used it to carry crystals into the city.\"", ja: "「城壁の下に古い水路がある。わしら鉱夫が、水晶を街へ運ぶのに使っておった道じゃ。」" },
  { who: null, en: "The waterway was dark and cold. Water dripped from the ceiling, and the sound echoed endlessly.", ja: "水路は暗く、冷たかった。天井から水がしたたり、その音がいつまでも響いていた。" },
  { label: "c4_mid" },
  { who: "ren", en: "\"Lina, your lantern went out back in the cave. What's happening to it?\"", ja: "「リナ、洞窟でランタンが消えたよな。あれ、どうなってるんだ？」" },
  { who: "lina", face: "sad", en: "\"...It's fine. It just gets tired sometimes, like people do.\"", ja: "「……大丈夫。ときどき疲れるだけ。人と同じよ。」" },
  { choice: { en: "What does Ren say?", ja: "レンはどう言う？" }, opts: [
    { en: "\"You're lying. Tell me the truth.\"", ja: "「うそだな。本当のことを言ってくれ。」", go: "c4_truth", flag: "pressed" },
    { en: "\"Okay. But don't push yourself.\"", ja: "「わかった。でも、無理はするなよ。」", go: "c4_soft" }
  ] },
  { label: "c4_truth" },
  { who: "lina", face: "sad", en: "\"...The lantern burns my own memories to make light. Every time I use it, I lose a little of who I am.\"", ja: "「……このランタンは、わたし自身の記憶を燃やして光るの。使うたびに、わたしは自分を少しずつ失っていく。」" },
  { who: "ren", face: "surprised", en: "\"Then stop using it! I don't want you to disappear for my sake!\"", ja: "「じゃあ使うのをやめろ！俺のために、きみが消えるなんて嫌だ！」" },
  { who: "lina", face: "smile", en: "\"I chose this myself, Ren. Please let me keep my promise.\"", ja: "「これは自分で選んだことなの、レン。お願い、約束を守らせて。」" },
  { go: "c4_on" },
  { label: "c4_soft" },
  { who: "lina", face: "smile", en: "\"Thank you. I'll tell you everything someday. Just not yet.\"", ja: "「ありがとう。いつか全部話すね。でも、今はまだ。」" },
  { label: "c4_on" },
  { label: "c4_boss" },
  { who: null, en: "Near the exit, the water began to swirl. Long arms rose from the dark water and blocked the way.", ja: "出口の近くで、水が渦を巻き始めた。暗い水の中から長い腕が伸びて、行く手をふさいだ。" },
  { who: "garo", en: "\"The beast of the waterway! It swallows anything that falls into the canal!\"", ja: "「水路の怪物じゃ！水路に落ちたものは、なんでも飲みこんでしまう！」" },
  { battle: { name: "Canal Kraken", ja: "水路のクラーケン", mon: 11, boss: true }, vocab: 2, qs: [] },
  { who: null, en: "The kraken sank back into the water. A ladder led up to a grate, and through it they could see the white towers of the capital.", ja: "クラーケンは水の中へ沈んでいった。はしごが格子へと続いていて、そのすき間から王都の白い塔が見えた。" },
  { end: true }
] },

/* ───────────────────────── 第5章 ───────────────────────── */
{ id: "c5", title: "Chapter 5: The White Castle", ja: "第5章　白い城", nodes: [
  { label: "c5_enter" },
  { bg: "castle", who: null, en: "The capital was beautiful and silent. People walked slowly, smiling, with empty eyes.", ja: "王都は美しく、静まり返っていた。人々はゆっくりと歩き、ほほえんでいたが、その目はうつろだった。" },
  { who: "ren", en: "\"Why does everyone look so happy?\"", ja: "「なんでみんな、あんなに幸せそうなんだ？」" },
  { who: "lina", face: "sad", en: "\"Because they gave away their painful memories. The King's decree says that forgetting is mercy.\"", ja: "「つらい記憶を差し出したからよ。王の布告では、忘れることこそ慈悲なんですって。」" },
  { who: "garo", en: "\"Mercy? A man who forgets his own daughter isn't saved. He's just empty.\"", ja: "「慈悲じゃと？自分の娘を忘れた男は、救われてなどおらん。ただ、からっぽなだけじゃ。」" },
  { who: "lina", en: "\"Let's get ready before we go to the castle. There are good shops in this city.\"", ja: "「城へ行く前に、準備をしましょう。この街にはいいお店があるわ。」" },
  { label: "c5_boss" },
  { bg: "hall", who: null, en: "In the great hall of the White Castle, King Aldric sat on his throne. His face was calm, like a lake with no wind.", ja: "白い城の大広間で、アルドリック王は玉座に座っていた。その顔は、風のない湖のように静かだった。" },
  { who: "king", en: "\"Travelers. I heard you are searching for a girl. Why carry such a heavy memory? Let it go, and you will finally be at peace.\"", ja: "「旅の者たちよ。少女を探しているそうだな。なぜそのように重い記憶を背負う？手放せば、ようやく安らぎが得られるのだ。」" },
  { who: "ren", en: "\"You're the one who ordered people to forget!\"", ja: "「人に忘れろと命じたのは、あんただろ！」" },
  { who: "king", en: "\"I lost my queen many years ago. For years, every morning hurt. Then a girl in white offered to take my grief away. I accepted.\"", ja: "「わたしは何年も前に王妃を亡くした。何年も、毎朝がつらかった。そこへ白い服の少女が、悲しみを持っていってあげると申し出た。わたしは受け入れた。」" },
  { who: "king", en: "\"Now I can't even remember her face. And I feel... nothing at all. Isn't that wonderful?\"", ja: "「今では王妃の顔さえ思い出せぬ。そして、何も……何も感じない。すばらしいことではないか？」" },
  { choice: { en: "How does Ren answer the King?", ja: "レンは王にどう答える？" }, opts: [
    { en: "\"That isn't peace. You just gave up loving her.\"", ja: "「それは安らぎじゃない。あんたは、彼女を愛するのをやめただけだ。」", go: "c5_fight", flag: "told_king" },
    { en: "\"Where is the girl in white?\"", ja: "「白い服の少女はどこにいる？」", go: "c5_fight" }
  ] },
  { label: "c5_fight" },
  { who: "king", en: "\"...Captain Varos. These travelers are disturbing the peace. Take their memories.\"", ja: "「……ヴァロス隊長。この旅人たちは安らぎを乱している。記憶を奪え。」" },
  { who: "captain", en: "\"Yes, Your Majesty. Forgive me, travelers. Orders are orders.\"", ja: "「はっ、陛下。許せ、旅人よ。命令は命令だ。」" },
  { battle: { name: "Captain Varos", ja: "ヴァロス隊長", mon: 64, boss: true }, vocab: 2, qs: [] },
  { who: "captain", en: "\"...Strange. When your sword hit my armor, I remembered my mother's voice. I had forgotten it.\"", ja: "「……ふしぎだ。おまえの剣がわたしの鎧に当たったとき、母の声を思い出した。忘れていたのに。」" },
  { if: "told_king", go: "c5_king" },
  { who: "king", en: "\"Enough. Leave my castle. ...Go, before I change my mind.\"", ja: "「もうよい。城から去れ。……行け。わたしの気が変わらぬうちに。」" },
  { go: "c5_out" },
  { label: "c5_king" },
  { who: "king", en: "\"\"You just gave up loving her\"... Those words hurt. Why do they hurt, if I feel nothing?\"", ja: "「『彼女を愛するのをやめただけだ』……その言葉が痛む。何も感じぬはずなのに、なぜ痛むのだ。」" },
  { label: "c5_out" },
  { who: "lina", en: "\"The girl in white went to the Hall of Lanterns, deep inside the castle. I'm sure of it.\"", ja: "「白い服の少女は、城の奥の『灯の回廊』へ行ったはずよ。まちがいない。」" },
  { end: true }
] },

/* ───────────────────────── 第6章 ───────────────────────── */
{ id: "c6", title: "Chapter 6: The Hall of Lanterns", ja: "第6章　灯の回廊", nodes: [
  { label: "c6_enter" },
  { bg: "night_hall", who: null, en: "The Hall of Lanterns was a long corridor lit by thousands of tiny flames. Each flame was a memory someone had given up.", ja: "灯の回廊は、何千もの小さな炎に照らされた長い廊下だった。炎のひとつひとつが、だれかが手放した記憶だった。" },
  { who: "garo", en: "\"So many... Is Ella's memory of me burning here too?\"", ja: "「こんなに……。エラがわしを覚えていた記憶も、ここで燃えておるのか。」" },
  { label: "c6_mid" },
  { who: null, en: "At the end of the corridor, a pale figure appeared. It was a girl with a blue ribbon, but she was transparent, like a reflection on glass.", ja: "廊下の奥に、白っぽい人影が現れた。青いリボンの少女だった。でもその姿は、ガラスに映った影のように透き通っていた。" },
  { who: "mio", face: "sad", en: "\"Ren. Please go home. You're the only one who still remembers me, and that's why you're the only one who still hurts.\"", ja: "「レン。お願い、帰って。わたしを覚えているのはもうお兄ちゃんだけ。だから、まだ苦しんでいるのもお兄ちゃんだけなの。」" },
  { who: "ren", face: "surprised", en: "\"Mio! What are you saying? Come home with me!\"", ja: "「ミオ！何言ってるんだ？いっしょに帰るぞ！」" },
  { who: "mio", face: "sad", en: "\"I can't. I did something unforgivable. If everyone forgets me, nobody will ever have to be sad because of me again.\"", ja: "「無理だよ。わたし、許されないことをしたの。みんながわたしを忘れれば、もうだれも、わたしのせいで悲しまなくてすむ。」" },
  { who: null, en: "The image of Mio faded. In her place, a figure in a gray cloak rose from the shadows.", ja: "ミオの姿は消えた。その代わりに、影の中から灰色のマントの人影が立ち上がった。" },
  { label: "c6_boss" },
  { who: "herald", en: "\"The Queen has spoken. Turn back, brother of the Queen, or I will burn your memories with the rest.\"", ja: "「女王はおっしゃった。引き返せ、女王の兄よ。さもなくば、おまえの記憶もほかと共に燃やしてやろう。」" },
  { who: "ren", en: "\"Queen? ...Mio is the Queen?\"", ja: "「女王？……ミオが、女王だっていうのか？」" },
  { battle: { name: "The Gray Herald", ja: "灰色の使者", mon: 86, boss: true }, vocab: 2, qs: [] },
  { who: "herald", en: "\"...Then go. Go to the Great Library. Read what she wished for. And then decide whether you still want to drag her home.\"", ja: "「……ならば行け。大図書館へ行き、あの方が何を願ったのかを読むがいい。そのうえで、まだ連れ戻したいのか決めるのだな。」" },
  { who: null, en: "The herald dissolved into ash. The thousands of flames in the hall trembled, and a few of them drifted out of the window like fireflies.", ja: "使者は灰になって消えた。回廊の何千もの炎がふるえ、そのいくつかが、ほたるのように窓の外へ流れていった。" },
  { end: true }
] },

/* ───────────────────────── 第7章 ───────────────────────── */
{ id: "c7", title: "Chapter 7: The Great Library", ja: "第7章　大図書館", nodes: [
  { label: "c7_enter" },
  { bg: "library", who: null, en: "The Great Library was filled with golden light. Shelves rose higher than any tower, and the air smelled of old paper.", ja: "大図書館は金色の光に満ちていた。本棚はどんな塔よりも高くそびえ、空気は古い紙のにおいがした。" },
  { who: "lina", face: "smile", en: "\"This is where I grew up. Every forgotten story in Aster is kept here, so that someone, someday, can read it again.\"", ja: "「ここでわたしは育ったの。アスターで忘れられた物語は全部ここにしまってある。いつか、だれかがまた読めるように。」" },
  { label: "c7_mid" },
  { who: null, en: "In the deepest room, Lina took down a thin book. Its cover read: \"The Wish of Mio Amane.\"", ja: "いちばん奥の部屋で、リナは薄い本を取り出した。表紙にはこう書かれていた。「天音ミオの願い」。" },
  { who: "lina", face: "sad", en: "\"A year ago, Mio's best friend, Haru, was in an accident. Mio had asked her to come out that day. She believed it was her fault.\"", ja: "「1年前、ミオの親友のハルが事故にあったの。その日、ハルを呼び出したのはミオだった。ミオは、自分のせいだと思いこんだ。」" },
  { who: "lina", face: "sad", en: "\"She wished: \"Let everyone forget me, so that no one will ever be hurt by me again.\" The wish was so strong that it reached Aster.\"", ja: "「彼女は願った。『みんながわたしを忘れますように。もう二度と、だれもわたしのせいで傷つかないように』。その願いがあまりにも強くて、アスターまで届いたの。」" },
  { who: "ren", face: "sad", en: "\"...She never told me. I was right next to her, and I didn't notice anything.\"", ja: "「……何も言わなかったんだ。俺はすぐそばにいたのに、何も気づかなかった。」" },
  { who: "garo", en: "\"Children hide the heaviest things best. That's not your sin, boy.\"", ja: "「子どもは、いちばん重いものほど上手に隠すんじゃ。おまえの罪じゃないぞ、坊主。」" },
  { who: "lina", en: "\"There's one more page. Her sadness became the Fading. As long as she wants to forget, all of Aster will keep forgetting too.\"", ja: "「もう1ページあるの。彼女の悲しみが『色あせ』になった。彼女が忘れたいと願い続けるかぎり、アスター全体も忘れ続けるの。」" },
  { label: "c7_boss" },
  { who: null, en: "Suddenly, the ink on every page began to run. Letters crawled off the paper and gathered into a huge shape with too many arms.", ja: "突然、すべてのページのインクが流れ始めた。文字が紙からはい出し、腕の多すぎる巨大な形に集まった。" },
  { who: "lina", face: "surprised", en: "\"The Ink Weaver! It's trying to erase her book!\"", ja: "「インクの織り手よ！あの子の本を消そうとしてる！」" },
  { battle: { name: "Ink Weaver", ja: "インクの織り手", mon: 61, boss: true }, vocab: 2, qs: [] },
  { who: null, en: "When the monster fell, the ink returned to the pages. Among the books, a librarian's card slipped out and landed at Ren's feet.", ja: "怪物が倒れると、インクはページに戻った。本のあいだから一枚の図書館の名札がすべり落ちて、レンの足元に落ちた。" },
  { who: null, en: "It said: \"Apprentice: Lina. Arrived in Aster: 112 years ago.\"", ja: "そこにはこう書かれていた。「見習い：リナ。アスター到着：112年前」。" },
  { who: "ren", face: "surprised", en: "\"Lina... a hundred and twelve years?\"", ja: "「リナ……112年って？」" },
  { who: "lina", face: "sad", en: "\"I was forgotten by my world too, long ago. That's why I wanted to help you. I didn't want anyone else to end up like me.\"", ja: "「わたしも、ずっと昔に自分の世界から忘れられたの。だからあなたを助けたかった。わたしみたいになる人を、もう出したくなかったから。」" },
  { who: "lina", en: "\"The Queen's castle floats above the Storm Sea. To reach it, we need the First Page from the Sunken Archive. Let's go to the harbor.\"", ja: "「女王の城は、嵐の海の上に浮かんでいる。そこへ行くには、沈んだ書庫にある『最初のページ』が必要なの。港へ行きましょう。」" },
  { end: true }
] },

/* ───────────────────────── 第8章 ───────────────────────── */
{ id: "c8", title: "Chapter 8: The Harbor Town", ja: "第8章　港町", nodes: [
  { label: "c8_enter" },
  { bg: "harbor", who: null, en: "The harbor town smelled of salt and tar. Ships with gray sails rocked quietly in the evening light.", ja: "港町は潮とタールのにおいがした。灰色の帆の船が、夕方の光の中で静かにゆれていた。" },
  { who: "sailor", en: "\"The Sunken Archive? Nobody sails there anymore. A giant whale guards the beach, and the sea beyond it is full of monsters.\"", ja: "「沈んだ書庫だと？もうだれもあそこへは船を出さん。浜辺を巨大なクジラが守っていて、その先の海は魔物だらけだ。」" },
  { label: "c8_mid" },
  { who: null, en: "In front of the warehouse, a young woman was counting boxes. When she looked up, Garo dropped his axe.", ja: "倉庫の前で、若い女性が木箱を数えていた。彼女が顔を上げたとき、ガロは斧を取り落とした。" },
  { who: "garo", en: "\"Ella...!\"", ja: "「エラ……！」" },
  { who: "ella", en: "\"I'm sorry, sir. Do I know you?\"", ja: "「すみません、どちらさまでしょう？」" },
  { who: null, en: "Garo's hands shook. Then he took out the Memory Shard from the cave and placed it gently in her palm.", ja: "ガロの手はふるえていた。それから彼は洞窟の記憶のかけらを取り出し、そっと彼女の手のひらにのせた。" },
  { who: null, en: "Light filled the shard. A small girl laughing on her father's shoulders. A promise about a coat. A mountain full of blue crystals.", ja: "かけらが光で満ちた。父親の肩車で笑う小さな女の子。上着についての約束。青い水晶でいっぱいの山。" },
  { who: "ella", en: "\"...Papa? Papa, it's you! I forgot you... I forgot you, and you never forgot me!\"", ja: "「……父さん？父さんなのね！わたし、父さんを忘れてた……忘れてたのに、父さんはわたしを忘れなかったのね！」" },
  { who: "garo", en: "\"I did forget, Ella. But a stubborn boy reminded me. I'm sorry the coat went to him.\"", ja: "「わしも忘れておったよ、エラ。じゃが、頑固な坊主が思い出させてくれた。上着はそいつにやってしまったがな、すまん。」" },
  { who: "ren", face: "smile", en: "\"I'll give it back when this is over. Promise.\"", ja: "「全部終わったら返すよ。約束する。」" },
  { label: "c8_boss" },
  { bg: "beach", who: null, en: "On the beach, the waves rose like a wall, and a golden whale burst out of the sea.", ja: "浜辺で波が壁のように立ち上がり、金色のクジラが海から飛び出した。" },
  { who: "lina", en: "\"It's guarding the path to the Archive! We have to get past it!\"", ja: "「書庫への道を守ってる！ここを突破しなきゃ！」" },
  { battle: { name: "Golden Whale", ja: "黄金のクジラ", mon: 67, boss: true }, vocab: 2, qs: [] },
  { who: null, en: "The whale sank slowly, and the sea split open, revealing a stone stairway leading down beneath the waves.", ja: "クジラはゆっくりと沈み、海が左右に割れた。波の下へと続く石の階段が現れた。" },
  { end: true }
] },

/* ───────────────────────── 第9章 ───────────────────────── */
{ id: "c9", title: "Chapter 9: The Sunken Archive", ja: "第9章　沈んだ書庫", nodes: [
  { label: "c9_enter" },
  { bg: "sea", who: null, en: "Under the sea, the ruins of an ancient library stood in silence. Fish swam between the pillars like readers who had lost their way.", ja: "海の底で、古代の図書館の跡が静まり返っていた。魚たちが、道に迷った読者のように柱のあいだを泳いでいた。" },
  { who: "lina", en: "\"My lantern keeps the water away from us. Stay close to me.\"", ja: "「わたしのランタンが、水をわたしたちから遠ざけてる。そばを離れないで。」" },
  { label: "c9_mid" },
  { who: "ren", en: "\"Lina, you're using the lantern constantly. How much of yourself is left?\"", ja: "「リナ、ずっとランタンを使ってるだろ。きみ自身は、あとどれくらい残ってるんだ？」" },
  { who: "lina", face: "sad", en: "\"I've already forgotten my mother's name. And the town where I was born. But I still remember you, Ren. That's enough.\"", ja: "「お母さんの名前は、もう忘れちゃった。生まれた町も。でも、あなたのことはまだ覚えてる、レン。それで十分よ。」" },
  { choice: { en: "What does Ren do?", ja: "レンはどうする？" }, opts: [
    { en: "Take her hand and say, \"Then I'll remember you, for both of us.\"", ja: "彼女の手を取って言う。「なら、ふたり分、俺がきみを覚えてる。」", go: "c9_hand", flag: "held_hand" },
    { en: "Stay silent, unable to find the words.", ja: "言葉が見つからず、黙ってしまう。", go: "c9_quiet" }
  ] },
  { label: "c9_hand" },
  { who: "lina", face: "smile", en: "\"...That's the nicest promise anyone has ever made me.\"", ja: "「……それ、今までだれかにもらった中で、いちばんすてきな約束。」" },
  { go: "c9_go" },
  { label: "c9_quiet" },
  { who: "lina", face: "smile", en: "\"It's okay. You don't have to say anything. Just keep walking with me.\"", ja: "「いいの。何も言わなくていい。ただ、いっしょに歩いて。」" },
  { label: "c9_go" },
  { label: "c9_boss" },
  { who: null, en: "In the central hall, the First Page floated inside a bubble of light. Around it coiled a dragon made of deep blue water.", ja: "中央の広間で、『最初のページ』が光の泡の中に浮かんでいた。そのまわりに、深い青の水でできた竜がとぐろを巻いていた。" },
  { battle: { name: "Abyss Wyrm", ja: "深淵の竜", mon: 88, boss: true }, vocab: 2, qs: [] },
  { who: null, en: "When the wyrm fell, the bubble burst. The First Page drifted down into Ren's hands. On it was a child's drawing: two stick figures holding hands.", ja: "竜が倒れると、泡がはじけた。『最初のページ』がひらひらとレンの手に落ちてきた。そこには子どもの絵が描かれていた。手をつないだ、ふたりの棒人間。" },
  { who: "ren", face: "sad", en: "\"I remember this. Mio drew it when she was six. \"Me and big brother.\" She said I'd always find her when we played hide-and-seek.\"", ja: "「覚えてる。ミオが6歳のときに描いた絵だ。『わたしとお兄ちゃん』。かくれんぼのとき、お兄ちゃんはいつもわたしを見つけてくれるって言ってた。」" },
  { who: "ren", en: "\"I promised her I always would. I'm not breaking that promise now.\"", ja: "「いつでも見つけるって、俺は約束したんだ。今その約束を破るつもりはない。」" },
  { end: true }
] },

/* ───────────────────────── 第10章 ───────────────────────── */
{ id: "c10", title: "Chapter 10: The Storm Sky", ja: "第10章　嵐の空", nodes: [
  { label: "c10_enter" },
  { bg: "storm", who: null, en: "The First Page glowed, and a staircase of light rose into the storm clouds. Lightning tore across the sky.", ja: "『最初のページ』が光り、光の階段が嵐の雲の中へと伸びていった。稲妻が空を引き裂いた。" },
  { who: "garo", en: "\"So the Queen lives above the clouds. Well, I've climbed worse mountains.\"", ja: "「女王は雲の上に住んでおるのか。まあ、もっとひどい山も登ってきたわい。」" },
  { label: "c10_mid" },
  { who: null, en: "Halfway up, the stairs narrowed into a single bridge of light. Behind them, a swarm of storm monsters was coming fast.", ja: "途中で、階段は一本の光の橋へと細くなった。うしろから、嵐の魔物の群れが迫ってきていた。" },
  { who: "garo", en: "\"Go on ahead, you two. I'll hold the bridge.\"", ja: "「ふたりとも、先に行け。わしが橋を守る。」" },
  { who: "ren", face: "surprised", en: "\"Garo, no! There are too many of them!\"", ja: "「ガロ、だめだ！数が多すぎる！」" },
  { who: "garo", en: "\"I promised Ella I'd come home, and I'm a man who keeps his promises now. Go! Find your sister!\"", ja: "「エラに帰ると約束したんじゃ。わしはもう、約束を守る男なんじゃよ。行け！妹を見つけてこい！」" },
  { who: null, en: "Garo's axe flashed in the lightning. Ren and Lina ran up the bridge without looking back.", ja: "稲妻の中でガロの斧がひらめいた。レンとリナは、振り返らずに橋を駆け上がった。" },
  { label: "c10_boss" },
  { who: null, en: "At the top of the storm, a lion made of thunder blocked the gate to the floating castle.", ja: "嵐のいただきで、雷でできた獅子が、浮かぶ城の門の前に立ちはだかった。" },
  { battle: { name: "Thunder Lion", ja: "雷獅子", mon: 100, boss: true }, vocab: 2, qs: [] },
  { who: null, en: "As the lion vanished, Garo came limping up the bridge, covered in scratches, but grinning.", ja: "獅子が消えると、ガロが傷だらけで、足を引きずりながら、それでもにやりと笑って橋を上がってきた。" },
  { who: "garo", en: "\"Told you. I keep my promises.\"", ja: "「言ったじゃろ。わしは約束を守るんじゃ。」" },
  { end: true }
] },

/* ───────────────────────── 第11章 ───────────────────────── */
{ id: "c11", title: "Chapter 11: The Gate of Flame", ja: "第11章　炎の門", nodes: [
  { label: "c11_enter" },
  { bg: "gate", who: null, en: "Inside the floating castle, the halls burned with fire that gave no heat. It was the fire of memories being destroyed.", ja: "浮かぶ城の中では、熱のない炎が広間を燃やしていた。記憶が壊されていく炎だった。" },
  { who: "lina", face: "sad", en: "\"Every memory in Aster is burning here. If we don't hurry, there'll be nothing left to save.\"", ja: "「アスター中の記憶が、ここで燃えてる。急がないと、救えるものが何も残らなくなる。」" },
  { label: "c11_mid" },
  { who: null, en: "Someone was standing in the flames, pouring water from a silver jug again and again. It was King Aldric.", ja: "炎の中にだれかが立っていて、銀の水差しで何度も何度も水をかけていた。アルドリック王だった。" },
  { who: "king", en: "\"Your words would not leave me, boy. So I came to take back my queen's memory. I found her face in these flames.\"", ja: "「おまえの言葉が頭から離れなかったのだ、少年。だから王妃の記憶を取り戻しに来た。この炎の中に、あの人の顔を見つけたのだ。」" },
  { who: "king", en: "\"It hurts. It hurts terribly. But I would rather hurt than forget her. Go. I will keep this gate open for you.\"", ja: "「痛む。ひどく痛む。だが、彼女を忘れるよりは、痛むほうがいい。行け。この門は、わたしが開けておこう。」" },
  { label: "c11_boss" },
  { who: null, en: "Before the last door stood a beast of ash and embers, its eyes burning with the anger of a thousand forgotten things.", ja: "最後の扉の前に、灰と燃えさしでできた獣が立っていた。その目は、忘れられた千のものの怒りで燃えていた。" },
  { battle: { name: "Gatekeeper of Ash", ja: "灰の門番", mon: 80, boss: true }, vocab: 2, qs: [] },
  { who: null, en: "The gatekeeper crumbled into ash. Beyond the door, a cold white light was waiting.", ja: "門番は灰になって崩れた。扉の向こうで、冷たく白い光が待っていた。" },
  { end: true }
] },

/* ───────────────────────── 第12章 ───────────────────────── */
{ id: "c12", title: "Chapter 12: The Queen of Oblivion", ja: "第12章　忘却の女王", nodes: [
  { label: "c12_enter" },
  { bg: "throne", who: null, en: "The throne room was white and empty. Gray snow fell from the ceiling, and every flake was a memory losing its color.", ja: "玉座の間は白く、がらんとしていた。天井から灰色の雪が降っていて、そのひとひらひとひらが、色を失っていく記憶だった。" },
  { label: "c12_boss" },
  { who: null, en: "On the throne sat a girl in a white and gray dress. Only the ribbon in her hair was still blue.", ja: "玉座には、白と灰色のドレスの少女が座っていた。髪のリボンだけが、まだ青かった。" },
  { who: "queen", face: "sad", en: "\"You came all this way. Even though I asked you not to.\"", ja: "「こんなところまで来たんだね。来ないでって、頼んだのに。」" },
  { who: "ren", en: "\"I found you, Mio. Just like I promised. Hide-and-seek is over. Let's go home.\"", ja: "「見つけたぞ、ミオ。約束どおりだ。かくれんぼは終わりだ。帰ろう。」" },
  { who: "queen", face: "sad", en: "\"I can't go home! Haru is gone because of me! If I go back, everyone will look at me and remember!\"", ja: "「帰れないよ！ハルはわたしのせいでいなくなったの！帰ったら、みんながわたしを見て、思い出すんだよ！」" },
  { who: null, en: "The gray snow became a blizzard. The Queen rose, and the storm of forgetting rushed toward them.", ja: "灰色の雪が吹雪になった。女王が立ち上がり、忘却の嵐がふたりに襲いかかった。" },
  { battle: { name: "Queen of Oblivion", ja: "忘却の女王", foe: "queen", mon: 74, boss: true, final: true }, vocab: 3, qs: [] },
  { who: null, en: "The blizzard stopped. Mio fell to her knees, crying like the little girl in the drawing.", ja: "吹雪がやんだ。ミオはひざから崩れ落ち、あの絵の中の小さな女の子のように泣いていた。" },
  { who: "ren", face: "sad", en: "\"It wasn't your fault, Mio. And even if it were, I'd still want you here. Being remembered means being loved, even when it hurts.\"", ja: "「おまえのせいじゃない、ミオ。もしそうだったとしても、俺はおまえにいてほしい。覚えていてもらえるってことは、愛されてるってことなんだ。たとえ痛くても。」" },
  { who: "lina", face: "smile", en: "\"Ren. Mio. It's time for me to keep my promise.\"", ja: "「レン。ミオ。わたしが約束を守る番ね。」" },
  { who: null, en: "Lina raised her lantern. It burned brighter than it ever had, and golden light poured out across the whole of Aster.", ja: "リナがランタンを高く掲げた。それは今までにないほど明るく燃え、金色の光がアスター全体へと流れ出した。" },
  { who: null, en: "In the capital, the King wept for his queen. In the harbor, Ella hugged her father. Everywhere, people remembered the names of the ones they loved.", ja: "王都では、王が王妃を思って涙を流した。港では、エラが父を抱きしめた。あらゆる場所で、人々は愛する人の名前を思い出した。" },
  { who: "ren", face: "surprised", en: "\"Lina, stop! You'll disappear!\"", ja: "「リナ、やめろ！きみが消えてしまう！」" },
  { who: "lina", face: "smile", en: "\"I won't disappear, Ren. You said you'd remember me for both of us. As long as you do, I'll still be here.\"", ja: "「消えないよ、レン。ふたり分覚えていてくれるって、言ってくれたでしょう。あなたが覚えているかぎり、わたしはここにいる。」" },
  { who: null, en: "The light faded. Where Lina had been standing, there was only a small bookmark with a lantern drawn on it.", ja: "光が消えた。リナが立っていた場所には、ランタンの絵が描かれた小さなしおりが一枚、残っているだけだった。" },
  { who: "queen", face: "sad", en: "\"...Brother. Let's go home. ...And by the way, red really does suit you.\"", ja: "「……お兄ちゃん。帰ろう。……それと、赤、ほんとに似合ってるよ。」" },
  { end: true }
] },

/* ───────────────────────── 終章 ───────────────────────── */
{ id: "ep", title: "Epilogue: The Sunset Station", ja: "終章　ふたたび夕暮れの駅で", nodes: [
  { label: "ep_all" },
  { bg: "cg_train", who: null, en: "The sun was going down, and the platform was almost empty. Two people sat together on the bench.", ja: "日が沈みかけていて、ホームにはほとんど人がいなかった。ベンチに、ふたりが並んで座っていた。" },
  { who: "mio", face: "smile", en: "\"Mom cried for an hour when she saw me. Then she was angry for two hours. Then she made curry.\"", ja: "「お母さん、わたしを見て1時間泣いたよ。そのあと2時間怒られた。それからカレー作ってくれた。」" },
  { who: "ren", face: "smile", en: "\"That sounds about right.\"", ja: "「だろうな。」" },
  { who: "mio", face: "sad", en: "\"I'm going to visit Haru's family tomorrow. I'm scared. But I want to say her name out loud, instead of running away.\"", ja: "「明日、ハルの家に行ってくる。こわいけど。逃げるんじゃなくて、ちゃんとハルの名前を口に出して言いたいの。」" },
  { who: "ren", en: "\"I'll come with you.\"", ja: "「俺もいっしょに行く。」" },
  { who: null, en: "Ren took the bookmark out of his pocket. The little lantern on it seemed, just for a second, to flicker.", ja: "レンはポケットからしおりを取り出した。そこに描かれた小さなランタンが、ほんの一瞬、ゆらいだように見えた。" },
  { who: null, en: "Just then, a bell rang that was not on any timetable. A silver train passed by without stopping, and in one window, a girl with a book-shaped lantern smiled and waved.", ja: "ちょうどそのとき、どの時刻表にもないベルが鳴った。銀色の列車が止まらずに通り過ぎていき、その窓のひとつで、本の形のランタンを持った少女が、ほほえんで手を振っていた。" },
  { who: "ren", face: "smile", en: "\"...See you, Lina. I'll remember. For both of us.\"", ja: "「……またな、リナ。覚えてるよ。ふたり分。」" },
  { who: null, en: "THE END — Thank you for playing Aster Ⅰ.", ja: "おわり ——『Aster Ⅰ』を遊んでくれて、ありがとう。" },
  { end: true }
] }
);

/* ===== 英語RPG『Aster Ⅰ』の動き =====
   画面：上に背景の絵、下に会話の枠。枠をタップで次へ、右上の「訳」で日本語に切りかえ。
   文の中のターゲット単語（Part1〜2）には下線を引き、「訳」のときに意味を小さく並べる。
   戦い：問題に答えて敵のHPを削る。間違えるとハートが減る。答えたあとに短い解説。
   進み具合は game/rpg（story・章・何番目・フラグ・クリアした章・倒した敵）。 */
const RPG_STORY = "aster", RPG_HP = 5, RPG_CLEAR_KOBAN = 50, RPG_WIN_KOBAN = 5;
let rpgNewOk = false, rpgJa = false, rpgB = null, rpgMenu = false, rpgMode = "story", rpgX = null;
const RPG_EX_KOBAN = 3, RPG_EX_DAILY = 5;
function rpgState() {
  let s = JSON.parse(JSON.stringify(S.rpg || {}));
  // 前の物語（妖怪の章）の記録は、小判の分だけ残して新しい物語を最初から
  if (s.story !== RPG_STORY) s = { story: RPG_STORY, ch: 0, i: 0, flags: {}, cleared: s.cleared || [], won: s.won || {} };
  s.flags = s.flags || {}; s.won = s.won || {}; s.items = s.items || {}; s.dex = s.dex || {}; s.ex = s.ex || {}; s.exk = s.exk || 0; s.cleared = s.cleared || []; s.ch = s.ch || 0; s.i = s.i || 0;
  return s;
}
function rpgKoban() { const r = S.rpg || {}; return (r.cleared || []).length * RPG_CLEAR_KOBAN + Object.keys(r.won || {}).length * RPG_WIN_KOBAN + (r.exk || 0); }
const rpgNodes = st => (RPG_CHAPTERS[st.ch] || RPG_CHAPTERS[0]).nodes;

/* ---- ターゲット単語を見つける（変化形もだいたい拾う） ---- */
let rpgForms = null;
const RPG_SKIP = new Set(["found", "wind", "mean", "means", "left", "lie", "lay", "saw", "tear", "rose", "felt", "fell"]);
function rpgDict() {
  if (rpgForms) return rpgForms;
  rpgForms = new Map();
  const add = (f, w) => { if (!rpgForms.has(f) && !RPG_SKIP.has(f)) rpgForms.set(f, w); };
  for (const w of (typeof TARGET_WORDS !== "undefined" ? TARGET_WORDS : [])) {
    const b = String(w[0]).toLowerCase(); if (/[^a-z]/.test(b)) continue;
    for (const f of [b, b + "s", b + "es", b + "ed", b + "d", b + "ing", b + "ly"]) add(f, w);
    if (b.endsWith("e")) add(b.slice(0, -1) + "ing", w);
    if (b.endsWith("y")) for (const t of ["ies", "ied", "ily"]) add(b.slice(0, -1) + t, w);
    if (/[^aeiou][aeiou][bdgklmnprt]$/.test(b)) { add(b + b.slice(-1) + "ed", w); add(b + b.slice(-1) + "ing", w); }
  }
  return rpgForms;
}
const rpgShort = m => String(m).split(/[；;]/)[0].trim();
/** 英文を、ターゲット単語に下線をつけたHTMLにする。見つけた単語も返す */
function rpgMark(en) {
  const d = rpgDict(), found = [];
  const html = esc(en).replace(/[A-Za-z]+/g, t => { const w = d.get(t.toLowerCase()); if (!w) return t; if (!found.includes(w)) found.push(w); return `<u>${t}</u>`; });
  return { html, found };
}
/** 章の中で、この戦いより前に出てきたターゲット単語 */
function rpgChapterWords(st) {
  const out = []; const ns = rpgNodes(st);
  for (let k = 0; k < st.i; k++) { const n = ns[k]; if (n && n.en) for (const w of rpgMark(n.en).found) if (!out.includes(w)) out.push(w); }
  return out;
}
function rpgVocabQs(st, n) {
  const pool = rpgChapterWords(st), all = typeof TARGET_WORDS !== "undefined" ? TARGET_WORDS : [];
  const pick = [], seed = (st.ch + 1) * 97 + st.i * 13;
  for (let k = 0; k < (n.vocab || 0) && pool.length; k++) pick.push(pool.splice((seed + k * 31) % pool.length, 1)[0]);
  return pick.map((w, k) => {
    const wrong = []; for (let j = 1; wrong.length < 3 && j < 50; j++) { const x = all[(Number(w[2]) * 7 + j * 131 + k) % all.length]; if (x && x[0] !== w[0] && !wrong.includes(x)) wrong.push(x); }
    const opts = [w, ...wrong], at = (seed + k) % 4; [opts[0], opts[at]] = [opts[at], opts[0]];
    return { en: `What does "${w[0]}" mean?`, ja: `「${w[0]}」の意味は？`, opts: opts.map(x => [rpgShort(x[1]), rpgShort(x[1])]), a: at, tip: `${w[0]}＝${rpgShort(w[1])}（ターゲット No.${w[2]}）`, jaOnly: true };
  });
}

/* ---- 進める ---- */
function rpgResolve(st) {
  const ns = rpgNodes(st), at = l => ns.findIndex(n => n.label === l);
  for (let g = 0; g < 300; g++) {
    const n = ns[st.i]; if (!n) return st;
    if (n.label != null) st.i++;
    else if (n.if != null) st.i = st.flags[n.if] ? at(n.go) : st.i + 1;
    else if (n.go) st.i = at(n.go);
    else return st;
  }
  return st;
}
function rpgSave(st) { rpgJa = false; rpgB = null; rpgMenu = false; if (!ready()) return; return patchDoc("rpg", v => { for (const k of Object.keys(v)) delete v[k]; Object.assign(v, st); }); }
function rpgGo(st) {
  rpgResolve(st);
  const n = rpgNodes(st)[st.i], ch = RPG_CHAPTERS[st.ch];
  if (n && n.end && !st.cleared.includes(ch.id)) { st.cleared.push(ch.id); setTimeout(() => { sfx("done"); confetti(); toast(ch.ja + " クリア！小判＋" + RPG_CLEAR_KOBAN); }, 60); }
  return rpgSave(st);
}
function rpgNext() { const st = rpgResolve(rpgState()), n = rpgNodes(st)[st.i]; if (!n) return; if (n.flag) st.flags[n.flag] = 1; st.i++; sfx("tap"); rpgGo(st); }

/* ---- 表示 ---- */
function rpgBg(st) { let bg = null; const ns = rpgNodes(st); for (let k = 0; k <= st.i; k++) if (ns[k] && ns[k].bg) bg = ns[k].bg; if (!bg) for (let c = st.ch - 1; c >= 0 && !bg; c--) for (const x of RPG_CHAPTERS[c].nodes) if (x.bg) bg = x.bg; return bg || "station"; }
/* 冒険タブの表紙（だいきが用意した『Aster Ⅰ』のロゴ絵） */
const ASTER_COVER = "data:image/webp;base64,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";
function rpgScene(bg, overlay, cls) {
  const src = typeof RPG_BG !== "undefined" && RPG_BG[bg];
  return `<div class="rpg-scene${cls ? " " + cls : ""}" style="${src ? `background-image:url('${src}')` : ""}">${overlay || ""}</div>`;
}
function rpgFace(c, face) {
  if (!c || !c.face || typeof RPG_FACE === "undefined") return "";
  const src = RPG_FACE[c.face + "_" + (face || "neutral")] || RPG_FACE[c.face + "_neutral"];
  return src ? `<img class="rpg-face" src="${src}" alt="">` : "";
}
const rpgMonSrc = n => typeof RPG_MON !== "undefined" && RPG_MON[n] || "";
const rpgItemSrc = n => typeof RPG_ITEM !== "undefined" && RPG_ITEM[n] || "";
const rpgTr = () => `<button type="button" class="rpg-tr${rpgJa ? " on" : ""}" data-r="tr" aria-pressed="${rpgJa}">訳</button>`;
function rpgGloss(found) { return rpgJa && found.length ? `<div class="rpg-gloss">${found.map(w => `<span><b>${esc(w[0])}</b>${w[5] ? `<small>${esc(w[5])}</small>` : ""}${esc(rpgShort(w[1]))}</span>`).join("")}</div>` : ""; }

function renderRPG() {
  const box = $("rpgBox"); if (!box) return;
  const st = rpgResolve(rpgState());
  const tabs = `<div class="rpg-modes" role="tablist">${[["story", "冒険"], ["explore", "探索"], ["card", "カード"], ["dex", "図鑑"]].map(([k, l]) => `<button type="button" data-r="mode" data-k="${k}" aria-pressed="${rpgMode === k}">${l}</button>`).join("")}</div>`;
  let h = tabs + (rpgMode === "card" ? dkLobbyHtml() : rpgMode === "explore" ? rpgExploreHtml(st) : rpgMode === "dex" ? rpgDexHtml(st) : rpgMode === "novel" ? rpgStoryHtml(st) : rpgGameHtml(st));
  if (box.dataset.v !== h) {
    box.innerHTML = h; box.dataset.v = h;
    // 答えたあとは、結果と「次へ」が下のタブに隠れないように少しスクロール
    const nb = box.querySelector('[data-r="bnext"]');
    if (nb) requestAnimationFrame(() => { const over = nb.getBoundingClientRect().bottom - (innerHeight - 90); if (over > 0) scrollBy({ top: over, behavior: "smooth" }); });
  }
}
function rpgGameHtml(st) {
  const g = S.rpg && S.rpg.game, lead = g && g.party && g.party[0];
  const where = g && GMAPS[g.map] ? GMAPS[g.map].ja : "";
  return `<div class="rpg-cover aster-cover"><img src="${ASTER_COVER}" alt="Aster Ⅰ"></div>` + `<div class="rpg-box rpg-start">${g && typeof rpgProgHtml === "function" ? rpgProgHtml() : ""}
    ${g ? `<div class="rpg-save"><span>${esc(where)}</span><span>レン Lv${lead ? lead.lv : 1}</span><span>${g.gold} G</span></div><button type="button" class="big-btn" data-r="gplay">つづきから</button>${rpgNewOk ? `<p class="note" style="margin:0;color:var(--seal)">はじめからにすると、今の冒険のデータ（レベル・装備・進み具合）は消える。本当にいい？</p><div class="row"><button type="button" class="btn" data-r="gnew" style="border-color:var(--seal);color:var(--seal)">消してはじめから</button><button type="button" class="btn ghost" data-r="gnewcancel">やめる</button></div>` : `<button type="button" class="btn" data-r="gnew">はじめから</button>`}` : `<button type="button" class="big-btn" data-r="gnew">冒険をはじめる</button>`}
    <button type="button" class="linkbtn" data-r="novel">物語だけ読む</button></div>`;
}
function rpgStoryHtml(st) {
  const ch = RPG_CHAPTERS[st.ch] || RPG_CHAPTERS[0], ns = rpgNodes(st), n = ns[st.i], bg = rpgBg(st);
  const shown = ns.filter(x => x.en || x.choice || x.battle).length, done = ns.slice(0, st.i).filter(x => x.en || x.choice || x.battle).length;
  const head = `<div class="rpg-top"><span class="rpg-ch">${esc(ch.ja)}</span><span class="rpg-prog">${Math.min(done + 1, shown)} / ${shown}</span><button type="button" class="rpg-menu-btn" data-r="menu" aria-label="章を選ぶ">☰</button></div>`;
  if (rpgMenu) return head + rpgMenuHtml(st);
  if (!n) return head + rpgScene(bg) + `<div class="rpg-box"><p class="rpg-text">物語が見つからない。☰ から章を選んで。</p></div>`;
  if (n.end) return head + rpgScene(bg, `<div class="rpg-banner">${esc(ch.ja)}<small>CLEAR</small></div>`) + rpgEndHtml(st);
  if (n.battle) {
    if (!rpgB || rpgB.i !== st.i) { const qs = [...n.qs, ...rpgVocabQs(st, n)]; rpgB = rpgNewFight(qs, { ...n.battle, koban: RPG_WIN_KOBAN }); rpgB.i = st.i; }
    return head + rpgFightHtml(rpgB, bg, st, !st.won[st.ch + ":" + st.i]);
  }
  if (n.choice) return head + rpgScene(bg) + `<div class="rpg-box"><div class="rpg-boxhead"><span class="rpg-name sys">${rpgJa ? "選択" : "Choice"}</span>${rpgTr()}</div>
      <p class="rpg-text">${esc(rpgJa ? n.choice.ja : n.choice.en)}</p>
      <div class="rpg-opts">${n.opts.map((o, k) => `<button type="button" data-r="opt" data-k="${k}"><span>${k + 1}</span><em>${esc(rpgJa ? o.ja : o.en)}</em></button>`).join("")}</div></div>`;
  const c = n.who && RPG_CAST[n.who], m = rpgMark(n.en);
  return head + rpgScene(bg) + `<div class="rpg-box tap" data-r="next" role="button" tabindex="0">
      <div class="rpg-boxhead">${c ? `<span class="rpg-name">${esc(rpgJa ? c.ja : c.name)}</span>` : `<span></span>`}${rpgTr()}</div>
      <div class="rpg-say">${rpgFace(c, n.face)}<p class="rpg-text${c ? "" : " narr"}">${rpgJa ? esc(n.ja) : m.html}</p></div>${rpgGloss(m.found)}
      <span class="rpg-more" aria-hidden="true">▼</span></div>`;
}
function rpgEndHtml(st) {
  const last = st.ch >= RPG_CHAPTERS.length - 1;
  return `<div class="rpg-box"><p class="rpg-text">${last ? "ここまでが今ある物語。続きは準備中。そのあいだは「探索」で単語を鍛えよう。" : "次の章へ進もう。"}</p>
    ${last ? "" : `<button type="button" class="big-btn" data-r="nextch">${esc(RPG_CHAPTERS[st.ch + 1].ja)} へ</button>`}</div>`;
}
function rpgMenuHtml(st) {
  return `<div class="rpg-box"><p class="rpg-text">章を選ぶ</p><div class="rpg-chlist">${RPG_CHAPTERS.map((c, k) => {
    const open = k === 0 || st.cleared.includes(RPG_CHAPTERS[k - 1].id) || k <= st.ch;
    return `<button type="button" data-r="pick" data-k="${k}"${open ? "" : " disabled"}${k === st.ch ? ' class="cur"' : ""}><span>${esc(c.ja)}</span><small>${st.cleared.includes(c.id) ? "クリア" : open ? "" : "未開放"}</small></button>`;
  }).join("")}</div><button type="button" class="btn" data-r="menu">閉じる</button></div>`;
}

/* ---- 戦い（物語と探索で共通） ---- */
function rpgNewFight(qs, e) { return { qs, hp: qs.length, php: RPG_HP, q: qs.map((_, k) => k), res: null, pick: null, e, fx: "" }; }
function rpgFightHtml(b, bg, st, firstWin) {
  const e = b.e, total = b.qs.length, foe = e.foe && typeof RPG_FOE !== "undefined" && RPG_FOE[e.foe], mon = foe || (e.mon && rpgMonSrc(e.mon));
  const over = `<div class="rpg-foe${e.boss ? " boss" : ""}"><b>${esc(rpgJa && e.ja ? e.ja : e.name)}</b><div class="rpg-hpbar"><i style="width:${100 * Math.max(0, b.hp) / total}%"></i></div></div>
    ${mon ? `<img class="rpg-mon${foe ? " tall" : ""}${b.hp <= 0 ? " down" : b.fx === "ok" ? " hit" : ""}" src="${mon}" alt="">` : ""}
    <div class="rpg-hearts">${"♥".repeat(Math.max(0, b.php))}<span>${"♥".repeat(RPG_HP - Math.max(0, b.php))}</span></div>`;
  const scene = rpgScene(bg, over, b.fx === "ng" ? "hurt" : "");
  if (b.php <= 0) return scene + `<div class="rpg-box"><p class="rpg-text">力尽きた……もう一度挑戦しよう。</p><button type="button" class="big-btn" data-r="retry">もう一度戦う</button></div>`;
  if (b.hp <= 0) {
    const drop = e.drop && RPG_ITEMS[e.drop];
    return scene + `<div class="rpg-box"><p class="rpg-text">${esc(rpgJa && e.ja ? e.ja : e.name)} を倒した！</p>
      ${drop ? `<div class="rpg-drop"><img src="${rpgItemSrc(e.drop)}" alt=""><span><b>${esc(drop.ja)}</b> を手に入れた<small>${esc(drop.use)}</small></span></div>` : ""}
      ${firstWin && e.koban ? `<p class="rpg-gain">小判＋${e.koban}</p>` : ""}<button type="button" class="big-btn" data-r="win">${b.ex ? "探索を続ける" : "先へ進む"}</button></div>`;
  }
  const q = b.qs[b.q[0]], answered = b.res != null, num = total - b.q.length + 1, herbs = (st.items || {})[1] || 0;
  let h = scene + `<div class="rpg-box"><div class="rpg-boxhead"><span class="rpg-name sys">Q${Math.min(num, total)} / ${total}</span><span class="rpg-tools">${herbs && b.php < RPG_HP && !answered ? `<button type="button" class="rpg-herb" data-r="herb"><img src="${rpgItemSrc(1)}" alt="">薬草 ${herbs}</button>` : ""}${q.jaOnly || answered ? "" : rpgTr()}</span></div>
    ${q.pre ? `<p class="rpg-text ex">${q.pre}</p>` : ""}<p class="rpg-text q">${esc(rpgJa || answered ? q.ja : q.en)}</p>
    <div class="rpg-opts">${q.opts.map((o, k) => {
      const cls = !answered ? "" : k === q.a ? "right" : k === b.pick ? "wrong" : "dim";
      const label = q.jaOnly ? esc(o[1]) : answered || rpgJa ? `${esc(o[0])}<small>${esc(o[1])}</small>` : esc(o[0]);
      return `<button type="button" data-r="ans" data-k="${k}" class="${cls}"${answered ? " disabled" : ""}><span>${"ABCD"[k]}</span><em>${label}</em></button>`;
    }).join("")}</div>`;
  if (answered) h += `<div class="rpg-res ${b.res}"><b>${b.res === "ok" ? "正解" : "不正解　正解は " + "ABCD"[q.a]}</b><p>${esc(q.tip || "")}</p></div><button type="button" class="big-btn" data-r="bnext">次へ</button>`;
  return h + `</div>`;
}

/* ---- 探索：ターゲット1900の問題でモンスターと戦う ---- */
const RPG_EX_BG = ["village", "ruins", "cave", "canal", "beach", "sea", "storm", "gate", "harbor", "cellar"];
function rpgExQs(onlyWeak, count) {
  const all = typeof TARGET_WORDS !== "undefined" ? TARGET_WORDS : [], seen = (S.words && S.words.w) || {};
  if (!all.length) return [];
  // 間違えたことのある単語を多めに、残りはこれまでに出た範囲から
  const weak = all.filter(w => seen[w[2]] && seen[w[2]][2] > 0), met = all.filter(w => seen[w[2]]);
  if (onlyWeak && weak.length < 3) return [];
  const pool = () => { if (onlyWeak) return weak[Math.floor(Math.random() * weak.length)]; const r = Math.random(); const src = r < .45 && weak.length ? weak : r < .8 && met.length > 20 ? met : all; return src[Math.floor(Math.random() * src.length)]; };
  const used = new Set(), qs = [];
  while (qs.length < (count || 5) && used.size < 60) {
    const w = pool(); if (used.has(w[2])) continue; used.add(w[2]);
    const wrong = []; while (wrong.length < 3) { const x = all[Math.floor(Math.random() * all.length)]; if (x[0] !== w[0] && !wrong.includes(x)) wrong.push(x); }
    const opts = [w, ...wrong].sort(() => Math.random() - .5), a = opts.indexOf(w);
    const ex = w[3] && /\{\{c1::/.test(w[3]);
    if (ex && qs.length % 2 === 1) {
      const sent = esc(w[3]).replace(/(\w*)\{\{c1::(.*?)\}\}(\w*)/, "<b class=\"blank\">＿＿＿</b>");
      qs.push({ pre: sent, en: "Choose the word that fits the blank.", ja: (w[4] || "") + "　→ 空所に入る単語は？", opts: opts.map(x => [x[0], rpgShort(x[1])]), a, tip: `${w[0]}＝${rpgShort(w[1])}（No.${w[2]}）` });
    } else qs.push({ en: `What does "${w[0]}" mean?`, ja: `「${w[0]}」の意味は？`, opts: opts.map(x => [rpgShort(x[1]), rpgShort(x[1])]), a, tip: `${w[0]}＝${rpgShort(w[1])}（No.${w[2]}）`, jaOnly: true });
  }
  return qs;
}
function rpgExploreHtml(st) {
  const today = dayKey(), ex = st.ex.day === today ? st.ex : { day: today, wins: 0 };
  if (rpgX) return `<div class="rpg-top"><span class="rpg-ch">探索　${esc(rpgX.areaJa)}</span><span class="rpg-prog">今日 ${ex.wins} 勝</span></div>` + rpgFightHtml(rpgX, rpgX.bg, st, false);
  const left = Math.max(0, RPG_EX_DAILY - ex.wins), got = Object.keys(st.dex).length;
  return `<div class="rpg-top"><span class="rpg-ch">探索</span><span class="rpg-prog">図鑑 ${got} / 110</span></div>` + rpgScene("ruins") + `<div class="rpg-box">
    <p class="rpg-text">ターゲット1900の単語で、野生のモンスターと戦う。間違えたことのある単語ほど出やすい。</p>
    <p class="note" style="margin:0">勝つと図鑑に登録。今日はあと${left}回まで小判＋${RPG_EX_KOBAN}（そのあとも遊べる）。ときどきアイテムを落とす。</p>
    <button type="button" class="big-btn" data-r="explore">探索に出る</button>
    <button type="button" class="btn" data-r="wboss">苦手単語のボスと戦う</button></div>`;
}
const RPG_AREA_JA = { village: "村はずれ", ruins: "森の遺跡", cave: "水晶の洞窟", canal: "地下水路", beach: "浜辺", sea: "海の底", storm: "嵐の空", gate: "炎の門", harbor: "港の倉庫", cellar: "古い地下室" };
function rpgStartExplore() {
  const qs = rpgExQs(); if (!qs.length) return toast("単語データが読み込めていない。");
  const mon = 1 + Math.floor(Math.random() * 110), bg = RPG_EX_BG[Math.floor(Math.random() * RPG_EX_BG.length)];
  rpgX = rpgNewFight(qs, { name: RPG_MON_NAMES[mon], mon }); rpgX.ex = true; rpgX.bg = bg; rpgX.areaJa = RPG_AREA_JA[bg] || "";
  rpgJa = false; sfx("tap"); renderRPG();
}
function rpgDexHtml(st) {
  const got = Object.keys(st.dex).length, items = Object.entries(RPG_ITEMS);
  return `<div class="rpg-top"><span class="rpg-ch">モンスター図鑑</span><span class="rpg-prog">${got} / 110</span></div>
    <div class="rpg-box"><div class="rpg-dex">${RPG_MON_NAMES.slice(1).map((nm, k) => { const n = k + 1, c = st.dex[n]; return `<div class="${c ? "" : "lock"}" title="${c ? esc(nm) : "？？？"}"><img src="${rpgMonSrc(n)}" alt=""><small>${c ? esc(nm) : "No." + n}</small></div>`; }).join("")}</div></div>
    <div class="rpg-box"><p class="rpg-text">持ち物</p><div class="rpg-items">${items.map(([id, it]) => { const c = (st.items || {})[id] || 0; return `<div class="${c ? "" : "lock"}"><img src="${rpgItemSrc(id)}" alt=""><span><b>${c ? esc(it.ja) : "？？？"}</b><small>${c ? "×" + c + "　" + esc(it.use) : "まだ持っていない"}</small></span></div>`; }).join("")}</div>
    <p class="note" style="margin:0">モンスター・アイテムの絵：モケモ（mokemo-factory）</p></div>`;
}

function bindRPG() {
  const box = $("rpgBox");
  box.addEventListener("click", e => {
    const b = e.target.closest("[data-r]"); if (!b || b.disabled) return;
    const r = b.dataset.r, st = rpgResolve(rpgState()), n = rpgNodes(st)[st.i], fight = rpgMode === "explore" ? rpgX : rpgB;
    if (r === "tr") { e.stopPropagation(); rpgJa = !rpgJa; sfx("tap"); return renderRPG(); }
    if (r === "mode") { rpgMode = b.dataset.k; rpgMenu = false; rpgJa = false; sfx("tap"); return renderRPG(); }
    if (r === "menu") { rpgMenu = !rpgMenu; return renderRPG(); }
    if (r === "pick") { const k = Number(b.dataset.k); if (k === st.ch) { rpgMenu = false; return renderRPG(); } st.ch = k; st.i = 0; return rpgGo(st); }
    if (r === "next") return rpgNext();
    if (r === "gplay") return gOpen(false);
    if (r === "gnew") { if (S.rpg && S.rpg.game && !rpgNewOk) { rpgNewOk = true; box.dataset.v = ""; renderRPG(); return; } rpgNewOk = false; return gOpen(true); }
    if (r === "gnewcancel") { rpgNewOk = false; box.dataset.v = ""; return renderRPG(); }
    if (r === "novel") { rpgMode = "novel"; return renderRPG(); }
    if (r === "nextch") { st.ch++; st.i = 0; return rpgGo(st); }
    if (r === "explore") return rpgStartExplore();
    if (r === "wboss") { // 間違えたことのある単語だけで出てくる強いボス（10問）
      const qs = rpgExQs(true, 10); if (!qs.length) return toast("苦手な単語がまだ少ない。単語の練習で間違えると出てくる。");
      const mon = 1 + Math.floor(Math.random() * 110);
      rpgX = rpgNewFight(qs, { name: "Lord of Forgotten Words", ja: "忘れ単語の主", mon, boss: true }); rpgX.ex = true; rpgX.bg = "night_hall"; rpgX.areaJa = "苦手単語の間";
      rpgJa = false; sfx("tap"); return renderRPG();
    }
    if (r === "opt") { const o = n.opts[Number(b.dataset.k)]; if (o.flag) st.flags[o.flag] = 1; st.i = rpgNodes(st).findIndex(x => x.label === o.go); sfx("ok"); return rpgGo(st); }
    if (r === "herb" && fight) { if (!ready() || !(st.items[1] > 0)) return; fight.php = Math.min(RPG_HP, fight.php + 1); st.items[1]--; sfx("coin"); toast("薬草でハートが1つ回復した"); const keep = rpgB; patchDoc("rpg", v => { v.items = st.items; }).then(() => { rpgB = keep; renderRPG(); }); return renderRPG(); }
    if (r === "ans" && fight && fight.res == null) {
      const k = Number(b.dataset.k), q = fight.qs[fight.q[0]]; fight.pick = k;
      if (k === q.a) { fight.res = "ok"; fight.hp--; sfx("ok"); } else { fight.res = "ng"; fight.php--; sfx("ng"); if (navigator.vibrate) try { navigator.vibrate(80); } catch (x) {} }
      fight.fx = fight.res; rpgJa = false; return renderRPG();
    }
    if (r === "bnext" && fight) { const q = fight.q.shift(); if (fight.res === "ng") fight.q.push(q); fight.res = null; fight.pick = null; fight.fx = ""; return renderRPG(); }
    if (r === "retry" && fight) { if (fight.ex) { fight.php = RPG_HP; fight.hp = fight.qs.length; fight.q = fight.qs.map((_, k) => k); fight.fx = ""; } else rpgB = null; return renderRPG(); }
    if (r === "win") {
      if (fight && fight.ex) {
        const m = fight.e.mon, today = dayKey(); st.ex = st.ex.day === today ? st.ex : { day: today, wins: 0 }; st.ex.wins++;
        const first = !st.dex[m]; st.dex[m] = (st.dex[m] || 0) + 1;
        let msg = (first ? "図鑑に登録：" : "") + RPG_MON_NAMES[m];
        if (st.ex.wins <= RPG_EX_DAILY) { st.exk += RPG_EX_KOBAN; msg += "　小判＋" + RPG_EX_KOBAN; }
        if (Math.random() < .3) { const ids = Object.keys(RPG_ITEMS), id = ids[Math.floor(Math.random() * ids.length)]; st.items[id] = (st.items[id] || 0) + 1; msg += "　" + RPG_ITEMS[id].ja + "を拾った"; }
        rpgX = null; sfx("coin"); toast(msg);
        if (!ready()) return; return patchDoc("rpg", v => { v.ex = st.ex; v.dex = st.dex; v.exk = st.exk; v.items = st.items; v.story = st.story; });
      }
      const e2 = n.battle; st.won[st.ch + ":" + st.i] = 1; if (e2.drop) st.items[e2.drop] = (st.items[e2.drop] || 0) + 1; if (e2.mon) st.dex[e2.mon] = (st.dex[e2.mon] || 0) + 1;
      st.i++; sfx("coin"); return rpgGo(st);
    }
  });
  box.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.dataset.r === "next") { e.preventDefault(); rpgNext(); } });
}

/* ===== 王道コマンドRPG『Aster Ⅰ』のデータ =====
   タイルはぴぽやさんのマップチップ（16pxを2倍で表示）。歩行キャラもぴぽやさん（髪の色などはこっちで塗りかえ）。
   物語の文は rpg_story.js の英文をそのまま使い、場面ごとに切り出して流す（GSCENES）。 */
const T = (r, c) => r * 8 + c;
const TILE = {
  grass: T(0, 0), grassDark: T(0, 1), grassDull: T(0, 3), sand: T(0, 4), dirt: T(0, 5), gravel: T(0, 7),
  treeTL: T(1, 0), treeTR: T(1, 1), treeBL: T(2, 0), treeBR: T(2, 1),
  bush: T(5, 0), bush2: T(5, 1), tuft: T(6, 0), tuft2: T(6, 1), flowerW: T(6, 4), flowerP: T(6, 5), flowerB: T(6, 6), flowerY: T(6, 7),
  rock: T(8, 1), grave: T(8, 3), sign: T(29, 4),
  fenceH: T(23, 1), wallGray: T(31, 2), wallDark: T(31, 4),
  plank: T(36, 0), tileGray: T(36, 1), cobble: T(36, 2), stoneTile: T(36, 3), cobbleBrown: T(37, 2), stoneGray: T(38, 1), floorTile: T(38, 3),
  woodFloor: T(39, 0), yellowLine: T(39, 1), cobbleGray: T(40, 2), stairs: T(40, 6),
  woodWall: T(45, 0), brickWall: T(51, 0), stoneWall: T(57, 0), mossWall: T(55, 0),
  doorTop: T(50, 7), doorBot: T(51, 7), archTop: T(60, 7), archBot: T(61, 7),
  winWallTop: T(60, 0), winWallBot: T(61, 0),
  roofRedTop: T(70, 3), roofRed: T(72, 3), roofBlue: T(71, 2), roofOrange: T(72, 1), roofBrown: T(72, 0),
  window: T(74, 1), window2: T(74, 0),
  signSword: T(82, 0), signShield: T(82, 1), signInn: T(83, 0), signItem: T(83, 2),
  shelfTop: T(89, 3), shelfBot: T(90, 3), sofa: T(100, 3), sofa2: T(100, 4),
  barrelTop: T(111, 4), barrelBot: T(112, 4), crate: T(111, 6),
  pillarTop: T(114, 2), pillarBot: T(115, 2), gargTop: T(114, 4), gargBot: T(115, 4),
  fountain: [T(116, 0), T(116, 1), T(116, 2), T(117, 0), T(117, 1), T(117, 2), T(118, 0), T(118, 1), T(118, 2)],
  bigCanopy: [T(154, 0), T(154, 1), T(154, 2)], bigTrunk: [T(155, 0), T(155, 1), T(155, 2)],
  railA: T(163, 1), railB: T(164, 1), vendTop: T(163, 6), vendBot: T(164, 6)
};

/* ---- マップを組み立てる小さな道具 ---- */
function gMapNew(w, h, base) { const m = { w, h, cells: [], solid: [] }; for (let i = 0; i < w * h; i++) { m.cells.push([base]); m.solid.push(false); } return m; }
function gPut(m, x, y, t, solid) { if (x < 0 || y < 0 || x >= m.w || y >= m.h) return; const i = y * m.w + x; m.cells[i].push(t); if (solid != null) m.solid[i] = solid; }
function gSet(m, x, y, t, solid) { if (x < 0 || y < 0 || x >= m.w || y >= m.h) return; const i = y * m.w + x; m.cells[i] = [t]; m.solid[i] = !!solid; }
function gRect(m, x, y, w, h, t, solid, put) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) (put ? gPut : gSet)(m, i, j, t, solid); }
function gBlock(m, x, y, rows) { rows.forEach((r, j) => r.forEach((tl, i) => gPut(m, x + i, y + j, tl, true))); }
function gTree(m, x, y) { gPut(m, x, y, TILE.treeTL, true); gPut(m, x + 1, y, TILE.treeTR, true); gPut(m, x, y + 1, TILE.treeBL, true); gPut(m, x + 1, y + 1, TILE.treeBR, true); }
function gHouse(m, x, y, w, roof, wall, doorX, sign) {
  gRect(m, x, y, w, 2, roof, true, true);
  gRect(m, x, y + 2, w, 2, wall, true, true);
  for (let i = x + 1; i < x + w - 1; i += 2) if (i !== doorX && i !== doorX - 1 + 1) gPut(m, i, y + 2, TILE.window);
  gPut(m, doorX, y + 2, TILE.doorTop); gPut(m, doorX, y + 3, TILE.doorBot);
  m.solid[(y + 3) * m.w + doorX] = false; // 入口は歩ける（踏むと中に入る）
  if (sign != null) gPut(m, doorX + 1, y + 2, sign);
}

/* ---- マップ ---- */
const GMAPS = {
  station: { name: "Sunset Station", ja: "夕暮れの駅", bg: "station", build() {
    const m = gMapNew(16, 11, TILE.stoneGray);
    gRect(m, 0, 0, 16, 2, TILE.stoneWall, true);
    gRect(m, 11, 2, 1, 9, TILE.yellowLine, false);
    gRect(m, 12, 0, 4, 11, TILE.gravel, true);
    for (let y = 0; y < 11; y++) gPut(m, 13, y, y % 2 ? TILE.railB : TILE.railA);
    gPut(m, 2, 2, TILE.vendTop, true); gPut(m, 2, 3, TILE.vendBot, true); gPut(m, 4, 2, TILE.vendTop, true); gPut(m, 4, 3, TILE.vendBot, true);
    gPut(m, 6, 6, TILE.sofa, true); gPut(m, 7, 6, TILE.sofa2, true); gPut(m, 6, 8, TILE.sofa, true); gPut(m, 7, 8, TILE.sofa2, true);
    gRect(m, 0, 2, 1, 9, TILE.stoneWall, true); gRect(m, 0, 10, 12, 1, TILE.stoneWall, true);
    return m;
  }, npcs: [], events: [{ x: 3, y: 4, look: "vend" }] },
  train: { name: "The Silver Train", ja: "銀色の列車", bg: "train", build() {
    const m = gMapNew(12, 8, TILE.woodFloor);
    gRect(m, 0, 0, 12, 1, TILE.winWallTop, true); gRect(m, 0, 1, 12, 1, TILE.winWallBot, true);
    for (const y of [2, 6]) for (const x of [1, 2, 4, 5, 7, 8]) gPut(m, x, y, x % 3 === 1 ? TILE.sofa : TILE.sofa2, true);
    gRect(m, 0, 7, 12, 1, TILE.woodWall, true);
    return m;
  }, npcs: [{ id: "conductor", sprite: "conductor", x: 9, y: 4, dir: 1, talk: "p0_train" }] },
  village: { name: "Hollowbrook", ja: "ホロウブルック村", bg: "village", build() {
    const m = gMapNew(26, 22, TILE.grass);
    for (let x = 0; x < 26; x += 2) { if (x !== 12) gTree(m, x, 0); gTree(m, x, 20); }
    for (let y = 2; y < 20; y += 2) { gTree(m, 0, y); gTree(m, 24, y); }
    gRect(m, 12, 0, 2, 2, TILE.dirt, false); // 北の出口（森へ）
    gRect(m, 2, 11, 22, 2, TILE.cobble); gRect(m, 12, 2, 2, 18, TILE.cobble);
    TILE.fountain.forEach((t, i) => gPut(m, 11 + (i % 3), 9 + Math.floor(i / 3), t, true));
    gRect(m, 10, 8, 5, 1, TILE.cobble); gRect(m, 10, 12, 5, 1, TILE.cobble); gRect(m, 10, 8, 1, 5, TILE.cobble); gRect(m, 14, 8, 1, 5, TILE.cobble);
    TILE.fountain.forEach((t, i) => { gSet(m, 11 + (i % 3), 9 + Math.floor(i / 3), TILE.cobble, true); gPut(m, 11 + (i % 3), 9 + Math.floor(i / 3), t); });
    gHouse(m, 3, 3, 6, TILE.roofBlue, TILE.stoneWall, 5, null);        // 長老の家
    gHouse(m, 16, 3, 6, TILE.roofRed, TILE.woodWall, 18, TILE.signInn); // 宿屋
    gHouse(m, 3, 14, 6, TILE.roofOrange, TILE.brickWall, 5, TILE.signSword); // 武器・防具屋
    gHouse(m, 16, 14, 6, TILE.roofBrown, TILE.woodWall, 18, TILE.signItem);  // 道具屋
    gRect(m, 5, 7, 1, 4, TILE.cobble); gRect(m, 18, 7, 1, 4, TILE.cobble); gRect(m, 5, 13, 1, 1, TILE.cobble); gRect(m, 18, 13, 1, 1, TILE.cobble);
    for (const [x, y, t] of [[2, 9, TILE.flowerP], [3, 9, TILE.flowerW], [22, 9, TILE.flowerY], [21, 9, TILE.flowerB], [8, 18, TILE.flowerW], [20, 18, TILE.flowerP], [9, 9, TILE.flowerY], [16, 9, TILE.flowerW]]) gPut(m, x, y, t);
    for (const [x, y] of [[9, 4], [22, 8], [2, 17], [22, 17]]) gPut(m, x, y, TILE.bush, true);
    gPut(m, 11, 2, TILE.sign, true);
    return m;
  }, npcs: [
    { id: "lina", sprite: "lina", x: 12, y: 13, dir: 0, talk: "c1_intro", hideIf: "lina_joined" },
    { id: "baker", sprite: "baker", x: 15, y: 18, dir: 0, lines: "baker" },
    { id: "boy", sprite: "boy", x: 9, y: 11, dir: 2, lines: "boy" },
    { id: "girl", sprite: "girl", x: 10, y: 13, dir: 3, lines: "girl" },
    { id: "man", sprite: "man", x: 20, y: 11, dir: 1, lines: "man" },
    { id: "oldwoman", sprite: "oldwoman", x: 7, y: 8, dir: 0, lines: "oldwoman" },
    { id: "guard", sprite: "soldier", x: 14, y: 2, dir: 0, lines: "guard" },
    { id: "cat", sprite: "cat", x: 21, y: 13, dir: 1, lines: "cat" }
  ], events: [
    { x: 5, y: 6, door: "cellar", to: ["cellar", 4, 6, 3] },
    { x: 18, y: 6, door: "inn" }, { x: 5, y: 17, door: "armory" }, { x: 18, y: 17, door: "itemshop" },
    { x: 11, y: 2, look: "village_sign" },
    { top: true, to: ["forest", 9, 28, 3], need: "c1_done", block: "c1_block" }
  ] },
  cellar: { name: "Elder's Cellar", ja: "長老の地下室", bg: "cellar", build() {
    const m = gMapNew(10, 8, TILE.stoneGray);
    gRect(m, 0, 0, 10, 2, TILE.wallGray, true); gRect(m, 0, 2, 1, 6, TILE.wallGray, true); gRect(m, 9, 2, 1, 6, TILE.wallGray, true);
    gRect(m, 1, 7, 8, 1, TILE.wallGray, true); gSet(m, 4, 7, TILE.stairs, false);
    gBlock(m, 1, 2, [[T(111, 4), T(111, 5)], [T(112, 4), T(112, 5)]]);
    gBlock(m, 7, 5, [[T(111, 6), T(111, 7)], [T(112, 6), T(112, 7)]]);
    gPut(m, 7, 0, TILE.shelfTop); gPut(m, 7, 1, TILE.shelfBot);
    return m;
  }, npcs: [{ id: "elder", sprite: "elder", x: 5, y: 3, dir: 0, talk: "c1_cellar", lines: "elder_after" }],
  props: [{ sprite: "torch", x: 3, y: 1 }, { sprite: "torch", x: 6, y: 1 }],
  events: [{ x: 4, y: 7, to: ["village", 5, 7, 0] }] },
  forest: { name: "Whispering Forest", ja: "ささやきの森", bg: "forest", enc: { rate: 16, area: "forest" }, build() {
    const W = 18, H = 30, m = gMapNew(W, H, TILE.grassDark);
    const cxAt = y => 8 + Math.round(Math.sin(y / 4.2) * 3.5);
    const walk = (x, y) => (x >= cxAt(y) - 1 && x <= cxAt(y) + 1) || (y >= 12 && y <= 16 && x >= 3 && x <= 14) || (y >= 22 && y <= 24 && x >= 6 && x <= 15);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x >= cxAt(y) - 1 && x <= cxAt(y) + 1) gSet(m, x, y, TILE.dirt);
    const used = new Set(), key = (x, y) => x + "," + y;
    for (let y = 0; y < H - 1; y += 2) for (let x = (y / 2) % 2; x < W - 1; x += 2) {
      if ([[0, 0], [1, 0], [0, 1], [1, 1]].some(([a, b]) => walk(x + a, y + b))) continue;
      const v = (x + y) % 4 === 0 ? 0 : 2; gPut(m, x, y, T(1, v), true); gPut(m, x + 1, y, T(1, v + 1), true); gPut(m, x, y + 1, T(2, v), true); gPut(m, x + 1, y + 1, T(2, v + 1), true);
      [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([a, b]) => used.add(key(x + a, y + b)));
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!walk(x, y) && !used.has(key(x, y))) gPut(m, x, y, (x + y) % 3 ? TILE.bush2 : TILE.bush, true);
    for (const [x, y] of [[11, 15], [13, 13]]) gPut(m, x, y, TILE.bush, true);
    for (const [x, y, tl] of [[4, 13, TILE.flowerW], [6, 15, TILE.tuft], [12, 15, TILE.flowerB], [13, 16, TILE.tuft2], [5, 12, TILE.tuft2], [12, 23, TILE.flowerW], [14, 22, TILE.tuft], [4, 16, TILE.flowerP]]) gPut(m, x, y, tl);
    return m;
  }, npcs: [], chests: [{ id: "f1", x: 14, y: 23, item: "herb", n: 3 }, { id: "f2", x: 3, y: 14, gold: 40 }],
  events: [{ rowLE: 16, scene: "c2_forest", once: "c2_forest_seen" }, { bottom: true, to: ["village", 12, 1, 0] }, { top: true, to: ["ruins", 7, 14, 3] }] },
  ruins: { name: "Shrine Ruins", ja: "ほこらの遺跡", bg: "ruins", enc: { rate: 14, area: "ruins" }, build() {
    const m = gMapNew(16, 16, TILE.grassDull);
    gRect(m, 4, 3, 8, 12, TILE.cobbleGray);
    gRect(m, 0, 0, 16, 3, TILE.wallGray, true);
    gSet(m, 7, 1, TILE.archTop, true); gSet(m, 7, 2, TILE.archBot, true); gSet(m, 8, 1, TILE.wallDark, true); gSet(m, 8, 2, TILE.wallDark, true);
    for (const [x, y] of [[4, 4], [11, 4], [4, 9], [11, 9]]) { gPut(m, x, y, TILE.pillarTop, true); gPut(m, x, y + 1, TILE.pillarBot, true); }
    gSet(m, 0, 3, TILE.wallGray, true); gSet(m, 1, 3, TILE.wallGray, true); gSet(m, 0, 4, TILE.wallGray, true); gSet(m, 15, 3, TILE.wallGray, true); gSet(m, 14, 3, TILE.wallGray, true);
    gRect(m, 0, 15, 6, 1, TILE.wallGray, true); gRect(m, 10, 15, 6, 1, TILE.wallGray, true); gSet(m, 0, 14, TILE.wallGray, true); gSet(m, 15, 14, TILE.wallGray, true);
    gTree(m, 0, 7); gTree(m, 14, 9); gTree(m, 1, 11);
    for (const [x, y] of [[3, 7], [12, 12], [5, 13], [10, 3], [2, 4]]) gPut(m, x, y, TILE.rock, true);
    for (const [x, y, tl] of [[2, 9, TILE.tuft], [13, 6, TILE.flowerW], [3, 14, TILE.tuft2], [6, 7, TILE.tuft2], [9, 12, TILE.tuft], [13, 13, TILE.flowerP]]) gPut(m, x, y, tl);
    return m;
  }, npcs: [{ id: "knight", sprite: "knight", x: 7, y: 3, dir: 0, talk: "c2_knight", hideIf: "c2_done" }],
  chests: [{ id: "r1", x: 2, y: 13, eq: "ironsword" }, { id: "r2", x: 13, y: 4, item: "water", n: 2 }],
  events: [{ bottom: true, to: ["forest", 8, 1, 0] }] }
};

/* ---- 町の人のせりふ（英語＋日本語） ---- */
const GLINES = {
  baker: [{ who: "baker", en: "\"Fresh bread! The price? Hmm... I wrote it on a card, but I can't read my own handwriting anymore.\"", ja: "「焼きたてのパンだよ！お値段？うーん……札に書いたんだけど、もう自分の字が読めなくて。」" }],
  boy: [{ who: "child", en: "\"That girl over there is my best friend. I think. She told me so this morning.\"", ja: "「あそこの子、ぼくの親友なんだ。たぶん。今朝、本人がそう言ってた。」" }],
  girl: [{ who: "child", en: "\"I keep a diary so I don't forget. But some pages are turning gray.\"", ja: "「忘れないように日記をつけてるの。でも、ページがところどころ灰色になってきてる。」" }],
  man: [{ who: "villager", en: "\"I've lived here for forty years, but every morning the streets look a little less familiar.\"", ja: "「この村に40年住んでるが、毎朝、通りが少しずつ見慣れないものになっていくんだ。」" }],
  oldwoman: [{ who: "villager", en: "\"Elder Bram lives in the house with the blue roof. He has been sitting in his cellar for days.\"", ja: "「ブラム長老は青い屋根の家に住んでいるよ。もう何日も地下室にこもっているんだ。」" }],
  guard: [{ who: "guard", en: "\"The road north leads to the Whispering Forest. Monsters appear there, so prepare well before you go.\"", ja: "「北の道はささやきの森へ続いている。魔物が出るから、しっかり準備してから行くんだ。」" }],
  cat: [{ who: null, en: "The cat stares at Ren as if it remembers something he doesn't.", ja: "猫は、レンが覚えていない何かを覚えているかのように、じっと彼を見つめている。" }],
  elder_after: [{ who: "elder", en: "\"The shrine lies beyond the forest to the north. Be careful, young man.\"", ja: "「ほこらは北の森の先じゃ。気をつけてな、若いの。」" }],
  vend: [{ who: null, en: "A vending machine. All the labels are blank, as if someone has erased them.", ja: "自動販売機。ラベルがすべて白紙になっている。まるでだれかが消してしまったかのように。" }],
  village_sign: [{ who: null, en: "\"Welcome to Hollowbrook.\" Below it, someone has written: \"Please don't forget us.\"", ja: "「ようこそホロウブルックへ」。その下に、だれかがこう書いている。「どうか、わたしたちを忘れないで。」" }],
  c1_block: [{ who: "lina", en: "\"Let's talk to Elder Bram before we leave the village.\"", ja: "「村を出る前に、ブラム長老に話を聞きに行きましょう。」" }]
};
const GEXTRA_CAST = { child: { name: "Child", ja: "子ども" }, villager: { name: "Villager", ja: "村人" }, guard: { name: "Guard", ja: "門番" } };

/* ---- 場面：rpg_story.js の章から、英文の書き出しで範囲を切り出す ---- */
function gSlice(ch, from, to) {
  const ns = RPG_CHAPTERS[ch].nodes, find = s => s == null ? ns.length : ns.findIndex(n => n.en && n.en.startsWith(s) || n.label === s);
  const a = from == null ? 0 : find(from), b = find(to);
  return ns.slice(a, b).filter(n => !n.end);
}
const GSCENES = {
  p0_station: () => gSlice(0, null, "\"Before we arrive"),
  p0_train: () => gSlice(0, "\"Before we arrive", null).filter(n => !n.battle),
  c1_intro: () => gSlice(1, null, "The elder's house had a cellar"),
  c1_cellar: () => gSlice(1, "The elder's house had a cellar", "That night"),
  c1_night: () => gSlice(1, "That night", null),
  c2_forest: () => gSlice(2, null, "gate"),
  c2_knight: () => gSlice(2, "gate", null)
};

/* ---- 仲間・成長・技 ---- */
const GHEROES = {
  ren: { name: "Ren", ja: "レン", face: "ren", base: { hp: 32, mp: 8, atk: 9, def: 5, mag: 3, spd: 6 }, grow: { hp: 7, mp: 2, atk: 3, def: 2, mag: 1, spd: 1 }, eq: { w: "woodsword", a: "uniform" },
    skills: [{ lv: 2, line: ["power", "flame", "crimson"] }, { lv: 3, id: "wordblade" }] },
  lina: { name: "Lina", ja: "リナ", face: "lina", base: { hp: 24, mp: 18, atk: 4, def: 4, mag: 9, spd: 7 }, grow: { hp: 4, mp: 4, atk: 1, def: 1, mag: 3, spd: 1 }, eq: { w: "oakstaff", a: "robe" },
    skills: [{ lv: 1, line: ["heal", "healplus", "grace"] }, { lv: 1, line: ["spark", "lumen", "starfall"] }, { lv: 4, id: "wordlight" }] }
};
const GSKILLS = {
  power: { name: "Power Strike", ja: "パワーストライク", mp: 2, kind: "atk", pow: 1.7, evo: { lv: 6, to: "flame" } },
  flame: { name: "Flame Strike", ja: "フレイムストライク", mp: 3, kind: "atk", pow: 2.4, evo: { lv: 11, to: "crimson" } },
  crimson: { name: "Crimson Edge", ja: "クリムゾンエッジ", mp: 5, kind: "atk", pow: 3.4 },
  wordblade: { name: "Word Blade", ja: "ワードブレード", mp: 3, kind: "atk", pow: 3.6, word: true, desc: "英単語に正解すると大ダメージ" },
  heal: { name: "Heal", ja: "ヒール", mp: 3, kind: "heal", pow: 2.4, evo: { lv: 6, to: "healplus" } },
  healplus: { name: "Heal+", ja: "ヒール＋", mp: 5, kind: "heal", pow: 4.5, evo: { lv: 12, to: "grace" } },
  grace: { name: "Grace", ja: "グレイス", mp: 9, kind: "healall", pow: 4 },
  spark: { name: "Spark", ja: "スパーク", mp: 2, kind: "mag", pow: 1.9, evo: { lv: 5, to: "lumen" } },
  lumen: { name: "Lumen", ja: "ルーメン", mp: 4, kind: "mag", pow: 2.9, evo: { lv: 10, to: "starfall" } },
  starfall: { name: "Starfall", ja: "スターフォール", mp: 8, kind: "magall", pow: 2.6 },
  wordlight: { name: "Word Light", ja: "ワードライト", mp: 4, kind: "magall", pow: 2.8, word: true, desc: "英単語に正解すると敵全体に大ダメージ" }
};
const gNeed = lv => Math.round(10 * Math.pow(lv, 2.1)); // その次のレベルまでに必要な累計経験値

/* ---- 道具・装備・お店 ---- */
const GITEMS = {
  herb: { name: "Healing Herb", ja: "薬草", price: 8, heal: 35, icon: 1, desc: "HPを35回復" },
  water: { name: "Magic Water", ja: "魔法の水", price: 24, mp: 15, icon: 13, desc: "MPを15回復" },
  feather: { name: "Phoenix Feather", ja: "不死鳥の羽", price: 60, revive: 0.5, icon: 25, desc: "倒れた仲間をHP半分で復活" }
};
const GEQUIP = {
  woodsword: { name: "Wooden Sword", ja: "木の剣", slot: "w", who: "ren", atk: 3, price: 10 },
  bronzesword: { name: "Bronze Sword", ja: "銅の剣", slot: "w", who: "ren", atk: 7, price: 60 },
  ironsword: { name: "Iron Sword", ja: "鉄の剣", slot: "w", who: "ren", atk: 12, price: 190 },
  oakstaff: { name: "Oak Staff", ja: "樫の杖", slot: "w", who: "lina", atk: 1, mag: 3, price: 10 },
  silverrod: { name: "Silver Rod", ja: "銀のロッド", slot: "w", who: "lina", atk: 3, mag: 7, price: 130 },
  uniform: { name: "School Uniform", ja: "学生服", slot: "a", who: "ren", def: 2, price: 0 },
  leather: { name: "Leather Vest", ja: "革のベスト", slot: "a", who: "ren", def: 6, price: 70 },
  chain: { name: "Chain Mail", ja: "鎖かたびら", slot: "a", who: "ren", def: 11, price: 210 },
  robe: { name: "Librarian Robe", ja: "図書館のローブ", slot: "a", who: "lina", def: 3, price: 0 },
  silk: { name: "Silk Cloak", ja: "絹のマント", slot: "a", who: "lina", def: 7, mag: 2, price: 120 }
};
const GSHOPS = { armory: ["bronzesword", "ironsword", "silverrod", "leather", "chain", "silk"], itemshop: ["herb", "water", "feather"] };
const GINN_PRICE = 10;

/* ---- 敵（絵はモケモさんの110体） ---- */
const GFOES = {
  slime: { mon: 1, name: "Drool Slime", ja: "よだれスライム", hp: 16, atk: 7, def: 2, spd: 3, exp: 5, gold: 4 },
  imp: { mon: 8, name: "Moss Imp", ja: "こけのインプ", hp: 22, atk: 9, def: 3, spd: 6, exp: 7, gold: 6 },
  sprite: { mon: 21, name: "Leaf Sprite", ja: "リーフスプライト", hp: 18, atk: 8, def: 2, spd: 9, exp: 6, gold: 5 },
  hedgehog: { mon: 33, name: "Thorn Hedgehog", ja: "いばらハリネズミ", hp: 30, atk: 11, def: 6, spd: 4, exp: 10, gold: 8 },
  owl: { mon: 22, name: "Watcher Owl", ja: "見張りフクロウ", hp: 26, atk: 10, def: 4, spd: 8, exp: 9, gold: 9 },
  ent: { mon: 46, name: "Stump Ent", ja: "切り株のエント", hp: 55, atk: 14, def: 8, spd: 2, exp: 20, gold: 15 },
  goblin: { mon: 9, name: "Shell Goblin", ja: "からゴブリン", hp: 40, atk: 14, def: 7, spd: 6, exp: 16, gold: 14 },
  ghost: { mon: 51, name: "Little Ghost", ja: "ちびゴースト", hp: 34, atk: 13, def: 4, spd: 10, exp: 15, gold: 12 },
  lizard: { mon: 57, name: "Moss Lizard", ja: "こけトカゲ", hp: 48, atk: 16, def: 8, spd: 7, exp: 19, gold: 15 },
  gargoyle: { mon: 7, name: "Iron Gargoyle", ja: "鉄のガーゴイル", hp: 75, atk: 19, def: 12, spd: 5, exp: 32, gold: 26 },
  crow: { mon: 64, name: "Crow Knight", ja: "カラスの騎士", hp: 62, atk: 20, def: 9, spd: 9, exp: 30, gold: 24 },
  // 物語のボス
  hollow: { foe: "hollow", name: "Cellar Hollow", ja: "地下室のホロウ", hp: 85, atk: 9, def: 3, spd: 5, exp: 40, gold: 30, boss: true },
  hknight: { foe: "hknight", name: "The Hollow Knight", ja: "空ろの騎士", hp: 1100, atk: 29, def: 14, spd: 8, exp: 220, gold: 150, boss: true }
};
const GAREAS = {
  forest: [["slime"], ["slime", "slime"], ["imp"], ["sprite", "slime"], ["hedgehog"], ["owl"], ["imp", "sprite"], ["ent"]],
  ruins: [["goblin"], ["ghost", "ghost"], ["lizard"], ["goblin", "ghost"], ["gargoyle"], ["crow"], ["lizard", "ghost"]]
};
const GBOSS_OF = { "Cellar Hollow": "hollow", "The Hollow Knight": "hknight" };

/* ===== 王道RPG：第3章〜終章のデータ =====
   ダンジョンは gDungeon で部屋と通路を自動で組む（同じ seed なら毎回同じ形）。入口は下、出口・ボスは上。
   部屋の中心を spots に入れておき、人・宝箱・場面のきっかけをそこへ置く。 */
function gRng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function gDungeon(o) {
  const rnd = gRng(o.seed), cols = 3, rows = o.rows || 4, W = cols * 8 + 1, H = rows * 7 + 2;
  const m = gMapNew(W, H, o.floor); for (let i = 0; i < W * H; i++) { m.cells[i] = [o.wallBase || o.floor, o.wall]; m.solid[i] = true; }
  const open = (x, y) => { if (x < 1 || y < 0 || x >= W - 1 || y >= H) return; const i = y * W + x; m.cells[i] = [o.floor]; m.solid[i] = false; };
  const rooms = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const rw = 4 + Math.floor(rnd() * 3), rh = 3 + Math.floor(rnd() * 2), x0 = c * 8 + 1 + Math.floor(rnd() * (7 - rw)), y0 = 1 + r * 7 + Math.floor(rnd() * (6 - rh));
    for (let y = y0; y < y0 + rh; y++) for (let x = x0; x < x0 + rw; x++) open(x, y);
    rooms.push({ r, c, x0, y0, rw, rh, cx: x0 + Math.floor(rw / 2), cy: y0 + Math.floor(rh / 2) });
  }
  const R = (r, c) => rooms[r * cols + c];
  const path = new Set(), mark = (x, y) => { open(x, y); path.add(x + "," + y); };
  const dig = (a, b) => { let x = a.cx, y = a.cy; while (x !== b.cx) { mark(x, y); x += Math.sign(b.cx - x); } while (y !== b.cy) { mark(x, y); y += Math.sign(b.cy - y); } mark(x, y); };
  for (let r = 0; r < rows; r++) { dig(R(r, 0), R(r, 1)); dig(R(r, 1), R(r, 2)); }
  for (let r = rows - 1; r > 0; r--) dig(R(r, (rows - r) % 2 ? 0 : 2), R(r - 1, (rows - r) % 2 ? 0 : 2)); // 左右交互に上がる＝くねくね道
  const bot = R(rows - 1, 1), top = R(0, 1);
  for (let y = bot.cy; y < H; y++) mark(bot.cx, y);
  for (let y = 0; y <= top.cy; y++) mark(top.cx, y);
  // 通路と、そのとなりのマスには物を置かない
  const free = (x, y) => ![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => path.has((x + a) + "," + (y + b)));
  // 飾り：部屋の四隅（通路は部屋の中心からなのでふさがない）
  for (const rm of rooms) if (rm !== top) for (const [x, y] of [[rm.x0, rm.y0], [rm.x0 + rm.rw - 1, rm.y0 + rm.rh - 1]]) if (o.deco && free(x, y) && rnd() < 0.7) { const t = o.deco[Math.floor(rnd() * o.deco.length)]; gPut(m, x, y, t, true); }
  for (const rm of rooms) if (o.floorDeco && rnd() < 0.6) gPut(m, rm.x0 + rm.rw - 1, rm.y0, o.floorDeco[Math.floor(rnd() * o.floorDeco.length)]);
  // 宝箱を置く部屋の隅をふさがないよう、四隅のもう片方を使う
  const side = rooms.filter(rm => rm !== top && rm !== bot && rm.c !== 1);
  m.spots = { entry: [bot.cx, H - 2], exit: [top.cx, 1], boss: [top.cx, top.cy], mid: [R(Math.floor(rows / 2), 1).cx, R(Math.floor(rows / 2), 1).cy],
    chest: side.flatMap(rm => [[rm.x0 + rm.rw - 1, rm.y0], [rm.x0, rm.y0 + rm.rh - 1], [rm.x0, rm.y0], [rm.x0 + rm.rw - 1, rm.y0 + rm.rh - 1]].filter(([x, y]) => free(x, y) && !m.solid[y * W + x]).slice(0, 1)) };
  for (const [x, y] of m.spots.chest) m.solid[y * W + x] = false;
  // 日記や手紙を置く場所：宝箱と重ならない部屋の隅
  const used = new Set(m.spots.chest.map(a => a.join(",")));
  m.spots.note = rooms.filter(rm => rm !== top && rm !== bot).flatMap(rm => [[rm.x0, rm.y0 + rm.rh - 1], [rm.x0 + rm.rw - 1, rm.y0], [rm.x0 + rm.rw - 1, rm.y0 + rm.rh - 1], [rm.x0, rm.y0]]
    .filter(([x, y]) => free(x, y) && !m.solid[y * W + x] && !used.has(x + "," + y)).slice(0, 1));
  return m;
}
/* 町：家・店・噴水。o.exits に出口、o.doors に入口の役目 */
function gTownMap(o) {
  const m = gMapNew(26, 22, o.ground);
  const edge = o.edge || "tree";
  const wallAt = (x, y) => { if (edge === "tree") return; gSet(m, x, y, o.wall, true); };
  if (edge === "tree") { for (let x = 0; x < 26; x += 2) { if (!(o.gapTop && x === 12)) gTree(m, x, 0); if (!(o.gapBot && x === 12)) gTree(m, x, 20); } for (let y = 2; y < 20; y += 2) { if (!(o.gapRight && y === 10)) gTree(m, 24, y); if (!(o.gapLeft && y === 10)) gTree(m, 0, y); } }
  else { for (let x = 0; x < 26; x++) { if (!(o.gapTop && (x === 12 || x === 13))) { wallAt(x, 0); wallAt(x, 1); } if (!(o.gapBot && (x === 12 || x === 13))) { wallAt(x, 20); wallAt(x, 21); } } for (let y = 0; y < 22; y++) { wallAt(0, y); wallAt(1, y); if (!(o.gapRight && (y === 10 || y === 11))) { wallAt(24, y); wallAt(25, y); } } }
  gRect(m, 2, 10, 22, 2, o.path); gRect(m, 12, 2, 2, 18, o.path);
  if (o.gapRight) gRect(m, 24, 10, 2, 2, o.path);
  if (o.gapLeft) gRect(m, 0, 10, 2, 2, o.path);
  if (o.gapTop) gRect(m, 12, 0, 2, 2, o.path); if (o.gapBot) gRect(m, 12, 20, 2, 2, o.path);
  TILE.fountain.forEach((t, i) => { const x = 11 + (i % 3), y = 6 + Math.floor(i / 3); gSet(m, x, y, o.path, true); gPut(m, x, y, t); });
  gRect(m, 10, 5, 5, 1, o.path); gRect(m, 10, 9, 5, 1, o.path); gRect(m, 10, 5, 1, 5, o.path); gRect(m, 14, 5, 1, 5, o.path);
  TILE.fountain.forEach((t, i) => { const x = 11 + (i % 3), y = 6 + Math.floor(i / 3); gSet(m, x, y, o.path, true); gPut(m, x, y, t); });
  gHouse(m, 3, 3, 6, o.roofs[0], o.walls[0], 5, o.signs[0]);
  gHouse(m, 16, 3, 6, o.roofs[1], o.walls[1], 18, o.signs[1]);
  gHouse(m, 3, 14, 6, o.roofs[2], o.walls[2], 5, o.signs[2]);
  gHouse(m, 16, 14, 6, o.roofs[3], o.walls[3], 18, o.signs[3]);
  for (const [x1, y1, y2] of [[5, 7, 9], [18, 7, 9], [5, 12, 13], [18, 12, 13]]) gRect(m, x1, y1, 1, y2 - y1 + 1, o.path);
  for (const [x, y, t] of (o.deco || [])) gPut(m, x, y, t, t === TILE.bush || t === TILE.barrelTop || t === TILE.crate);
  return m;
}

/* ---- 第3章〜の強さ（章 t ごと） ---- */
function gTierFoe(mon, t, boss, name, ja, extra) {
  const k = t - 3, bAtk = 43 + k * 8.8, bDef = 16 + k * 4.9;
  const d = boss
    ? { hp: Math.round(2600 * Math.pow(1.18, k)), atk: Math.round(bAtk * 1.15), def: Math.round(bDef), spd: 8 + t, exp: Math.round(320 * Math.pow(1.35, k)), gold: Math.round(200 * Math.pow(1.3, k)), boss: true }
    : { hp: Math.round(62 * Math.pow(1.28, k)), atk: Math.round(bAtk * 0.74), def: Math.round(bDef * 0.8), spd: 5 + t, exp: Math.round(37 * Math.pow(1.15, k)), gold: Math.round(20 * Math.pow(1.3, k)) };
  return { mon, name: name || RPG_MON_NAMES[mon], ja: ja || RPG_MON_NAMES[mon], ...d, ...(extra || {}) };
}
const GAREA2 = {
  cave: { t: 3, mons: [16, 13, 17, 36, 75, 73] }, canal: { t: 4, mons: [56, 53, 39, 54, 55, 31] },
  castle: { t: 5, mons: [64, 7, 12, 105, 102, 106] }, hall: { t: 6, mons: [61, 51, 30, 86, 2, 14] },
  library: { t: 7, mons: [74, 63, 22, 108, 43, 59] }, beach: { t: 8, mons: [44, 69, 42, 76, 52, 39] },
  sea: { t: 9, mons: [82, 68, 69, 14, 11, 34] }, storm: { t: 10, mons: [62, 6, 27, 72, 15, 100] },
  gate: { t: 11, mons: [60, 92, 18, 38, 71, 25] }, throne: { t: 12, mons: [49, 93, 4, 61, 72, 80] }
};
for (const [area, a] of Object.entries(GAREA2)) {
  GAREAS[area] = [];
  a.mons.forEach((mon, i) => { const key = area + "_" + mon; GFOES[key] = gTierFoe(mon, a.t, false); GAREAS[area].push([key]); if (i % 2 === 0) GAREAS[area].push([key, key]); });
  GAREAS[area].push([area + "_" + a.mons[0], area + "_" + a.mons[1], area + "_" + a.mons[2]]);
}
const GBOSS2 = [
  ["Glacier Titan", "氷河の巨人", 101, 3], ["Canal Kraken", "水路のクラーケン", 11, 4], ["Captain Varos", "ヴァロス隊長", 64, 5], ["The Gray Herald", "灰色の使者", 86, 6],
  ["Ink Weaver", "インクの織り手", 61, 7], ["Golden Whale", "黄金のクジラ", 67, 8], ["Abyss Wyrm", "深淵の竜", 88, 9], ["Thunder Lion", "雷獅子", 100, 10],
  ["Gatekeeper of Ash", "灰の門番", 80, 11], ["Queen of Oblivion", "忘却の女王", 74, 12.6]
];
for (const [name, ja, mon, t] of GBOSS2) { const key = "boss_" + mon; GFOES[key] = gTierFoe(mon, t, true, name, ja, name === "Queen of Oblivion" ? { foe: "queen" } : null); GBOSS_OF[name] = key; }

/* ---- 仲間：ガロ ---- */
GHEROES.garo = { name: "Garo", ja: "ガロ", face: "garo", base: { hp: 70, mp: 6, atk: 26, def: 22, mag: 2, spd: 4 }, grow: { hp: 9, mp: 1, atk: 3, def: 3, mag: 0, spd: 1 }, eq: { w: "handaxe", a: "miner" },
  skills: [{ lv: 1, line: ["cleave", "quake", "titanfall"] }] };
GHEROES.ren.skills.push({ lv: 24, id: "promise" });
GHEROES.lina.skills.push({ lv: 24, id: "lantern" });
Object.assign(GSKILLS, {
  cleave: { name: "Cleave", ja: "なぎはらい", mp: 3, kind: "atkall", pow: 1.1, evo: { lv: 20, to: "quake" } },
  quake: { name: "Earthquake", ja: "アースクエイク", mp: 6, kind: "atkall", pow: 1.6, evo: { lv: 30, to: "titanfall" } },
  titanfall: { name: "Titanfall", ja: "タイタンフォール", mp: 10, kind: "atkall", pow: 2.3 },
  promise: { name: "Promise Blade", ja: "約束の剣", mp: 8, kind: "atk", pow: 4.6 },
  lantern: { name: "Lantern of Aster", ja: "アスターの灯", mp: 14, kind: "healall", pow: 7 }
});
Object.assign(GEQUIP, {
  handaxe: { name: "Hand Axe", ja: "手斧", slot: "w", who: "garo", atk: 8, price: 0 },
  miner: { name: "Miner's Coat", ja: "鉱夫の上着", slot: "a", who: "garo", def: 6, price: 0 },
  steelsword: { name: "Steel Sword", ja: "鋼の剣", slot: "w", who: "ren", atk: 20, price: 520 },
  knightarmor: { name: "Knight Armor", ja: "騎士の鎧", slot: "a", who: "ren", def: 18, price: 560 },
  magerod: { name: "Mage Rod", ja: "魔導士のロッド", slot: "w", who: "lina", atk: 6, mag: 13, price: 500 },
  magecloak: { name: "Mage Cloak", ja: "魔導士のマント", slot: "a", who: "lina", def: 12, mag: 4, price: 460 },
  battleaxe: { name: "Battle Axe", ja: "バトルアックス", slot: "w", who: "garo", atk: 18, price: 520 },
  ironplate: { name: "Iron Plate", ja: "鉄の胸当て", slot: "a", who: "garo", def: 16, price: 520 },
  mithrilsword: { name: "Mithril Sword", ja: "ミスリルの剣", slot: "w", who: "ren", atk: 30, price: 1600 },
  mithrilmail: { name: "Mithril Mail", ja: "ミスリルの鎧", slot: "a", who: "ren", def: 28, price: 1700 },
  starrod: { name: "Star Rod", ja: "星のロッド", slot: "w", who: "lina", atk: 9, mag: 21, price: 1500 },
  starcloak: { name: "Star Cloak", ja: "星のマント", slot: "a", who: "lina", def: 20, mag: 6, price: 1400 },
  mithrilaxe: { name: "Mithril Axe", ja: "ミスリルの斧", slot: "w", who: "garo", atk: 28, price: 1600 },
  mithrilplate: { name: "Mithril Plate", ja: "ミスリルの胸当て", slot: "a", who: "garo", def: 26, price: 1600 },
  redpromise: { name: "Red Promise", ja: "紅の約束", slot: "w", who: "ren", atk: 42, price: 0 },
  aegis: { name: "Lantern Robe", ja: "灯のローブ", slot: "a", who: "lina", def: 30, mag: 12, price: 0 },
  earthbreaker: { name: "Earthbreaker", ja: "大地砕き", slot: "w", who: "garo", atk: 40, price: 0 },
  starplate: { name: "Starlight Mail", ja: "星明かりの鎧", slot: "a", who: "ren", def: 38, price: 0 }
});
Object.assign(GITEMS, {
  hiherb: { name: "Great Herb", ja: "上薬草", price: 60, heal: 160, icon: 1, desc: "HPを160回復" },
  hiwater: { name: "Holy Water", ja: "聖なる水", price: 150, mp: 50, icon: 13, desc: "MPを50回復" }
});
GSHOPS.capital_arms = ["steelsword", "knightarmor", "magerod", "magecloak", "battleaxe", "ironplate"];
GSHOPS.capital_items = ["herb", "hiherb", "water", "hiwater", "feather"];
GSHOPS.harbor_arms = ["mithrilsword", "mithrilmail", "starrod", "starcloak", "mithrilaxe", "mithrilplate"];
GSHOPS.harbor_items = ["hiherb", "water", "hiwater", "feather"];

/* ---- マップ（第3章〜） ---- */
const GD = (seed, rows, wall, floor, deco, floorDeco) => () => gDungeon({ seed, rows, wall, floor, deco, floorDeco });
const DECO_ROCK = [TILE.rock, T(8, 0)], DECO_ICE = [T(165, 4), T(144, 0)];
Object.assign(GMAPS, {
  cave: { name: "Crystal Caves", ja: "水晶の洞窟", bg: "cave", area: "cave", enc: { rate: 14, area: "cave" }, intro: "c3_enter", build: GD(31, 5, T(144, 0), TILE.gravel, DECO_ROCK, [T(8, 0)]),
    npcs: [{ id: "garo", sprite: "garo", at: "mid", dir: 0, talk: "c3_camp", hideIf: "garo_joined" }, { id: "titan", sprite: "golem", at: "boss", dir: 0, talk: "c3_boss", hideIf: "c3_done" }],
    chests: [{ id: "cv1", at: 0, item: "hiherb", n: 2 }, { id: "cv2", at: 1, eq: "battleaxe" }, { id: "cv3", at: 2, gold: 300 }],
    events: [{ bottom: true, to: ["ruins", 7, 4, 0] }, { top: true, to: ["canal", "entry", null, 3], need: "c3_done" }] },
  canal: { name: "Capital Waterway", ja: "王都の地下水路", bg: "canal", area: "canal", enc: { rate: 14, area: "canal" }, intro: "c4_enter", build: GD(47, 5, T(31, 4), T(38, 1), [TILE.barrelTop, TILE.crate], [T(7, 4)]),
    npcs: [{ id: "kraken", sprite: "beast", at: "boss", dir: 0, talk: "c4_boss", hideIf: "c4_done" }],
    chests: [{ id: "cn1", at: 0, item: "water", n: 3 }, { id: "cn2", at: 1, eq: "knightarmor" }, { id: "cn3", at: 3, item: "feather", n: 1 }],
    events: [{ at: "mid", r: 2, scene: "c4_mid", once: "c4_mid_seen" }, { bottom: true, to: ["cave", "exit", null, 0] }, { top: true, to: ["capital", 12, 19, 3], need: "c4_done" }] },
  capital: { name: "Royal Capital", ja: "王都アスター", bg: "castle", intro: "c5_enter", build: () => gTownMap({ ground: TILE.tileGray, path: TILE.cobble, edge: "wall", wall: T(53, 0), gapTop: true, gapBot: true, gapRight: true,
      roofs: [TILE.roofBlue, TILE.roofRed, TILE.roofBlue, TILE.roofRed], walls: [T(53, 0), T(53, 0), T(57, 0), T(53, 0)], signs: [TILE.signInn, TILE.signSword, TILE.signItem, null],
      deco: [[3, 9, TILE.flowerW], [22, 9, TILE.flowerP], [9, 13, TILE.bush], [16, 13, TILE.bush]] }),
    npcs: [{ id: "c_man", sprite: "man", x: 8, y: 11, dir: 2, lines: "capital_man" }, { id: "c_woman", sprite: "woman", x: 17, y: 10, dir: 1, lines: "capital_woman" }, { id: "c_guard", sprite: "soldier", x: 11, y: 2, dir: 0, lines: "capital_guard" }],
    events: [{ x: 5, y: 6, door: "inn" }, { x: 18, y: 6, door: "capital_arms" }, { x: 5, y: 17, door: "capital_items" }, { x: 18, y: 17, to: ["library", "entry", null, 3], need: "c6_done", block: "library_closed" },
      { top: true, to: ["castle", "entry", null, 3] }, { bottom: true, to: ["canal", "exit", null, 0] }, { right: true, to: ["harbor", 2, 10, 2], need: "c7_done", block: "harbor_closed" }] },
  castle: { name: "The White Castle", ja: "白い城", bg: "hall", area: "castle", enc: { rate: 15, area: "castle" }, build: GD(59, 4, T(53, 0), T(39, 2), [TILE.pillarTop, T(103, 3), T(103, 4)]),
    npcs: [{ id: "king", sprite: "king", at: "boss", dir: 0, talk: "c5_boss", hideIf: "c5_done" }],
    chests: [{ id: "cs1", at: 0, eq: "magecloak" }, { id: "cs2", at: 1, item: "hiherb", n: 3 }],
    events: [{ bottom: true, to: ["capital", 12, 1, 0] }, { top: true, to: ["hall", "entry", null, 3], need: "c5_done" }] },
  hall: { name: "Hall of Lanterns", ja: "灯の回廊", bg: "night_hall", area: "hall", enc: { rate: 14, area: "hall" }, intro: "c6_enter", build: GD(71, 5, T(152, 0), T(38, 3), [T(123, 4), T(124, 7)], [T(125, 4)]),
    npcs: [{ id: "herald", sprite: "herald", at: "boss", dir: 0, talk: "c6_boss", hideIf: "c6_done" }],
    chests: [{ id: "hl1", at: 0, item: "hiwater", n: 2 }, { id: "hl2", at: 1, eq: "magerod" }, { id: "hl3", at: 2, gold: 900 }],
    events: [{ at: "mid", r: 2, scene: "c6_mid", once: "c6_mid_seen" }, { bottom: true, to: ["castle", "exit", null, 0] }] },
  library: { name: "Great Library", ja: "大図書館", bg: "library", area: "library", enc: { rate: 15, area: "library" }, intro: "c7_enter", build: GD(83, 5, TILE.shelfBot, TILE.woodFloor, [T(119, 0), T(119, 1)], [T(119, 3)]),
    npcs: [{ id: "weaver", sprite: "herald", at: "boss", dir: 0, talk: "c7_boss", hideIf: "c7_done" }],
    chests: [{ id: "lb1", at: 0, item: "hiherb", n: 4 }, { id: "lb2", at: 1, eq: "ironplate" }, { id: "lb3", at: 2, gold: 1200 }],
    events: [{ at: "mid", r: 2, scene: "c7_mid", once: "c7_mid_seen" }, { bottom: true, to: ["capital", 18, 18, 0] }] },
  harbor: { name: "Harbor Town", ja: "港町", bg: "harbor", intro: "c8_enter", build: () => gTownMap({ ground: TILE.sand, path: TILE.plank, edge: "tree", gapRight: true, gapLeft: true,
      roofs: [TILE.roofOrange, TILE.roofBrown, TILE.roofOrange, TILE.roofBlue], walls: [TILE.woodWall, TILE.woodWall, TILE.brickWall, TILE.woodWall], signs: [TILE.signInn, TILE.signSword, TILE.signItem, null],
      deco: [[21, 12, TILE.barrelTop], [22, 12, TILE.crate], [3, 12, TILE.crate], [9, 9, TILE.flowerY]] }),
    npcs: [{ id: "sailor", sprite: "oldman", x: 20, y: 9, dir: 0, lines: "sailor" }, { id: "ella", sprite: "ella", x: 15, y: 18, dir: 0, talk: "c8_mid", lines: "ella_after" }],
    events: [{ x: 5, y: 6, door: "inn" }, { x: 18, y: 6, door: "harbor_arms" }, { x: 5, y: 17, door: "harbor_items" }, { left: true, to: ["capital", 23, 10, 1] }, { right: true, to: ["beach", 1, 6, 2] }] },
  beach: { name: "Gold Shore", ja: "黄金の浜", bg: "beach", area: "beach", enc: { rate: 13, area: "beach" }, build() {
      const m = gMapNew(18, 13, TILE.sand); gRect(m, 0, 0, 18, 2, T(144, 0), true); gRect(m, 15, 0, 3, 13, T(144, 0), true);
      for (const [x, y] of [[4, 4], [9, 9], [12, 3], [6, 10]]) gPut(m, x, y, TILE.rock, true); gRect(m, 0, 12, 18, 1, T(144, 0), true);
      for (const [x, y, t] of [[3, 7, TILE.tuft], [10, 6, TILE.tuft2], [7, 3, TILE.flowerW]]) gPut(m, x, y, t);
      m.spots = { boss: [13, 6], entry: [1, 6] }; return m; },
    npcs: [{ id: "whale", sprite: "beast", x: 13, y: 6, dir: 1, talk: "c8_boss", hideIf: "c8_done" }],
    chests: [{ id: "bc1", x: 2, y: 2, item: "hiherb", n: 2 }],
    events: [{ left: true, to: ["harbor", 23, 10, 1] }, { x: 14, y: 6, to: ["sea", "entry", null, 3], need: "c8_done" }] },
  sea: { name: "Sunken Archive", ja: "沈んだ書庫", bg: "sea", area: "sea", enc: { rate: 14, area: "sea" }, intro: "c9_enter", build: GD(97, 5, T(144, 0), TILE.floorTile, [T(113, 2), T(165, 4)], [T(7, 6)]),
    npcs: [{ id: "wyrm", sprite: "beast", at: "boss", dir: 0, talk: "c9_boss", hideIf: "c9_done" }],
    chests: [{ id: "se1", at: 0, eq: "aegis" }, { id: "se2", at: 1, item: "hiwater", n: 2 }, { id: "se3", at: 2, eq: "earthbreaker" }],
    events: [{ at: "mid", r: 2, scene: "c9_mid", once: "c9_mid_seen" }, { bottom: true, to: ["beach", 13, 7, 0] }, { top: true, to: ["storm", "entry", null, 3], need: "c9_done" }] },
  storm: { name: "Storm Sky", ja: "嵐の空", bg: "storm", area: "storm", enc: { rate: 13, area: "storm" }, intro: "c10_enter", build: GD(113, 6, T(137, 0), TILE.stoneTile, [T(113, 2)], [T(165, 2)]),
    npcs: [{ id: "lion", sprite: "beast", at: "boss", dir: 0, talk: "c10_boss", hideIf: "c10_done" }],
    chests: [{ id: "st1", at: 0, eq: "redpromise" }, { id: "st2", at: 1, item: "feather", n: 2 }, { id: "st3", at: 3, eq: "starplate" }],
    events: [{ at: "mid", r: 2, scene: "c10_mid", once: "c10_mid_seen" }, { bottom: true, to: ["sea", "exit", null, 0] }, { top: true, to: ["gate", "entry", null, 3], need: "c10_done" }] },
  gate: { name: "Gate of Flame", ja: "炎の門", bg: "gate", area: "gate", enc: { rate: 13, area: "gate" }, intro: "c11_enter", build: GD(127, 5, T(142, 0), TILE.cobbleBrown, [T(123, 4)], [T(124, 7)]),
    npcs: [{ id: "king2", sprite: "king", at: "mid", dir: 0, talk: "c11_mid", lines: "king_gate" }, { id: "ash", sprite: "beast", at: "boss", dir: 0, talk: "c11_boss", hideIf: "c11_done" }],
    chests: [{ id: "gt1", at: 0, item: "hiherb", n: 5 }, { id: "gt2", at: 1, item: "hiwater", n: 3 }],
    events: [{ bottom: true, to: ["storm", "exit", null, 0] }, { top: true, to: ["throne", "entry", null, 3], need: "c11_done" }] },
  throne: { name: "Throne of Oblivion", ja: "忘却の玉座", bg: "throne", area: "throne", enc: { rate: 16, area: "throne" }, intro: "c12_enter", build: GD(139, 4, T(152, 0), T(39, 2), [T(103, 3), T(103, 4)]),
    npcs: [{ id: "queen", sprite: "mio", at: "boss", dir: 0, talk: "c12_boss", hideIf: "c12_done" }],
    chests: [{ id: "th1", at: 0, item: "feather", n: 3 }],
    events: [{ bottom: true, to: ["gate", "exit", null, 0] }] }
});
// 遺跡の奥の門 → 洞窟（騎士を倒したあと）
GMAPS.ruins.events.push({ x: 7, y: 3, to: ["cave", "entry", null, 3], need: "c2_done" });

Object.assign(GLINES, {
  capital_man: [{ who: "villager", en: "\"I gave away the memory of my first love. Now I can't remember why I feel lonely at night.\"", ja: "「初恋の記憶を差し出したんだ。今は、なぜ夜になるとさびしいのか思い出せない。」" }],
  capital_woman: [{ who: "villager", en: "\"The library is beside the item shop, but it's sealed. They say only someone with a true memory can open it.\"", ja: "「図書館は道具屋のとなりよ。でも封印されているの。本当の記憶を持つ人しか開けられないんですって。」" }],
  capital_guard: [{ who: "guard", en: "\"The castle is to the north. His Majesty sees no one... but the doors are strangely open today.\"", ja: "「城は北だ。陛下はだれにもお会いにならない……だが、今日はなぜか扉が開いている。」" }],
  library_closed: [{ who: "lina", en: "\"The library is sealed. We need to find out more inside the castle first.\"", ja: "「図書館は封印されてる。先に城の中で手がかりを探しましょう。」" }],
  harbor_closed: [{ who: "lina", en: "\"Let's go to the Great Library before we leave the capital.\"", ja: "「王都を出る前に、大図書館へ行きましょう。」" }],
  sailor: [{ who: "sailor", en: "\"The beach to the east is guarded by the Golden Whale. Bring strong weapons, young ones.\"", ja: "「東の浜は黄金のクジラが守っている。強い武器を持っていけよ、若いの。」" }],
  ella_after: [{ who: "ella", en: "\"Please bring my father home safely. I still owe him a hundred hugs.\"", ja: "「父を無事に連れて帰ってきてね。まだ百回はハグしなきゃいけないの。」" }],
  king_gate: [{ who: "king", en: "\"Go, boy. The gate will stay open as long as I stand.\"", ja: "「行け、少年。わたしが立っているかぎり、門は開いている。」" }]
});

/* ---- 場面 ---- */
const gLab = (ch, a, b) => () => { const ns = RPG_CHAPTERS.find(c => c.id === ch).nodes, i = ns.findIndex(n => n.label === a), j = b ? ns.findIndex(n => n.label === b) : ns.length; return ns.slice(i, j < 0 ? ns.length : j).filter(n => !n.end); };
Object.assign(GSCENES, {
  c3_enter: gLab("c3", "c3_enter", "c3_camp"), c3_camp: gLab("c3", "c3_camp", "c3_boss"), c3_boss: gLab("c3", "c3_boss"),
  c4_enter: gLab("c4", "c4_enter", "c4_mid"), c4_mid: gLab("c4", "c4_mid", "c4_boss"), c4_boss: gLab("c4", "c4_boss"),
  c5_enter: gLab("c5", "c5_enter", "c5_boss"), c5_boss: gLab("c5", "c5_boss"),
  c6_enter: gLab("c6", "c6_enter", "c6_mid"), c6_mid: gLab("c6", "c6_mid", "c6_boss"), c6_boss: gLab("c6", "c6_boss"),
  c7_enter: gLab("c7", "c7_enter", "c7_mid"), c7_mid: gLab("c7", "c7_mid", "c7_boss"), c7_boss: gLab("c7", "c7_boss"),
  c8_enter: gLab("c8", "c8_enter", "c8_mid"), c8_mid: gLab("c8", "c8_mid", "c8_boss"), c8_boss: gLab("c8", "c8_boss"),
  c9_enter: gLab("c9", "c9_enter", "c9_mid"), c9_mid: gLab("c9", "c9_mid", "c9_boss"), c9_boss: gLab("c9", "c9_boss"),
  c10_enter: gLab("c10", "c10_enter", "c10_mid"), c10_mid: gLab("c10", "c10_mid", "c10_boss"), c10_boss: gLab("c10", "c10_boss"),
  c11_enter: gLab("c11", "c11_enter", "c11_mid"), c11_mid: gLab("c11", "c11_mid", "c11_boss"), c11_boss: gLab("c11", "c11_boss"),
  c12_enter: gLab("c12", "c12_enter", "c12_boss"), c12_boss: gLab("c12", "c12_boss"),
  ep_all: gLab("ep", "ep_all")
});
/* 場面が終わったあと（章のクリアなど） */
const GDONE2 = {
  c3_camp: { join: "garo", msg: ["Garo joined the party!", "ガロが仲間になった！　洞窟の奥にいる番人をたおそう。"] },
  c3_boss: { flag: "c3_done", clear: "c3", msg: ["The way to the capital is open.", "第3章クリア！　レンは旅人の上着を手に入れた。洞窟の北の出口から、王都の地下水路へ進もう。"] },
  c4_boss: { flag: "c4_done", clear: "c4", msg: ["The capital lies ahead.", "第4章クリア！　水路の北から王都へ。王都にはいい武器と防具が売っている。"] },
  c5_boss: { flag: "c5_done", clear: "c5", msg: ["The Hall of Lanterns lies deeper in the castle.", "第5章クリア！　城の奥（北）にある『灯の回廊』へ進もう。"] },
  c6_boss: { flag: "c6_done", clear: "c6", msg: ["The library seal is broken.", "第6章クリア！　王都の大図書館（道具屋のとなり）の封印が解けた。"] },
  c7_boss: { flag: "c7_done", clear: "c7", msg: ["The road to the harbor is open.", "第7章クリア！　王都の東の門から港町へ行けるようになった。"] },
  c8_boss: { flag: "c8_done", clear: "c8", msg: ["A stairway opened in the sea.", "第8章クリア！　浜の東の端から、海の底の書庫へ下りられる。港町で装備を整えよう。"] },
  c9_boss: { flag: "c9_done", clear: "c9", msg: ["A stairway of light rises into the storm.", "第9章クリア！　書庫の北から、嵐の空へ。"] },
  c10_boss: { flag: "c10_done", clear: "c10", msg: ["The floating castle awaits.", "第10章クリア！　北の門から、浮かぶ城へ。"] },
  c11_boss: { flag: "c11_done", clear: "c11", msg: ["The throne room lies beyond.", "第11章クリア！　いよいよ最後の玉座の間へ。準備を整えて進もう。"] },
  c12_boss: { flag: "c12_done", clear: "c12", ending: true }
};

/* ===== 『Aster Ⅰ』書き足し（序章〜第6章） =====
   1) 章の途中に場面を足す（rpgAddAfter：書き出しの英文の直後に入れる）
   2) 宿屋に泊まったときの仲間の会話（GINNTALK）
   3) 町の人の長い会話（GLINES を上書き）と、新しい町の人（GMAPS の npcs に足す） */
Object.assign(RPG_CAST, {
  passenger: { name: "Old Woman", ja: "老婦人" },
  mom: { name: "Mother", ja: "母" },
  haru: { name: "Haru", ja: "ハル" },
  boatman: { name: "Boatman", ja: "渡し守" },
  smuggler: { name: "Smuggler", ja: "密輸人" },
  priest: { name: "Lantern Keeper", ja: "灯守り" }
});
Object.assign(GEXTRA_CAST, { scholar: { name: "Scholar", ja: "学者" }, merchant: { name: "Merchant", ja: "商人" }, soldier: { name: "Soldier", ja: "兵士" }, widow: { name: "Widow", ja: "未亡人" } });

function rpgAddBefore(chId, start, nodes) {
  const ch = RPG_CHAPTERS.find(c => c.id === chId); const i = ch ? ch.nodes.findIndex(n => n.en && n.en.startsWith(start)) : -1;
  if (i < 0) { console.warn("rpgAddBefore: not found", chId, start); return; } ch.nodes.splice(i, 0, ...nodes);
}
function rpgAddAfter(chId, start, nodes) {
  const ch = RPG_CHAPTERS.find(c => c.id === chId); if (!ch) return;
  const i = ch.nodes.findIndex(n => n.en && n.en.startsWith(start));
  if (i < 0) { console.warn("rpgAddAfter: not found", chId, start); return; }
  ch.nodes.splice(i + 1, 0, ...nodes);
}

/* ───────── 序章 ───────── */
rpgAddAfter("p0", "Her room was now used for storage.", [
  { who: null, en: "He still remembered the last morning clearly. Mio had been standing at the door with her bag, staring at her shoes.", ja: "最後の朝のことは、今でもはっきり覚えている。ミオはかばんを持って玄関に立ち、自分の靴をじっと見つめていた。" },
  { who: "mio", face: "neutral", en: "\"Hey, Ren. If I disappeared one day, would you be sad?\"", ja: "「ねえ、お兄ちゃん。もしわたしがある日いなくなったら、悲しい？」" },
  { who: "ren", en: "\"What kind of question is that? Hurry up, or you'll be late.\"", ja: "「なんだよその質問。早くしないと遅刻するぞ。」" },
  { who: "mio", face: "smile", en: "\"...Yeah. You're right. See you later.\"", ja: "「……そうだね。じゃあ、行ってきます。」" },
  { who: null, en: "She smiled, but it was a thin, tired smile. He had not even looked up from his phone. That was the last thing she ever said to him.", ja: "彼女はほほえんだ。でもそれは、うすくて疲れた笑顔だった。彼は携帯から顔を上げさえしなかった。それが、妹が彼に言った最後の言葉になった。" },
  { who: "ren", face: "sad", en: "\"If I had answered properly... if I had just said yes...\"", ja: "「あのとき、ちゃんと答えていれば……『悲しいに決まってる』って、ひとこと言っていれば……」" },
  { who: null, en: "For a year, that question had followed him everywhere: to school, to bed, into every dream.", ja: "この1年、あの問いはどこへでもついてきた。学校へも、ベッドへも、すべての夢の中へも。" }
]);
rpgAddAfter("p0", "Outside the window, the town melted into gold,", [
  { who: null, en: "The carriage was almost empty. Only an old woman sat near the back, holding an envelope that had never been opened.", ja: "車内はほとんど空っぽだった。うしろのほうに老婦人がひとり座っているだけで、一度も開けられたことのない封筒を手にしていた。" },
  { who: "passenger", en: "\"Are you going to Aster too, young man? I'm going to deliver this letter. I wrote it fifty years ago, but I was too proud to send it.\"", ja: "「あなたもアスターへ行くの？わたしはこの手紙を届けに行くのよ。50年前に書いたのに、意地を張って出せなかったの。」" },
  { who: "ren", en: "\"Who is it for?\"", ja: "「だれに宛てたものなんですか？」" },
  { who: "passenger", en: "\"My older sister. We had a terrible argument, and we never spoke again. When she died, everyone slowly forgot her. Even I began to forget her voice.\"", ja: "「姉よ。ひどいけんかをして、それきり口をきかなかった。姉が亡くなると、みんな少しずつ姉のことを忘れていった。わたしでさえ、姉の声を忘れかけたの。」" },
  { who: "passenger", en: "\"But one night I found this letter in a drawer, and I remembered everything. So I'm taking it to the place where forgotten people go.\"", ja: "「でもある晩、引き出しでこの手紙を見つけて、全部思い出したの。だから、忘れられた人が行く場所へ持っていくのよ。」" },
  { who: "ren", face: "sad", en: "\"...I hope she reads it.\"", ja: "「……お姉さんが、読んでくれるといいですね。」" },
  { who: "passenger", en: "\"So do I. You're looking for someone too, aren't you? Don't wait fifty years, dear. Some words lose their meaning if you keep them too long.\"", ja: "「わたしもそう願ってる。あなたもだれかを探しているんでしょう？50年も待っちゃだめよ。言葉の中には、長くしまっておくと意味をなくしてしまうものもあるの。」" },
  { who: null, en: "When Ren looked back a moment later, the seat was empty. Only the scent of old paper remained.", ja: "少しして振り返ると、その席は空っぽだった。古い紙のにおいだけが残っていた。" }
]);

/* ───────── 第1章 ───────── */
rpgAddAfter("c1", "\"Then perhaps the two are connected.", [
  { who: "ren", en: "\"Wait. Before we go, tell me more about this place. What exactly is Aster?\"", ja: "「待ってくれ。行く前に、もう少しここのことを教えてくれ。アスターって、いったい何なんだ？」" },
  { who: "lina", en: "\"Think of it as the back side of your world. When something is completely forgotten there, it doesn't simply vanish. It falls through, like a coin through a hole in a pocket, and lands here.\"", ja: "「あなたの世界の裏側だと思って。向こうで何かが完全に忘れられると、それはただ消えるんじゃない。ポケットの穴から硬貨が落ちるみたいにこぼれ落ちて、ここにたどり着くの。」" },
  { who: "lina", en: "\"Old toys, songs nobody sings anymore, the names of streets that were rebuilt. And sometimes people. Everything that once mattered to someone.\"", ja: "「古いおもちゃ、もうだれも歌わない歌、作り直された通りの名前。それに、ときには人も。かつてだれかにとって大切だったもの、全部。」" },
  { who: "ren", en: "\"So this village...\"", ja: "「じゃあ、この村も……」" },
  { who: "lina", face: "sad", en: "\"Hollowbrook was a real village once, in your world. A dam was built, and it was flooded. The people moved away, and after a few generations, nobody remembered it at all.\"", ja: "「ホロウブルックは、昔はあなたの世界の本当の村だったの。ダムができて、水の底に沈んだ。人々は引っ越して、何世代かたつと、もうだれも覚えていなかった。」" },
  { who: "lina", en: "\"Here, it gets a second life. Or at least, it used to. Since the Fading began, even forgotten things are being forgotten again.\"", ja: "「ここでは、二度目の命をもらえる。少なくとも、前はそうだった。色あせが始まってから、忘れられたものが、もう一度忘れられていくの。」" },
  { who: "ren", en: "\"Forgotten twice... Then they really disappear?\"", ja: "「二度忘れられたら……本当に消えてしまうのか？」" },
  { who: "lina", face: "sad", en: "\"Yes. There is nowhere further to fall.\"", ja: "「ええ。その先に、落ちていく場所はないから。」" }
]);
rpgAddAfter("c1", "\"These belonged to my grandson...", [
  { who: "elder", en: "\"His name was Tobin. He loved to collect smooth stones from the river and line them up on my windowsill.\"", ja: "「名前はトビンじゃった。川からすべすべの石を拾ってきては、わしの窓辺に並べるのが好きでな。」" },
  { who: "elder", en: "\"When he was seven, he caught a fever. I sat by his bed for three nights. On the fourth morning, he smiled at me and closed his eyes.\"", ja: "「7つのとき、熱を出した。わしは三晩、あの子のそばに座っておった。四日目の朝、あの子はわしにほほえんで、目を閉じた。」" },
  { who: "elder", en: "\"The pain was so heavy that I could not breathe. So when the gray dust came, part of me was glad. I let it take him from my mind.\"", ja: "「あまりに痛みが重くて、息ができんかった。だから灰色の粉が来たとき、わしの一部は喜んだのじゃ。あの子を心から持っていかせてしまった。」" },
  { who: "ren", face: "sad", en: "\"...I understand. More than you think.\"", ja: "「……わかります。思っている以上に。」" },
  { who: "elder", en: "\"But a man who forgets his grandson is no longer a grandfather. He is just an old man sitting in the dark, holding a box he cannot open.\"", ja: "「じゃが、孫を忘れた男は、もう祖父ではない。開けられん箱を抱えて、暗がりに座っておるただの老人じゃ。」" }
]);
rpgAddBefore("c1", "Lina's lantern flickered for a moment", [
  { who: "ren", en: "\"...Mio was the kind of person who apologized when other people bumped into her.\"", ja: "「……ミオは、人がぶつかってきても自分が謝るようなやつだった。」" },
  { who: "ren", en: "\"She was terrible at math but amazing at drawing. She could draw a cat in ten seconds that looked more alive than a real one.\"", ja: "「数学は全然だめなのに、絵はすごくうまかった。10秒で描いたネコが、本物より生きてるみたいに見えるんだ。」" },
  { who: "ren", face: "smile", en: "\"When I was in middle school and got into a fight, she put a bandage on my face with a cat drawn on it. I had to wear it to school for a week.\"", ja: "「俺が中学でけんかしたとき、あいつがネコの絵を描いたばんそうこうを顔に貼ってきてさ。一週間、それで学校に行くはめになった。」" },
  { who: "lina", face: "smile", en: "\"She sounds wonderful.\"", ja: "「すてきな妹さんね。」" },
  { who: "ren", face: "sad", en: "\"She was. She is. ...See? I'm already using the past tense. That's what scares me most.\"", ja: "「すてきだった。……すてきなんだ。ほら、もう過去形で話してる。それがいちばん怖いんだ。」" }
]);

/* ───────── 第2章 ───────── */
rpgAddAfter("c2", "As they walked, the leaves seemed to whisper", [
  { who: "voice", en: "\"...don't forget to buy milk... I'm sorry I yelled... happy birthday, Grandpa... where did I leave my keys...\"", ja: "「……牛乳買うの忘れないでね……どなってごめん……おじいちゃん、誕生日おめでとう……鍵どこに置いたっけ……」" },
  { who: "ren", en: "\"These are all... ordinary things people said.\"", ja: "「これ全部……人が言った、ふつうの言葉だ。」" },
  { who: "lina", en: "\"Ordinary things are the first to be forgotten. Nobody keeps a record of what they said at breakfast. But to someone, those words were the whole world.\"", ja: "「ふつうのことほど、最初に忘れられるの。朝ごはんのときに何を言ったかなんて、だれも記録しない。でも、だれかにとっては、その言葉が世界のすべてだった。」" },
  { who: "lina", en: "\"When I was little, my teacher at the library told me that a person is made of small words more than big events. I didn't understand it then.\"", ja: "「小さいころ、図書館の先生が言ってたの。人は大きな出来事よりも、小さな言葉でできているんだって。そのときは意味がわからなかった。」" },
  { who: "ren", en: "\"And now?\"", ja: "「今は？」" },
  { who: "lina", face: "smile", en: "\"Now I think she was right. When you talked about Mio's cat bandage last night, I felt like I knew her a little.\"", ja: "「今は、先生は正しかったと思う。ゆうべ、あなたがミオのネコのばんそうこうの話をしたとき、わたし、少しだけ彼女を知っている気がしたもの。」" }
]);
rpgAddAfter("c2", "\"Now I remember. I served a young girl", [
  { who: "knight", en: "\"Before that, I was a knight of the old kingdom. My name was Sir Aldous. I swore to protect the princess, but on the night of the fire, I was not there.\"", ja: "「それより前、わたしは古い王国の騎士だった。名はアルダス。王女を守ると誓ったが、火事の夜、わたしはその場にいなかった。」" },
  { who: "knight", en: "\"I was drinking in a tavern, laughing with friends. By the time I ran back, the tower had already fallen. Nobody blamed me. That was the worst part.\"", ja: "「酒場で、友と笑いながら飲んでいたのだ。走って戻ったときには、塔はもう崩れていた。だれもわたしを責めなかった。それがいちばんつらかった。」" },
  { who: "knight", en: "\"I asked to be forgotten, so that no one would remember my failure. And the world granted my wish.\"", ja: "「わたしは、自分の失敗をだれも覚えていないように、忘れられることを願った。そして世界はその願いをかなえた。」" },
  { who: "lina", face: "sad", en: "\"...Just like her.\"", ja: "「……彼女と同じね。」" }
]);

/* ───────── 第3章 ───────── */
rpgAddAfter("c3", "\"Yes. Somewhere in here, there may even be", [
  { who: null, en: "As they walked deeper, the crystals began to show faint images: a child learning to ride a bicycle, a couple dancing in a kitchen, a dog waiting at a train station.", ja: "奥へ進むにつれて、水晶にかすかな映像が浮かび始めた。自転車の練習をする子ども、台所で踊る夫婦、駅で待ち続ける犬。" },
  { who: "ren", en: "\"That dog... it's been waiting a long time, hasn't it?\"", ja: "「あの犬……ずっと待ってるんだよな。」" },
  { who: "lina", face: "sad", en: "\"Its owner moved to another city and never came back. The dog waited every day until it was old. Then everyone forgot both of them.\"", ja: "「飼い主は別の町へ引っ越して、二度と戻らなかった。犬は年をとるまで毎日待っていた。そのあと、みんながふたりとも忘れてしまったの。」" },
  { who: "ren", en: "\"That's cruel.\"", ja: "「ひどい話だな。」" },
  { who: "lina", en: "\"Is it? The dog never stopped believing. I think it was happy, in its own way. Waiting for someone you love is a kind of love too.\"", ja: "「そうかしら。犬は最後まで信じるのをやめなかった。あの子なりに幸せだったと思う。好きな人を待つことも、ひとつの愛だから。」" }
]);
rpgAddAfter("c3", "Garo picked up his axe and the unfinished coat.", [
  { who: "garo", en: "\"I've been digging in this mountain for thirty years. Do you know why I never left?\"", ja: "「わしはこの山を30年掘り続けてきた。なぜ出ていかんかったか、わかるか？」" },
  { who: "ren", en: "\"Because of the crystals?\"", ja: "「水晶のためか？」" },
  { who: "garo", en: "\"Because every morning, I felt I was waiting for someone. I didn't know who. I'd look at the tunnel entrance as if a person might walk in, carrying good news.\"", ja: "「毎朝、だれかを待っておる気がしたからじゃ。だれかはわからん。だれかが朗報を持って入ってきそうな気がして、トンネルの入口を見ておった。」" },
  { who: "garo", en: "\"And every night, I worked on this coat. My hands knew how to sew it, even when my head had forgotten why.\"", ja: "「そして毎晩、この上着を縫っておった。頭がなぜかを忘れても、手は縫い方を覚えておったんじゃ。」" },
  { who: "lina", face: "smile", en: "\"Hands remember things that hearts are afraid to.\"", ja: "「心がこわがって思い出せないことを、手は覚えているものよ。」" },
  { who: "garo", en: "\"Hmph. Library girls and their pretty sayings. ...But maybe you're right.\"", ja: "「ふん。図書館の娘は、気のきいたことを言いおる。……じゃが、そうかもしれんな。」" }
]);

/* ───────── 第4章 ───────── */
rpgAddAfter("c4", "The waterway was dark and cold.", [
  { who: null, en: "Halfway through, they found a small boat tied to a post. An old boatman sat in it, fishing in the black water with no bait on his hook.", ja: "途中で、杭につながれた小舟を見つけた。年老いた渡し守が乗っていて、えさもつけずに黒い水に釣り糸をたらしていた。" },
  { who: "boatman", en: "\"Don't mind me. I'm not trying to catch anything. I'm just waiting until I remember why I came down here.\"", ja: "「気にせんでくれ。何か釣ろうとしとるわけじゃない。なんでここへ下りてきたのか、思い出すのを待っとるだけじゃ。」" },
  { who: "ren", en: "\"How long have you been waiting?\"", ja: "「どれくらい待ってるんですか？」" },
  { who: "boatman", en: "\"Long enough that I've forgotten that too. Ha! But I'll tell you something useful. The guards above take memories at the gate. The sadder the memory, the more they want it.\"", ja: "「それも忘れてしまうくらい長くじゃよ。はっは！だが、役に立つことを教えてやろう。上の衛兵は門で記憶を取り上げる。悲しい記憶ほど、欲しがるのさ。」" },
  { who: "garo", en: "\"Why would anyone want sad memories?\"", ja: "「なんでまた、悲しい記憶なんぞ欲しがるんじゃ？」" },
  { who: "boatman", en: "\"Because sad memories are the heaviest. And the Queen in the sky collects heavy things to keep her castle floating. That's what the smugglers say, anyway.\"", ja: "「悲しい記憶がいちばん重いからさ。空の女王は、城を浮かべておくために重いものを集めとる。少なくとも、密輸人どもはそう言っとる。」" },
  { who: "lina", face: "surprised", en: "\"A Queen in the sky...?\"", ja: "「空の女王……？」" }
]);
rpgAddAfter("c4", "\"Thank you. I'll tell you everything someday.", [
  { who: null, en: "Further on, they heard voices. Two men in dark cloaks were loading glowing jars onto a cart.", ja: "さらに進むと、声が聞こえた。黒いマントの男がふたり、光るびんを荷車に積んでいた。" },
  { who: "smuggler", en: "\"Careful with that one. It's a first kiss. Very rare, very expensive. The rich folks in the capital will pay a fortune for it.\"", ja: "「そいつは慎重に扱え。初めてのキスだ。めったにない、高く売れる。王都の金持ちどもが大金を払うぞ。」" },
  { who: "ren", en: "\"You're selling people's memories?\"", ja: "「人の記憶を売ってるのか？」" },
  { who: "smuggler", en: "\"Selling? We're saving them! The castle burns whatever people give up. We pick up what we can before it reaches the fire. Somebody might as well enjoy them.\"", ja: "「売ってる？救ってるんだよ！城は人が手放したものを全部燃やす。火に届く前に、拾えるだけ拾ってるのさ。だれかが楽しんだっていいだろう。」" },
  { who: "lina", en: "\"Memories belong to the people who made them.\"", ja: "「記憶は、それをつくった人のものよ。」" },
  { who: "smuggler", en: "\"Then tell those people to stop throwing them away, miss.\"", ja: "「なら、その人たちに捨てるのをやめろって言ってくれよ、お嬢さん。」" },
  { who: null, en: "Nobody could answer him. The smugglers pushed their cart into the dark and were gone.", ja: "だれも言い返せなかった。密輸人たちは荷車を押して、暗闇の中へ消えていった。" }
]);

/* ───────── 第5章 ───────── */
rpgAddAfter("c5", "\"Mercy? A man who forgets his own daughter", [
  { who: null, en: "In the main square, a long line of people waited in front of a white tent. Above it hung a banner: \"Leave your burden. Walk away light.\"", ja: "中央広場では、白いテントの前に長い列ができていた。その上に旗がかかっていた。「重荷を置いていきなさい。軽くなって歩き出しなさい」。" },
  { who: null, en: "A young mother stood in line, holding a crying baby. A soldier with one arm. An old man whose wife had left him. A boy who had failed his exam.", ja: "泣いている赤ん坊を抱いた若い母親が並んでいた。片腕の兵士。妻に去られた老人。試験に落ちた少年。" },
  { who: "ren", en: "\"A boy who failed his exam...\"", ja: "「試験に落ちた少年……」" },
  { who: "garo", en: "\"Ha. Don't get any ideas, boy. Your exams are still waiting for you back home.\"", ja: "「はっ。妙な気を起こすなよ、坊主。おまえの試験は、元の世界でまだ待っとるんじゃろう。」" },
  { who: "ren", face: "smile", en: "\"Don't remind me.\"", ja: "「思い出させるなよ。」" },
  { who: "lina", face: "sad", en: "\"Look at their faces when they come out. They're smiling. But they don't look at anyone. It's as if they're walking alone in an empty world.\"", ja: "「出てくる人たちの顔を見て。笑ってる。でも、だれのことも見ていない。からっぽの世界を、ひとりで歩いているみたい。」" }
]);
rpgAddAfter("c5", "\"...Strange. When your sword hit my armor,", [
  { who: "captain", en: "\"My mother sang to me every night when I was small. A song about a little boat that always found its way home.\"", ja: "「小さいころ、母は毎晩歌ってくれた。いつでも家に帰る道を見つける、小さな舟の歌だ。」" },
  { who: "captain", en: "\"When she died, I gave her song to the tent. I thought being a good soldier meant feeling nothing. I was wrong.\"", ja: "「母が亡くなったとき、わたしはその歌をテントに差し出した。よい兵士とは何も感じないことだと思っていた。まちがいだった。」" },
  { who: "captain", en: "\"Go. I will tell the guards that I lost you in the corridors. It's the first order I've disobeyed in twenty years.\"", ja: "「行け。衛兵には、廊下でおまえたちを見失ったと言っておく。20年で初めて、命令に背くことになるな。」" }
]);

/* ───────── 第6章 ───────── */
rpgAddAfter("c6", "\"So many... Is Ella's memory of me burning here too?\"", [
  { who: "priest", en: "\"Welcome, travelers. I am the Lantern Keeper. I tend these flames until they go out.\"", ja: "「ようこそ、旅の方。わたしは灯守り。この炎たちが消えるまで、世話をしているのです。」" },
  { who: "ren", en: "\"Can you put them back? Into the people they came from?\"", ja: "「元の人に戻せないのか？」" },
  { who: "priest", en: "\"Only if the person truly wants them back. A memory cannot be forced on someone. It must be welcomed home.\"", ja: "「その人が本当に取り戻したいと願った場合だけです。記憶は押しつけることはできない。おかえりと迎えてもらわなければならないのです。」" },
  { who: null, en: "Ren walked slowly along the wall of flames. Suddenly he stopped. One small flame showed a kitchen he knew well: his mother, laughing, holding a birthday cake with fifteen candles.", ja: "レンはゆっくりと炎の壁に沿って歩いた。突然、足が止まった。小さな炎のひとつに、よく知っている台所が映っていた。母が笑いながら、15本のろうそくが立ったケーキを持っている。" },
  { who: "ren", face: "surprised", en: "\"That's Mio's fifteenth birthday... This is Mom's memory. She gave it up?\"", ja: "「ミオの15歳の誕生日だ……これ、母さんの記憶だ。母さん、手放したのか？」" },
  { who: "lina", face: "sad", en: "\"Not by choice, Ren. When Mio wished to be forgotten, every memory of her in your world fell here. Your mother didn't give it up. It was taken.\"", ja: "「自分で選んだんじゃないわ、レン。ミオが忘れられたいと願ったとき、あなたの世界にあった彼女の記憶が全部ここに落ちてきたの。お母さんは手放したんじゃない。奪われたのよ。」" },
  { who: "ren", en: "\"Then I'll bring them all back. Every single one.\"", ja: "「なら、全部取り戻す。ひとつ残らず。」" },
  { who: "priest", en: "\"Then you must reach the one who made the wish. Only she can undo it.\"", ja: "「では、願いをかけた本人のもとへ行かねばなりません。それを解けるのは、彼女だけです。」" }
]);

/* ===== 宿屋で泊まったときの仲間の会話（条件に合う、まだ見ていないものを1つ） ===== */
const GINNTALK = [
  { id: "inn1", need: "lina_joined", not: "c1_done", nodes: [
    { who: null, en: "That night, Ren couldn't sleep. He went downstairs and found Lina reading by the fire.", ja: "その夜、レンは眠れなかった。階下へ下りると、リナが暖炉のそばで本を読んでいた。" },
    { who: "lina", en: "\"Can't sleep? Me neither. I always read when my head is too full.\"", ja: "「眠れないの？わたしも。頭がいっぱいのときは、いつも本を読むの。」" },
    { who: "ren", en: "\"What are you reading?\"", ja: "「何を読んでるんだ？」" },
    { who: "lina", face: "smile", en: "\"A cookbook from your world. Nobody has cooked these recipes in a hundred years. Listen: \"Grandmother's Sunday Stew. Add love generously.\"\"", ja: "「あなたの世界の料理の本。このレシピ、100年だれも作ってないの。聞いて。『おばあちゃんの日曜シチュー。愛情をたっぷり入れること』。」" },
    { who: "ren", face: "smile", en: "\"That's not a real measurement.\"", ja: "「それ、分量じゃないだろ。」" },
    { who: "lina", face: "smile", en: "\"It's the most important one, though.\"", ja: "「でも、いちばん大事な分量よ。」" }
  ] },
  { id: "inn2", need: "c1_done", not: "c2_done", nodes: [
    { who: "ren", en: "\"Lina, how long have you lived in the library?\"", ja: "「リナ、図書館にはどれくらい住んでるんだ？」" },
    { who: "lina", en: "\"Longer than I can count. The days in Aster are strange. They don't add up the way they do in your world.\"", ja: "「数えきれないくらい。アスターの日々はふしぎなの。あなたの世界みたいに、足し算にならない。」" },
    { who: "ren", en: "\"Do you have a family?\"", ja: "「家族はいるのか？」" },
    { who: "lina", face: "sad", en: "\"I... I think I had a mother who braided my hair every morning. I remember the feeling of her fingers. But not her face.\"", ja: "「わたし……毎朝、髪を編んでくれるお母さんがいた気がする。指の感触は覚えてる。でも、顔は思い出せない。」" },
    { who: "ren", en: "\"...Sorry. I shouldn't have asked.\"", ja: "「……ごめん。聞くべきじゃなかった。」" },
    { who: "lina", face: "smile", en: "\"No, I'm glad you did. Nobody has asked me that in a very long time.\"", ja: "「ううん、聞いてくれてうれしい。そんなこと聞かれたの、ずいぶん久しぶりだから。」" }
  ] },
  { id: "inn3", need: "c4_done", not: "c5_done", nodes: [
    { who: null, en: "In the capital inn, Garo was snoring loudly. Ren and Lina sat by the window, looking at the white castle under the moon.", ja: "王都の宿屋で、ガロは大いびきをかいていた。レンとリナは窓辺に座り、月の下の白い城をながめていた。" },
    { who: "ren", en: "\"Garo snores like a broken engine.\"", ja: "「ガロのいびき、壊れたエンジンみたいだな。」" },
    { who: "lina", face: "smile", en: "\"I think it's comforting. It means someone is here, alive and safe.\"", ja: "「わたしは、ほっとする音だと思う。だれかがここにいて、生きていて、無事だっていう音だから。」" },
    { who: "ren", en: "\"Back home, I used to complain about Mio's alarm clock. It rang five times every morning, and she never woke up until the last one.\"", ja: "「元の世界じゃ、ミオの目覚まし時計に文句ばっかり言ってた。毎朝5回鳴って、最後の1回まで絶対に起きないんだ。」" },
    { who: "ren", face: "sad", en: "\"This past year, the house has been so quiet. I'd give anything to hear that stupid alarm again.\"", ja: "「この1年、家がすごく静かなんだ。あのうるさい目覚ましがまた聞けるなら、なんだってする。」" },
    { who: "lina", en: "\"Then let's make sure you do.\"", ja: "「なら、絶対に聞けるようにしましょう。」" }
  ] },
  { id: "inn4", need: "c5_done", not: "c7_done", nodes: [
    { who: "garo", en: "\"Boy. Can I ask you something? What will you say to your sister when you find her?\"", ja: "「坊主。ひとつ聞いてもいいか？妹を見つけたら、なんと言うつもりじゃ？」" },
    { who: "ren", en: "\"...I've thought about it every day. \"Come home.\" \"I missed you.\" \"I'm sorry.\" But none of them feel right.\"", ja: "「……毎日考えてる。『帰ろう』『会いたかった』『ごめん』。でも、どれもしっくりこないんだ。」" },
    { who: "garo", en: "\"When Ella left for the capital, I said, \"Don't forget to eat.\" That was all. I regretted it for years.\"", ja: "「エラが王都へ発つとき、わしは『ちゃんと食えよ』とだけ言った。それだけじゃ。何年も後悔した。」" },
    { who: "garo", en: "\"But now I think it was fine. She knew what I meant. Sometimes the simplest words carry the most.\"", ja: "「じゃが今は、あれでよかったと思う。あの子はわしの言いたいことをわかっとった。いちばん単純な言葉が、いちばん多くを運ぶこともある。」" },
    { who: "ren", face: "smile", en: "\"...Thanks, Garo.\"", ja: "「……ありがとな、ガロ。」" }
  ] }
];

/* ===== 町の人の長い会話 ===== */
Object.assign(GLINES, {
  baker: [
    { who: "baker", en: "\"Fresh bread! The price? Hmm... I wrote it on a card, but I can't read my own handwriting anymore.\"", ja: "「焼きたてのパンだよ！お値段？うーん……札に書いたんだけど、もう自分の字が読めなくて。」" },
    { who: "baker", en: "\"You know, I've baked the same bread every morning for twenty years. My hands know the recipe, but I've forgotten who taught it to me.\"", ja: "「ねえ、わたし20年、毎朝同じパンを焼いてるの。手はレシピを覚えてる。でも、だれに教わったのかは忘れちゃった。」" },
    { who: "baker", en: "\"Sometimes, when the dough rises just right, I feel like someone is standing behind me, smiling. Isn't that strange?\"", ja: "「ときどき、生地がちょうどよくふくらむと、だれかがうしろでほほえんでいる気がするの。ふしぎでしょう？」" }
  ],
  boy: [
    { who: "child", en: "\"That girl over there is my best friend. I think. She told me so this morning.\"", ja: "「あそこの子、ぼくの親友なんだ。たぶん。今朝、本人がそう言ってた。」" },
    { who: "child", en: "\"Every morning we introduce ourselves again. It's kind of fun, actually. We become best friends every single day.\"", ja: "「毎朝、自己紹介しなおすんだ。じつはけっこう楽しいよ。毎日、親友になれるんだもん。」" },
    { who: "child", en: "\"But yesterday she cried and said she was scared that one day she wouldn't want to be my friend. I didn't know what to say.\"", ja: "「でも、きのうあの子が泣いて言ったんだ。いつか、ぼくと友だちになりたいと思わなくなる日が来るのがこわいって。なんて言えばいいかわからなかった。」" }
  ],
  man: [
    { who: "villager", en: "\"I've lived here for forty years, but every morning the streets look a little less familiar.\"", ja: "「この村に40年住んでるが、毎朝、通りが少しずつ見慣れないものになっていくんだ。」" },
    { who: "villager", en: "\"Yesterday I walked into the wrong house and sat down for dinner. The family was very kind about it. They gave me soup.\"", ja: "「きのうは、まちがえてよその家に入って、夕食の席についてしまった。その家族はとても親切でね。スープを出してくれたよ。」" },
    { who: "villager", en: "\"Maybe that's what will save us in the end. Even if we forget each other, we can still be kind to strangers.\"", ja: "「最後にわたしたちを救うのは、そういうことなのかもしれん。たとえおたがいを忘れても、知らない人にやさしくすることはできる。」" }
  ],
  capital_man: [
    { who: "villager", en: "\"I gave away the memory of my first love. Now I can't remember why I feel lonely at night.\"", ja: "「初恋の記憶を差し出したんだ。今は、なぜ夜になるとさびしいのか思い出せない。」" },
    { who: "villager", en: "\"The tent said I'd feel lighter. And I do. But lighter isn't the same as happier, is it?\"", ja: "「テントの人は、軽くなるって言った。たしかに軽い。でも、軽いってことは、幸せってことと同じじゃないよな。」" }
  ],
  capital_scholar: [
    { who: "scholar", en: "\"Are you travelers? Then let me tell you the history of this city, before I forget it too.\"", ja: "「旅の方ですか？では、この街の歴史をお話ししましょう。わたしまで忘れてしまう前に。」" },
    { who: "scholar", en: "\"Aster's capital was built by people who refused to let anything be lost. The Great Library was its heart. Every citizen once donated one book a year.\"", ja: "「アスターの王都は、何ひとつ失わせまいとした人々が築いた街です。大図書館はその心臓でした。市民はかつて、毎年1冊ずつ本を寄贈していたのです。」" },
    { who: "scholar", en: "\"Now the library is sealed, and people line up to give away their memories instead. I wonder what the founders would say.\"", ja: "「今では図書館は封印され、人々は本の代わりに記憶を差し出す列に並んでいる。建国者たちが見たら、なんと言うでしょうね。」" }
  ],
  capital_widow: [
    { who: "widow", en: "\"My husband died last spring. Everyone tells me to visit the white tent. They say I'll stop hurting.\"", ja: "「夫は去年の春に亡くなりました。みんな、白いテントに行けと言います。痛みが消えるから、と。」" },
    { who: "widow", en: "\"But if I stop hurting, I'll stop remembering how he hummed while he shaved. How he burned the toast every morning.\"", ja: "「でも、痛みが消えたら、ひげをそりながら鼻歌を歌っていたことも、毎朝トーストを焦がしていたことも、思い出せなくなる。」" },
    { who: "widow", en: "\"So I keep the pain. It's the last thing he gave me.\"", ja: "「だから、痛みは持っておくの。それが、あの人がくれた最後のものだから。」" }
  ],
  capital_soldier: [
    { who: "soldier", en: "\"Captain Varos? He used to be the kindest officer in the castle. He'd sing to the new recruits when they were homesick.\"", ja: "「ヴァロス隊長？昔は城でいちばんやさしい士官だったよ。新兵がホームシックになると、歌を歌ってやってたんだ。」" },
    { who: "soldier", en: "\"Then his mother died, and he went to the white tent. He hasn't sung since. Now he just follows orders.\"", ja: "「でもお母さんが亡くなって、白いテントへ行った。それ以来、一度も歌ってない。今は命令に従うだけさ。」" }
  ],
  village_kid2: [
    { who: "child", en: "\"Do you want to see my diary? I write down everyone's name every night, so I won't forget them.\"", ja: "「ぼくの日記、見る？忘れないように、毎晩みんなの名前を書いてるんだ。」" },
    { who: "child", en: "\"Look, here's you. \"The red-haired boy who looked sad.\" I don't know your name yet, so I wrote that.\"", ja: "「ほら、ここにお兄さんのことも書いた。『悲しそうな顔をした赤い髪の人』。名前はまだ知らないから、そう書いたんだ。」" },
    { who: "ren", face: "smile", en: "\"It's Ren. You can write that instead.\"", ja: "「レンだよ。そう書いといてくれ。」" }
  ]
});
// 新しい町の人
GMAPS.village.npcs.push({ id: "kid2", sprite: "boy", x: 21, y: 12, dir: 3, lines: "village_kid2" });
GMAPS.capital.npcs.push(
  { id: "c_scholar", sprite: "oldman", x: 4, y: 11, dir: 2, lines: "capital_scholar" },
  { id: "c_widow", sprite: "oldwoman", x: 20, y: 11, dir: 1, lines: "capital_widow" },
  { id: "c_soldier", sprite: "soldier", x: 13, y: 15, dir: 0, lines: "capital_soldier" }
);

/* ===== 『Aster Ⅰ』書き足し その2（序章〜第6章） ===== */
/* ───────── 序章：車掌との会話 ───────── */
rpgAddBefore("p0", "\"Before we arrive, I must check your ticket.", [
  { who: "conductor", en: "\"You seem troubled, young man. Most passengers on this train are.\"", ja: "「お悩みのようですね、お若い方。この列車のお客さまは、たいていそうです。」" },
  { who: "ren", en: "\"How long have you been doing this job?\"", ja: "「この仕事、どれくらいやってるんですか？」" },
  { who: "conductor", en: "\"Since the first person in history was forgotten. I've carried kings and beggars, lovers and enemies. In the end, they all look the same: tired, and a little afraid.\"", ja: "「歴史上はじめて、だれかが忘れられたときからです。王も物乞いも、恋人も敵も乗せてきました。最後には、みんな同じ顔をしています。疲れていて、少しおびえている。」" },
  { who: "ren", en: "\"Do any of them ever go back?\"", ja: "「だれか、戻った人はいるんですか？」" },
  { who: "conductor", en: "\"A few. The ones who were remembered by someone stubborn enough to come and get them.\"", ja: "「ほんのわずかに。迎えに来るほど頑固なだれかに、覚えていてもらえた人たちだけです。」" },
  { who: "ren", face: "smile", en: "\"Then I'll be stubborn.\"", ja: "「なら、頑固になりますよ。」" },
  { who: "conductor", en: "\"Good. Stubbornness is underrated. It has saved more people than courage ever has.\"", ja: "「けっこう。頑固さは過小評価されています。勇気よりも多くの人を救ってきたのですよ。」" }
]);

/* ───────── 第1章：村の散歩 ───────── */
rpgAddBefore("c1", "The elder's house had a cellar lit by a single torch.", [
  { who: null, en: "On the way to the elder's house, they passed a small school. Inside, a teacher was writing the same sentence on the blackboard again and again.", ja: "長老の家へ向かう途中、小さな学校の前を通った。中では先生が、黒板に同じ文を何度も何度も書いていた。" },
  { who: null, en: "\"My name is Clara. I teach here. My students are...\" Each time, she stopped at the same place and erased everything.", ja: "「わたしの名前はクララ。ここで教えています。わたしの生徒は……」。毎回、同じところで手が止まり、全部消してしまう。" },
  { who: "ren", en: "\"The classroom is empty. Where are the students?\"", ja: "「教室は空っぽだ。生徒はどこにいるんだ？」" },
  { who: "lina", face: "sad", en: "\"The children forgot that they go to school. And she forgot their names. So every day she comes here and waits, without knowing who she's waiting for.\"", ja: "「子どもたちは、学校に通っていることを忘れてしまったの。先生は子どもたちの名前を忘れた。だから毎日ここへ来て、だれを待っているのかもわからないまま待っているの。」" },
  { who: "ren", en: "\"...Can we do anything for her?\"", ja: "「……何かしてあげられないのか？」" },
  { who: "lina", en: "\"Not yet. But if we stop the Fading, the children will remember the way here. I believe that.\"", ja: "「今はまだ。でも色あせを止めれば、子どもたちはここへの道を思い出す。わたしはそう信じてる。」" },
  { who: null, en: "Ren picked up a piece of chalk and wrote at the bottom of the board: \"Your students will come back. —A traveler.\"", ja: "レンはチョークを拾い、黒板のいちばん下に書いた。「生徒は戻ってきます。――旅人より」。" }
]);
rpgAddAfter("c1", "\"The Fading started at the old shrine", [
  { who: "elder", en: "\"Take this, young man. It is a map of the forest that Tobin drew for me. The lines are crooked, but they have never led me astray.\"", ja: "「これを持っていけ、若いの。トビンがわしに描いてくれた森の地図じゃ。線はゆがんでおるが、一度もわしを迷わせたことはない。」" },
  { who: "ren", en: "\"Are you sure? It's precious to you.\"", ja: "「いいんですか？大切なものでしょう。」" },
  { who: "elder", en: "\"That is exactly why I give it to you. A precious thing kept in a box is only half alive. Let it be useful again.\"", ja: "「だからこそ渡すのじゃ。大切なものは、箱にしまっておくと半分しか生きておらん。また役に立たせてやってくれ。」" }
]);

/* ───────── 第2章：森の夜の野営 ───────── */
rpgAddBefore("c2", "At the center of the ruins was a dark archway.", [
  { who: null, en: "Night fell before they reached the ruins. They made a small fire beneath an old tree, and Lina's lantern hung from a branch above them.", ja: "遺跡に着く前に夜になった。古い木の下で小さな火をおこし、リナのランタンを頭上の枝につるした。" },
  { who: "ren", en: "\"Lina, you said the library is where you grew up. What's it like?\"", ja: "「リナ、図書館で育ったって言ってたよな。どんなところなんだ？」" },
  { who: "lina", face: "smile", en: "\"It's enormous. The shelves are so high that the librarians use ladders with wheels to reach the top. When I was small, I used to ride them like a train.\"", ja: "「すごく大きいの。本棚が高すぎて、司書たちは車輪のついたはしごで上まで行くのよ。小さいころ、それに乗って電車ごっこをしてたの。」" },
  { who: "lina", en: "\"My favorite place was the Room of Unfinished Stories. It's full of books whose authors died before they could write the ending.\"", ja: "「いちばん好きだったのは『未完の物語の部屋』。作者が結末を書く前に亡くなってしまった本ばかりが置いてあるの。」" },
  { who: "ren", en: "\"That sounds kind of sad.\"", ja: "「なんだか、さびしい場所だな。」" },
  { who: "lina", face: "smile", en: "\"I didn't think so. I used to make up endings for them. Happy ones, mostly. I thought maybe the authors would like that.\"", ja: "「わたしはそう思わなかった。よく、結末を自分で考えてたの。だいたいはハッピーエンド。作者もそのほうが喜ぶかなって。」" },
  { who: "ren", en: "\"What about your own story? How does that one end?\"", ja: "「きみ自身の物語は？それはどう終わるんだ？」" },
  { who: "lina", face: "sad", en: "\"...I haven't decided yet. Maybe you can help me write it.\"", ja: "「……まだ決めてないの。もしかしたら、あなたがいっしょに書いてくれるかも。」" },
  { who: null, en: "The fire crackled. Above them, the lantern's light trembled, as if it were listening.", ja: "火がぱちぱちと鳴った。頭上で、ランタンの光が、まるで耳を傾けているかのようにふるえていた。" }
]);

/* ───────── 第3章：鉱夫の歌 ───────── */
rpgAddBefore("c3", "At the bottom of the cave stood a giant crystal", [
  { who: null, en: "As they descended, Garo began to hum a low, rough song. The echo filled the tunnel, and the crystals seemed to glow a little brighter.", ja: "下っていくにつれて、ガロが低く、しわがれた歌を口ずさみ始めた。こだまがトンネルを満たし、水晶が少し明るく光った気がした。" },
  { who: "ren", en: "\"What's that song?\"", ja: "「それ、なんの歌だ？」" },
  { who: "garo", en: "\"A miner's song. We sing it so the mountain knows we're friends, not thieves. My father taught it to me, and his father taught it to him.\"", ja: "「鉱夫の歌じゃ。わしらが泥棒じゃなく、友だちだと山にわかってもらうために歌う。親父に教わって、親父はそのまた親父に教わった。」" },
  { who: "garo", en: "\"\"Dig with care and dig with heart, the mountain gives to those who ask. Take a little, leave the rest, and come home safely to your bed.\"\"", ja: "「『心をこめて、ていねいに掘れ。山は、たずねる者に恵みをくれる。少しだけもらい、残りは置いて、無事に自分の寝床へ帰れ』」" },
  { who: "lina", face: "smile", en: "\"That's beautiful.\"", ja: "「すてきな歌。」" },
  { who: "garo", en: "\"There was a fourth line. Something about a child waiting at home. I've forgotten it.\"", ja: "「4行目があったんじゃ。家で待っとる子どものことを歌った行が。忘れてしもうた。」" },
  { who: "ren", en: "\"Maybe you'll remember it when we find Ella.\"", ja: "「エラを見つけたら、思い出せるかもな。」" },
  { who: "garo", en: "\"Hmph. Maybe.\"", ja: "「ふん。かもしれんな。」" }
]);
rpgAddAfter("c3", "\"...Ella. My daughter, Ella. How could I have forgotten you?\"", [
  { who: "garo", en: "\"\"...and a little one waits at home with a candle in the window.\" That's the fourth line. That's the line I sang for her every night.\"", ja: "「『……そして小さな子が、窓にろうそくをともして家で待っている』。それが4行目じゃ。毎晩、あの子に歌ってやった行じゃ。」" },
  { who: null, en: "Garo sang the whole song from beginning to end. His voice cracked on the last line, but he did not stop.", ja: "ガロは歌を最初から最後まで歌った。最後の行で声がかすれたが、彼は歌うのをやめなかった。" }
]);

/* ───────── 第4章：水路の子ども ───────── */
rpgAddBefore("c4", "Near the exit, the water began to swirl.", [
  { who: null, en: "In a dry corner of the waterway, they found a little girl sitting alone, drawing pictures on the wall with a piece of charcoal.", ja: "水路の乾いた片すみで、女の子がひとり座りこみ、炭のかけらで壁に絵を描いていた。" },
  { who: "child", en: "\"Shh. I'm hiding. My parents went to the white tent, and when they came back, they didn't know me.\"", ja: "「しーっ。隠れてるの。お父さんとお母さんが白いテントに行って、帰ってきたら、わたしのことがわからなくなってたの。」" },
  { who: "child", en: "\"They gave away the memory of the day my little brother got sick. But I was in that memory too. So they lost me with it.\"", ja: "「弟が病気になった日の記憶を差し出したんだって。でも、その記憶にはわたしもいたの。だから、いっしょにわたしもなくしちゃった。」" },
  { who: "ren", face: "sad", en: "\"...That's what happens. You can't cut out just the painful part.\"", ja: "「……そういうことなんだな。つらいところだけを切り取ることはできないんだ。」" },
  { who: "garo", en: "\"Come, little one. When we're done, we'll take you home, and we'll make your parents remember. I swear it on my beard.\"", ja: "「おいで、ちびすけ。用がすんだら家まで送って、親御さんに思い出させてやる。このひげにかけて誓う。」" },
  { who: "child", en: "\"...Your beard is very big. So it must be a big promise.\"", ja: "「……おじさんのひげ、すごく大きいね。じゃあ、大きな約束なんだね。」" },
  { who: "garo", en: "\"The biggest.\"", ja: "「いちばん大きな約束じゃ。」" }
]);

/* ───────── 第5章：テントの中 ───────── */
rpgAddBefore("c5", "In the great hall of the White Castle,", [
  { who: null, en: "Ren slipped into the white tent. Inside, it was quiet and warm. A woman in a gray robe sat at a table covered with empty glass jars.", ja: "レンは白いテントに忍びこんだ。中は静かで、あたたかかった。灰色のローブの女性が、空のガラスびんでいっぱいのテーブルの前に座っていた。" },
  { who: "voice", en: "\"Welcome. Please sit down. Which memory would you like to leave with us today?\"", ja: "「いらっしゃいませ。どうぞおかけください。今日はどの記憶を置いていかれますか？」" },
  { who: "ren", en: "\"I'm not here to leave anything. Where do these memories go?\"", ja: "「何も置いていくつもりはない。ここの記憶は、どこへ行くんだ？」" },
  { who: "voice", en: "\"Up. To the one who carries everyone's sorrow so that we don't have to. She is very kind. She never says no.\"", ja: "「上へ。わたしたちの代わりに、みんなの悲しみを背負ってくださる方のもとへ。とてもおやさしい方です。決して断ることがありません。」" },
  { who: "ren", en: "\"She...?\"", ja: "「その方……？」" },
  { who: "voice", en: "\"We call her the Queen. Nobody has seen her face. But they say she wears a blue ribbon.\"", ja: "「わたしたちは女王とお呼びしています。お顔を見た者はいません。でも、青いリボンをつけていらっしゃるそうですよ。」" },
  { who: null, en: "Ren's heart stopped for a moment. He walked out of the tent without another word.", ja: "レンの心臓が一瞬止まった。彼はそれ以上何も言わずに、テントを出た。" },
  { who: "lina", face: "surprised", en: "\"Ren? What happened? You look pale.\"", ja: "「レン？どうしたの？顔が真っ青よ。」" },
  { who: "ren", en: "\"...Nothing. Let's go to the castle. I need answers.\"", ja: "「……なんでもない。城へ行こう。答えが必要なんだ。」" }
]);

/* ───────── 第6章：記憶の炎の中のハル ───────── */
rpgAddBefore("c6", "At the end of the corridor, a pale figure appeared.", [
  { who: null, en: "Deeper in the hall, one flame burned much brighter than the others. Inside it, two girls in school uniforms were laughing under a cherry tree.", ja: "回廊のさらに奥で、ひとつの炎がほかよりずっと明るく燃えていた。その中で、制服の女の子がふたり、桜の木の下で笑っていた。" },
  { who: "haru", en: "\"Mio, you have to show your drawings to someone! They're too good to keep in a notebook!\"", ja: "「ミオ、絵をだれかに見せなきゃだめだよ！ノートにしまっておくなんて、もったいなさすぎる！」" },
  { who: "mio", face: "smile", en: "\"No way. They're embarrassing. You're the only one who's allowed to see them, Haru.\"", ja: "「むりむり。はずかしいもん。見ていいのはハルだけだよ。」" },
  { who: "haru", en: "\"Then promise me. When we're grown up, you'll draw the cover of my first book. I'm going to be a writer, you know.\"", ja: "「じゃあ約束して。大人になったら、わたしの最初の本の表紙を描いてよ。わたし、作家になるんだからね。」" },
  { who: "mio", face: "smile", en: "\"Okay. It's a promise.\"", ja: "「うん。約束。」" },
  { who: "ren", face: "sad", en: "\"Haru... I remember her. She came to our house all the time. She always ate the last cookie and blamed it on me.\"", ja: "「ハル……覚えてる。しょっちゅう家に来てた。いつも最後のクッキーを食べて、俺のせいにしてたっけ。」" },
  { who: "lina", face: "sad", en: "\"This is Mio's most precious memory. And she threw it away too.\"", ja: "「これは、ミオのいちばん大切な記憶ね。それなのに、これさえ手放してしまったのね。」" },
  { who: "ren", en: "\"No. She didn't throw it away. You don't burn something this bright unless it hurts to look at.\"", ja: "「ちがう。捨てたんじゃない。見るのがつらくなければ、こんなに明るいものを燃やしたりしない。」" }
]);

/* ===== 宿屋の会話（追加） ===== */
GINNTALK.push(
  { id: "inn5", need: "garo_joined", not: "c4_done", nodes: [
    { who: "garo", en: "\"Boy, why do you dye your hair that ridiculous color?\"", ja: "「坊主、なんでまた髪をそんなおかしな色に染めとるんじゃ？」" },
    { who: "ren", en: "\"Mio said it would suit me. She said I looked like the hero in her favorite game.\"", ja: "「ミオが、似合うって言ってたんだ。好きなゲームの主人公みたいだって。」" },
    { who: "garo", en: "\"And did you believe her?\"", ja: "「で、その言葉を信じたのか？」" },
    { who: "ren", face: "smile", en: "\"Not at all. I thought it would look terrible. But after she was gone, it was the only thing she'd asked me that I could still do.\"", ja: "「全然。絶対ひどいことになると思ってた。でも、あいつがいなくなってから、あいつに頼まれたことで、まだ俺にできるのはそれだけだったんだ。」" },
    { who: "garo", en: "\"...It doesn't look terrible. Don't tell anyone I said that.\"", ja: "「……ひどくはないぞ。わしがそう言ったことは、だれにも言うなよ。」" }
  ] },
  { id: "inn6", need: "c6_done", not: "c7_done", nodes: [
    { who: "lina", en: "\"Ren, are you awake? ...I keep thinking about the flame with Haru in it.\"", ja: "「レン、起きてる？……ハルが映っていた炎のことが、頭から離れないの。」" },
    { who: "ren", en: "\"Me too. I'm angry at Mio for not telling me. And I'm angry at myself for not asking.\"", ja: "「俺もだ。何も言わなかったミオに腹が立つ。それに、聞かなかった自分にも。」" },
    { who: "lina", en: "\"People who are hurting often think that silence protects others. But silence is heavy. It just moves the weight somewhere else.\"", ja: "「傷ついている人は、黙っていればまわりを守れると思いがちなの。でも沈黙は重い。重さをどこか別の場所へ移すだけ。」" },
    { who: "ren", en: "\"Is that why you don't tell me about your lantern?\"", ja: "「だから、きみはランタンのことを話さないのか？」" },
    { who: "lina", face: "sad", en: "\"...You're sharper than you look, Ren.\"", ja: "「……見た目より鋭いのね、レン。」" }
  ] }
);

/* ===== 町の人の会話（追加） ===== */
Object.assign(GLINES, {
  girl: [
    { who: "child", en: "\"I keep a diary so I don't forget. But some pages are turning gray.\"", ja: "「忘れないように日記をつけてるの。でも、ページがところどころ灰色になってきてる。」" },
    { who: "child", en: "\"This page says, \"Today Tom gave me a flower.\" But I don't remember who Tom is. Is it the boy over there?\"", ja: "「このページには『今日、トムがお花をくれた』って書いてある。でもトムがだれか覚えてないの。あそこの男の子かな？」" },
    { who: "child", en: "\"I'll ask him tomorrow. And I'll write down his answer, so I can ask him again the day after.\"", ja: "「あした聞いてみる。それで、答えを日記に書いておくの。そうしたら、あさってもまた聞けるでしょ。」" }
  ],
  oldwoman: [
    { who: "villager", en: "\"Elder Bram lives in the house with the blue roof. He has been sitting in his cellar for days.\"", ja: "「ブラム長老は青い屋根の家に住んでいるよ。もう何日も地下室にこもっているんだ。」" },
    { who: "villager", en: "\"He used to tell the best stories at the harvest festival. The children would sit around him for hours.\"", ja: "「収穫祭では、いちばんおもしろい話をしてくれる人だったんだよ。子どもたちは何時間もまわりに座って聞いていたもんさ。」" },
    { who: "villager", en: "\"Last year, he couldn't remember the ending of any of them. He just stopped in the middle and stared at the sky.\"", ja: "「去年は、どの話も結末が思い出せなくてね。途中で止まって、空を見つめていたよ。」" }
  ],
  guard: [
    { who: "guard", en: "\"The road north leads to the Whispering Forest. Monsters appear there, so prepare well before you go.\"", ja: "「北の道はささやきの森へ続いている。魔物が出るから、しっかり準備してから行くんだ。」" },
    { who: "guard", en: "\"I've been guarding this gate for ten years. I used to know why. Now I just know that if I leave, something bad might come in.\"", ja: "「この門を10年守ってきた。昔は理由を知っていた。今はただ、ここを離れたら何か悪いものが入ってくるかもしれない、ということだけわかっている。」" },
    { who: "guard", en: "\"Maybe that's enough of a reason. Good luck, travelers.\"", ja: "「理由としては、それで十分なのかもしれんな。気をつけてな、旅の人。」" }
  ],
  capital_woman: [
    { who: "villager", en: "\"The library is beside the item shop, but it's sealed. They say only someone with a true memory can open it.\"", ja: "「図書館は道具屋のとなりよ。でも封印されているの。本当の記憶を持つ人しか開けられないんですって。」" },
    { who: "villager", en: "\"When I was a girl, I borrowed a book of poems there. I never returned it. I still have it, but I've forgotten how to read the language it's written in.\"", ja: "「娘だったころ、そこで詩集を借りたの。結局返さなかった。今も持っているけど、書かれている言葉の読み方を忘れてしまったわ。」" }
  ],
  capital_guard: [
    { who: "guard", en: "\"The castle is to the north. His Majesty sees no one... but the doors are strangely open today.\"", ja: "「城は北だ。陛下はだれにもお会いにならない……だが、今日はなぜか扉が開いている。」" },
    { who: "guard", en: "\"They say the King used to walk in the gardens with the Queen every evening. Now the gardens are full of weeds, and nobody remembers why they were planted.\"", ja: "「王は昔、毎晩王妃と庭を散歩されていたそうだ。今、庭は雑草だらけで、なぜ花が植えられたのかだれも覚えていない。」" }
  ]
});

/* ===== 『Aster Ⅰ』書き足し その3（第7章〜終章） ===== */
/* ───────── 第7章 大図書館 ───────── */
rpgAddAfter("c7", "\"This is where I grew up.", [
  { who: null, en: "The library was silent, but not empty. Here and there, old librarians moved between the shelves, dusting books that nobody had opened in centuries.", ja: "図書館は静かだったが、空っぽではなかった。あちこちで年老いた司書たちが本棚のあいだを行き来し、何百年もだれも開いていない本のほこりを払っていた。" },
  { who: "scholar", en: "\"Lina? Little Lina? Is that really you? You've grown... no, wait. You haven't changed at all.\"", ja: "「リナ？ちびのリナかい？本当に？大きくなって……いや、待てよ。ちっとも変わっていないな。」" },
  { who: "lina", face: "smile", en: "\"Master Orwin! You still remember me?\"", ja: "「オーウィン先生！まだわたしのことを覚えていてくださったんですか？」" },
  { who: "scholar", en: "\"Barely. My memory is full of holes these days. But I remember a girl who rode the ladders and wrote happy endings in the margins of other people's books.\"", ja: "「かろうじてな。近ごろ、わしの記憶は穴だらけだ。だが、はしごを乗り回して、人の本の余白にハッピーエンドを書きこんでいた女の子のことは覚えておるよ。」" },
  { who: "scholar", en: "\"I scolded you every time. Now I'm grateful. Some of those books have no other ending left in the whole world.\"", ja: "「そのたびに叱ったものだ。今では感謝しておる。あの本の中には、世界中どこにも、ほかの結末が残っていないものもあるのだから。」" },
  { who: "ren", en: "\"Sir, we're looking for a book about a girl named Mio.\"", ja: "「先生、ミオという女の子についての本を探しているんです。」" },
  { who: "scholar", en: "\"The Room of Wishes, at the very bottom. But be careful. Wishes are stronger than memories. Reading one can change the reader.\"", ja: "「いちばん下の『願いの部屋』だ。だが気をつけなさい。願いは記憶よりも強い。読んだ者を変えてしまうこともある。」" }
]);
rpgAddAfter("c7", "\"Children hide the heaviest things best.", [
  { who: "ren", en: "\"There's more written here, in her handwriting. It looks like a diary.\"", ja: "「ここに、まだ続きがある。あいつの字だ。日記みたいだ。」" },
  { who: "mio", face: "sad", en: "\"\"Haru called me that morning and said she was bored. I said, let's go to the art shop. If I hadn't said that, she wouldn't have crossed that road.\"\"", ja: "「『あの朝、ハルから電話があって、ひまだって言われた。わたしは、画材屋さんに行こうって言った。わたしがそう言わなければ、ハルはあの道を渡らなかった』」" },
  { who: "mio", face: "sad", en: "\"\"Everyone says it's not my fault. But they look at me differently now. Haru's mom can't even look at me at all.\"\"", ja: "「『みんな、わたしのせいじゃないって言う。でも、わたしを見る目が変わった。ハルのお母さんは、もうわたしの顔を見ることさえできない』」" },
  { who: "mio", face: "sad", en: "\"\"Ren keeps trying to make me laugh. He's bad at it. I love him for trying. That's why I can't let him see me like this.\"\"", ja: "「『お兄ちゃんは、わたしを笑わせようとしてくる。下手くそだけど。そうやってがんばってくれるところが大好き。だから、こんなわたしを見せられない』」" },
  { who: null, en: "Ren closed the book. His hands were shaking. For a long time, nobody spoke.", ja: "レンは本を閉じた。その手はふるえていた。長いあいだ、だれも口をきかなかった。" },
  { who: "ren", face: "sad", en: "\"I thought she was just tired. I thought she'd be fine if I gave her some space. I was so stupid.\"", ja: "「疲れてるだけだと思ってた。そっとしておけば大丈夫だと思ってた。俺は、なんてばかだったんだ。」" },
  { who: "lina", en: "\"You weren't stupid. You were a brother who didn't know. There's a difference, Ren.\"", ja: "「ばかなんかじゃない。知らなかった兄だっただけ。それは、ちがうことよ、レン。」" }
]);
rpgAddAfter("c7", "\"I was forgotten by my world too, long ago.", [
  { who: "ren", en: "\"What happened to you?\"", ja: "「きみに、何があったんだ？」" },
  { who: "lina", face: "sad", en: "\"I was a librarian's daughter in a small town by the sea. There was a winter sickness. My mother and I both caught it. She got better. I didn't.\"", ja: "「わたしは海辺の小さな町の、図書館の司書の娘だったの。冬に病気がはやって、お母さんとわたしは二人ともかかった。お母さんは治った。わたしは治らなかった。」" },
  { who: "lina", en: "\"My mother grieved for years. Then she moved away and started a new life. That was the right thing to do. Slowly, the town forgot me. And one day, I woke up on a train with no number.\"", ja: "「お母さんは何年も悲しんだ。それから引っ越して、新しい生活を始めた。それは正しいことだった。町はゆっくりわたしを忘れていった。そしてある日、わたしは番号のない列車の上で目を覚ましたの。」" },
  { who: "ren", en: "\"...So you're—\"", ja: "「……じゃあ、きみは――」" },
  { who: "lina", face: "smile", en: "\"Don't make that face. I've had a long, happy time here. I had books, and friends, and now I have you two. That's more than many people get.\"", ja: "「そんな顔しないで。わたしはここで長く、幸せに過ごしてきた。本があって、友だちがいて、今はあなたたちがいる。それって、多くの人が手にできるものより、ずっと多いのよ。」" },
  { who: "garo", en: "\"...Hmph. Something got in my eye. Dust. This library is very dusty.\"", ja: "「……ふん。目に何か入った。ほこりじゃ。この図書館はほこりっぽすぎる。」" }
]);

/* ───────── 第8章 港町 ───────── */
rpgAddAfter("c8", "\"The Sunken Archive? Nobody sails there", [
  { who: "sailor", en: "\"I sailed these waters for forty years. I had a crew of twelve. Good lads, every one of them. Now I can't remember a single face.\"", ja: "「わしはこの海を40年走った。12人の乗組員がおった。みんないいやつらだった。今は、ひとりの顔も思い出せん。」" },
  { who: "sailor", en: "\"But I remember the songs we sang on deck. Funny, isn't it? The faces go first, and the songs stay. Maybe songs are harder to drown.\"", ja: "「だが、甲板で歌った歌は覚えとる。おかしなもんだろう？顔から先に消えて、歌は残る。歌は溺れにくいのかもしれんな。」" },
  { who: "garo", en: "\"Miners are the same. I forgot my daughter's face, but not the song I sang to her.\"", ja: "「鉱夫も同じじゃ。わしは娘の顔を忘れたが、あの子に歌ってやった歌は忘れんかった。」" },
  { who: "sailor", en: "\"Then you understand, dwarf. Here, take this compass. It won't point north. It points toward whatever you miss most.\"", ja: "「なら、わかるだろう、ドワーフよ。ほれ、この羅針盤を持っていけ。北は指さん。おまえがいちばん恋しいものの方角を指すんじゃ。」" },
  { who: null, en: "Ren held the compass. The needle spun once, then pointed straight up, toward the storm clouds above the sea.", ja: "レンは羅針盤を手に取った。針は一回転したあと、海の上の嵐の雲のほうへ、まっすぐ上を指した。" }
]);
rpgAddAfter("c8", "\"I'll give it back when this is over. Promise.\"", [
  { who: "ella", en: "\"Papa, you're going somewhere dangerous, aren't you? I can see it in your face.\"", ja: "「父さん、危ないところへ行くんでしょう？顔を見ればわかるわ。」" },
  { who: "garo", en: "\"I am. These two need someone to keep them alive. They're hopeless without me.\"", ja: "「ああ。このふたりには、死なせんようにする者がおらんとな。わしがおらんと、どうしようもないやつらでのう。」" },
  { who: "ella", en: "\"Then take this.\" She tied a small blue cloth around his wrist. \"It's from the blanket you made me when I was a baby. I kept it all these years without knowing why.\"", ja: "「じゃあ、これを持っていって」。彼女は父の手首に小さな青い布を結んだ。「わたしが赤ちゃんのとき、父さんが作ってくれた毛布の切れはしよ。なぜだかわからないまま、ずっと持っていたの。」" },
  { who: "garo", en: "\"...I'll bring it back. Every thread of it.\"", ja: "「……持って帰ってくる。糸の一本まで。」" },
  { who: null, en: "That night, the inn was full of noise. Ella sang the miner's song with her father, and the old sailor joined in with a sea song. Even Lina laughed until she cried.", ja: "その夜、宿屋はにぎやかだった。エラは父といっしょに鉱夫の歌を歌い、老水夫も海の歌で加わった。リナでさえ、涙が出るほど笑った。" },
  { who: "ren", face: "smile", en: "\"This is the first time since I came here that it feels like a real home.\"", ja: "「ここに来てから初めてだ。本当の家みたいだって感じるのは。」" }
]);

/* ───────── 第9章 沈んだ書庫 ───────── */
rpgAddAfter("c9", "\"My lantern keeps the water away from us.", [
  { who: null, en: "Among the sunken shelves, the books had turned into coral. When Ren touched one, a voice whispered from inside it.", ja: "沈んだ本棚のあいだで、本はさんごに変わっていた。レンがひとつに触れると、中から声がささやいた。" },
  { who: "voice", en: "\"Chapter One. The girl who lived by the sea had a mother who smelled of ink and lavender...\"", ja: "「第一章。海辺に住む少女には、インクとラベンダーのにおいのする母親がいた……」" },
  { who: "lina", face: "surprised", en: "\"That's... That's me. That's a story about me.\"", ja: "「それ……わたしだ。わたしのことを書いた物語だわ。」" },
  { who: "voice", en: "\"Every morning, the mother braided her daughter's hair and said, \"Be brave, little lantern.\" That was her nickname: Little Lantern.\"", ja: "「毎朝、母は娘の髪を編みながら言った。『勇気を出してね、小さな灯』。それが娘のあだ名だった。小さな灯、と。」" },
  { who: "lina", face: "sad", en: "\"...Little Lantern. She called me Little Lantern. I remember now. Her name was Helena. My mother's name was Helena.\"", ja: "「……小さな灯。お母さんは、わたしをそう呼んでた。思い出した。お母さんの名前はヘレナ。わたしのお母さんは、ヘレナよ。」" },
  { who: null, en: "For a moment, the lantern in Lina's hand burned brighter, as if it had been given new fuel.", ja: "一瞬、リナの手のランタンが明るく燃え上がった。まるで新しい燃料をもらったかのように。" },
  { who: "ren", en: "\"Your lantern... it got stronger.\"", ja: "「ランタンが……強くなった。」" },
  { who: "lina", face: "smile", en: "\"Memories that come home are the brightest fuel of all.\"", ja: "「家に帰ってきた記憶は、どんな燃料よりも明るく燃えるの。」" }
]);
rpgAddBefore("c9", "In the central hall, the First Page floated", [
  { who: null, en: "In a hallway of broken pillars, they found a statue of a woman holding a book open to the sky. The words carved under it were nearly worn away.", ja: "柱の折れた回廊で、空に向けて本を開いて持つ女性の像を見つけた。その下に刻まれた文字は、ほとんどすり減っていた。" },
  { who: "garo", en: "\"\"To remember is to love. To forget is to rest. Choose wisely, and choose often.\" ...What does that mean?\"", ja: "「『覚えていることは、愛すること。忘れることは、休むこと。賢く選べ、そして何度でも選べ』……どういう意味じゃ？」" },
  { who: "lina", en: "\"I think it means that forgetting isn't always wrong. We need to rest sometimes. But it should be a choice we make again and again, not something we let happen to us forever.\"", ja: "「忘れることがいつもまちがいだとはかぎらない、ってことだと思う。ときには休むことも必要。でもそれは、何度でも自分で選び直すものであって、ずっとなすがままにしておくものじゃない。」" },
  { who: "ren", en: "\"Then Mio should get to choose again too. She made her choice when she was alone and hurt. She deserves another chance.\"", ja: "「なら、ミオにももう一度選ぶ権利がある。あいつはひとりで傷ついていたときに選んだんだ。もう一度チャンスがあっていいはずだ。」" }
]);

/* ───────── 第10章 嵐の空 ───────── */
rpgAddAfter("c10", "\"So the Queen lives above the clouds.", [
  { who: null, en: "As they climbed, the wind carried pieces of memories past them: a birthday card, a child's shoe, a page from a love letter, a photograph of a family at the beach.", ja: "登っていくと、風が記憶のかけらを運んで、そばを通り過ぎていった。誕生日カード、子どもの靴、ラブレターの1ページ、浜辺の家族写真。" },
  { who: "ren", en: "\"All of these are heading up to the castle.\"", ja: "「これ全部、城に向かって飛んでいくんだ。」" },
  { who: "lina", en: "\"Mio is collecting everyone's sadness. She thinks if she carries all of it, nobody else will have to.\"", ja: "「ミオはみんなの悲しみを集めているのね。全部自分が背負えば、ほかのだれも背負わなくてすむと思ってるの。」" },
  { who: "ren", face: "sad", en: "\"That's exactly like her. When we were kids, if one of us broke something, she always said she did it, even when it was me.\"", ja: "「まさに、あいつらしいよ。子どものころ、どっちかが何か壊すと、いつも自分がやったって言ってた。俺がやったときでも。」" },
  { who: "garo", en: "\"A girl like that will break under the weight eventually. We'd better hurry.\"", ja: "「そういう子は、いずれ重さに押しつぶされる。急いだほうがいいぞ。」" }
]);
rpgAddAfter("c10", "Garo's axe flashed in the lightning.", [
  { who: "lina", face: "sad", en: "\"Ren... what if he doesn't come back?\"", ja: "「レン……もしガロが戻ってこなかったら？」" },
  { who: "ren", en: "\"He'll come back. He promised Ella. And he's the most stubborn person I've ever met.\"", ja: "「戻ってくる。エラに約束したんだ。それに、あいつは今まで会った中でいちばん頑固なやつだ。」" },
  { who: "lina", face: "smile", en: "\"More stubborn than you?\"", ja: "「あなたより頑固？」" },
  { who: "ren", face: "smile", en: "\"...Okay. Second most stubborn.\"", ja: "「……わかった。二番目に頑固なやつだ。」" }
]);

/* ───────── 第11章 炎の門 ───────── */
rpgAddAfter("c11", "\"Every memory in Aster is burning here.", [
  { who: null, en: "In one of the halls, they found Captain Varos, his armor black with soot, pulling glowing jars out of the flames with his bare hands.", ja: "広間のひとつで、ヴァロス隊長を見つけた。鎧はすすで真っ黒になり、素手で炎の中から光るびんを引っぱり出していた。" },
  { who: "captain", en: "\"Travelers! You made it. I deserted the castle guard. I couldn't stand there and watch any more memories burn.\"", ja: "「旅人たち！たどり着いたか。わたしは城の衛兵を抜けてきた。もう、記憶が燃えるのをただ見ていることはできなかった。」" },
  { who: "captain", en: "\"I've saved about two hundred so far. Lullabies, wedding days, a first step. It isn't much. But each one is someone's whole world.\"", ja: "「これまでに200ほど救い出した。子守歌、結婚式の日、はじめての一歩。たいした数ではない。だが、ひとつひとつが、だれかの世界のすべてなのだ。」" },
  { who: null, en: "As he spoke, he hummed a tune under his breath. It was a song about a little boat that always found its way home.", ja: "話しながら、彼は小さく鼻歌を歌っていた。いつでも家に帰る道を見つける、小さな舟の歌だった。" },
  { who: "ren", face: "smile", en: "\"You're singing again.\"", ja: "「また歌ってるんだな。」" },
  { who: "captain", en: "\"...So I am. I found my mother's song in the fire on the first day. Now go. These flames won't wait.\"", ja: "「……そうだな。最初の日に、炎の中で母の歌を見つけたのだ。さあ、行け。この炎は待ってくれんぞ。」" }
]);
rpgAddAfter("c11", "\"It hurts. It hurts terribly.", [
  { who: "king", en: "\"Her name was Seraphine. She laughed too loudly at dinner parties. She hated wearing the crown. She planted roses in the garden with her own hands, and she always got dirt on her dress.\"", ja: "「名はセラフィーヌ。晩餐会ではいつも大声で笑いすぎた。王冠をかぶるのが大嫌いだった。自分の手で庭にバラを植えて、いつもドレスを泥だらけにしていた。」" },
  { who: "king", en: "\"I told the whole kingdom that forgetting was mercy, because I could not bear to be the only one who suffered. I made my people as empty as I was.\"", ja: "「わたしは国中に、忘れることは慈悲だと告げた。苦しむのが自分ひとりでは耐えられなかったからだ。民を、わたしと同じようにからっぽにしてしまった。」" },
  { who: "king", en: "\"When this is over, I will tear down the white tent with my own hands. And I will plant roses again.\"", ja: "「すべてが終わったら、この手で白いテントを壊そう。そして、もう一度バラを植えよう。」" }
]);

/* ───────── 第12章 忘却の女王 ───────── */
rpgAddAfter("c12", "The throne room was white and empty.", [
  { who: null, en: "Along the walls hung hundreds of drawings. Cats, flowers, trains, cherry trees. And again and again, the same two girls laughing under a tree.", ja: "壁には何百枚もの絵がかかっていた。ネコ、花、電車、桜の木。そして何度も何度も、木の下で笑う同じふたりの女の子。" },
  { who: "ren", face: "sad", en: "\"She's been drawing Haru this whole time. Up here, alone.\"", ja: "「あいつ、ずっとハルを描いてたんだ。こんなところで、ひとりで。」" },
  { who: "lina", en: "\"She threw away the memory, but her hands kept drawing it. Just like Garo's hands kept sewing the coat.\"", ja: "「記憶は捨てても、手は描き続けていたのね。ガロの手が上着を縫い続けていたみたいに。」" },
  { who: "garo", en: "\"Hands remember what hearts are afraid to. Who told me that again?\"", ja: "「心がこわがって思い出せんことを、手は覚えとる。だれに言われたんじゃったかな。」" },
  { who: "lina", face: "smile", en: "\"A very wise library girl.\"", ja: "「とっても賢い図書館の娘よ。」" }
]);
rpgAddAfter("c12", "\"I can't go home! Haru is gone because of me!", [
  { who: "ren", en: "\"I read your diary, Mio. I know about the art shop. I know about Haru's mom.\"", ja: "「おまえの日記、読んだよ、ミオ。画材屋のことも、ハルのお母さんのことも知ってる。」" },
  { who: "queen", face: "surprised", en: "\"You read it...? Then you know. You know it was my fault.\"", ja: "「読んだの……？じゃあ、わかったでしょ。わたしのせいだったって。」" },
  { who: "ren", en: "\"I know you asked your friend to go shopping. That's all you did. A driver ran a red light. That's not on you.\"", ja: "「おまえが友だちを買い物に誘った、それだけだ。信号を無視したのは車の運転手だ。おまえのせいじゃない。」" },
  { who: "queen", face: "sad", en: "\"Words don't change how it feels! Every time I close my eyes, I hear the phone ringing!\"", ja: "「言葉で気持ちは変わらないよ！目を閉じるたびに、電話が鳴る音が聞こえるの！」" }
]);
rpgAddAfter("c12", "\"It wasn't your fault, Mio.", [
  { who: "queen", face: "sad", en: "\"But if I go back, I'll have to see Haru's empty desk. Her mom's face. The road. Everything.\"", ja: "「でも、帰ったら、ハルの空っぽの机を見なきゃいけない。お母さんの顔も。あの道も。全部。」" },
  { who: "ren", en: "\"Then I'll be there next to you. Every time. You won't see any of it alone.\"", ja: "「なら、俺がとなりにいる。毎回だ。何ひとつ、ひとりで見させたりしない。」" },
  { who: "ren", face: "sad", en: "\"You asked me once if I'd be sad if you disappeared. I never answered. So here's my answer. I was sad every single day. I'm still sad. And I'll keep being sad until you come home.\"", ja: "「おまえ、前に聞いたよな。もしいなくなったら悲しいかって。俺は答えなかった。だから、今答える。毎日悲しかった。今も悲しい。おまえが帰ってくるまで、ずっと悲しいままだ。」" },
  { who: "queen", face: "sad", en: "\"...Ren. You idiot. You're supposed to answer that kind of question right away.\"", ja: "「……お兄ちゃん。ばか。そういう質問には、すぐ答えなきゃだめなんだよ。」" },
  { who: "ren", face: "smile", en: "\"I know. I'm a slow learner. Ask me again when we get home.\"", ja: "「わかってる。のみこみが悪いんだよ。家に帰ったら、もう一回聞いてくれ。」" }
]);
rpgAddAfter("c12", "\"Ren. Mio. It's time for me to keep my promise.\"", [
  { who: "queen", face: "surprised", en: "\"Wait. Who are you? Why are you helping me?\"", ja: "「待って。あなたはだれ？どうしてわたしを助けてくれるの？」" },
  { who: "lina", face: "smile", en: "\"Because a long time ago, I was a girl who was forgotten too. Nobody came to find me. I always wondered what it would feel like if someone did.\"", ja: "「ずっと昔、わたしも忘れられた女の子だったから。だれも探しに来てくれなかった。もしだれかが来てくれたら、どんな気持ちだろうって、ずっと思ってたの。」" },
  { who: "lina", face: "smile", en: "\"Now I know. Watching your brother come all this way for you... it was the happiest ending I've ever read.\"", ja: "「今はわかる。お兄さんがあなたのためにここまで来るのを見ていて……今まで読んだ中で、いちばん幸せな結末だった。」" },
  { who: "garo", en: "\"Lina. Don't you dare. You still owe me a hundred games of cards.\"", ja: "「リナ。やめんか。おまえはまだ、わしとカードを百回やる約束じゃろうが。」" },
  { who: "lina", face: "smile", en: "\"Then you'll have to remember to collect, Garo.\"", ja: "「じゃあ、取り立てるのを忘れないでね、ガロ。」" }
]);
rpgAddAfter("c12", "The light faded.", [
  { who: null, en: "On the back of the bookmark, in small, careful handwriting, it said: \"The End. (A happy one.) —Little Lantern\"", ja: "しおりの裏には、小さく、ていねいな字でこう書かれていた。「おしまい。（ハッピーエンド）――小さな灯」" },
  { who: "garo", en: "\"...She wrote her own ending. Stubborn girl.\"", ja: "「……自分で結末を書きおった。頑固な娘じゃ。」" },
  { who: "ren", face: "sad", en: "\"Third most stubborn.\"", ja: "「三番目に頑固なやつだな。」" }
]);

/* ───────── 終章 ───────── */
rpgAddAfter("ep", "\"I'll come with you.\"", [
  { who: null, en: "The next day, they stood in front of Haru's house. Mio's hand was cold and trembling. Ren held it the whole time.", ja: "次の日、ふたりはハルの家の前に立っていた。ミオの手は冷たく、ふるえていた。レンはずっとその手を握っていた。" },
  { who: null, en: "Haru's mother opened the door. For a long moment, she did not say anything. Then she pulled Mio into her arms.", ja: "ハルのお母さんがドアを開けた。長いあいだ、何も言わなかった。それから、ミオを腕の中に引き寄せた。" },
  { who: "voice", en: "\"Where have you been? I've been so worried. I thought I'd lost both of you.\"", ja: "「どこに行ってたの？ずっと心配してたのよ。あなたたちを二人とも失ったと思ってた。」" },
  { who: null, en: "She gave Mio a notebook with a blue cover. On the first page, Haru had written: \"My First Novel. Cover by Mio Amane. (She promised.)\"", ja: "お母さんは、青い表紙のノートをミオに渡した。最初のページに、ハルの字でこう書かれていた。「わたしの最初の小説。表紙：天音ミオ（約束したからね）」" },
  { who: "mio", face: "sad", en: "\"It isn't finished...\"", ja: "「最後まで、書かれてない……」" },
  { who: "voice", en: "\"No. She never got to write the ending. But I think she'd want you to draw the cover anyway. Will you?\"", ja: "「ええ。結末は書けなかった。でも、それでも表紙は描いてほしいって、あの子なら言うと思うの。描いてくれる？」" },
  { who: "mio", face: "smile", en: "\"...Yes. I promised.\"", ja: "「……うん。約束したから。」" },
  { who: null, en: "That evening, Mio drew for the first time in a year. Two girls laughing under a cherry tree. In the corner, very small, she added a third figure: a girl with a book-shaped lantern, smiling.", ja: "その夜、ミオは1年ぶりに絵を描いた。桜の木の下で笑うふたりの女の子。その隅に、ごく小さく、三人目を描き足した。本の形のランタンを持って、ほほえむ女の子を。" },
  { who: "ren", en: "\"Who's that?\"", ja: "「それ、だれだ？」" },
  { who: "mio", face: "smile", en: "\"I don't know. But it felt like she belonged there.\"", ja: "「わかんない。でも、ここにいるべき人な気がしたの。」" }
]);

/* ===== 宿屋の会話（第7章〜） ===== */
GINNTALK.push(
  { id: "inn7", need: "c7_done", not: "c8_done", nodes: [
    { who: "garo", en: "\"Library girl. A hundred and twelve years. You must have seen a lot.\"", ja: "「図書館の娘。112年か。いろいろ見てきたんじゃろうな。」" },
    { who: "lina", face: "smile", en: "\"I've seen eleven kings and three floods. And I've read about forty thousand books.\"", ja: "「王さまを11人と、洪水を3回見たわ。それから、本を4万冊くらい読んだ。」" },
    { who: "garo", en: "\"Forty thousand! And which one was the best?\"", ja: "「4万冊！で、いちばんよかったのはどれじゃ？」" },
    { who: "lina", face: "smile", en: "\"The one I'm in right now.\"", ja: "「今わたしが入ってる、この物語。」" },
    { who: "garo", en: "\"...You're impossible to argue with, you know that?\"", ja: "「……おまえには言い返しようがないのう。」" }
  ] },
  { id: "inn8", need: "c8_done", not: "c10_done", nodes: [
    { who: "ren", en: "\"Lina, after all this is over... what will you do?\"", ja: "「リナ、全部終わったら……きみはどうするんだ？」" },
    { who: "lina", en: "\"I want to see your world. Your school, your street, the station where you got on the train. I want to eat that curry you keep talking about.\"", ja: "「あなたの世界を見てみたい。学校も、家のある通りも、列車に乗った駅も。あなたがいつも話してるカレーも食べてみたい。」" },
    { who: "ren", face: "smile", en: "\"Mom's curry is the best. You'd love it.\"", ja: "「母さんのカレーは最高だよ。絶対気に入る。」" },
    { who: "lina", face: "sad", en: "\"...I'd love it. Yes.\"", ja: "「……気に入るでしょうね。うん。」" },
    { who: null, en: "She said it as if she were describing a dream she already knew she would wake up from.", ja: "彼女は、もう覚めることがわかっている夢の話をするように、そう言った。" }
  ] },
  { id: "inn9", need: "c10_done", not: "c12_done", nodes: [
    { who: "garo", en: "\"Tomorrow we go up to the Queen. Boy, are you scared?\"", ja: "「明日は女王のところへ上る。坊主、こわいか？」" },
    { who: "ren", en: "\"Terrified. Not of fighting. Of her saying no.\"", ja: "「すげえこわい。戦うのがじゃない。あいつに、いやだって言われるのが。」" },
    { who: "garo", en: "\"When Ella didn't recognize me at the harbor, I wanted to run away. But I stayed. And she remembered.\"", ja: "「港でエラがわしに気づかんかったとき、わしは逃げ出したかった。じゃが、とどまった。そしたら、あの子は思い出した。」" },
    { who: "garo", en: "\"Stay, boy. Whatever she says, just stay. That's the whole secret.\"", ja: "「とどまれ、坊主。何を言われても、とどまれ。それが秘訣のすべてじゃ。」" }
  ] }
);

/* ===== モンスターごとの、出てきたとき・倒したときの英文（オリジナル） =====
   [出てきたとき（英）, （日）, 倒したとき（英）, （日）]。ターゲット1900の単語をなるべく使っている。 */
const GMONLINES = {
  1: ["A Drool Slime oozes out of the grass, leaving a sticky trail behind it.", "よだれスライムが草むらからにじみ出てきた。うしろにねばねばの跡が残っている。", "The slime melted into a harmless puddle.", "スライムは害のない水たまりに溶けた。"],
  2: ["A Shadow Bat drops from the ceiling without a sound.", "シャドウバットが音もなく天井から降ってきた。", "The bat flapped away into the darkness and did not return.", "コウモリは暗闇へと羽ばたいていき、戻ってこなかった。"],
  3: ["An Ash Wolf appears, its gray fur scattering sparks with every step.", "アッシュウルフが現れた。一歩ごとに灰色の毛から火の粉が散る。", "The wolf crumbled into a pile of cold ash.", "オオカミは冷たい灰の山になって崩れた。"],
  4: ["A Skull Bull lowers its horns and prepares to charge!", "スカルブルが角を下げ、突進の構えをとった！", "The bull collapsed, and its horns cracked in two.", "雄牛は倒れ、その角は真っ二つに割れた。"],
  5: ["The treasure chest opens its lid... and reveals a mouth full of teeth!", "宝箱がふたを開けた……と思ったら、中は歯だらけの口だった！", "The Chest Mimic closed its lid and pretended to be an ordinary box again.", "ミミックはふたを閉じて、またふつうの箱のふりを始めた。"],
  6: ["A Storm Wraith howls, and the air around you grows cold and heavy.", "ストームレイスがうなり声をあげ、まわりの空気が冷たく重くなった。", "The wraith scattered like clouds after a storm.", "レイスは嵐のあとの雲のように散っていった。"],
  7: ["An Iron Gargoyle wakes up on its pillar and spreads its stone wings.", "鉄のガーゴイルが柱の上で目を覚まし、石の翼を広げた。", "The gargoyle froze in place and turned back into a statue.", "ガーゴイルはその場で固まり、ただの像に戻った。"],
  8: ["A Moss Imp jumps out from behind a tree, giggling.", "こけのインプがくすくす笑いながら木のかげから飛び出してきた。", "The imp ran away, still giggling, and hid somewhere in the forest.", "インプは笑いながら逃げていき、森のどこかに隠れた。"],
  9: ["A Shell Goblin peeks out of its shell and waves a rusty knife.", "からゴブリンが殻から顔をのぞかせ、さびたナイフを振り回した。", "The goblin pulled its head back into its shell and refused to come out.", "ゴブリンは殻に頭を引っこめて、出てこようとしなくなった。"],
  10: ["A Spine Beetle rolls toward you, its back covered in sharp spikes.", "トゲカブトが転がってきた。背中は鋭いトゲでおおわれている。", "The beetle flipped onto its back and could not get up.", "カブトムシはひっくり返って起き上がれなくなった。"],
  11: ["A Deep Kraken rises from the water and stretches out its long arms.", "ディープクラーケンが水の中から現れ、長い腕を伸ばした。", "The kraken sank back into the deep, leaving only bubbles.", "クラーケンは泡だけを残して深みへ沈んでいった。"],
  12: ["A Gear Spider clicks and whirs as it crawls down from its web.", "ギアスパイダーがカチカチと音を立てながら、巣から降りてきた。", "The spider's gears stopped turning, one by one.", "クモの歯車がひとつずつ止まっていった。"],
  13: ["A Frost Shark swims through the ice as if it were water!", "フロストシャークが、まるで水のように氷の中を泳いでくる！", "The shark froze solid and shattered.", "サメはかちこちに凍り、粉々に砕けた。"],
  14: ["A Void Jelly floats toward you, its body as dark as the night sky.", "ヴォイドジェリーが漂ってきた。その体は夜空のように暗い。", "The jelly faded until only a few stars of light remained.", "クラゲは消えていき、星のような光がいくつか残っただけだった。"],
  15: ["A Jade Wyvern dives from above with a sharp cry!", "ジェイドワイバーンが鋭い声をあげて上から急降下してきた！", "The wyvern flew off, wounded, and disappeared over the hills.", "ワイバーンは傷つき、丘の向こうへ飛び去った。"],
  16: ["A Crystal Fang grows out of the cave wall and bares its glittering teeth.", "クリスタルファングが洞窟の壁から生えてきて、きらめく牙をむいた。", "The crystal beast cracked and returned to the rock.", "水晶の獣はひび割れ、岩に戻った。"],
  17: ["A Bubble Orb drifts closer. Strange memories swirl inside it.", "バブルオーブが近づいてきた。中で、見知らぬ記憶が渦を巻いている。", "The bubble popped, and a forgotten melody floated away.", "泡がはじけ、忘れられた旋律が流れていった。"],
  18: ["An Ember Totem burns brighter as you approach. Its carved face is angry.", "近づくと、エンバートーテムが明るく燃え上がった。彫られた顔は怒っている。", "The totem's fire went out, and its face looked calm at last.", "トーテムの火は消え、その顔はやっと穏やかになった。"],
  19: ["A Gift Golem marches forward, covered in ribbons and wrapping paper.", "ギフトゴーレムがリボンと包み紙だらけの体で行進してきた。", "The golem fell apart into a pile of empty boxes.", "ゴーレムは崩れて、空の箱の山になった。"],
  20: ["A Frosted Wing flutters down like a falling leaf made of ice.", "フロストウィングが、氷でできた落ち葉のようにひらひら降りてきた。", "The creature melted into drops of cold water.", "生き物は冷たいしずくになって溶けた。"],
  21: ["A Leaf Sprite dances on the wind and blocks your path.", "リーフスプライトが風に乗って踊り、行く手をふさいだ。", "The sprite turned back into an ordinary leaf and drifted to the ground.", "スプライトはふつうの葉っぱに戻り、地面に舞い落ちた。"],
  22: ["A Watcher Owl stares at you with huge, unblinking eyes.", "見張りフクロウが、まばたきひとつしない大きな目でこちらを見つめている。", "The owl finally blinked, then flew away into the trees.", "フクロウはやっとまばたきをして、木々の中へ飛んでいった。"],
  23: ["A Vine Serpent slides out of the bushes, wrapped in thorny vines.", "ヴァインサーペントがいばらのつるをまとって、茂みからすべり出てきた。", "The serpent's vines withered, and it slipped away.", "ヘビのつるはしおれ、ヘビはするりと逃げていった。"],
  24: ["A Ruby Heart beats loudly, as if it were alive and furious.", "ルビーハートが大きく脈打っている。まるで生きていて、激しく怒っているかのように。", "The heart stopped beating and became a quiet red stone.", "心臓は鼓動を止め、静かな赤い石になった。"],
  25: ["A Fire Lizard spits a small flame at your feet.", "ファイアリザードが足元に小さな炎を吐いた。", "The lizard's flame died out, and it crawled under a rock.", "トカゲの炎は消え、岩の下へもぐりこんだ。"],
  26: ["An Axe Boar snorts and swings the axe tied to its tusks.", "アックスボアが鼻を鳴らし、牙にくくりつけた斧を振り回した。", "The boar dropped its axe and ran off into the woods.", "イノシシは斧を落とし、森の奥へ走り去った。"],
  27: ["A Plume Griffin lands in front of you with a mighty roar!", "プルームグリフォンが雄たけびをあげて目の前に降り立った！", "The griffin bowed its head, as if admitting defeat, and flew away.", "グリフォンは負けを認めるように頭を下げ、飛び去った。"],
  28: ["A Stone Elephant stamps its foot, and the ground shakes.", "ストーンエレファントが足を踏み鳴らすと、地面がゆれた。", "The elephant sat down heavily and fell asleep.", "ゾウはどすんと座りこみ、眠ってしまった。"],
  29: ["A Hat Mole pops out of the ground and adjusts its tiny hat.", "ハットモールが地面からひょっこり出てきて、小さな帽子をなおした。", "The mole tipped its hat politely and dug back into the earth.", "モグラは礼儀正しく帽子を傾けて、また土の中へもぐっていった。"],
  30: ["A Mint Ghost floats by, smelling strangely fresh.", "ミントゴーストがふわふわ漂ってきた。妙にさわやかなにおいがする。", "The ghost vanished, leaving only a cool breeze.", "おばけは涼しい風だけを残して消えた。"],
  31: ["A Rust Tank rolls forward, its old cannon creaking as it turns toward you.", "ラストタンクが前進してきた。古い砲身がきしみながらこちらを向く。", "The tank's engine coughed once and fell silent forever.", "戦車のエンジンが一度せきこみ、永遠に静かになった。"],
  32: ["A Cap Rabbit hops out from under a giant mushroom.", "キャップラビットが巨大なキノコの下から跳ねて出てきた。", "The rabbit hopped away, much faster than it came.", "ウサギは来たときよりずっと速く跳ねて去っていった。"],
  33: ["A Thorn Hedgehog curls up into a ball of sharp needles.", "いばらハリネズミが体を丸めて、鋭い針の玉になった。", "The hedgehog uncurled and waddled away, defeated.", "ハリネズミは体をのばし、負けを認めてよちよち去っていった。"],
  34: ["A Wind Eel swims through the air as easily as through water.", "ウィンドイールが、水の中と同じように軽々と空中を泳いでいる。", "The eel was carried away by a strong gust of wind.", "ウナギは強い突風にさらわれていった。"],
  35: ["A Cloud Toad puffs up its cheeks and fills the air with fog.", "クラウドトードがほおをふくらませ、あたりを霧で満たした。", "The toad deflated and the fog slowly cleared.", "カエルはしぼみ、霧はゆっくり晴れていった。"],
  36: ["A Rock Owl turns its stone head all the way around to look at you.", "ロックオウルが石の頭をぐるりと回して、こちらを見た。", "The owl stopped moving and became part of the cliff again.", "フクロウは動かなくなり、また崖の一部に戻った。"],
  37: ["An Azure Drake spreads its blue wings and blocks the sunlight.", "アジュールドレイクが青い翼を広げ、日の光をさえぎった。", "The drake retreated into the sky with an angry cry.", "ドレイクは怒った声をあげて、空へ退いていった。"],
  38: ["A Lava Toad leaps out of a pool of boiling rock!", "ラヴァトードが煮えたぎる岩のたまりから跳び出してきた！", "The toad cooled down and turned into an ordinary stone.", "カエルは冷えて、ふつうの石になった。"],
  39: ["A Tide Jelly rises with the waves, glowing a soft blue.", "タイドジェリーが波と共に浮かび上がった。やわらかな青に光っている。", "The jelly drifted back out to sea with the tide.", "クラゲは潮に乗って、海へ戻っていった。"],
  40: ["A Magma Slime bubbles and hisses, burning the ground beneath it.", "マグマスライムがぶくぶく、しゅうしゅうと音を立て、足元の地面を焦がしている。", "The slime hardened into a lump of black rock.", "スライムは固まって、黒い岩のかたまりになった。"],
  41: ["A Root Witch rises from the ground, her hair made of twisted roots.", "ルートウィッチが地面から立ち上がった。その髪はねじれた根でできている。", "The witch sank back into the soil, muttering a curse.", "魔女はのろいの言葉をつぶやきながら、土の中へ沈んでいった。"],
  42: ["A Gator Frog opens its enormous mouth and croaks loudly!", "ゲイターフロッグが巨大な口を開けて、大声で鳴いた！", "The frog jumped into the water with a huge splash.", "カエルは大きな水しぶきをあげて水に飛びこんだ。"],
  43: ["A Mushroom Sage leans on its staff and studies you carefully.", "マッシュルームセージが杖にもたれ、こちらをじっくり観察している。", "The sage nodded, as if you had passed some kind of test, and walked away.", "賢者は、まるで何かの試験に合格したかのようにうなずいて、去っていった。"],
  44: ["A Wave Spirit rises from the sea like a wall of water.", "ウェーブスピリットが水の壁のように海から立ち上がった。", "The spirit broke apart and returned to the waves.", "精霊はくずれて、波に戻っていった。"],
  45: ["A Bloom Turtle walks slowly toward you. Flowers grow on its shell.", "ブルームタートルがゆっくり近づいてきた。甲羅に花が咲いている。", "The turtle pulled into its shell, and its flowers closed.", "カメは甲羅に引っこみ、花も閉じた。"],
  46: ["A Stump Ent pulls its roots out of the ground and starts walking!", "切り株のエントが地面から根を引き抜いて、歩き出した！", "The ent planted its roots again and stood still, like any other stump.", "エントはまた根を下ろし、ほかの切り株と同じように動かなくなった。"],
  47: ["A Petal Fairy appears in a cloud of pink petals.", "ペタルフェアリーがピンクの花びらの雲の中から現れた。", "The fairy scattered into petals and drifted away on the wind.", "妖精は花びらになって散り、風に乗って流れていった。"],
  48: ["A Garden Ogre stomps out of the field, holding a huge shovel.", "ガーデンオーガが巨大なシャベルを持って、畑からのしのし出てきた。", "The ogre sat down and began to cry like a child.", "オーガは座りこみ、子どものように泣き出した。"],
  49: ["A Violet Hydra raises its many heads, each one hissing at you.", "ヴァイオレットヒドラがいくつもの頭をもたげた。どの頭もこちらに向かってシューッと鳴いている。", "The hydra's heads drooped, one after another.", "ヒドラの頭は次々にうなだれていった。"],
  50: ["A Pig Brute snorts and cracks its knuckles.", "ピッグブルートが鼻を鳴らし、指の関節を鳴らした。", "The brute fell flat on its face and did not get up.", "乱暴者は顔から倒れて、起き上がらなかった。"],
  51: ["A Little Ghost peeks out from behind a broken wall and says, \"Boo!\"", "ちびゴーストがこわれた壁のかげからのぞいて、「ばあ！」と言った。", "The little ghost giggled and faded away.", "ちびゴーストはくすくす笑って消えていった。"],
  52: ["A Blue Raven circles above you, waiting for a chance to attack.", "ブルーレイヴンが頭上を旋回して、攻撃のチャンスをうかがっている。", "The raven gave up and flew toward the horizon.", "カラスはあきらめて、地平線のほうへ飛んでいった。"],
  53: ["A Mud Dome rises out of the swamp and opens a single eye.", "マッドドームが沼から盛り上がり、ひとつ目を開いた。", "The dome sank back into the mud with a loud gurgle.", "ドームはごぼごぼと大きな音を立てて泥の中へ沈んだ。"],
  54: ["An Armor Crab raises its huge claws to defend itself.", "アーマークラブが巨大なはさみを振り上げて身を守ろうとしている。", "The crab scuttled sideways and escaped into a crack.", "カニは横歩きで逃げ、すき間へもぐりこんだ。"],
  55: ["A Maw Plant opens its petals, revealing rows of sharp teeth.", "モウプラントが花びらを開いた。中には鋭い歯がずらりと並んでいる。", "The plant closed its petals and wilted.", "植物は花びらを閉じ、しおれていった。"],
  56: ["A Gulp Fish leaps out of the water with its mouth wide open!", "ガルプフィッシュが口を大きく開けて、水から飛び出してきた！", "The fish fell back into the water with an embarrassed splash.", "魚はばつが悪そうに水しぶきをあげて、水の中へ落ちた。"],
  57: ["A Moss Lizard slowly climbs down the wall, almost invisible against the stone.", "こけトカゲが壁をゆっくり降りてきた。石にまぎれてほとんど見えない。", "The lizard slipped into a crack in the stone.", "トカゲは石のすき間にすべりこんだ。"],
  58: ["A Leaf Mantis raises its sharp arms, ready to strike.", "リーフマンティスが鋭い腕を振り上げ、攻撃の構えをとった。", "The mantis folded its arms and became a pile of leaves.", "カマキリは腕をたたみ、落ち葉の山になった。"],
  59: ["A Bandage Bunny limps toward you, but its eyes are full of anger.", "バンデージバニーがびっこを引きながら近づいてくる。でもその目は怒りに満ちている。", "The bunny's bandages came loose, and it hopped away to heal.", "ウサギの包帯がほどけ、傷を治しに跳ねていった。"],
  60: ["A Red Demon laughs and opens its mouth wide, showing burning teeth.", "レッドデーモンが笑い、燃える歯を見せて口を大きく開けた。", "The demon's laughter stopped, and it burned away into smoke.", "悪魔の笑い声がやみ、煙になって燃えつきた。"],
  61: ["A Phantom Weaver spins threads of shadow between its many arms.", "ファントムウィーバーがたくさんの腕のあいだに影の糸をつむいでいる。", "The weaver's threads snapped, and it unraveled into nothing.", "織り手の糸がぷつりと切れ、ほどけて何もなくなった。"],
  62: ["A Thunder Moth beats its wings, and sparks fly in every direction.", "サンダーモスが羽ばたくと、火花が四方八方に飛び散った。", "The moth's light went out, and it drifted to the ground.", "ガの光が消え、地面へひらひら落ちていった。"],
  63: ["A Mushroom Mage waves its staff and mumbles a strange spell.", "マッシュルームメイジが杖を振って、奇妙な呪文をぶつぶつ唱えている。", "The mage's spell failed, and it shrank into a small mushroom.", "メイジの呪文は失敗し、小さなキノコに縮んでしまった。"],
  64: ["A Crow Knight draws its sword and bows politely before attacking.", "クロウナイトが剣を抜き、攻撃の前に礼儀正しくおじぎをした。", "The knight lowered its sword and admitted its defeat.", "騎士は剣を下ろし、負けを認めた。"],
  65: ["An Elder Treant groans, and its branches reach toward you like arms.", "エルダートレントがうめき声をあげ、枝が腕のようにこちらへ伸びてきた。", "The treant sighed deeply and returned to its long sleep.", "トレントは深いため息をつき、長い眠りに戻っていった。"],
  66: ["A Star Bear stands on its back legs. Its fur sparkles like the night sky.", "スターベアが後ろ足で立ち上がった。その毛は夜空のようにきらめいている。", "The bear lay down and slowly faded into starlight.", "クマは横たわり、ゆっくりと星の光になって消えていった。"],
  67: ["A Gold Whale bursts out of the sea, shining in the sunlight!", "ゴールドホエールが日の光に輝きながら、海から飛び出してきた！", "The whale sank peacefully back into the deep blue sea.", "クジラは穏やかに、深い青の海へ沈んでいった。"],
  68: ["A Glass Wolf appears. You can see right through its body.", "グラスウルフが現れた。体の向こうが透けて見える。", "The wolf shattered into a thousand tiny pieces.", "オオカミは千のかけらになって砕け散った。"],
  69: ["A Lantern Fish swims closer, the light on its head swaying gently.", "ランタンフィッシュが近づいてきた。頭の明かりがゆらゆらゆれている。", "The fish's light went dim, and it swam away into the dark.", "魚の明かりが暗くなり、暗闇の中へ泳いでいった。"],
  70: ["A Clay Golem rises slowly, its body still wet and soft.", "クレイゴーレムがゆっくり立ち上がった。体はまだぬれていて、やわらかい。", "The golem dried out and cracked into pieces.", "ゴーレムは乾いて、ひび割れ、ばらばらになった。"],
  71: ["A Cinder Cat arches its back, and its fur glows like hot coals.", "シンダーキャットが背中を丸めた。毛が熱い炭のように光っている。", "The cat yawned, curled up, and turned into a pile of warm ash.", "ネコはあくびをして丸くなり、温かい灰の山になった。"],
  72: ["A Night Drake emerges from the darkness, its eyes burning red.", "ナイトドレイクが暗闇から現れた。その目は赤く燃えている。", "The drake retreated into the shadows and was gone.", "ドレイクは影の中へ退き、いなくなった。"],
  73: ["A Drill Snail spins its shell and tunnels toward you!", "ドリルスネイルが殻を回転させて、穴を掘りながら向かってきた！", "The snail's drill stopped, and it hid inside its shell.", "カタツムリのドリルが止まり、殻の中に隠れた。"],
  74: ["A Bone Priestess raises her staff and begins a cold, silent prayer.", "ボーンプリーステスが杖をかかげ、冷たく静かな祈りを始めた。", "The priestess finished her prayer and crumbled into dust.", "巫女は祈りを終え、ちりになって崩れた。"],
  75: ["A Frost Wisp floats nearby, making the air sparkle with ice.", "フロストウィスプが近くを漂い、空気を氷のきらめきで満たしている。", "The wisp melted into a single drop of water.", "ウィスプは一滴の水になって溶けた。"],
  76: ["A Shell Hermit pokes its head out of a giant shell and snaps its claws.", "シェルハーミットが巨大な貝殻から頭を出し、はさみを鳴らした。", "The hermit retreated into its shell and refused to come out.", "ヤドカリは殻の中へ引っこみ、出てこようとしなくなった。"],
  77: ["An Ember Worm wriggles out of the hot ground.", "エンバーワームが熱い地面からくねくねとはい出してきた。", "The worm burrowed back into the earth to cool down.", "ミミズは体を冷やしに、また土の中へもぐっていった。"],
  78: ["A Moss Caterpillar inches toward you, munching on leaves.", "モスキャタピラーが葉っぱをむしゃむしゃ食べながら、少しずつ近づいてくる。", "The caterpillar curled up and went to sleep in a cocoon.", "イモムシは丸くなり、まゆの中で眠ってしまった。"],
  79: ["A Neon Mantis flashes brilliant colors to confuse you.", "ネオンマンティスがまぶしい色を光らせて、こちらをまどわそうとしている。", "The mantis's colors faded, and it flew off.", "カマキリの色はあせ、飛び去っていった。"],
  80: ["A Crimson Beast roars, and the ground around it catches fire.", "クリムゾンビーストがほえると、まわりの地面に火がついた。", "The beast fell to its knees, and its fire died out.", "獣はひざをつき、その炎は消えた。"],
  81: ["The Pine Frog King jumps onto a rock and demands that you bow!", "パインフロッグキングが岩に跳び乗り、ひれ伏せと命じてきた！", "The king lost his crown and hopped away in shame.", "王は王冠を落とし、恥ずかしそうに跳ねて去っていった。"],
  82: ["An Ice Serpent coils around a pillar, its breath freezing the air.", "アイスサーペントが柱に巻きついた。その息で空気が凍っていく。", "The serpent uncoiled and slid away into the cold water.", "ヘビはとぐろをほどき、冷たい水の中へすべるように逃げた。"],
  83: ["A Rose Dryad smiles sweetly, but her thorns are sharp.", "ローズドライアドがやさしくほほえんだ。でもそのトゲは鋭い。", "The dryad turned into a single red rose.", "ドライアドは一輪の赤いバラになった。"],
  84: ["An Emerald Gargoyle cracks its stone skin and stretches its wings.", "エメラルドガーゴイルが石の肌にひびを入れ、翼を伸ばした。", "The gargoyle settled back onto its perch and became stone again.", "ガーゴイルは止まり木に戻り、また石になった。"],
  85: ["A Blade Lizard swings the sword it stole from some unlucky traveler.", "ブレードリザードが、運の悪い旅人から盗んだ剣を振り回した。", "The lizard dropped the sword and ran away.", "トカゲは剣を落として逃げていった。"],
  86: ["A Moon Witch appears in a circle of pale moonlight.", "ムーンウィッチが青白い月明かりの輪の中に現れた。", "The witch vanished as a cloud covered the moon.", "雲が月をおおうと、魔女は姿を消した。"],
  87: ["A Flame Tail swishes its burning tail, leaving a trail of fire.", "フレイムテイルが燃える尻尾を振り、炎の跡を残した。", "The creature's tail flickered out, and it fled.", "生き物の尻尾の火がふっと消え、逃げていった。"],
  88: ["A Blue Dragon rises from the depths, its scales shining like the sea.", "ブルードラゴンが深みから現れた。そのうろこは海のように輝いている。", "The dragon sank back into the darkness of the sea.", "竜は海の暗闇へと沈んでいった。"],
  89: ["A Horn Beetle lowers its huge horn and charges straight at you!", "ホーンビートルが巨大な角を下げて、まっすぐ突進してきた！", "The beetle flipped over and waved its legs helplessly.", "カブトムシはひっくり返り、足をばたばたさせた。"],
  90: ["A Vine Kraken reaches out with dozens of green arms.", "ヴァインクラーケンが何十本もの緑の腕を伸ばしてきた。", "The kraken's vines withered and fell to the ground.", "クラーケンのつるはしおれ、地面に落ちた。"],
  91: ["Twin Toads hop forward together, croaking in perfect harmony.", "ツイントードが声をぴったりそろえて鳴きながら、いっしょに跳ねてきた。", "The toads argued with each other and hopped off in different directions.", "カエルたちはけんかを始め、別々の方向へ跳ねていった。"],
  92: ["A Flame Bird swoops down, trailing sparks across the sky.", "フレイムバードが空に火の粉を引きながら急降下してきた。", "The bird burst into a shower of harmless sparks.", "鳥ははじけて、害のない火の粉の雨になった。"],
  93: ["A Crystal Monolith hums, and strange symbols glow on its surface.", "クリスタルモノリスがうなり、表面に奇妙な記号が光った。", "The monolith's light faded, and it fell silent.", "石碑の光は消え、静かになった。"],
  94: ["A Frost Golem stomps forward, freezing everything it touches.", "フロストゴーレムがのしのし進んできた。触れるものすべてが凍っていく。", "The golem cracked and collapsed into a pile of snow.", "ゴーレムはひび割れ、雪の山になって崩れた。"],
  95: ["A Scale Beast shakes its body, and its scales clatter like armor.", "スケイルビーストが体をゆすると、うろこが鎧のようにがちゃがちゃ鳴った。", "The beast lay down and lost its fighting spirit.", "獣は横たわり、戦う気力を失った。"],
  96: ["A Fox Kit tilts its head and stares at you curiously.", "フォックスキットが首をかしげて、ふしぎそうにこちらを見つめている。", "The fox kit ran off to find its mother.", "子ギツネはお母さんを探しに走っていった。"],
  97: ["A Rock Slug slowly crawls across the floor, leaving a shiny trail.", "ロックスラッグがゆっくり床をはい、光る跡を残している。", "The slug curled up and pretended to be a rock.", "ナメクジは丸まって、岩のふりをした。"],
  98: ["A Bell Camel rings the bell around its neck, and the sound hurts your ears.", "ベルキャメルが首の鈴を鳴らした。その音で耳が痛くなる。", "The camel's bell stopped ringing, and it wandered away.", "ラクダの鈴は鳴りやみ、ふらふらと去っていった。"],
  99: ["An Iron Knight marches forward, its empty armor clanking loudly.", "アイアンナイトが行進してきた。からっぽの鎧がガシャガシャと大きな音を立てている。", "The knight's armor fell apart, piece by piece.", "騎士の鎧はひとつずつばらばらになって落ちた。"],
  100: ["A Thunder Lion roars, and lightning strikes the ground around you!", "サンダーライオンがほえると、まわりの地面に雷が落ちた！", "The lion's mane stopped crackling, and it disappeared in a flash.", "獅子のたてがみの火花が止まり、一瞬の光と共に消えた。"],
  101: ["A Glacier Titan rises, as tall as a house and as cold as winter.", "グレイシャータイタンが立ち上がった。家ほど大きく、冬のように冷たい。", "The titan collapsed into a mountain of broken ice.", "巨人は崩れ落ち、砕けた氷の山になった。"],
  102: ["A Clockwork Mask floats toward you, ticking like a clock.", "クロックワークマスクが時計のようにチクタク鳴りながら漂ってきた。", "The mask's ticking slowed down and finally stopped.", "仮面の音はゆっくりになり、最後には止まった。"],
  103: ["A Hammer Bear lifts a giant hammer over its head!", "ハンマーベアが巨大なハンマーを頭上に持ち上げた！", "The bear dropped its hammer on its own foot and ran away crying.", "クマはハンマーを自分の足に落とし、泣きながら逃げていった。"],
  104: ["A Scarecrow suddenly turns its head and looks straight at you.", "スケアクロウが突然首を回して、まっすぐこちらを見た。", "The scarecrow went limp and hung still on its pole.", "かかしはぐったりして、棒にぶら下がったまま動かなくなった。"],
  105: ["A Puppet Doll dances toward you, pulled by invisible strings.", "パペットドールが見えない糸に引かれて、踊りながら近づいてきた。", "The strings were cut, and the doll fell into a heap.", "糸が切れ、人形はくずれ落ちた。"],
  106: ["A War Drum beats itself, and the rhythm makes your heart race.", "ウォードラムが自分で自分を打ち鳴らした。そのリズムで心臓がどきどきする。", "The drum's skin tore, and the rhythm stopped.", "太鼓の皮が破れ、リズムは止まった。"],
  107: ["A Fluff Beast bounces toward you. It looks soft, but its claws are sharp.", "フラッフビーストが跳ねながら近づいてきた。ふわふわに見えるが、爪は鋭い。", "The beast rolled away like a ball of cotton.", "獣は綿の玉のように転がっていった。"],
  108: ["A Signal Head flickers, and strange words appear on its screen.", "シグナルヘッドがちらつき、画面に奇妙な言葉が浮かんだ。", "The screen went black, and the creature shut down.", "画面が真っ暗になり、生き物は動かなくなった。"],
  109: ["A Basket Cat jumps out of its basket and hisses at you.", "バスケットキャットがかごから飛び出して、シャーッと威嚇してきた。", "The cat climbed back into its basket and fell asleep.", "ネコはかごに戻り、眠ってしまった。"],
  110: ["A Carrot Rabbit waves a giant carrot like a weapon.", "キャロットラビットが巨大なにんじんを武器のように振り回している。", "The rabbit ran off, munching on its carrot.", "ウサギはにんじんをかじりながら走り去った。"]
};
/* 物語のボス（GFOES のキー） */
const GBOSSLINES = {
  hollow: ["The shadow on the wall tears itself free and reaches for Elder Bram's box!", "壁の影が自らを引きはがし、ブラム長老の箱に手を伸ばした！", "The Hollow let out a long sigh and broke into gray dust.", "ホロウは長いため息をつき、灰色の粉になって崩れた。"],
  hknight: ["The Hollow Knight raises his broken sword. \"I will not fail again!\"", "空ろの騎士が折れた剣をかかげた。「二度と失敗はせぬ！」", "The knight's sword fell from his hand, and his armor grew quiet.", "騎士の手から剣が落ち、鎧は静かになった。"],
  boss_101: ["The Glacier Titan rises from the ice to protect the Heart Crystal!", "氷河の巨人が、心臓の水晶を守るため氷の中から立ち上がった！", "The titan cracked from head to foot and collapsed.", "巨人は頭から足までひび割れ、崩れ落ちた。"],
  boss_11: ["The Canal Kraken wraps its arms around the bridge!", "水路のクラーケンが橋に腕を巻きつけた！", "The kraken let go of the bridge and sank into the dark water.", "クラーケンは橋を放し、暗い水の中へ沈んでいった。"],
  boss_64: ["Captain Varos draws his sword. \"Forgive me, travelers. Orders are orders.\"", "ヴァロス隊長が剣を抜いた。「許せ、旅人よ。命令は命令だ。」", "The captain dropped to one knee, breathing hard.", "隊長は荒い息をつきながら、片ひざをついた。"],
  boss_86: ["The Gray Herald spreads its cloak, and the lanterns begin to flicker.", "灰色の使者がマントを広げると、灯がゆらぎ始めた。", "The herald turned to ash and drifted away.", "使者は灰になり、ただよって消えた。"],
  boss_61: ["The Ink Weaver's many arms reach for every book in the room!", "インクの織り手のたくさんの腕が、部屋中の本へと伸びていく！", "The ink flowed back onto the pages where it belonged.", "インクは、本来あるべきページへと流れ戻った。"],
  boss_67: ["The Golden Whale crashes down in front of you, shaking the whole beach!", "黄金のクジラが目の前に落ちてきて、浜全体をゆるがした！", "The whale sank slowly beneath the waves.", "クジラはゆっくりと波の下へ沈んでいった。"],
  boss_88: ["The Abyss Wyrm coils around the First Page and opens its jaws!", "深淵の竜が『最初のページ』にとぐろを巻き、あごを開いた！", "The wyrm dissolved into dark water, and the bubble of light burst.", "竜は暗い水になって溶け、光の泡がはじけた。"],
  boss_100: ["The Thunder Lion roars, and the whole sky answers with lightning!", "雷獅子がほえると、空全体が稲妻で応えた！", "The lion vanished in a final flash of light.", "獅子は最後の閃光と共に消えた。"],
  boss_80: ["The Gatekeeper of Ash rises, burning with the anger of a thousand forgotten things!", "灰の門番が、忘れられた千のものの怒りに燃えて立ち上がった！", "The gatekeeper crumbled, and its anger finally cooled.", "門番は崩れ、その怒りはやっと冷めた。"],
  boss_74: ["The Queen of Oblivion rises from her throne, and the gray snow becomes a blizzard!", "忘却の女王が玉座から立ち上がると、灰色の雪が吹雪に変わった！", "The blizzard stopped. Only a blue ribbon moved in the silence.", "吹雪がやんだ。静けさの中で、青いリボンだけがゆれていた。"]
};

/* ===== クリア後のエクストラ章『書かれなかった者』（裏ボス） =====
   流れ：エンディング後、王都でオーウィン先生に話す → 3つの「失われた結末」を集める（村の学校・王都の庭・港）
   → 大図書館の奥（北の出口）から『書かれなかった書庫』へ → 裏ボス「The Unwritten」→ 真のエンディング。 */
Object.assign(RPG_CAST, { unwritten: { name: "The Unwritten", ja: "書かれなかった者" } });
Object.assign(GEXTRA_CAST, { teacher: { name: "Clara", ja: "クララ先生" } });

RPG_CHAPTERS.push({ id: "ex", title: "Extra Chapter: The Unwritten", ja: "エクストラ章　書かれなかった者", nodes: [
  { label: "ex_start" },
  { bg: "library", who: null, en: "A week after returning home, Ren dreamed of the silver train again. When he opened his eyes, he was standing in the square of the capital, holding Lina's bookmark.", ja: "家に帰って一週間後、レンはまた銀色の列車の夢を見た。目を開けると、王都の広場に立っていて、手にはリナのしおりを握っていた。" },
  { who: null, en: "The bookmark was glowing. Faintly, like a candle behind a curtain.", ja: "しおりが光っていた。カーテンの向こうのろうそくのように、かすかに。" },
  { who: "lina", face: "surprised", en: "\"...Ren? Is that really you? I thought I'd become a story with an ending.\"", ja: "「……レン？本当にあなたなの？わたし、結末のついた物語になったと思ってた。」" },
  { who: null, en: "Lina stood in front of him, but he could see the fountain through her body. She was there, and not quite there.", ja: "リナが目の前に立っていた。でも、その体を通して噴水が見えた。そこにいるのに、完全にはいない。" },
  { who: "scholar", en: "\"Lina! And the red-haired boy! Thank goodness. Come quickly. Something terrible is happening in the library.\"", ja: "「リナ！それに赤い髪の少年！よかった。早く来てくれ。図書館でとんでもないことが起きている。」" },
  { who: "scholar", en: "\"Below the Room of Unfinished Stories, there is a door that has been locked for a thousand years. Last night, it opened by itself.\"", ja: "「『未完の物語の部屋』の下に、千年閉ざされていた扉がある。ゆうべ、それがひとりでに開いたのだ。」" },
  { who: "scholar", en: "\"Behind it sleeps the Unwritten. It is the spirit of every story that was never finished. It believes an unfinished story is a wound, and that the kindest thing is to close every wound by erasing it.\"", ja: "「その奥には『書かれなかった者』が眠っている。最後まで書かれなかったすべての物語の霊だ。あれは、未完の物語を傷だと考えている。そしていちばんのやさしさは、すべての傷を消して閉じることだと。」" },
  { who: "lina", face: "sad", en: "\"...And I am the most unfinished story in Aster right now. That's why I'm still here, half faded.\"", ja: "「……そして今のアスターで、いちばん未完の物語はわたし。だからわたしは、半分消えかけたまま、まだここにいるのね。」" },
  { who: "scholar", en: "\"The door is sealed by three lost endings. Find them, bring them back, and the way down will open. Without them, even you could not reach it.\"", ja: "「扉は、三つの『失われた結末』で封じられている。それを見つけて取り戻せば、下への道が開く。それなしでは、きみたちでもたどり着けん。」" },
  { who: "ren", en: "\"Where do we look?\"", ja: "「どこを探せばいい？」" },
  { who: "scholar", en: "\"Where people stopped in the middle of something important. A teacher who never finished a lesson. A gardener who never finished a garden. A sailor who never finished a voyage.\"", ja: "「人々が、大切な何かの途中で立ち止まった場所だ。授業を終えられなかった先生。庭を完成させられなかった庭師。航海を終えられなかった船乗り。」" },
  { who: "garo", en: "\"Hmph. Easy. We know all three of those places. Let's go, library girl. Try not to fade away before we're done.\"", ja: "「ふん。簡単じゃ。三つとも知っとる場所じゃろう。行くぞ、図書館の娘。終わる前に消えたりするなよ。」" },
  { who: "lina", face: "smile", en: "\"I'll do my best, Garo.\"", ja: "「がんばるわ、ガロ。」" },

  { label: "ex_school" },
  { bg: "village", who: null, en: "In Hollowbrook, the little school was full of noise. Children ran between the desks, and Clara the teacher was laughing.", ja: "ホロウブルックの小さな学校は、にぎやかな声でいっぱいだった。子どもたちが机のあいだを走り回り、クララ先生が笑っていた。" },
  { who: "teacher", en: "\"You're the traveler who wrote on my blackboard! \"Your students will come back.\" You were right. They came back the day the Fading ended.\"", ja: "「黒板に書いてくれた旅の方ね！『生徒は戻ってきます』。本当だった。色あせが終わった日に、みんな戻ってきたの。」" },
  { who: "teacher", en: "\"But there's one lesson I never finished. On the day the Fading began, I was teaching the children a poem. I stopped at the last line, and I've never been able to remember it.\"", ja: "「でも、ひとつだけ終えられなかった授業があるの。色あせが始まった日、子どもたちに詩を教えていた。最後の一行で止まって、それっきり思い出せないの。」" },
  { who: "teacher", en: "\"\"The river forgets the mountain, the sea forgets the rain, the night forgets the morning...\" And then?\"", ja: "「『川は山を忘れ、海は雨を忘れ、夜は朝を忘れる……』。そのあとは？」" },
  { who: null, en: "The children looked at each other. Then the smallest girl raised her hand.", ja: "子どもたちは顔を見合わせた。それから、いちばん小さな女の子が手を挙げた。" },
  { who: "child", en: "\"\"...but the morning always comes again.\" My mom sang it to me. I wrote it in my diary so I wouldn't forget.\"", ja: "「『……でも、朝はいつだってまたやってくる』。お母さんが歌ってくれたの。忘れないように日記に書いておいたんだ。」" },
  { who: "teacher", en: "\"...Yes. That's it. That's the last line.\"", ja: "「……そう。それよ。それが最後の一行。」" },
  { who: null, en: "As Clara wrote the line on the blackboard, a small light rose from the chalk and floated into Ren's hand. The first lost ending.", ja: "クララ先生がその一行を黒板に書くと、チョークから小さな光が立ちのぼり、レンの手の中に浮かんできた。一つ目の、失われた結末だった。" },

  { label: "ex_garden" },
  { bg: "castle", who: null, en: "In the castle garden, King Aldric knelt in the dirt in his royal robe, planting roses with his bare hands.", ja: "城の庭で、アルドリック王が王の衣のまま土にひざをつき、素手でバラを植えていた。" },
  { who: "king", en: "\"Ah, the boy who scolded a king. Look. I've torn down the white tent. Its poles are now holding up these rose vines.\"", ja: "「ああ、王を叱った少年か。見ろ。白いテントは取り壊した。その柱が、今はこのバラのつるを支えている。」" },
  { who: "king", en: "\"Seraphine designed this garden, but she died before it was finished. She left a drawing of how it should look. I lost it long ago.\"", ja: "「この庭はセラフィーヌが設計したのだが、完成する前に亡くなった。どんな庭にするか描いた図を残してくれたのだが、ずっと前になくしてしまった。」" },
  { who: "garo", en: "\"Your Majesty. Those vines are planted too close together. They'll choke each other. Move every third one to the left.\"", ja: "「陛下。そのつるは近すぎますぞ。たがいに首をしめ合ってしまう。三本ごとに一本、左へ植え替えなされ。」" },
  { who: "king", en: "\"...Seraphine used to say the exact same thing. \"Every third one to the left, Aldric.\" How did you know?\"", ja: "「……セラフィーヌも、まったく同じことを言っていた。『三本ごとに左へよ、アルドリック』と。なぜわかった？」" },
  { who: "garo", en: "\"I'm a miner. I know how roots grow. People are the same. Give them room, and they'll bloom.\"", ja: "「わしは鉱夫ですからな。根がどう伸びるかは知っとります。人も同じじゃ。すき間をやれば、花を咲かせる。」" },
  { who: null, en: "When the last rose was moved, the whole garden matched the shape of a heart. A light rose from the center and drifted into Ren's hand. The second lost ending.", ja: "最後のバラを植え替えると、庭全体がハートの形になった。真ん中から光が立ちのぼり、レンの手の中へ流れてきた。二つ目の、失われた結末だった。" },
  { who: "king", en: "\"She drew it as a heart. Of course she did. ...Thank you.\"", ja: "「ハートの形に描いていたのか。そうだろうとも。……ありがとう。」" },

  { label: "ex_harbor" },
  { bg: "harbor", who: null, en: "At the harbor, the old sailor was staring at the horizon, holding the compass he had given Ren.", ja: "港では、老水夫が、レンにあげたのと同じ羅針盤を手に、水平線を見つめていた。" },
  { who: "sailor", en: "\"My last voyage. We set out to find the island at the edge of the map. A storm turned us back. I've always wondered what was there.\"", ja: "「わしの最後の航海はな、地図の端にある島を探しに出たんじゃ。嵐で引き返した。あそこに何があったのか、ずっと気になっとる。」" },
  { who: "ren", en: "\"Then let's finish it. The storm is gone now.\"", ja: "「なら、終わらせよう。嵐はもうないんだから。」" },
  { who: null, en: "They borrowed a small boat. Ella steered, the sailor gave orders, and Garo complained about being seasick the entire time.", ja: "小舟を借りた。エラが舵をとり、老水夫が指図をし、ガロはずっと船酔いの文句を言っていた。" },
  { who: null, en: "At sunset, they reached a tiny island with a single tree. Under it was a wooden box. Inside were twelve names carved into twelve pieces of driftwood.", ja: "夕暮れに、木が一本だけ立つ小さな島に着いた。その木の下に木箱があった。中には、12本の流木に、12人の名前が刻まれていた。" },
  { who: "sailor", en: "\"My crew. Tom, Alfie, Big Sam, Little Sam... We made a promise to leave our names here, so the sea would remember us. I remember them now. Every face.\"", ja: "「わしの乗組員じゃ。トム、アルフィー、大サム、小サム……ここに名前を残せば、海がわしらを覚えていてくれると約束したんじゃ。今は思い出せる。全員の顔を。」" },
  { who: null, en: "The old man carved a thirteenth name and placed it in the box. A light rose from the island and floated into Ren's hand. The third lost ending.", ja: "老人は13本目の流木に自分の名前を刻み、箱に入れた。島から光が立ちのぼり、レンの手の中へ浮かんできた。三つ目の、失われた結末だった。" },

  { label: "ex_enter" },
  { bg: "library", who: null, en: "Below the Room of Unfinished Stories, the locked door stood open. A staircase spiraled down into darkness, lined with books that had no words in them.", ja: "未完の物語の部屋の下で、閉ざされていた扉が開いていた。らせん階段が暗闇へと下っていて、壁には一文字も書かれていない本が並んでいた。" },
  { who: "lina", face: "sad", en: "\"These are stories that people meant to write, but never started. Letters never sent. Apologies never made. Songs that stayed in someone's head.\"", ja: "「これは、人が書こうと思って、書き始めなかった物語。出さなかった手紙。言わなかったごめんなさい。だれかの頭の中にだけあった歌。」" },
  { who: "garo", en: "\"So many. Makes my own regrets feel small.\"", ja: "「こんなにあるのか。わしの後悔なんぞ、小さく思えるわい。」" },

  { label: "ex_mid" },
  { who: null, en: "Halfway down, a page drifted out of the darkness and landed at Ren's feet. On it was a drawing: a girl with a lantern, sitting alone in a library, reading.", ja: "階段の途中で、暗闇から一枚のページが舞い降りて、レンの足元に落ちた。そこには絵が描かれていた。図書館でひとり座って本を読む、ランタンを持った女の子。" },
  { who: "lina", face: "surprised", en: "\"That's the beginning of my story. A girl alone in a library... For a hundred years, that's all my story was.\"", ja: "「それ、わたしの物語の始まり。図書館にひとりきりの女の子……100年のあいだ、わたしの物語はそれだけだった。」" },
  { who: "ren", en: "\"Not anymore. Now there's a train, and a village, and a grumpy dwarf, and a girl with a blue ribbon. And me.\"", ja: "「今はちがう。今は列車があって、村があって、気むずかしいドワーフがいて、青いリボンの女の子がいる。それに、俺も。」" },
  { who: "garo", en: "\"Who are you calling grumpy?\"", ja: "「だれが気むずかしいじゃと？」" },
  { who: "lina", face: "smile", en: "\"...You're right, Ren. My story got much longer than I ever expected.\"", ja: "「……そうね、レン。わたしの物語は、思っていたよりずっと長くなった。」" },

  { label: "ex_boss" },
  { bg: "throne", who: null, en: "At the bottom, in a hall of floating shelves, something enormous unfolded itself. It was made of torn pages and pale cloth, with an open book where its heart should be.", ja: "いちばん下の、本棚が宙に浮かぶ広間で、何か巨大なものがその身を広げた。破れたページと青白い布でできていて、心臓のあるべき場所には開いた本があった。" },
  { who: "unwritten", en: "\"Little Lantern. You have come home. Your story has a beautiful ending already. Why do you keep turning the pages?\"", ja: "「小さな灯よ。帰ってきたのだな。おまえの物語には、もう美しい結末がある。なぜまだページをめくり続ける？」" },
  { who: "unwritten", en: "\"Every unfinished story hurts. I have listened to their pain for a thousand years. Let me close them all. Let me close you, too. Then nothing will ever hurt again.\"", ja: "「未完の物語は、どれも痛む。わたしは千年、その痛みを聞いてきた。すべて閉じさせておくれ。おまえも閉じさせておくれ。そうすれば、もう何も痛むことはない。」" },
  { who: "lina", en: "\"You're wrong. An unfinished story isn't a wound. It's a door that's still open.\"", ja: "「まちがってる。未完の物語は傷じゃない。まだ開いている扉なの。」" },
  { who: "ren", en: "\"You want to give everyone a quiet ending. But the best endings are the ones people choose for themselves. Even if they hurt.\"", ja: "「あんたは、みんなに静かな結末をあげたいんだろ。でも、いちばんいい結末は、自分で選んだ結末なんだ。たとえ痛くても。」" },
  { who: "unwritten", en: "\"Then show me. Show me that a story can survive without an ending.\"", ja: "「ならば見せてみよ。結末がなくても、物語が生きのびられることを。」" },
  { battle: { name: "The Unwritten", ja: "書かれなかった者", boss: true }, vocab: 4, qs: [] },
  { who: null, en: "The Unwritten's pages fluttered slowly to the ground like snow. The book in its chest closed gently.", ja: "書かれなかった者のページが、雪のようにゆっくりと床へ舞い落ちた。胸の本が、そっと閉じた。" },
  { who: "unwritten", en: "\"...I see. You are not afraid of open doors. Then I will not close them. I will guard them instead.\"", ja: "「……そうか。おまえたちは、開いた扉をおそれないのだな。ならば、わたしはもう扉を閉じまい。代わりに、守ろう。」" },
  { who: "unwritten", en: "\"Little Lantern. Your story is not finished. It never was. Go and write the next chapter.\"", ja: "「小さな灯よ。おまえの物語は終わっていない。最初から、終わってなどいなかった。行って、次の章を書くがよい。」" },
  { who: null, en: "The three lost endings rose from Ren's hand and flew into Lina. Her body filled with color, from her shoes to the tips of her hair.", ja: "三つの失われた結末がレンの手から舞い上がり、リナの中へ飛びこんだ。靴の先から髪の先まで、彼女の体に色が満ちていった。" },
  { who: "lina", face: "surprised", en: "\"Ren... I can feel my heartbeat. I haven't felt that in a hundred and twelve years.\"", ja: "「レン……心臓の音がする。112年ぶりに、感じる。」" },

  { label: "ex_true" },
  { bg: "cg_train", who: null, en: "Spring came to Ren's town. On the first day of the new school year, Mio's class was buzzing with rumors about a transfer student.", ja: "レンの町に春が来た。新学期の初日、ミオのクラスは転校生のうわさでもちきりだった。" },
  { who: null, en: "The door opened. A girl with long chestnut hair walked in. On her bag hung a small keychain shaped like an open book.", ja: "扉が開いた。長い栗色の髪の女の子が入ってきた。かばんには、開いた本の形をした小さなキーホルダーがゆれていた。" },
  { who: "lina", face: "smile", en: "\"Nice to meet you. My name is Lina. I just moved here from a town by the sea. I... really like books.\"", ja: "「はじめまして。リナです。海辺の町から引っ越してきました。わたし……本が大好きです。」" },
  { who: null, en: "She did not seem to remember Aster. But when her eyes met Mio's, she smiled as if she had found someone she had been looking for.", ja: "彼女はアスターのことを覚えていないようだった。でも、ミオと目が合ったとき、ずっと探していた人を見つけたように、ほほえんだ。" },
  { who: "mio", face: "smile", en: "\"...Hey. Do you want to eat lunch together? My brother makes terrible jokes, but he's not a bad guy.\"", ja: "「……ねえ。お昼、いっしょに食べない？うちのお兄ちゃん、冗談はひどいけど、悪いやつじゃないんだ。」" },
  { who: null, en: "That afternoon, at the station, Ren saw three people waiting on the bench: his sister, a girl with chestnut hair, and an empty space between them that seemed saved just for him.", ja: "その日の午後、駅で、レンはベンチで待つ三人を見た。妹と、栗色の髪の女の子と、そのあいだに、まるで自分のためにとっておいたような空いた席。" },
  { who: "lina", face: "smile", en: "\"Have we met before? I feel like I've been waiting for you for a very long time.\"", ja: "「前に、会ったことありますか？ずっと長いあいだ、あなたを待っていた気がするんです。」" },
  { who: "ren", face: "smile", en: "\"...Yeah. I think we have. Want to hear a long story? It's got a train, a village, a grumpy dwarf...\"", ja: "「……ああ。会ったことあると思う。長い話、聞きたいか？列車と、村と、気むずかしいドワーフが出てくるんだ……」" },
  { who: null, en: "TRUE END — Every story deserves a next chapter.", ja: "トゥルーエンド ―― すべての物語に、次の章を。" },
  { end: true }
] });

/* ---- 戦闘の強さ・装備 ---- */
GAREA2.stacks = { t: 14, mons: [105, 102, 108, 61, 74, 93] };
GAREAS.stacks = [];
GAREA2.stacks.mons.forEach((mon, i) => { const key = "stacks_" + mon; GFOES[key] = gTierFoe(mon, 14, false); GAREAS.stacks.push([key]); if (i % 2 === 0) GAREAS.stacks.push([key, key]); });
GAREAS.stacks.push(["stacks_105", "stacks_102", "stacks_108"]);
GFOES.unwritten = gTierFoe(61, 17, true, "The Unwritten", "書かれなかった者", { foe: "unwritten" });
GFOES.unwritten.hp = Math.round(GFOES.unwritten.hp * 0.85);
GBOSS_OF["The Unwritten"] = "unwritten";
GBOSSLINES.unwritten = ["The Unwritten unfolds its thousand pages. The air fills with the whispers of stories that never ended.", "書かれなかった者が千のページを広げた。終わらなかった物語のささやきが、あたりを満たしていく。", "The pages settled like snow, and the open book closed gently.", "ページは雪のように降り積もり、開いていた本がそっと閉じた。"];
Object.assign(GEQUIP, {
  dawnblade: { name: "Dawn Blade", ja: "夜明けの剣", slot: "w", who: "ren", atk: 58, price: 0 },
  helenarod: { name: "Helena's Quill", ja: "ヘレナの羽ペン", slot: "w", who: "lina", atk: 14, mag: 34, price: 0 },
  crewaxe: { name: "Crewman's Axe", ja: "船乗りの大斧", slot: "w", who: "garo", atk: 55, price: 0 },
  rosemail: { name: "Rose Armor", ja: "バラの鎧", slot: "a", who: "ren", def: 50, price: 0 },
  poemcloak: { name: "Poem Cloak", ja: "詩のマント", slot: "a", who: "lina", def: 40, mag: 15, price: 0 },
  minerplate: { name: "Ella's Plate", ja: "エラの胸当て", slot: "a", who: "garo", def: 48, price: 0 }
});

/* ---- マップ ---- */
GMAPS.stacks = { name: "Unwritten Stacks", ja: "書かれなかった書庫", bg: "library", area: "stacks", enc: { rate: 14, area: "stacks" }, intro: "ex_enter",
  build: GD(167, 6, TILE.shelfBot, TILE.floorTile, [T(119, 0), T(119, 1)], [T(119, 3)]),
  npcs: [{ id: "unwritten", sprite: "herald", at: "boss", dir: 0, talk: "ex_boss", hideIf: "ex_done" }],
  chests: [{ id: "us1", at: 0, eq: "dawnblade" }, { id: "us2", at: 1, item: "hiwater", n: 3 }, { id: "us3", at: 2, eq: "rosemail" }, { id: "us4", at: 3, item: "feather", n: 3 }],
  events: [{ at: "mid", r: 2, scene: "ex_mid", once: "ex_mid_seen" }, { bottom: true, to: ["library", "exit", null, 0] }] };
GMAPS.library.events.push({ top: true, to: ["stacks", "entry", null, 3], need: "ex_ready", block: "ex_sealed" });
GMAPS.capital.npcs.push({ id: "orwin", sprite: "oldman", x: 16, y: 11, dir: 1, talk: "ex_start", lines: "orwin_after", showIf: "ending" });
GMAPS.village.npcs.push({ id: "clara", sprite: "woman", x: 3, y: 9, dir: 0, talk: "ex_school", lines: "clara_after", showIf: "ex_started" });
GMAPS.capital.npcs.push({ id: "king_garden", sprite: "king", x: 20, y: 13, dir: 0, talk: "ex_garden", lines: "king_after", showIf: "ex_started" });
GMAPS.harbor.npcs.push({ id: "sailor_ex", sprite: "oldman", x: 21, y: 13, dir: 0, talk: "ex_harbor", lines: "sailor_after", showIf: "ex_started" });

Object.assign(GLINES, {
  orwin_after: [{ who: "scholar", en: "\"Bring back the three lost endings: the teacher in Hollowbrook, the King's garden here in the capital, and the old sailor at the harbor.\"", ja: "「三つの失われた結末を取り戻してくるのだ。ホロウブルックの先生、この王都の王の庭、そして港の老水夫だ。」" }],
  clara_after: [{ who: "teacher", en: "\"\"...but the morning always comes again.\" I'll never forget that line now.\"", ja: "「『……でも、朝はいつだってまたやってくる』。もう二度と、この一行は忘れないわ。」" }],
  king_after: [{ who: "king", en: "\"Every third one to the left. I'll remember, Seraphine.\"", ja: "「三本ごとに左へ、だな。覚えておくよ、セラフィーヌ。」" }],
  sailor_after: [{ who: "sailor", en: "\"Thirteen names on the island now. The sea will remember all of us.\"", ja: "「島には今、13人の名前がある。海は、わしら全員を覚えていてくれるじゃろう。」" }],
  ex_sealed: [{ who: "lina", en: "\"The door below is sealed. We need all three lost endings first.\"", ja: "「下の扉は封じられてる。先に、三つの失われた結末を全部集めないと。」" }]
});

Object.assign(GSCENES, {
  ex_start: gLab("ex", "ex_start", "ex_school"), ex_school: gLab("ex", "ex_school", "ex_garden"), ex_garden: gLab("ex", "ex_garden", "ex_harbor"),
  ex_harbor: gLab("ex", "ex_harbor", "ex_enter"), ex_enter: gLab("ex", "ex_enter", "ex_mid"), ex_mid: gLab("ex", "ex_mid", "ex_boss"), ex_boss: gLab("ex", "ex_boss", "ex_true"), ex_true: gLab("ex", "ex_true")
});
const gExCount = f => ["exA", "exB", "exC"].filter(k => f[k]).length;
const gExAfter = f => { if (gExCount(f) === 3) { f.ex_ready = 1; return ["The seal below the library is broken.", "三つの失われた結末がそろった！　王都の大図書館の奥（北の出口）から、書かれなかった書庫へ行ける。"]; } return ["A lost ending has been found.", "失われた結末を取り戻した（" + gExCount(f) + "/3）。"]; };
Object.assign(GDONE2, {
  ex_start: { flag: "ex_started", msg: ["Find the three lost endings.", "エクストラ章　開始！　村の学校の先生、王都の城の庭（王都の右下）、港の老水夫をたずねよう。敵は強いので、レベルは50前後が目安。"] },
  ex_school: { flag: "exA", give: ["poemcloak"], after: gExAfter },
  ex_garden: { flag: "exB", give: ["helenarod"], after: gExAfter },
  ex_harbor: { flag: "exC", give: ["crewaxe", "minerplate"], after: gExAfter },
  ex_boss: { flag: "ex_done", after: () => null },
  ex_true: { flag: "true_end", clear: "ex", after: () => { for (const h of G.st.party) { const s = gStats(h); h.hp = s.hp; h.mp = s.mp; } G.pendingTalk = [{ who: null, en: "Thank you for playing to the very end.", ja: "トゥルーエンド！　最後まで遊んでくれてありがとう。このあとも王都から各地を歩ける。" }]; gWarp("capital", 12, 15, 0); return null; } }
});
// 裏ボスのあとは、そのまま真のエンディングへ
GDONE2.ex_boss.after = () => { G.pendingScene = "ex_true"; gWarp("station", 7, 5, 0); return null; };

/* ===== 寄り道：ダンジョンに落ちている日記・手紙（GNOTES）と、サブクエスト ===== */
const gN = (id, en, ja) => ({ id, nodes: [{ who: null, en, ja }] });
const GNOTES = {
  forest: [
    { id: "stone1", kind: "stone", x: 5, y: 14, tile: T(8, 0), nodes: [{ who: null, en: "A smooth gray stone sits on the moss. Someone has painted a tiny smiling face on it.", ja: "苔の上に、すべすべした灰色の石がある。だれかが小さな笑顔を描いている。" }], done: "sq_stone" },
    { id: "stone2", kind: "stone", x: 13, y: 14, tile: T(8, 0), nodes: [{ who: null, en: "Another painted stone. This one has a drawing of an old man with a long beard.", ja: "また絵の描かれた石だ。こちらには、長いひげのおじいさんが描かれている。" }], done: "sq_stone" },
    { id: "stone3", kind: "stone", x: 10, y: 24, tile: T(8, 0), nodes: [{ who: null, en: "The last painted stone. On the back, in a child's handwriting: \"For Grandpa. Love, Tobin.\"", ja: "最後の石だ。裏に、子どもの字でこう書いてある。「おじいちゃんへ。だいすき。トビン」" }], done: "sq_stone" },
    { x: 3, y: 13, ...gN("f_note", "A torn page stuck to a tree: \"If you find this, please tell my wife I didn't run away. I got lost, and then I forgot the way home. —Henry\"", "木に貼りついた破れたページ。「これを見つけたら、妻に伝えてください。逃げたんじゃない。迷って、それから帰り道を忘れてしまったんだ。――ヘンリー」") }
  ],
  ruins: [
    { x: 3, y: 10, ...gN("r_note1", "Carved into a pillar: \"Sir Aldous was here. Again. Still waiting for orders that never come.\"", "柱に刻まれた文字。「アルダス参上。またしても。来ることのない命令を、まだ待っている」") },
    { x: 12, y: 8, ...gN("r_note2", "A faded banner. Under the dust, you can read: \"Long live Princess Amaryllis.\" Nobody remembers who she was.", "色あせた旗。ほこりの下に読める文字がある。「アマリリス王女、万歳」。それがだれだったのか、覚えている者はいない。") }
  ],
  cave: [
    gN("cv_n1", "A miner's logbook: \"Day 4,018. Found a crystal shaped like a little girl's hand. I don't know why, but I couldn't stop crying.\"", "鉱夫の作業日誌。「4018日目。小さな女の子の手の形をした水晶を見つけた。なぜだかわからないが、涙が止まらなかった」"),
    gN("cv_n2", "Scratched on the wall: \"Every crystal here was once somebody's favorite day. Be gentle when you dig.\"", "壁に刻まれた文字。「ここの水晶はどれも、かつてだれかのいちばん好きな一日だった。掘るときはやさしく」"),
    gN("cv_n3", "A child's drawing pinned under a rock: a dwarf with a huge beard holding hands with a small girl. It is signed \"Ella, age 6.\"", "石の下にはさまっていた子どもの絵。大きなひげのドワーフが、小さな女の子と手をつないでいる。「エラ、6さい」と署名がある。")
  ],
  canal: [
    gN("cn_n1", "A smuggler's price list: \"First kiss — 500 gold. Graduation day — 300. Mother's lullaby — not for sale. (Boss says no.)\"", "密輸人の値段表。「初めてのキス――500ゴールド。卒業式の日――300。母の子守歌――売り物ではない（親分がだめだと言った）」"),
    gN("cn_n2", "A wet letter: \"Dear Mom, the city is big and scary. I miss your soup. I'll come home when I've saved enough. —Pip\"", "ぬれた手紙。「お母さんへ。都会は大きくてこわいです。お母さんのスープが恋しい。お金がたまったら帰ります。――ピップ」"),
    gN("cn_n3", "Charcoal drawings on the wall, made by a child: a mother, a father, a baby, and a girl. The girl's face has been drawn again and again.", "壁に子どもが描いた炭の絵。母、父、赤ちゃん、そして女の子。女の子の顔だけが、何度も何度も描き直されている。")
  ],
  castle: [
    gN("cs_n1", "A guard's diary: \"Today the King smiled at a parade. Last year he would have cried. I'm not sure which is worse.\"", "衛兵の日記。「今日、陛下がパレードでほほえまれた。去年なら泣いておられただろう。どちらがより悪いのか、わからない」"),
    gN("cs_n2", "A gardener's note: \"The Queen asked for roses by the east wall. Nobody remembers why now. I'll plant them anyway.\"", "庭師のメモ。「王妃さまは東の壁ぞいにバラをとおっしゃった。今ではだれも理由を覚えていない。それでも植えておこう」")
  ],
  hall: [
    gN("hl_n1", "Written on a lantern's paper shade: \"My father's laugh. Please keep it warm until he wants it back.\"", "ランタンの紙のかさに書かれた文字。「父の笑い声。取り戻したくなるまで、温かくしておいてください」"),
    gN("hl_n2", "A Lantern Keeper's record: \"Flames given up this year: 41,206. Flames taken back: 3. The three were the brightest I have ever seen.\"", "灯守りの記録。「今年手放された炎：41,206。取り戻された炎：3。その3つは、わたしが見た中でいちばん明るかった」"),
    gN("hl_n3", "A child's note tied to a candle: \"I gave away the day my dog died. But now I can't remember his name. Can I have just the name back?\"", "ろうそくに結ばれた子どものメモ。「犬が死んだ日を手放しました。でも、名前が思い出せなくなりました。名前だけ返してもらえますか？」")
  ],
  library: [
    gN("lb_n1", "A note in the margin of a book, in neat handwriting: \"This story ends badly. I wrote a better one on the back page. —L.\"", "本の余白に、きれいな字で書かれたメモ。「この物語は悲しい結末。裏のページに、もっといい結末を書いておきました。――L」"),
    gN("lb_n2", "A librarian's rule, framed on the wall: \"No book is ever truly finished. It only waits for its next reader.\"", "壁に額に入れて飾られた司書の心得。「本当に終わる本などない。次の読者を待っているだけだ」"),
    gN("lb_n3", "A return slip: \"Borrowed: 'How to Say Sorry.' Due: 50 years ago. Not returned.\"", "返却票。「貸出：『ごめんなさいの言い方』。返却期限：50年前。未返却」")
  ],
  sea: [
    gN("se_n1", "A message in a bottle: \"If anyone finds this, I loved her. I never told her. Her name was Rosa.\"", "びんの中の手紙。「これをだれかが見つけたら。ぼくは彼女を愛していた。一度も言えなかった。名前はローザ」"),
    gN("se_n2", "Carved on a coral pillar: \"The sea remembers everything that falls into it. That is why it is so heavy.\"", "さんごの柱に刻まれた文字。「海は、落ちてきたものをすべて覚えている。だから、あんなに重いのだ」"),
    gN("se_n3", "A soaked page from a diary: \"Helena came to the library every day after her daughter died. She read the same picture book out loud, to no one.\"", "水にぬれた日記のページ。「ヘレナは娘を亡くしたあと、毎日図書館へ来た。同じ絵本を、だれもいない場所に向かって読み聞かせていた」")
  ],
  storm: [
    gN("st_n1", "A birthday card caught on a rock: \"Happy 80th, Grandma! We'll visit next year, promise!\" It is dated twenty years ago.", "岩に引っかかった誕生日カード。「おばあちゃん、80歳おめでとう！来年は会いに行くね、約束！」。日付は20年前だ。"),
    gN("st_n2", "A torn page from a school notebook: \"Things I want to do with Haru: 1. Art museum. 2. Beach. 3. Write a book together. 4. ...\" The rest is blank.", "学校のノートの破れたページ。「ハルとやりたいこと：1. 美術館　2. 海　3. いっしょに本を書く　4. ……」。そこから先は白紙だ。"),
    gN("st_n3", "A soldier's letter: \"If I don't come home, don't be sad for too long. But please don't forget me completely either.\"", "兵士の手紙。「もし帰れなかったら、あまり長く悲しまないでくれ。でも、完全に忘れてもしまわないでくれ」")
  ],
  gate: [
    gN("gt_n1", "A half-burned photograph: a family at a festival, all wearing paper crowns. Only the smallest child's face survived the fire.", "半分焼けた写真。お祭りで、紙の王冠をかぶった家族。いちばん小さな子の顔だけが、火の中で燃え残っている。"),
    gN("gt_n2", "Scratched into the floor: \"I came here to burn my memories. I changed my mind. I'm taking them home. —A coward who became brave\"", "床に刻まれた文字。「記憶を燃やしにここへ来た。気が変わった。家に持って帰る。――勇気を出した臆病者より」")
  ],
  throne: [
    gN("th_n1", "A sketch on a loose page: Ren as a child, asleep on the sofa with a manga on his face. Signed in tiny letters: \"Big brother, age 12. Lol.\"", "一枚の紙に描かれたスケッチ。子どものころのレンが、顔に漫画をのせてソファで寝ている。小さな字で署名がある。「お兄ちゃん、12歳。笑」"),
    gN("th_n2", "A note on the Queen's desk: \"Today I took away 3,000 sad memories. Nobody thanked me. Nobody even knows my name. That's how it should be.\"", "女王の机の上のメモ。「今日、3000の悲しい記憶を引き取った。だれもお礼を言わなかった。だれもわたしの名前を知らない。それでいいの」")
  ],
  stacks: [
    gN("us_n1", "An empty book with a single line on the first page: \"Once upon a time...\" Nothing else. It has waited for its writer for a thousand years.", "一行だけ書かれた空の本。最初のページに「むかしむかし……」。それだけ。千年、書き手を待っている。"),
    gN("us_n2", "A letter that was never sent: \"Dear Dad, I'm sorry I said I hated you. I didn't mean it. I meant—\" The writing stops.", "出されなかった手紙。「お父さんへ。大きらいって言ってごめんなさい。本気じゃなかった。本当は――」。そこで字が止まっている。"),
    gN("us_n3", "A note in Lina's handwriting, very old: \"Ending #4,117 for 'The Lonely Lighthouse': the keeper's son comes home, and they fix the light together.\"", "とても古い、リナの字のメモ。「『さびしい灯台』の結末その4117：灯台守の息子が帰ってきて、ふたりで明かりを直す」")
  ]
};

/* ===== サブクエスト ===== */
Object.assign(GEXTRA_CAST, { parent: { name: "Mother", ja: "母親" }, sister: { name: "Old Woman", ja: "老婦人" } });
const GSIDE = {
  sq_tobin: [
    { bg: "cellar", who: "ren", en: "\"Elder Bram, we found these in the forest. Three painted stones.\"", ja: "「ブラム長老、森でこれを見つけました。絵の描かれた石が三つ。」" },
    { who: "elder", en: "\"...These are Tobin's. He painted faces on the stones he found. A smile for the river, me for the mountain, and...\"", ja: "「……これはトビンのものじゃ。拾った石に顔を描いておった。川には笑顔を、山にはわしを、そして……」" },
    { who: "elder", en: "\"\"For Grandpa.\" He must have hidden them for me to find. A treasure hunt. He loved treasure hunts.\"", ja: "「『おじいちゃんへ』。わしに見つけさせようと隠しておったんじゃな。宝探しじゃ。あの子は宝探しが大好きじゃった。」" },
    { who: "elder", en: "\"I never went to look. I was too sad to walk in the forest. He waited all this time for me to find them.\"", ja: "「わしは探しに行かなんだ。悲しくて、森を歩く気になれんかった。あの子はずっと、わしが見つけるのを待っておったのに。」" },
    { who: null, en: "The old man placed the three stones on his windowsill, in a neat line, exactly where they used to be.", ja: "老人は三つの石を、昔あった場所に、きちんと一列に並べて窓辺に置いた。" },
    { who: "elder", en: "\"Thank you. Take this. It's an old charm from my own grandfather. It has protected our family for generations.\"", ja: "「ありがとう。これを持っていけ。わしの祖父から伝わる古いお守りじゃ。何代も、わしらの家を守ってきた。」" }
  ],
  sq_child: [
    { bg: "castle", who: null, en: "In front of a small house in the capital, a couple stood holding a baby. A little girl was hiding behind Garo's legs.", ja: "王都の小さな家の前に、赤ん坊を抱いた夫婦が立っていた。小さな女の子が、ガロの足のうしろに隠れていた。" },
    { who: "parent", en: "\"Can I help you? ...Oh, what a cute little girl. Is she yours?\"", ja: "「何かご用ですか？……まあ、かわいい女の子。あなたがたのお子さん？」" },
    { who: "garo", en: "\"No, ma'am. She's yours. You gave away the day your son got sick. But she was in that day too, holding his hand the whole night.\"", ja: "「いいえ、奥さん。あなたの子じゃ。息子さんが病気になった日を手放したじゃろう。だが、あの日にはこの子もいた。ひと晩じゅう、弟の手を握っておった。」" },
    { who: null, en: "The girl stepped forward and held out a charcoal drawing: a mother, a father, a baby, and a girl, all holding hands.", ja: "女の子が一歩前に出て、炭で描いた絵を差し出した。母、父、赤ちゃん、そして女の子が、みんなで手をつないでいる。" },
    { who: "parent", en: "\"...Nina? Nina! Oh, my baby. How could I— how could we ever—\"", ja: "「……ニーナ？ニーナ！ああ、わたしの子。どうしてわたしたち、どうして――」" },
    { who: "child", en: "\"It's okay, Mama. The man with the big beard promised. And his beard is very big.\"", ja: "「だいじょうぶだよ、ママ。ひげの大きいおじさんが約束してくれたの。すごく大きいひげなんだよ。」" },
    { who: "garo", en: "\"Biggest promise I've got.\"", ja: "「わしの、いちばん大きな約束じゃからな。」" }
  ],
  sq_smuggler: [
    { bg: "harbor", who: "smuggler", en: "\"Hey, you're those travelers from the waterway. Don't worry, I'm out of the business. After the castle stopped burning memories, nobody wanted to buy them anymore.\"", ja: "「おい、水路で会った旅人だな。心配すんな、もう足を洗ったよ。城が記憶を燃やさなくなってから、だれも買わなくなったんでな。」" },
    { who: "smuggler", en: "\"I've still got a cart full of jars, though. First kisses, graduations, a dog's birthday party... I don't know who they belong to.\"", ja: "「ただ、びんが荷車いっぱい残っちまってる。初めてのキス、卒業式、犬の誕生日会……だれのものかわからねえ。」" },
    { who: "lina", en: "\"Bring them to the Lantern Keeper in the castle. She can find their owners. Every memory knows its way home if someone gives it a chance.\"", ja: "「城の灯守りのところへ持っていって。持ち主を見つけてくれるわ。記憶はだれかが機会をあげれば、ちゃんと家への帰り道を知っているの。」" },
    { who: "smuggler", en: "\"...Fine. But only because you asked nicely. And here, take this. I found it in a jar nobody would buy. It's a song. Seems to be about a little boat.\"", ja: "「……わかったよ。あんたが優しく頼むからだぞ。それと、これをやる。だれも買わなかったびんに入ってたんだ。歌だよ。小さな舟の歌らしい。」" },
    { who: "ren", face: "smile", en: "\"I know someone who'll want this.\"", ja: "「これを欲しがってるやつを知ってるよ。」" }
  ],
  sq_letter: [
    { bg: "village_night", who: null, en: "Behind the inn, two old women sat side by side on a bench, reading a letter together. One of them was the passenger from the train.", ja: "宿屋の裏で、ふたりの老婦人がベンチに並んで座り、いっしょに手紙を読んでいた。ひとりは、列車で出会ったあの老婦人だった。" },
    { who: "passenger", en: "\"Young man! You made it here too. Look, I found her. My sister was living in this village all along.\"", ja: "「まあ、あなた！あなたもここへたどり着いたのね。見て、見つけたの。姉はずっとこの村に住んでいたのよ。」" },
    { who: "sister", en: "\"Fifty years, and she still writes like a child. \"I'm sorry I took your red shoes.\" That's what we fought about. A pair of red shoes.\"", ja: "「50年たっても、この子の字は子どもみたい。『赤い靴を勝手に持っていってごめんなさい』。わたしたちがけんかした理由は、それよ。赤い靴一足。」" },
    { who: "passenger", en: "\"They were very nice shoes.\"", ja: "「とってもすてきな靴だったんだもの。」" },
    { who: null, en: "The two sisters laughed until they had to wipe their eyes. Then they sat quietly, holding hands, watching the stars over Hollowbrook.", ja: "姉妹は涙をふかなければならないほど笑った。それから静かに手をつないで、ホロウブルックの星をながめていた。" },
    { who: "passenger", en: "\"Don't wait fifty years, dear. I told you that, didn't I?\"", ja: "「50年も待っちゃだめよ。前にも言ったでしょう？」" },
    { who: "ren", face: "smile", en: "\"You did. I'm not waiting.\"", ja: "「言われました。俺は待ちません。」" }
  ]
};
Object.assign(GSCENES, { sq_tobin: () => GSIDE.sq_tobin, sq_child: () => GSIDE.sq_child, sq_smuggler: () => GSIDE.sq_smuggler, sq_letter: () => GSIDE.sq_letter });
Object.assign(GITEMS, { charm: { name: "Bram's Charm", ja: "ブラムのお守り", price: 0, heal: 999, icon: 13, desc: "HPを全回復" } });
const gStonesAll = f => ["stone1", "stone2", "stone3"].every(k => f["note_" + k]);
Object.assign(GDONE2, {
  sq_stone: { after: f => gStonesAll(f) ? ["All three painted stones found.", "絵の描かれた石を3つ全部見つけた！　長老の地下室へ持っていこう。"] : ["A painted stone was found.", "絵の描かれた石を見つけた（" + ["stone1", "stone2", "stone3"].filter(k => f["note_" + k]).length + "/3）。"] },
  sq_tobin: { flag: "sq_tobin_done", after: () => { G.st.bag.charm = (G.st.bag.charm || 0) + 3; G.st.bag.feather = (G.st.bag.feather || 0) + 2; return ["Sub-quest complete!", "サブクエスト「トビンの宝探し」クリア！　ブラムのお守り×3と不死鳥の羽×2をもらった。"]; } },
  sq_child: { flag: "sq_child_done", after: () => { G.st.gold += 500; G.st.bag.hiherb = (G.st.bag.hiherb || 0) + 3; return ["Sub-quest complete!", "サブクエスト「炭で描いた家族」クリア！　500ゴールドと上薬草×3をもらった。"]; } },
  sq_smuggler: { flag: "sq_smuggler_done", after: () => { G.st.bag.hiwater = (G.st.bag.hiwater || 0) + 3; return ["Sub-quest complete!", "サブクエスト「売られなかった歌」クリア！　聖なる水×3をもらった。"]; } },
  sq_letter: { flag: "sq_letter_done", after: () => { G.st.gold += 300; return ["Sub-quest complete!", "サブクエスト「赤い靴の手紙」クリア！　300ゴールドをもらった。"]; } }
});
/* サブクエストの人 */
GMAPS.cellar.npcs[0].quests = [{ need: ["note_stone1", "note_stone2", "note_stone3"], scene: "sq_tobin" }];
GMAPS.capital.npcs.push({ id: "nina_parents", sprite: "woman", x: 8, y: 9, dir: 0, lines: "nina_after", quests: [{ need: ["c4_done"], scene: "sq_child" }] });
GMAPS.harbor.npcs.push({ id: "smuggler", sprite: "man", x: 4, y: 12, dir: 0, lines: "smuggler_after", quests: [{ need: ["c8_done"], scene: "sq_smuggler" }] });
GMAPS.village.npcs.push({ id: "sisters", sprite: "oldwoman", x: 22, y: 15, dir: 2, lines: "sisters_after", showIf: "c2_done", quests: [{ need: ["c2_done"], scene: "sq_letter" }] });
Object.assign(GLINES, {
  nina_after: [{ who: "parent", en: "\"Nina drew another picture today. This time, the man with the big beard is in it too.\"", ja: "「ニーナが今日も絵を描いたの。今度は、ひげの大きいおじさんもいっしょよ。」" }],
  smuggler_after: [{ who: "smuggler", en: "\"Honest work is boring. But I sleep better.\"", ja: "「まっとうな仕事は退屈だ。でも、よく眠れるよ。」" }],
  sisters_after: [{ who: "passenger", en: "\"We're going to buy matching red shoes tomorrow.\"", ja: "「あした、おそろいの赤い靴を買いに行くのよ。」" }]
});
// 長老には、石を見つける前にヒントを
GLINES.elder_after = [{ who: "elder", en: "\"The shrine lies beyond the forest to the north. Be careful, young man.\"", ja: "「ほこらは北の森の先じゃ。気をつけてな、若いの。」" },
  { who: "elder", en: "\"...Tobin used to hide painted stones in the forest for me to find. I never went to look. If you see any, would you bring them to me?\"", ja: "「……トビンはよく、森に絵を描いた石を隠して、わしに探させようとしておった。わしは探しに行かなんだ。もし見かけたら、持ってきてくれんか？」" }];

/* ===== 王道コマンドRPG『Aster Ⅰ』の本体 =====
   画面：上にマップ（キャンバス、16pxタイルを2倍＝1マス32px、11×9マス）、下に操作パネル。
   モード：walk（歩く）／talk（会話・場面）／battle（戦闘）／menu（メニュー）／shop（お店・宿屋）
   セーブ：S.rpg.game（マップ移動・場面のあと・戦闘のあと・宿屋・宝箱・お店・メニューから） */
const GV = { W: 11, H: 9, TS: 32 };
let G = null;          // 動いている間の状態
const GIMG = {};       // 画像

/* ---------- データ ---------- */
function gHero(id, lv = 1) {
  const d = GHEROES[id], h = { id, lv, exp: lv > 1 ? gNeed(lv - 1) : 0, eq: { ...d.eq } };
  const s = gStats(h); h.hp = s.hp; h.mp = s.mp; return h;
}
function gStats(h) {
  const d = GHEROES[h.id], s = {};
  for (const k of Object.keys(d.base)) s[k] = d.base[k] + d.grow[k] * (h.lv - 1);
  for (const slot of ["w", "a"]) { const e = GEQUIP[h.eq[slot]]; if (e) for (const k of ["atk", "def", "mag"]) if (e[k]) s[k] += e[k]; }
  return s;
}
function gSkills(h) {
  const out = [];
  for (const sk of GHEROES[h.id].skills) {
    if (h.lv < sk.lv) continue;
    if (sk.id) { out.push(sk.id); continue; }
    let cur = sk.line[0]; while (GSKILLS[cur].evo && h.lv >= GSKILLS[cur].evo.lv) cur = GSKILLS[cur].evo.to; out.push(cur);
  }
  return out;
}
function gNewGame() { return { ver: 1, map: "station", x: 7, y: 5, dir: 0, gold: 30, party: [gHero("ren")], bag: { herb: 2 }, gear: {}, flags: {}, chests: {}, steps: 0, safe: ["station", 7, 5] }; }
function gLoad() { const s = S.rpg && S.rpg.game; return s ? JSON.parse(JSON.stringify(s)) : null; }
function gSave(quiet) {
  if (!G || !ready()) return;
  const snap = JSON.parse(JSON.stringify(G.st));
  G.lastSave = snap;
  patchDoc("rpg", v => { v.game = snap; v.story = v.story || RPG_STORY; v.cleared = G.cleared; }).catch(() => {});
  if (!quiet) gToast("セーブした");
}

/* ---------- 画像 ---------- */
function gLoadImages() {
  if (GIMG.tiles) return;
  const A = typeof GAME_ART !== "undefined" ? GAME_ART : {};
  const mk = src => { const im = new Image(); im.src = src; return im; };
  GIMG.tiles = mk(A.tiles || "");
  GIMG.walk = {}; for (const k in (A.walk || {})) GIMG.walk[k] = mk(A.walk[k]);
  GIMG.etc = {}; for (const k in (A.etc || {})) GIMG.etc[k] = mk(A.etc[k]);
}

/* ---------- マップ ---------- */
function gEnterMap(id, x, y, dir) {
  const def = GMAPS[id], m = def.build();
  if (typeof x === "string") { const sp = (m.spots && m.spots[x]) || [1, 1]; x = sp[0]; y = sp[1]; }
  G.map = m; G.def = def; G.st.map = id; G.st.x = x; G.st.y = y; if (dir != null) G.st.dir = dir;
  G.px = x; G.py = y; G.moving = null; G.encLeft = def.enc ? gEncSteps() : 0;
  // 日記・手紙など（読める物）を地面に置く
  const nsp = (m.spots && m.spots.note) || [];
  G.notes = ((typeof GNOTES !== "undefined" && GNOTES[id]) || []).map((n, i) => n.x != null ? n : (nsp[i] ? { ...n, x: nsp[i][0], y: nsp[i][1] } : null)).filter(Boolean);
  for (const n of G.notes) gPut(m, n.x, n.y, n.tile != null ? n.tile : T(119, 1), true);
  // 地面を先に1枚の絵にしておく
  const cv = document.createElement("canvas"); cv.width = m.w * GV.TS; cv.height = m.h * GV.TS;
  const c = cv.getContext("2d"); c.imageSmoothingEnabled = false;
  const draw = () => { for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) for (const t of m.cells[j * m.w + i]) c.drawImage(GIMG.tiles, (t % 8) * 16, Math.floor(t / 8) * 16, 16, 16, i * GV.TS, j * GV.TS, GV.TS, GV.TS); };
  if (GIMG.tiles.complete) draw(); else GIMG.tiles.onload = draw;
  G.ground = cv;
  const spot = a => (m.spots && m.spots[a]) || [1, 1], cs = (m.spots && m.spots.chest) || [];
  G.npcs = (def.npcs || []).filter(n => !(n.hideIf && G.st.flags[n.hideIf]) && !(n.showIf && !G.st.flags[n.showIf])).map(n => n.at ? { ...n, x: spot(n.at)[0], y: spot(n.at)[1] } : { ...n });
  G.chests = (def.chests || []).map(c => c.at != null ? (cs[c.at] ? { ...c, x: cs[c.at][0], y: cs[c.at][1] } : null) : c).filter(Boolean);
  G.events = (def.events || []).map(e => e.at ? { ...e, ax: spot(e.at)[0], ay: spot(e.at)[1] } : e);
  if (def.intro && !G.st.flags["seen_" + def.intro] && !G.pendingScene) G.pendingScene = def.intro;
  $("gMapName").textContent = def.ja;
}
const gEncSteps = () => 18 + Math.floor(Math.random() * (G.def.enc.rate || 14) * 1.5);
function gChestAt(x, y) { return (G.chests || []).find(c => c.x === x && c.y === y); }
function gNpcAt(x, y) { return G.npcs.find(n => n.x === x && n.y === y); }
function gBlocked(x, y) {
  const m = G.map; if (x < 0 || y < 0 || x >= m.w || y >= m.h) return true;
  return m.solid[y * m.w + x] || !!gNpcAt(x, y) || !!gChestAt(x, y);
}

/* ---------- 描画 ---------- */
function gDraw(t) {
  const cv = $("gCanvas"); if (!cv || !G) return; const c = cv.getContext("2d"); c.imageSmoothingEnabled = false;
  const m = G.map, TS = GV.TS, vw = GV.W * TS, vh = GV.H * TS;
  let fx = G.px, fy = G.py;
  if (G.moving) { const k = Math.min(1, (t - G.moving.t0) / G.moving.dur); fx = G.moving.fx + (G.moving.tx - G.moving.fx) * k; fy = G.moving.fy + (G.moving.ty - G.moving.fy) * k; }
  const mw = m.w * TS, mh = m.h * TS;
  let cx = fx * TS + TS / 2 - vw / 2, cy = fy * TS + TS / 2 - vh / 2;
  cx = mw <= vw ? (mw - vw) / 2 : Math.max(0, Math.min(mw - vw, cx)); cy = mh <= vh ? (mh - vh) / 2 : Math.max(0, Math.min(mh - vh, cy));
  c.fillStyle = "#0b0d12"; c.fillRect(0, 0, vw, vh);
  c.drawImage(G.ground, -Math.round(cx), -Math.round(cy));
  const sprites = [];
  for (const p of (G.def.props || [])) sprites.push({ y: p.y, draw: () => { const im = GIMG.etc[p.sprite]; if (im) c.drawImage(im, (Math.floor(t / 160) % 3) * 32, 32, 32, 32, p.x * TS - cx, p.y * TS - cy, TS, TS); } });
  for (const ch of (G.chests || [])) sprites.push({ y: ch.y, draw: () => { const im = GIMG.etc.chest; if (im) c.drawImage(im, (ch.eq ? 2 : 0) * 32, (G.st.chests[ch.id] ? 2 : 0) * 32, 32, 32, ch.x * TS - cx, ch.y * TS - cy, TS, TS); } });
  for (const n of G.npcs) sprites.push({ y: n.y, draw: () => gDrawChar(c, n.sprite, n.dir, 1, n.x * TS - cx, n.y * TS - cy) });
  const frame = G.moving ? [0, 1, 2, 1][Math.floor(t / 110) % 4] : 1;
  sprites.push({ y: fy, draw: () => gDrawChar(c, "ren", G.st.dir, frame, fx * TS - cx, fy * TS - cy) });
  sprites.sort((a, b) => a.y - b.y).forEach(s => s.draw());
  if (G.fade) { c.fillStyle = `rgba(0,0,0,${G.fade})`; c.fillRect(0, 0, vw, vh); }
}
function gDrawChar(c, key, dir, frame, x, y) { const im = GIMG.walk[key]; if (!im || !im.complete) return; c.drawImage(im, frame * 32, dir * 32, 32, 32, Math.round(x), Math.round(y) - 4, 32, 32); }

/* ---------- 毎フレーム ---------- */
const GDIR = { down: [0, 1, 0], left: [-1, 0, 1], right: [1, 0, 2], up: [0, -1, 3] };
function gLoop(t) {
  if (!G || !G.open) return;
  if (G.moving && t - G.moving.t0 >= G.moving.dur) { G.px = G.moving.tx; G.py = G.moving.ty; G.st.x = G.px; G.st.y = G.py; G.moving = null; gOnStep(); }
  if (!G.moving && G.mode === "walk" && G.held && !G.busy) gTryMove(G.held, t);
  gDraw(t);
  requestAnimationFrame(gLoop);
}
function gTryMove(dname, t) {
  const [dx, dy, d] = GDIR[dname]; G.st.dir = d;
  const nx = G.px + dx, ny = G.py + dy, m = G.map;
  if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) { const ev = G.events.find(e => (e.top && ny < 0) || (e.bottom && ny >= m.h) || (e.left && nx < 0) || (e.right && nx >= m.w)); if (ev) gRunEvent(ev); return; }
  if (gBlocked(nx, ny)) return;
  G.moving = { fx: G.px, fy: G.py, tx: nx, ty: ny, t0: t, dur: 150 };
}
function gOnStep() {
  G.st.steps++;
  const evs = G.events.filter(e => (e.x === G.px && e.y === G.py) || (e.rowLE != null && G.py <= e.rowLE && !(e.once && G.st.flags[e.once])) || (e.ax != null && Math.abs(e.ax - G.px) + Math.abs(e.ay - G.py) <= (e.r || 0) && !(e.once && G.st.flags[e.once])));
  for (const ev of evs) { gRunEvent(ev); return; }
  if (G.def.enc && --G.encLeft <= 0) { G.encLeft = gEncSteps(); const grp = GAREAS[G.def.enc.area]; gBattle(grp[Math.floor(Math.random() * grp.length)], null); }
}
function gRunEvent(ev) {
  if (ev.need && !G.st.flags[ev.need]) { if (ev.block) gTalk(GLINES[ev.block]); G.held = null; return; }
  if (ev.scene) { if (ev.once) G.st.flags[ev.once] = 1; G.held = null; return gScene(ev.scene); }
  if (ev.door === "inn") return gInn();
  if (ev.door && GSHOPS[ev.door]) return gShop(ev.door);
  if (ev.look) return gTalk(GLINES[ev.look]);
  if (ev.to) { G.held = null; return gWarp(...ev.to); }
}
function gWarp(map, x, y, dir) {
  G.busy = true; G.fade = 0; const t0 = performance.now();
  const step = t => { const k = (t - t0) / 220; if (k < 1) { G.fade = k; requestAnimationFrame(step); return; } gEnterMap(map, x, y, dir); const t1 = performance.now(); const back = t2 => { const k2 = (t2 - t1) / 220; G.fade = Math.max(0, 1 - k2); if (k2 < 1) requestAnimationFrame(back); else { G.fade = 0; G.busy = false; gSave(true); gAfterWarp(); } }; requestAnimationFrame(back); };
  requestAnimationFrame(step);
}
function gAfterWarp() { if (G.pendingScene) { const s = G.pendingScene; G.pendingScene = null; gScene(s); } else if (G.pendingTalk) { const n = G.pendingTalk; G.pendingTalk = null; gTalk(n); } }
function gInteract() {
  if (G.mode !== "walk" || G.moving || G.busy) return;
  const [dx, dy] = Object.values(GDIR).find(v => v[2] === G.st.dir), tx = G.px + dx, ty = G.py + dy;
  const npc = gNpcAt(tx, ty);
  if (npc && npc.quests) { const q = npc.quests.find(q => q.need.every(f => G.st.flags[f]) && !G.st.flags["seen_" + q.scene]); if (q) { npc.dir = [3, 2, 1, 0][G.st.dir]; return gScene(q.scene); } }
  const note = (G.notes || []).find(n => n.x === tx && n.y === ty);
  if (note) { const first = !G.st.flags["note_" + note.id]; G.st.flags["note_" + note.id] = 1; if (first) gSave(true); return gTalk(note.nodes, () => gNoteDone(note, first)); }
  if (npc) { npc.dir = [3, 2, 1, 0][G.st.dir]; if (npc.talk && !G.st.flags["seen_" + npc.talk]) return gScene(npc.talk); return gTalk(GLINES[npc.lines] || [{ who: null, en: "...", ja: "……" }]); }
  const ch = gChestAt(tx, ty);
  if (ch) return gOpenChest(ch);
  const ev = G.events.find(e => e.x === tx && e.y === ty && e.look);
  if (ev) return gTalk(GLINES[ev.look]);
}
function gNoteDone(note, first) {
  if (!first) return;
  if (note.done && typeof GDONE2 !== "undefined" && GDONE2[note.done]) return gSceneDone(note.done);
  const all = Object.values(GNOTES).flat().filter(n => n.kind !== "stone"), got = all.filter(n => G.st.flags["note_" + n.id]).length;
  if (note.kind !== "stone") { G.st.gold += 15; gTalk([{ who: null, en: `Ren kept the page. (${got}/${all.length})`, ja: `ページを大切にしまった。読んだ記録 ${got}/${all.length}（15ゴールドのお礼をもらった）` }]); }
}
function gOpenChest(ch) {
  if (G.st.chests[ch.id]) return gTalk([{ who: null, en: "The chest is empty.", ja: "宝箱はからっぽだ。" }]);
  G.st.chests[ch.id] = 1; sfx("coin");
  let en, ja;
  if (ch.item) { G.st.bag[ch.item] = (G.st.bag[ch.item] || 0) + (ch.n || 1); const it = GITEMS[ch.item]; en = `Ren found ${ch.n || 1} × ${it.name}!`; ja = `${it.ja}を${ch.n || 1}つ手に入れた！`; }
  else if (ch.eq) { G.st.gear[ch.eq] = (G.st.gear[ch.eq] || 0) + 1; const e = GEQUIP[ch.eq]; en = `Ren found the ${e.name}!`; ja = `${e.ja}を手に入れた！（メニューの「そうび」で装備できる）`; }
  else { G.st.gold += ch.gold; en = `Ren found ${ch.gold} gold!`; ja = `${ch.gold}ゴールドを手に入れた！`; }
  gSave(true); gTalk([{ who: null, en, ja }]);
}

/* ---------- 会話・場面 ---------- */
function gCast(who) { return (who && (RPG_CAST[who] || GEXTRA_CAST[who])) || null; }
function gScene(id) {
  const nodes = GSCENES[id]();
  G.st.flags["seen_" + id] = 1;
  gTalk(nodes, () => gSceneDone(id));
}
function gTalk(nodes, done) {
  G.mode = "talk"; G.held = null; G.talk = { nodes, i: 0, done, ja: false, cg: null };
  gTalkResolve(); gRenderPanel();
}
function gTalkResolve() {
  const T = G.talk, at = l => T.nodes.findIndex(n => n.label === l);
  for (let g = 0; g < 200; g++) {
    const n = T.nodes[T.i]; if (!n) return;
    if (n.label != null) T.i++;
    else if (n.if != null) T.i = G.st.flags[n.if] ? at(n.go) : T.i + 1;
    else if (n.go) T.i = at(n.go);
    else break;
  }
  const n = T.nodes[T.i]; if (n && n.bg && typeof RPG_BG !== "undefined" && RPG_BG[n.bg]) T.cg = n.bg;
}
function gTalkNext() {
  const T = G.talk, n = T.nodes[T.i];
  if (n && n.flag) G.st.flags[n.flag] = 1;
  if (typeof rpgLogPush === "function") rpgLogPush(n);
  T.i++; T.ja = false; G.showLog = false; gTalkResolve();
  const m = T.nodes[T.i];
  if (!m) { const done = T.done; G.talk = null; G.mode = "walk"; gRenderPanel(); gOver(); if (done) done(); return; }
  if (m.battle) { const key = GBOSS_OF[m.battle.name]; T.i++; return gBattle([key], () => { gTalkResolve(); G.mode = "talk"; gRenderPanel(); gOver(); }); }
  sfx("tap"); gRenderPanel();
}
function gRefreshNpcs() { G.npcs = G.npcs.filter(n => !(n.hideIf && G.st.flags[n.hideIf])); }
function gSceneDone(id) {
  const f = G.st.flags;
  const D = typeof GDONE2 !== "undefined" && GDONE2[id];
  if (D) {
    if (D.flag) f[D.flag] = 1;
    if (D.give) for (const k of D.give) G.st.gear[k] = (G.st.gear[k] || 0) + 1;
    if (D.after) { const r = D.after(f); if (r) { gRefreshNpcs(); gSave(true); return gTalk([{ who: null, en: r[0], ja: r[1] }]); } }
    if (D.join && !G.st.party.some(h => h.id === D.join)) G.st.party.push(gHero(D.join, Math.max(...G.st.party.map(h => h.lv))));
    if (D.clear) gMarkClear(D.clear);
    gRefreshNpcs(); gSave(true);
    if (D.ending) { G.pendingScene = "ep_all"; return gWarp("station", 7, 5, 0); }
    if (D.msg) return gTalk([{ who: null, en: D.msg[0], ja: D.msg[1] }]);
    return;
  }
  if (id === "ep_all") {
    f.ending = 1; gMarkClear("ep"); for (const h of G.st.party) { const s = gStats(h); h.hp = s.hp; h.mp = s.mp; }
    G.pendingTalk = [{ who: null, en: "Thank you for playing. You can keep exploring Aster.", ja: "クリアおめでとう！　このあとも、王都から各地を歩いて、レベル上げや図鑑のモンスター集めができる。" }];
    return gWarp("capital", 12, 15, 0);
  }
  if (id === "p0_station") { G.pendingScene = null; return gWarp("train", 1, 4, 2); }
  if (id === "p0_train") { gMarkClear("p0"); G.pendingScene = "c1_intro"; return gWarp("village", 12, 15, 3); }
  if (id === "c1_intro") { f.lina_joined = 1; const lv = G.st.party[0].lv; G.st.party.push(gHero("lina", lv)); G.st.safe = ["village", 12, 15]; G.npcs = G.npcs.filter(n => n.id !== "lina"); gSave(true); return gTalk([{ who: null, en: "Lina joined the party!", ja: "リナが仲間になった！　まずは青い屋根の家にいるブラム長老をたずねよう。宿屋・武器屋・道具屋もある。" }]); }
  if (id === "c1_cellar") return gScene("c1_night");
  if (id === "c1_night") { f.c1_done = 1; gMarkClear("c1"); gSave(true); return gTalk([{ who: null, en: "The road to the north is now open.", ja: "第1章クリア！　北の森へ行けるようになった。森には魔物が出る。武器や防具をそろえて、レベルを上げながら進もう。" }]); }
  if (id === "c2_forest") { gSave(true); return; }
  if (id === "c2_knight") { f.c2_done = 1; gMarkClear("c2"); G.npcs = G.npcs.filter(n => n.id !== "knight"); gSave(true); return gTalk([{ who: null, en: "The gate behind the knight is open.", ja: "第2章クリア！　騎士が守っていた奥の門から、水晶の洞窟へ進める。" }]); }
}
function gMarkClear(id) { G.cleared = G.cleared || []; if (!G.cleared.includes(id)) { G.cleared.push(id); setTimeout(() => { sfx("done"); toast("章クリア！小判＋" + RPG_CLEAR_KOBAN); }, 200); } }

/* ---------- 戦闘 ---------- */
function gBattle(keys, onWin) {
  G.mode = "battle"; G.held = null; sfx("bell");
  const foes = keys.map((k, i) => { const d = GFOES[k]; return { k, d, hp: d.hp, max: d.hp, alive: true, i }; });
  G.B = { foes, onWin, boss: foes.some(f => f.d.boss), actor: 0, acts: [], phase: "intro", log: [], sub: null };
  const seen = new Set(), intro = [];
  for (const f of foes) { if (seen.has(f.k)) continue; seen.add(f.k); const L = gFoeLines(f); intro.push({ en: L[0], ja: L[1], read: true }); }
  if (foes.length > 1 && seen.size === 1) intro[0] = { en: intro[0].en + ` (×${foes.length})`, ja: intro[0].ja + `（×${foes.length}）`, read: true };
  G.B.queue = intro; gOver(); gPlayMsgs();
}
const gAlive = () => G.st.party.filter(h => h.hp > 0);
/** モンスターの登場・退場の文（[英, 日, 英, 日]） */
function gFoeLines(f) {
  const L = (typeof GBOSSLINES !== "undefined" && GBOSSLINES[f.k]) || (typeof GMONLINES !== "undefined" && f.d.mon && !f.d.boss && GMONLINES[f.d.mon]);
  return L || [`${f.d.name} appears!`, `${f.d.ja}があらわれた！`, `${f.d.name} was defeated!`, `${f.d.ja}をたおした！`];
}
function gNextActor() { const B = G.B; while (B.actor < G.st.party.length && G.st.party[B.actor].hp <= 0) B.actor++; if (B.actor >= G.st.party.length) gResolve(); else { B.phase = "cmd"; B.sub = null; } }
function gChoose(act) { const B = G.B; B.acts.push({ ...act, who: B.actor }); B.actor++; gNextActor(); gRenderPanel(); gOver(); }
function gDmg(atk, def, pow) { return Math.max(1, Math.round((atk * pow - def / 2) * (0.88 + Math.random() * 0.24))); }
function gResolve() {
  const B = G.B; B.phase = "anim"; const P = G.st.party, msgs = [];
  const order = [...B.acts.map(a => ({ ...a, side: "h", spd: gStats(P[a.who]).spd + Math.random() * 4 })), ...B.foes.filter(f => f.alive).map(f => ({ side: "f", f, spd: f.d.spd + Math.random() * 4 }))].sort((a, b) => b.spd - a.spd);
  for (const a of order) {
    if (B.foes.every(f => !f.alive) || gAlive().length === 0) break;
    if (a.side === "h") {
      const h = P[a.who]; if (h.hp <= 0) continue; const s = gStats(h), nm = GHEROES[h.id].name;
      const pickFoe = () => { let f = B.foes[a.t]; if (!f || !f.alive) f = B.foes.find(x => x.alive); return f; };
      if (a.type === "attack") { const f = pickFoe(); const crit = Math.random() < 0.07; const d = gDmg(s.atk, f.d.def, crit ? 1.8 : 1); f.hp -= d; msgs.push({ en: `${nm} attacks! ${crit ? "Critical hit! " : ""}${d} damage to ${f.d.name}.`, ja: `${GHEROES[h.id].ja}の攻撃！${crit ? "会心の一撃！" : ""}${f.d.ja}に${d}のダメージ。`, hit: f.i, fx: crit ? "crit" : "hit" }); if (f.hp <= 0) { f.alive = false; { const L = gFoeLines(f); msgs.push({ en: L[2], ja: L[3], down: f.i, read: true }); } } }
      else if (a.type === "skill") {
        const sk = GSKILLS[a.sk]; if (h.mp < sk.mp) { msgs.push({ en: `${nm} doesn't have enough MP.`, ja: `MPが足りない！` }); continue; }
        h.mp -= sk.mp; const skn = sk.name;
        if (sk.word && !a.ok) { msgs.push({ en: `${nm} used ${skn}... but the words were wrong. Nothing happened.`, ja: `${GHEROES[h.id].ja}の${sk.ja}！……しかし言葉がまちがっていた。何も起こらない。` }); continue; }
        if (sk.kind === "heal" || sk.kind === "healall") {
          const tgts = sk.kind === "healall" ? gAlive() : [P[a.t] && P[a.t].hp > 0 ? P[a.t] : h];
          for (const tg of tgts) { const st = gStats(tg), amt = Math.round(s.mag * sk.pow + 8); tg.hp = Math.min(st.hp, tg.hp + amt); msgs.push({ en: `${nm} cast ${skn}. ${GHEROES[tg.id].name} recovered ${amt} HP.`, ja: `${GHEROES[h.id].ja}の${sk.ja}！${GHEROES[tg.id].ja}のHPが${amt}回復した。`, heal: 1 }); }
        } else {
          const tgts = (sk.kind === "magall" || sk.kind === "atkall") ? B.foes.filter(f => f.alive) : [pickFoe()];
          const phys = sk.kind === "atk" || sk.kind === "atkall", pw = phys ? s.atk : s.mag;
          msgs.push({ en: `${nm} used ${skn}!`, ja: `${GHEROES[h.id].ja}の${sk.ja}！`, fx: "magic" });
          for (const f of tgts) { const d = gDmg(pw, phys ? f.d.def : f.d.def * 0.5, sk.pow); f.hp -= d; msgs.push({ en: `${d} damage to ${f.d.name}.`, ja: `${f.d.ja}に${d}のダメージ。`, hit: f.i, fx: "crit" }); if (f.hp <= 0) { f.alive = false; { const L = gFoeLines(f); msgs.push({ en: L[2], ja: L[3], down: f.i, read: true }); } } }
        }
      } else if (a.type === "item") {
        const it = GITEMS[a.it], tg = P[a.t] || h; if (!(G.st.bag[a.it] > 0)) continue; G.st.bag[a.it]--;
        const st = gStats(tg);
        if (it.revive) { if (tg.hp > 0) { msgs.push({ en: `It had no effect.`, ja: `効果がなかった。` }); continue; } tg.hp = Math.round(st.hp * it.revive); msgs.push({ en: `${GHEROES[tg.id].name} was revived!`, ja: `${GHEROES[tg.id].ja}が生き返った！`, heal: 1 }); }
        else if (tg.hp <= 0) msgs.push({ en: `It had no effect.`, ja: `効果がなかった。` });
        else if (it.heal) { tg.hp = Math.min(st.hp, tg.hp + it.heal); msgs.push({ en: `${nm} used a ${it.name}. ${GHEROES[tg.id].name} recovered HP.`, ja: `${GHEROES[h.id].ja}は${it.ja}を使った。${GHEROES[tg.id].ja}のHPが回復した。`, heal: 1 }); }
        else if (it.mp) { tg.mp = Math.min(st.mp, tg.mp + it.mp); msgs.push({ en: `${GHEROES[tg.id].name} recovered MP.`, ja: `${GHEROES[tg.id].ja}のMPが回復した。`, heal: 1 }); }
      } else if (a.type === "run") {
        if (B.boss) { msgs.push({ en: `There is no escape!`, ja: `にげられない！` }); continue; }
        if (Math.random() < 0.7) { msgs.push({ en: `The party ran away!`, ja: `うまくにげきれた！`, ran: 1 }); B.ran = true; break; }
        msgs.push({ en: `Couldn't escape!`, ja: `にげられなかった！` });
      }
    } else {
      const f = a.f; if (!f.alive) continue; const al = gAlive(); if (!al.length) break;
      const tg = al[Math.floor(Math.random() * al.length)], st = gStats(tg), heavy = f.d.boss && Math.random() < 0.28;
      const d = gDmg(f.d.atk, st.def, heavy ? 1.6 : 1); tg.hp = Math.max(0, tg.hp - d);
      msgs.push({ en: `${f.d.name} ${heavy ? "unleashes a crushing blow" : "attacks"}! ${GHEROES[tg.id].name} takes ${d} damage.`, ja: `${f.d.ja}の${heavy ? "痛恨の一撃" : "攻撃"}！${GHEROES[tg.id].ja}は${d}のダメージを受けた。`, hurt: 1 });
      if (tg.hp <= 0) msgs.push({ en: `${GHEROES[tg.id].name} collapsed!`, ja: `${GHEROES[tg.id].ja}はたおれた！`, hurt: 1 });
    }
  }
  B.acts = []; B.queue = msgs; gPlayMsgs();
}
function gPlayMsgs() {
  const B = G.B; const m = B.queue.shift();
  if (!m) return gAfterRound();
  B.msg = m; if (m.hit != null) { B.fx = { i: m.hit, kind: m.fx || "hit", t: Date.now() }; sfx(m.fx === "crit" ? "coin" : "tap"); } else if (m.hurt) { B.fx = { hurt: true, t: Date.now() }; sfx("ng"); } else if (m.heal) sfx("ok");
  gOver(); gRenderPanel();
  clearTimeout(B.timer); B.bja = false; if (!m.read) B.timer = setTimeout(gPlayMsgs, 1150);
}
function gAfterRound() {
  const B = G.B;
  if (B.ran) return gEndBattle(false, true);
  if (B.foes.every(f => !f.alive)) return gWin();
  if (gAlive().length === 0) return gLose();
  B.actor = 0; B.msg = null; gNextActor(); gOver(); gRenderPanel();
}
function gWin() {
  const B = G.B, exp = B.foes.reduce((a, f) => a + Math.round(f.d.exp * (f.d.boss ? 1 : 2.5)), 0), gold = B.foes.reduce((a, f) => a + f.d.gold, 0), msgs = [];
  G.st.gold += gold; msgs.push({ en: `Victory! Gained ${exp} EXP and ${gold} gold.`, ja: `たたかいに勝った！ 経験値${exp}と${gold}ゴールドを手に入れた。` });
  const dexNew = B.foes.filter(f => f.d.mon).map(f => f.d.mon);
  for (const h of G.st.party) {
    if (h.hp <= 0) continue; const before = gSkills(h); h.exp += exp;
    while (h.exp >= gNeed(h.lv)) {
      const old = gStats(h); h.lv++; const nw = gStats(h); h.hp += nw.hp - old.hp; h.mp += nw.mp - old.mp;
      msgs.push({ en: `${GHEROES[h.id].name} reached level ${h.lv}!`, ja: `${GHEROES[h.id].ja}はレベル${h.lv}に上がった！`, lv: 1 });
    }
    const after = gSkills(h);
    for (const s of after) if (!before.includes(s)) { const from = before.find(b => GSKILLS[b].evo && GSKILLS[b].evo.to === s); msgs.push(from ? { en: `${GSKILLS[from].name} evolved into ${GSKILLS[s].name}!`, ja: `${GSKILLS[from].ja}が${GSKILLS[s].ja}に進化した！`, lv: 1 } : { en: `${GHEROES[h.id].name} learned ${GSKILLS[s].name}!`, ja: `${GHEROES[h.id].ja}は${GSKILLS[s].ja}をおぼえた！${GSKILLS[s].desc ? "（" + GSKILLS[s].desc + "）" : ""}`, lv: 1 }); }
  }
  if (!B.boss && Math.random() < 0.12) { G.st.bag.herb = (G.st.bag.herb || 0) + 1; msgs.push({ en: `The monster dropped a Healing Herb.`, ja: `魔物は薬草を落としていった。` }); }
  B.phase = "result"; B.queue = msgs; B.dexNew = dexNew; sfx("done");
  const play = () => { const m = B.queue.shift(); if (!m) { B.msg = null; return gEndBattle(true); } B.msg = m; B.bja = false; if (m.lv) sfx("bell"); gRenderPanel(); gOver(); B.resultNext = play; };
  play();
}
function gLose() {
  const B = G.B; B.phase = "lose"; B.msg = { en: "The party has fallen...", ja: "全滅してしまった……。最後に休んだ場所からやり直す。お金は半分になる。" }; sfx("ng"); gRenderPanel(); gOver();
}
function gEndBattle(won, ran) {
  const B = G.B; G.B = null;
  if (won && B.dexNew && B.dexNew.length && ready()) { const dex = { ...(S.rpg.dex || {}) }; for (const n of B.dexNew) dex[n] = (dex[n] || 0) + 1; patchDoc("rpg", v => { v.dex = dex; }).catch(() => {}); }
  G.mode = "walk"; gOver(); gRenderPanel(); gSave(true);
  if (won && B.onWin) B.onWin();
}
function gRetry() {
  const snap = G.lastSave ? JSON.parse(JSON.stringify(G.lastSave)) : gLoad() || gNewGame();
  snap.gold = Math.floor(G.st.gold / 2);
  for (const h of snap.party) { const s = gStats(h); h.hp = s.hp; h.mp = s.mp; }
  G.st = snap; G.B = null; G.talk = null; G.mode = "walk"; gEnterMap(snap.map, snap.x, snap.y, snap.dir); gOver(); gRenderPanel(); gSave(true);
}

/* ---------- 英単語の問題（ワード系の技） ---------- */
function gWordQ() { const qs = typeof rpgExQs === "function" ? rpgExQs().filter(q => q.jaOnly) : []; return qs[0] || null; }

/* ---------- 宿屋・お店・メニュー ---------- */
function gInn() { G.mode = "shop"; G.shop = { kind: "inn" }; G.held = null; gRenderPanel(); }
function gShop(kind) { G.mode = "shop"; G.shop = { kind }; G.held = null; gRenderPanel(); }
function gOpenMenu() { if (G.mode !== "walk" || G.busy) return; G.mode = "menu"; G.menu = { tab: "status" }; G.held = null; gRenderPanel(); }

/* ---------- 画面（パネル） ---------- */
function gToast(t) { toast(t); }
function gPartyBar() {
  return `<div class="g-party">${G.st.party.map(h => { const s = gStats(h); return `<div class="${h.hp <= 0 ? "ko" : h.hp < s.hp / 4 ? "low" : ""}"><b>${GHEROES[h.id].name}<small>Lv${h.lv}</small></b><span>HP ${h.hp}/${s.hp}</span><span>MP ${h.mp}/${s.mp}</span></div>`; }).join("")}</div>`;
}
function gTextBox(n, ja) {
  let c = gCast(n.who); const m = rpgMark(n.en);
  if (n.who === "ren" && G.st.flags.ren_coat && typeof RPG_FACE !== "undefined" && RPG_FACE.rentravel_neutral) c = { ...c, face: "rentravel" };
  return `<div class="g-win g-say" data-g="next" role="button" tabindex="0">
    <div class="g-head">${c ? `<span class="g-name">${esc(ja ? c.ja : c.name)}</span>` : "<span></span>"}<button type="button" class="g-tr${ja ? " on" : ""}" data-g="tr">訳</button></div>
    <div class="g-line">${rpgFace(c, n.face)}<p>${ja ? esc(n.ja) : m.html}</p></div>${ja && m.found.length ? `<div class="rpg-gloss">${m.found.map(w => `<span><b>${esc(w[0])}</b>${esc(rpgShort(w[1]))}</span>`).join("")}</div>` : ""}<i class="g-more">▼</i></div>`;
}
function gRenderPanel() {
  const P = $("gPanel"); if (!P || !G) return; let h = "";
  if (typeof gTopProgress === "function") gTopProgress();
  $("gGold").textContent = G.st.gold + "G";
  if (G.mode === "walk") {
    h = `<div class="g-ctrl"><div class="g-pad">${["up", "left", "right", "down"].map(d => `<button type="button" class="g-d ${d}" data-dir="${d}" aria-label="${d}"></button>`).join("")}<span class="g-c"></span></div>
      <div class="g-ab"><button type="button" class="g-a" data-g="a">A<small>しらべる</small></button><button type="button" class="g-b" data-g="menu">B<small>メニュー</small></button></div></div>${gPartyBar()}`;
  } else if (G.mode === "talk") {
    const T = G.talk, n = T.nodes[T.i];
    if (n && n.choice) h = `<div class="g-win"><div class="g-head"><span class="g-name">${T.ja ? "選択" : "Choice"}</span><button type="button" class="g-tr${T.ja ? " on" : ""}" data-g="tr">訳</button></div><p class="g-q">${esc(T.ja ? n.choice.ja : n.choice.en)}</p>
      <div class="g-list">${n.opts.map((o, k) => `<button type="button" data-g="opt" data-k="${k}">▶ ${esc(T.ja ? o.ja : o.en)}</button>`).join("")}</div></div>`;
    else if (G.showLog) h = rpgLogHtml();
    else if (n) h = gTextBox(n, T.ja);
  } else if (G.mode === "battle") h = gBattlePanel();
  else if (G.mode === "shop") h = gShopPanel();
  else if (G.mode === "menu") h = gMenuPanel();
  P.innerHTML = h;
  if (G.mode !== "battle") gOver();
}
function gBattlePanel() {
  const B = G.B; let h = gPartyBar();
  if (B.phase === "lose") return h + `<div class="g-win"><p class="g-msg">${esc(B.msg.ja)}</p><button type="button" class="g-big" data-g="retry">やり直す</button></div>`;
  if (B.msg) { const mk = rpgMark(B.msg.en); return h + `<div class="g-win g-log" data-g="${B.phase === "result" ? "rnext" : "skip"}" role="button"><div class="g-head"><span></span><button type="button" class="g-tr${B.bja ? " on" : ""}" data-g="btr">訳</button></div><p class="g-msg">${B.bja ? esc(B.msg.ja) : mk.html}</p>${B.bja && mk.found.length ? `<div class="rpg-gloss">${mk.found.map(w => `<span><b>${esc(w[0])}</b>${esc(rpgShort(w[1]))}</span>`).join("")}</div>` : ""}${B.msg.read || B.phase === "result" ? '<i class="g-more">▼</i>' : ""}</div>`; }
  const hero = G.st.party[B.actor]; if (!hero) return h;
  const nm = GHEROES[hero.id].ja;
  if (B.sub && B.sub.kind === "word") {
    const q = B.sub.q;
    return h + `<div class="g-win"><p class="g-q">${esc(GSKILLS[B.sub.sk].ja)}：${esc(q.en)}<small>${esc(q.ja)}</small></p><div class="g-grid">${q.opts.map((o, k) => `<button type="button" data-g="wans" data-k="${k}">${esc(o[1])}</button>`).join("")}</div></div>`;
  }
  if (B.sub && B.sub.kind === "target") {
    const list = B.sub.ally ? G.st.party.map((p, i) => [i, `${GHEROES[p.id].ja}（HP ${p.hp}）`]) : B.foes.filter(f => f.alive).map(f => [f.i, f.d.ja]);
    return h + `<div class="g-win"><p class="g-q">${B.sub.ally ? "だれに？" : "どの敵に？"}</p><div class="g-list">${list.map(([i, t]) => `<button type="button" data-g="tgt" data-k="${i}">▶ ${esc(t)}</button>`).join("")}<button type="button" data-g="back">もどる</button></div></div>`;
  }
  if (B.sub && B.sub.kind === "skills") {
    const sks = gSkills(hero);
    return h + `<div class="g-win"><p class="g-q">${nm}のとくぎ（MP ${hero.mp}）</p><div class="g-list">${sks.map(s => { const k = GSKILLS[s]; return `<button type="button" data-g="sk" data-k="${s}"${hero.mp < k.mp ? " disabled" : ""}>▶ ${esc(k.ja)} <small>${esc(k.name)}・MP${k.mp}${k.word ? "・英単語" : ""}</small></button>`; }).join("") || "<p class='g-msgja'>まだ覚えていない</p>"}<button type="button" data-g="back">もどる</button></div></div>`;
  }
  if (B.sub && B.sub.kind === "items") {
    const its = Object.entries(G.st.bag).filter(([, n]) => n > 0);
    return h + `<div class="g-win"><p class="g-q">どうぐ</p><div class="g-list">${its.map(([k, n]) => `<button type="button" data-g="it" data-k="${k}">▶ ${esc(GITEMS[k].ja)} ×${n} <small>${esc(GITEMS[k].desc)}</small></button>`).join("") || "<p class='g-msgja'>何も持っていない</p>"}<button type="button" data-g="back">もどる</button></div></div>`;
  }
  return h + `<div class="g-win"><p class="g-q">What will ${GHEROES[hero.id].name} do?<small>${nm}はどうする？</small></p><div class="g-grid"><button type="button" data-g="cmd" data-k="attack">Attack<small>たたかう</small></button><button type="button" data-g="cmd" data-k="skills">Skill<small>とくぎ</small></button><button type="button" data-g="cmd" data-k="items">Item<small>どうぐ</small></button><button type="button" data-g="cmd" data-k="run">Run<small>にげる</small></button></div></div>`;
}
function gShopPanel() {
  const sh = G.shop, st = G.st;
  if (sh.kind === "inn") return `<div class="g-win"><p class="g-q">「旅の方、ようこそ。ひと晩${GINN_PRICE}ゴールドだよ。泊まっていくかい？」<small>"Welcome, traveler. A night costs ${GINN_PRICE} gold. Will you stay?"</small></p><div class="g-grid"><button type="button" data-g="inn">泊まる（${GINN_PRICE}G）</button><button type="button" data-g="leave">やめる</button></div></div>`;
  const list = GSHOPS[sh.kind];
  return `<div class="g-win"><p class="g-q">${sh.kind === "armory" ? "武器と防具の店" : "道具屋"}　<small>所持金 ${st.gold}G</small></p><div class="g-list">${list.map(k => {
    const e = GEQUIP[k], it = GITEMS[k], o = e || it, info = e ? `${e.who === "ren" ? "レン" : "リナ"}用 ${e.atk ? "攻+" + e.atk : ""}${e.def ? "守+" + e.def : ""}${e.mag ? " 魔+" + e.mag : ""}` : it.desc;
    const own = e ? (st.gear[k] || 0) + st.party.filter(p => p.eq.w === k || p.eq.a === k).length : (st.bag[k] || 0);
    return `<button type="button" data-g="buy" data-k="${k}"${st.gold < o.price ? " disabled" : ""}>▶ ${esc(o.ja)} <b>${o.price}G</b><small>${esc(info)}・持っている数 ${own}</small></button>`;
  }).join("")}<button type="button" data-g="leave">店を出る</button></div></div>`;
}
function gMenuPanel() {
  const st = G.st, tab = G.menu.tab;
  const tabs = `<div class="g-tabs">${[["status", "つよさ"], ["items", "どうぐ"], ["equip", "そうび"], ["save", "セーブ"]].map(([k, l]) => `<button type="button" data-g="tab" data-k="${k}" aria-pressed="${tab === k}">${l}</button>`).join("")}<button type="button" data-g="leave">とじる</button></div>`;
  let body = "";
  if (tab === "status") body = st.party.map(h => { const s = gStats(h); return `<div class="g-stat"><b>${GHEROES[h.id].ja}　Lv${h.lv}</b><span>HP ${h.hp}/${s.hp}　MP ${h.mp}/${s.mp}</span><span>攻撃 ${s.atk}　守備 ${s.def}　魔力 ${s.mag}　素早さ ${s.spd}</span><span>次のレベルまで ${gNeed(h.lv) - h.exp}</span><span>とくぎ：${gSkills(h).map(k => GSKILLS[k].ja).join("・") || "なし"}</span></div>`; }).join("");
  if (tab === "items") { const its = Object.entries(st.bag).filter(([, n]) => n > 0); body = its.length ? its.map(([k, n]) => `<div class="g-row"><span>${esc(GITEMS[k].ja)} ×${n}<small>${esc(GITEMS[k].desc)}</small></span>${GITEMS[k].revive ? "" : st.party.map((p, i) => `<button type="button" data-g="use" data-k="${k}" data-t="${i}">${GHEROES[p.id].ja}に</button>`).join("")}</div>`).join("") : "<p class='g-msgja'>何も持っていない</p>"; }
  if (tab === "equip") body = st.party.map((p, i) => ["w", "a"].map(slot => { const cur = GEQUIP[p.eq[slot]]; const opts = Object.keys(GEQUIP).filter(k => GEQUIP[k].who === p.id && GEQUIP[k].slot === slot && (st.gear[k] > 0)); return `<div class="g-row"><span>${GHEROES[p.id].ja}の${slot === "w" ? "武器" : "防具"}：<b>${esc(cur ? cur.ja : "なし")}</b></span>${opts.map(k => `<button type="button" data-g="eq" data-k="${k}" data-t="${i}">${esc(GEQUIP[k].ja)}に</button>`).join("")}</div>`; }).join("")).join("");
  if (tab === "save") body = `<p class="g-msgja">マップを移動したときや、戦闘・宿屋のあとに自動でセーブされる。今すぐセーブもできる。</p><button type="button" class="g-big" data-g="save">今すぐセーブ</button><p class="g-msgja">モンスター・アイテムの絵：モケモ／マップ・キャラ：ぴぽや</p>`;
  return `<div class="g-win">${tabs}<div class="g-menubody">${body}</div></div>`;
}

/* ---------- 戦闘とCGの絵（キャンバスの上） ---------- */
function gOver() {
  const o = $("gOver"); if (!o || !G) return;
  if (G.mode === "battle" && G.B) {
    const B = G.B, bg = (typeof RPG_BG !== "undefined" && RPG_BG[G.def.bg]) || "";
    const fx = B.fx && Date.now() - B.fx.t < 600 ? B.fx : null;
    o.className = "g-over battle" + (fx && fx.hurt ? " hurt" : "");
    o.style.backgroundImage = bg ? `url('${bg}')` : "";
    o.innerHTML = `<div class="g-foes">${B.foes.map(f => { const src = (f.d.foe && typeof RPG_FOE !== "undefined" && RPG_FOE[f.d.foe]) || rpgMonSrc(f.d.mon); return `<div class="g-foe${f.alive ? "" : " down"}${fx && fx.i === f.i ? " " + fx.kind : ""}${f.d.boss ? " boss" : ""}"><img src="${src}" alt=""><span>${esc(f.d.name)}</span></div>`; }).join("")}</div>`;
    return;
  }
  const cg = G.mode === "talk" && G.talk && G.talk.cg;
  if (cg && typeof RPG_BG !== "undefined" && RPG_BG[cg]) { o.className = "g-over cg"; o.style.backgroundImage = `url('${RPG_BG[cg]}')`; o.innerHTML = ""; return; }
  o.className = "g-over"; o.style.backgroundImage = ""; o.innerHTML = "";
}

/* ---------- 操作 ---------- */
function gClick(e) {
  const b = e.target.closest("[data-g]"); if (!b || b.disabled || !G) return;
  const k = b.dataset.g, v = b.dataset.k, st = G.st;
  if (k === "a") return gInteract();
  if (k === "menu") return gOpenMenu();
  if (k === "tr") { e.stopPropagation(); G.talk.ja = !G.talk.ja; sfx("tap"); return gRenderPanel(); }
  if (k === "next") return gTalkNext();
  if (k === "log") { G.showLog = true; sfx("tap"); return gRenderPanel(); }
  if (k === "logclose") { G.showLog = false; return gRenderPanel(); }
  if (k === "opt") { const n = G.talk.nodes[G.talk.i], o = n.opts[Number(v)]; if (o.flag) st.flags[o.flag] = 1; G.talk.i = G.talk.nodes.findIndex(x => x.label === o.go); G.talk.ja = false; gTalkResolve(); sfx("ok"); return gRenderPanel(); }
  // 戦闘
  if (G.mode === "battle" && G.B) {
    const B = G.B, hero = st.party[B.actor];
    if (k === "btr") { e.stopPropagation(); B.bja = !B.bja; clearTimeout(B.timer); sfx("tap"); return gRenderPanel(); }
    if (k === "skip") { clearTimeout(B.timer); return gPlayMsgs(); }
    if (k === "rnext") return B.resultNext && B.resultNext();
    if (k === "retry") return gRetry();
    if (k === "back") { B.sub = null; return gRenderPanel(); }
    if (k === "cmd") {
      if (v === "attack") { const al = B.foes.filter(f => f.alive); if (al.length === 1) return gChoose({ type: "attack", t: al[0].i }); B.sub = { kind: "target", next: { type: "attack" } }; return gRenderPanel(); }
      if (v === "skills") { B.sub = { kind: "skills" }; return gRenderPanel(); }
      if (v === "items") { B.sub = { kind: "items" }; return gRenderPanel(); }
      if (v === "run") return gChoose({ type: "run" });
    }
    if (k === "sk") {
      const sk = GSKILLS[v];
      if (sk.word) { const q = gWordQ(); if (!q) return gChoose({ type: "skill", sk: v, ok: true, t: (B.foes.find(f => f.alive) || {}).i }); B.sub = { kind: "word", sk: v, q }; return gRenderPanel(); }
      if (sk.kind === "heal") { B.sub = { kind: "target", ally: true, next: { type: "skill", sk: v } }; return gRenderPanel(); }
      if (sk.kind === "atk" || sk.kind === "mag") { const al = B.foes.filter(f => f.alive); if (al.length === 1) return gChoose({ type: "skill", sk: v, t: al[0].i }); B.sub = { kind: "target", next: { type: "skill", sk: v } }; return gRenderPanel(); }
      return gChoose({ type: "skill", sk: v });
    }
    if (k === "wans") { const ok = Number(v) === B.sub.q.a; sfx(ok ? "ok" : "ng"); toast(ok ? "正解！ " + B.sub.q.tip : "ちがう… " + B.sub.q.tip); const al = B.foes.find(f => f.alive); return gChoose({ type: "skill", sk: B.sub.sk, ok, t: al && al.i }); }
    if (k === "it") { B.sub = { kind: "target", ally: true, next: { type: "item", it: v } }; return gRenderPanel(); }
    if (k === "tgt") return gChoose({ ...B.sub.next, t: Number(v) });
    return;
  }
  // お店・宿屋
  if (k === "leave") { G.mode = "walk"; G.shop = null; G.menu = null; return gRenderPanel(); }
  if (k === "inn") { if (st.gold < GINN_PRICE) return toast("お金が足りない"); st.gold -= GINN_PRICE; for (const h of st.party) { const s = gStats(h); h.hp = s.hp; h.mp = s.mp; } st.safe = [st.map, G.px, G.py]; sfx("done"); G.mode = "walk"; gRenderPanel(); gSave(true); const rest = [{ who: null, en: "The party rested and recovered fully.", ja: "ぐっすり休んで、HPとMPがすべて回復した。（セーブした）" }];
    const it = typeof GINNTALK !== "undefined" && GINNTALK.find(x => st.flags[x.need] && !st.flags[x.not] && !st.flags["seen_" + x.id]);
    if (it) { st.flags["seen_" + it.id] = 1; return gTalk([...it.nodes, ...rest]); }
    return gTalk(rest); }
  if (k === "buy") { const e = GEQUIP[v], it = GITEMS[v], price = (e || it).price; if (st.gold < price) return; st.gold -= price; if (e) st.gear[v] = (st.gear[v] || 0) + 1; else st.bag[v] = (st.bag[v] || 0) + 1; sfx("coin"); toast(((e || it).ja) + "を買った" + (e ? "（メニューのそうびで装備）" : "")); gSave(true); return gRenderPanel(); }
  // メニュー
  if (k === "tab") { G.menu.tab = v; return gRenderPanel(); }
  if (k === "use") { const it = GITEMS[v], h = st.party[Number(b.dataset.t)], s = gStats(h); if (!(st.bag[v] > 0) || h.hp <= 0) return toast("使えない"); st.bag[v]--; if (it.heal) h.hp = Math.min(s.hp, h.hp + it.heal); if (it.mp) h.mp = Math.min(s.mp, h.mp + it.mp); sfx("ok"); gSave(true); return gRenderPanel(); }
  if (k === "eq") { const h = st.party[Number(b.dataset.t)], e = GEQUIP[v], old = h.eq[e.slot]; if (!(st.gear[v] > 0)) return; st.gear[v]--; if (old) st.gear[old] = (st.gear[old] || 0) + 1; h.eq[e.slot] = v; const s = gStats(h); h.hp = Math.min(h.hp, s.hp); h.mp = Math.min(h.mp, s.mp); sfx("ok"); gSave(true); return gRenderPanel(); }
  if (k === "save") return gSave();
}
function gKey(e) {
  if (!G || !G.open) return;
  const map = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right" };
  if (map[e.key]) { e.preventDefault(); if (e.type === "keydown") G.held = map[e.key]; else if (G.held === map[e.key]) G.held = null; return; }
  if (e.type !== "keydown") return;
  if (e.key === "z" || e.key === "Enter" || e.key === " ") { e.preventDefault(); if (G.mode === "walk") gInteract(); else if (G.mode === "talk") { const n = G.talk.nodes[G.talk.i]; if (n && !n.choice) gTalkNext(); } else if (G.mode === "battle" && G.B && G.B.msg) { if (G.B.phase === "result") G.B.resultNext(); else { clearTimeout(G.B.timer); gPlayMsgs(); } } }
  if (e.key === "x" || e.key === "Escape") { if (G.mode === "walk") gOpenMenu(); else if (G.mode === "menu" || G.mode === "shop") { G.mode = "walk"; gRenderPanel(); } }
}

/* ---------- 開く・閉じる ---------- */
function gOpen(fresh) {
  gLoadImages();
  if (!document.getElementById("game")) {
    const d = document.createElement("div"); d.id = "game"; d.className = "game";
    d.innerHTML = `<div class="g-top"><b id="gMapName"></b><span id="gGold"></span><button type="button" id="gClose" aria-label="とじる">✕</button></div>
      <div class="g-stage"><canvas id="gCanvas" width="${GV.W * GV.TS}" height="${GV.H * GV.TS}"></canvas><div id="gOver" class="g-over"></div></div><div id="gPanel" class="g-panel"></div>`;
    document.body.append(d);
    d.addEventListener("click", gClick);
    const pad = e => { const b = e.target.closest("[data-dir]"); if (!b || !G) return; e.preventDefault(); G.held = b.dataset.dir; b.setPointerCapture && b.setPointerCapture(e.pointerId); };
    d.addEventListener("pointerdown", pad);
    for (const ev of ["pointerup", "pointercancel", "pointerleave"]) d.addEventListener(ev, e => { if (e.target.closest && e.target.closest("[data-dir]") && G) G.held = null; });
    d.addEventListener("keydown", e => { if (e.target.dataset && e.target.dataset.g === "next" && (e.key === "Enter")) { e.preventDefault(); gTalkNext(); } });
    $("gClose").onclick = gClose;
    addEventListener("keydown", gKey); addEventListener("keyup", gKey);
  }
  document.getElementById("game").hidden = false; document.body.classList.add("g-lock");
  const saved = fresh ? null : gLoad();
  G = { st: saved || gNewGame(), open: true, mode: "walk", cleared: [...((S.rpg && S.rpg.cleared) || [])] };
  G.lastSave = saved ? JSON.parse(JSON.stringify(saved)) : null;
  gEnterMap(G.st.map, G.st.x, G.st.y, G.st.dir); gRenderPanel(); gOver();
  requestAnimationFrame(gLoop);
  if (!saved) setTimeout(() => gScene("p0_station"), 300); else if (G.pendingScene) setTimeout(gAfterWarp, 300);
}
function gClose() {
  if (G) { if (G.mode === "battle") { if (!G.closeOk) { G.closeOk = true; toast("戦闘中。もう一度 ✕ を押すと、この戦闘はなかったことにしてとじる"); setTimeout(() => { if (G) G.closeOk = false; }, 3000); return; } } gSave(true); G.open = false; }
  const d = document.getElementById("game"); if (d) d.hidden = true; document.body.classList.remove("g-lock"); G = null; renderRPG();
}

/* RPGの英文に出てくる単語の意味（自動生成：site/tools/make_gloss.js。辞書はパブリックドメインの EJDict-hand） */
const RPG_GLOSS = {"abandoned":["見捨てられた"],"able":["できる"],"abyss":["底知れぬほど深いもの・奈落"],"accepted":["一般に認められた・受け入れられた"],"accident":["偶然・偶発"],"according":["従って"],"actually":["実際に・現に"],"add":["1'を'合計する"],"added":["1'を'合計する","add"],"adjusts":["…'を'調節する;…'を'合わせ…","adjust"],"admitted":["認められた;明白な"],"admitting":["…'を'入れる・‘に'入ることを…","admit"],"afraid":["恐れて・こわがって"],"afternoon":["午後"],"age":["年齢・寿命;年齢"],"ago":["…前に"],"ahead":["前方に・前に"],"air":["空気・大気"],"alarm":["警報;警報器"],"alive":["生きている"],"allowed":["'を'許す・‘に'許可を与える","allow"],"almost":["ほとんど・たいてい"],"alone":["ひとりで・一つで"],"along":["…をたどって・…に沿って"],"amaryllis":["アマリリス"],"amazing":["驚くべき・びっくりさせるような"],"among":["…の間に・に囲まれて"],"ancient":["古代の・大昔の"],"anger":["怒り・立腹"],"angry":["おこった・腹を立てた"],"animals":["動物","animal"],"another":["もう一つの・もう一人の"],"answer":["答え・回答"],"answered":["答え・回答","answer"],"answers":["答え・回答","answer"],"any":["いくらかの・何か"],"anything":["何か;何も・どんなことも"],"apart":["離れて・隔って;離れて"],"apologies":["わび・謝罪;言い訳","apology"],"apologized":["わびる・あやまる;言い訳する","apologize"],"appear":["姿を現す・出現する"],"appeared":["姿を現す・出現する","appear"],"appears":["姿を現す・出現する","appear"],"apprentice":["徒弟・年季奉公人"],"approach":["‘に'近づく・接近する"],"approached":["‘に'近づく・接近する","approach"],"arches":["おもな・主要な","arch"],"archway":["アーチの下の通路"],"argue":["議論する・論争する"],"argued":["議論する・論争する","argue"],"argument":["論争・口論"],"arm":["武器・兵器"],"armor":["よろい・よろいかぶと"],"arms":["兵器・武器"],"around":["…の周りに・…の周囲に"],"arrive":["着く・到着する"],"arrived":["着く・到着する","arrive"],"ash":["西洋トネリコの木"],"asleep":["眠って;永眠して"],"aster":["アスター・エゾギク"],"astray":["迷って"],"attack":["…'を'襲う・攻撃する;…'を'…"],"attacking":["…'を'襲う・攻撃する;…'を'…","attack"],"attacks":["…'を'襲う・攻撃する;…'を'…","attack"],"authors":["著者・作者","author"],"awaits":["…'を'待つ","await"],"awake":["…‘の'目をさまさせる・'を'起…"],"axe":["おの・まさかり"],"azure":["空色の;青空の"],"baby":["赤ん坊・赤ちゃん"],"badly":["悪く・まずく"],"bag":["袋"],"bah":["ふふん"],"bait":["餌・えさ"],"baked":["'を'焼く・焼いて料理する","bake"],"baker":["パン屋・パン焼き職人"],"ball":["～と性交する"],"bandage":["包帯"],"bandages":["包帯","bandage"],"banner":["旗・軍旗"],"bare":["裸の・おおいのない;露出した"],"barely":["かろうじて・やっと[…する]"],"bares":["棒;棒状の物","bar"],"basket":["かご・バスケット"],"bat":["'を'ぱちくりする"],"beach":["浜辺"],"bear":["'を'産む"],"beard":["あごひげ"],"beast":["動物・四足獣;けもの"],"beating":["打つこと;むち打ち"],"beats":["…'を'たたく・打つ","beat"],"beautiful":["美しい・きれいな"],"became":["《become+名」なる","become"],"because":["…だから・…ゆえに"],"become":["《become+名」なる"],"becomes":["《become+名」なる","become"],"bed":["ベット・寝台"],"beetle":["出っぱっている・突き出る"],"beggars":["こじき","beggar"],"beginning":["初る・最初"],"behind":["…の後ろに・の陰に[隠れて]"],"believe":["'を'信じる・信用する"],"believed":["'を'信じる・信用する","believe"],"believes":["'を'信じる・信用する","believe"],"believing":["'を'信じる・信用する","believe"],"bell":["鐘・釣り鐘;鈴"],"belong":["所有である"],"belonged":["所有である","belong"],"bench":["ベンチ・長いす"],"beneath":["…の下に"],"beside":["…のそばに・のわきに"],"beyond":["…を越えて・の向こうに"],"bicycle":["自転車"],"bird":["鳥"],"birthday":["誕生日"],"black":["黒い・黒色の"],"blackboard":["黒板"],"blade":["刃・刀身"],"blamed":["'を'非難する・とがめる;'を'…","blame"],"blank":["白紙の;空白の・書き入れていない"],"blanket":["毛布"],"blinked":["まばたきする","blink"],"blizzard":["雪あらし"],"blocked":["かたまり","block"],"blocks":["かたまり","block"],"bloom":["花"],"blow":["強打・打撃"],"blue":["青い・あい色の"],"boar":["雄ブタ"],"board":["板"],"boat":["小型の船・小舟"],"boatman":["貸しボート屋"],"body":["身体・肉体"],"boiling":["沸騰・煮込み"],"bone":["骨"],"boo":["ブー・バァー"],"book":["本・書物"],"bookmark":["しおり"],"books":["本・書物","book"],"bored":["高潮・潮津波","bore"],"boring":["穴をあけること・穿孔;ボーリング"],"born":["bear1の過去分詞"],"borrowed":["…'を'借りる","borrow"],"boss":["装飾的な突起・盛り上げ装飾"],"bottle":["びん;1びんの量"],"bottom":["底"],"bounces":["はずむ・はる返る","bounce"],"bow":["先端部;へさき・機取"],"bowed":["頭を下げた・うなだれた"],"bows":["先端部;へさき・機取","bow"],"box":["ツゲ"],"boxes":["ツゲ","box"],"braided":["組みひも・さなだひも;リボン","braid"],"branch":["枝"],"branches":["枝","branch"],"brave":["勇敢な・勇ましい"],"bread":["パン・食パン"],"break":["…'を'壊す・割る"],"breakfast":["朝食"],"breaking":["…'を'壊す・割る","break"],"breath":["息・呼吸;UC〉1回の吸気"],"breathe":["呼吸する・息をする"],"breathing":["呼吸;一息"],"breeze":["微風・そよ風・軟風"],"bridge":["ブリッジ"],"bright":["輝いている・びかびかの"],"brighter":["輝いている・びかびかの","bright"],"brightest":["輝いている・びかびかの","bright"],"brilliant":["光り輝く;明るい"],"broke":["…'を'壊す・割る","break"],"broken":["…'を'壊す・割る","break"],"brute":["けもの・動物"],"bubble":["あわ・あぶく"],"bubbles":["あわ・あぶく","bubble"],"built":["'を'組み立てる・造る","build"],"bull":["…'を'押し進める"],"bumped":["衝突;ごつんと当たること","bump"],"bunny":["ウサちゃん"],"burden":["折り返し"],"burn":["小川"],"burned":["小川","burn"],"burning":["燃えている・焼けている"],"burns":["小川","burn"],"burrowed":["穴","burrow"],"burst":["破裂する・爆発する"],"bursts":["破裂する・爆発する","burst"],"bushes":["低木","bush"],"business":["職業・商売;任務"],"button":["ボタン"],"buy":["…'を'買う"],"buzzing":["ブンブンいう音","buzz"],"cake":["ケーハ・洋菓子"],"calling":["呼ぶこと・叫ぶこと"],"calm":["穏やかな・静かな;穏やかな"],"camel":["ラクダ"],"canal":["運河"],"candle":["ろうそく"],"candles":["ろうそく","candle"],"cannon":["昔の砲台に取りつけた)大砲"],"cannot":["can notの結合した形"],"cap":["帽子・制帽"],"capital":["柱頭"],"captain":["長・かしら"],"card":["厚紙でできた"],"cards":["厚紙でできた","card"],"care":["心配・気がかり"],"careful":["注意深い・慎重な"],"carefully":["注意深く・気をつけて"],"carriage":["四輪馬車"],"carried":["…'を'運ぶ・運搬する","carry"],"carries":["…'を'運ぶ・運搬する","carry"],"carrot":["ニンジン"],"carry":["…'を'運ぶ・運搬する"],"carrying":["…'を'運ぶ・運搬する","carry"],"cart":["二輪車・荷馬車"],"carved":["…'を'刻んで作る・彫る","carve"],"cast":["…'を'投げる・ほうる"],"castle":["城"],"cat":["猫;ネコ科の動物"],"catch":["…'を'捕らえる・捕まえる・'を…"],"catches":["…'を'捕らえる・捕まえる・'を…","catch"],"caterpillar":["ケムシ・イモムシ"],"cats":["猫;ネコ科の動物","cat"],"caught":["…'を'捕らえる・捕まえる・'を…","catch"],"cave":["ほら穴・横穴"],"caves":["ほら穴・横穴","cave"],"ceiling":["天井"],"cellar":["地下室食料貯蔵室・穴蔵;ぶどう酒…"],"center":["中心・中央"],"central":["中心の・中央の"],"centuries":["1世紀・100年間","century"],"certain":["碓信している・信じて疑わない"],"chalk":["チョーク・白墨"],"chamber":["部屋;寝室"],"chance":["偶然・偶然のでき事;運"],"change":["…'を'変える・改める"],"changed":["…'を'変える・改める","change"],"chapter":["章"],"charcoal":["炭・木炭;木炭鉛筆"],"charge":["費用;料金・請求代金"],"charges":["費用;料金・請求代金","charge"],"charm":["魅力;女の魅力"],"check":["阻止・尻い止めること"],"cheeks":["ほお","cheek"],"cherry":["サクランボ"],"chest":["大箱・ひつ"],"chestnut":["クリの実・クリの木;クリ材"],"choice":["選択・えり好み"],"choke":["…'を'息を止める・'を'窒息さ…"],"choose":["'を'選択する・選ぶ"],"chose":["'を'選択する・選ぶ","choose"],"cinder":["燃えがら;消し炭"],"circle":["円"],"circles":["円","circle"],"citizen":["国民・公民"],"city":["都市・都会"],"clanking":["ガチッという音","clank"],"class":["種類・類"],"classroom":["クラスルーム・教室"],"clatter":["ガチャガチャという音"],"claws":["かぎづめ;かぎづめのある足","claw"],"clay":["粘土;泥土"],"clear":["晴れた;明るい"],"cleared":["晴れた;明るい","clear"],"clearly":["はっきりと・明白に"],"clenched":["'を'くいしばる・'を'固く握り…","clench"],"clicks":["カチリという音","click"],"cliff":["がけ・絶壁"],"climbed":["…'を'よじ登る・登る","climb"],"climbing":["登る・はい登る"],"climbs":["…'を'よじ登る・登る","climb"],"cloak":["そでなし外とう・マント"],"cloaks":["そでなし外とう・マント","cloak"],"clock":["靴下の横につけた刺しゅう飾り"],"clockwork":["時計仕掛け・ぜんまい仕掛け"],"closely":["ぴったりと・きっちりと"],"cloth":["布・生地"],"clothes":["衣服・着物"],"cloud":["雲"],"clouds":["雲","cloud"],"coals":["石炭;石炭;石炭の小塊","coal"],"coat":["コート・オーバー"],"cocoon":["まゆ"],"coiled":["輪・うず巻き","coil"],"coils":["輪・うず巻き","coil"],"coin":["硬貨;貨幣・硬貨"],"collapsed":["つぶれる・陥没する","collapse"],"collect":["短い祈祷文"],"collecting":["短い祈祷文","collect"],"collects":["短い祈祷文","collect"],"color":["色・色採"],"colors":["色・色採","color"],"comforting":["…'を'慰める・元気づける","comfort"],"compass":["羅針盤"],"complain":["不平を言う・泣きごとを言う"],"complained":["不平を言う・泣きごとを言う","complain"],"complete":["全部の・完備した"],"completely":["完全に・全く"],"conductor":["車掌"],"confuse":["'を'混同する・取り違える"],"confused":["困惑した・まごついた"],"connected":["連結した"],"constantly":["絶えず・しきりに"],"cookbook":["料理の本"],"cooked":["料理人・コック","cook"],"cookie":["クッキー"],"cool":["涼しい・ひんやりとする"],"cooled":["涼しい・ひんやりとする","cool"],"coral":["サンゴ"],"corner":["かど・すみ"],"corridor":["廊下"],"corridors":["廊下","corridor"],"costs":["‘が'かかる・'を'要する","cost"],"cotton":["綿・綿花"],"coughed":["せき・せき払","cough"],"count":["伯爵"],"counting":["伯爵","count"],"couple":["2個"],"courage":["勇気・度胸"],"course":["進路・道筋"],"cover":["…‘の'表面をおおう・'を'包む"],"covered":["おおいのある;屋根のある"],"coward":["おくびょう者;ひきょう者"],"crab":["カニ;カニの肉・巻き揚げ機・気む…"],"crack":["割れ目・ひび"],"cracked":["砕けた・割れ目のはいった"],"crackled":["パチパチと音をたてる","crackle"],"crackling":["パチパチ音をたてること"],"cracks":["割れ目・ひび","crack"],"crashes":["ガラガラ・ドシン","crash"],"crawled":["はう・はって進む","crawl"],"crawls":["はう・はって進む","crawl"],"creaking":["キーキー鳴る・きしる","creak"],"creature":["生物・動物"],"crew":["おんどりのかん高い鳴き声","crow"],"cried":["泣く・涙を流す","cry"],"crimson":["深紅色より濃く暗い赤色)"],"critical":["評論の・批評の"],"croaking":["カーカーという鳴き声;しわがれ声","croak"],"croaks":["カーカーという鳴き声;しわがれ声","croak"],"crooked":["曲がった・ゆがんだ;腰の曲がった"],"crossed":["交差した"],"crow":["おんどりのかん高い鳴き声"],"crown":["王冠・王位・統治権;君主"],"crowns":["王冠・王位・統治権;君主","crown"],"crumbled":["…'を'粉々にくずす","crumble"],"crushing":["…'を'押しつぶす・ぺしゃんこに…","crush"],"cry":["泣く・涙を流す"],"crying":["叫ぶ・泣き叫ぶ;泣く"],"crystal":["水晶"],"crystals":["水晶","crystal"],"curiously":["物珍しそうに・好奇心を持って"],"curled":["巻き毛カール;巻き毛の髪","curl"],"curls":["巻き毛カール;巻き毛の髪","curl"],"curry":["'を'くしで手入れする"],"curse":["…'を'のろう;…'を'ののしる…"],"curtain":["カーテン・窓掛け"],"cut":["…'を'切る・傷つける"],"cute":["かわいい・気のきいた"],"dad":["おとうちゃん"],"dam":["母親・雌親"],"damage":["損害・損傷"],"dances":["踊る・舞う","dance"],"dancing":["踊る・舞う","dance"],"danger":["危険・おそれ"],"dangerous":["危険な・危ない;危害を加える"],"dare":["あえて…る"],"darkness":["暗さ・やみ"],"data":["資料・事実;情報"],"dated":["時代遅れの"],"daughter":["娘"],"decide":["'を'解決する"],"decided":["明白な・決定的な"],"deck":["デッキ・甲板"],"decree":["法令・布告"],"deep":["深い"],"deeper":["深い","deep"],"deepest":["深い","deep"],"deeply":["深く"],"defeat":["'を'負かす・打ち破る"],"defeated":["'を'負かす・打ち破る","defeat"],"defend":["…'を'守る・保護する"],"deflated":["‘の'空気を抜く・'を'すぼませ…","deflate"],"deliver":["'を'配達する・届ける;'を'伝…"],"demands":["…‘を'求める・せがむ","demand"],"demon":["悪霊;悪魔"],"depends":["頼る・依存する","depend"],"depths":["深さ;奥行き","depth"],"descended":["由来した・子孫で"],"describing":["…‘を'描写する・‘の'特徴を述…","describe"],"deserted":["人が住まない・人が通らない"],"deserves":["‘に'値する・‘を'受ける価値が…","deserve"],"designed":["{C}略図・見取り図","design"],"desk":["机・勉強机"],"desks":["机・勉強机","desk"],"destroyed":["…‘を'破壊する・打ち壊す","destroy"],"diary":["日記・日記帳"],"died":["さい・さいころ","die"],"difference":["違い・相違点"],"different":["異なった・違う"],"differently":["異なって・違って"],"dig":["‘を'掘る"],"digging":["掘ること・採掘"],"dim":["薄暗い・ほの暗い"],"dinner":["主要な食事・正餐;夕食"],"direction":["方向・方角;方面"],"directions":["方向・方角;方面","direction"],"dirt":["不潔な物・汚物;泥"],"disappear":["見えなくなる・消える"],"disappeared":["見えなくなる・消える","disappear"],"disappears":["見えなくなる・消える","disappear"],"disobeyed":["‘に'服従しない・違反する","disobey"],"dissolved":["…‘を'溶かす・溶液にする","dissolve"],"disturbing":["…‘を'かき乱す・騒がしくする","disturb"],"dives":["頭から飛び込む","dive"],"dog":["犬"],"doll":["人形"],"dome":["丸屋根・丸天井"],"donated":["…‘を'寄贈する・寄付する","donate"],"dough":["練り粉・こね粉"],"downstairs":["階下へ・下の階へ"],"dozens":["ダース・12個の組","dozen"],"drag":["‘を'引きずる"],"dragon":["リュウ・竜"],"drake":["雄ガモ"],"draw":["…‘を'引く・引っぱる"],"drawer":["引き出し"],"drawing":["線で描くこと・線描"],"drawings":["線で描くこと・線描","drawing"],"drawn":["…‘を'引く・引っぱる","draw"],"draws":["…‘を'引く・引っぱる","draw"],"dream":["夢"],"dreamed":["夢","dream"],"dress":["…‘に'服を着せる・‘を'装う"],"drew":["…‘を'引く・引っぱる","draw"],"dried":["乾いた・乾燥した","dry"],"drifted":["漂流・流されること","drift"],"drifts":["漂流・流されること","drift"],"driftwood":["流木・漂流木"],"drill":["雲斎織り"],"drinking":["飲むこと"],"dripped":["したたる・しずくを垂らす","drip"],"driver":["追う人・牛追い"],"drool":["よだれを垂らす・よだれが出る"],"drooped":["垂れ下がる・うなだれる","droop"],"drop":["したたる・垂れる"],"dropped":["したたる・垂れる","drop"],"drops":["したたる・垂れる","drop"],"drown":["…‘を'溺死させる"],"drum":["太鼓・ドラム"],"dry":["乾いた・乾燥した"],"dryad":["ドリュアス"],"due":["支払われるべき・支払期日が来てい…"],"dug":["乳房・乳首"],"dust":["ちり・ほこり"],"dusting":["ちり・ほこり","dust"],"dusty":["ほこりっぽい・ほこりだらけの"],"dwarf":["こびと・一寸法師"],"dye":["染料"],"dyed":["染料","dye"],"ears":["穂","ear"],"earth":["地球"],"easily":["容易に;すらすらと;気楽に"],"east":["東;東方・東部"],"easy":["容易な・骨の折れない"],"echo":["反響[音];こだま・山びこ"],"echoed":["反響[音];こだま・山びこ","echo"],"edge":["縁・端;背"],"eel":["ウナギ"],"effect":["結果"],"either":["どちらかの;どちらでも・どちらの…"],"elder":["長老"],"elephant":["ゾウ"],"eleven":["11;11を表す記号"],"embarrassed":["‘の'まごつかせる・困惑させる","embarrass"],"embarrassing":["まごつかせる・困惑させる"],"ember":["燃えさし"],"embers":["燃えさし","ember"],"emerald":["エメラルド"],"emerges":["出てくる・現れる","emerge"],"empty":["からの・中に何もない"],"ending":["終り・終了;結末"],"endings":["終り・終了;結末","ending"],"enemies":["敵","enemy"],"engine":["エンジン・発動機"],"enjoy":["‘を'楽しむ"],"enormous":["巨大な・ばく大な"],"enough":["不足のない・十分な"],"entire":["全体の・全部の"],"entirely":["全く・すっかり"],"entrance":["‘を'うっとりさせる・恍惚とさせ…"],"envelope":["封筒"],"epilogue":["納め口上・エピローグ"],"erase":["‘を'ふいて消す・削除する"],"erased":["‘を'ふいて消す・削除する","erase"],"erasing":["‘を'ふいて消す・削除する","erase"],"escape":["逃げ出す・脱走する"],"escaped":["逃げ出す・脱走する","escape"],"evening":["夕方・夕刻"],"events":["でき事・事件;行事","event"],"everyone":["すべての人・万人"],"everywhere":["至る所に"],"evolved":["‘を'徐々に発展させる","evolve"],"exact":["正確な・きっかりの;そのままの"],"exactly":["正確に・きちんと"],"exam":["試験"],"exams":["試験","exam"],"except":["…を除いて・のほかは"],"excuse":["‘を'許す・認める"],"existed":["存在する・実在する","exist"],"exit":["退場する"],"expected":["…‘を'予期する・予想する","expect"],"expensive":["費用のかかる・高価な"],"explained":["…‘を'説明する・はっきりさせる…","explain"],"exploring":["‘を'探検する・実地調査する","explore"],"extra":["余分の;臨時の・特別の"],"faceless":["特徴のない・個性のない"],"fade":["衰える・弱くなる;しぼむ"],"faded":["しおれた色・色あせた"],"fading":["つかの間の熱中;一時的流行","fad"],"fail":["失敗する・しくじる;落第する"],"failed":["失敗する・しくじる;落第する","fail"],"failure":["失敗・不成功"],"faint":["かすかな・ぼんやりした"],"faintly":["かすかに・ぼんやりと"],"fairy":["妖精"],"fall":["秋"],"fallen":["秋","fall"],"falling":["秋","fall"],"falls":["秋","fall"],"familiar":["よく知られている;見慣れた・聞き…"],"fang":["きば・犬歯"],"far":["遠くに・遠くへ"],"fast":["断食・絶食"],"faster":["断食・絶食","fast"],"fault":["欠点・短所"],"favorite":["気に入りの;得意の"],"feeling":["感覚・触覚"],"feet":["足;足状の部分","foot"],"fell":["高地・岩山"],"festival":["祭り・祝い"],"fever":["熱・発熱"],"field":["野原・[牧]草地;田;畑;田野"],"fifteen":["15;15記号"],"fifteenth":["第15の・15番目の"],"fifty":["50;50記号"],"fight":["戦う・格闘する"],"fighting":["戦闘;好戦的な 戦い・戦闘;  …"],"figure":["数字・アラビア数字;数量"],"figures":["数字・アラビア数字;数量","figure"],"filled":["‘を'いっぱいにする・満たす","fill"],"fills":["‘を'いっぱいにする・満たす","fill"],"final":["最終の・最後の"],"finally":["最後に"],"fine":["りっぱな・みごとな;けっこうな.…"],"fingers":["指","finger"],"finish":["…終える・済ます"],"finished":["仕上がった・完成した"],"fire":["火・炎"],"fireflies":["ホタル","firefly"],"fish":["{C}魚;魚類"],"fishing":["魚取り・漁業"],"fists":["握りこぶし・げんこつ","fist"],"fix":["…‘を'固定する・取り付ける"],"flake":["薄片・一片;一片"],"flame":["炎"],"flames":["炎","flame"],"flapped":["はためく","flap"],"flash":["ひらめき・ぴかっと光ること;閃光"],"flashed":["ひらめき・ぴかっと光ること;閃光","flash"],"flashes":["ひらめき・ぴかっと光ること;閃光","flash"],"fled":["逃げる","flee"],"flew":["抜け目のない・はしこい","fly"],"flicker":["ゆらめく・ちらちらする"],"flickered":["ゆらめく・ちらちらする","flicker"],"flickers":["ゆらめく・ちらちらする","flicker"],"flipped":["フリップ","flip"],"floated":["浮く・浮かぶ","float"],"floating":["浮かんでいる・浮いている"],"floats":["浮く・浮かぶ","float"],"flooded":["洪水・大水;はんらん","flood"],"floods":["洪水・大水;はんらん","flood"],"floor":["床"],"flowed":["流れる","flow"],"flower":["花;草花"],"flowers":["花;草花","flower"],"fluff":["けば・綿毛"],"fluttered":["ぱたぱたする・はためく","flutter"],"flutters":["ぱたぱたする・はためく","flutter"],"fly":["抜け目のない・はしこい"],"foe":["敵・かたき;相手"],"foes":["敵・かたき;相手","foe"],"fog":["霧・もや"],"folded":["囲い・おり","fold"],"folks":["人々","folk"],"follow":["…‘の'後について行く;…‘の'…"],"followed":["…‘の'後について行く;…‘の'…","follow"],"follows":["…‘の'後について行く;…‘の'…","follow"],"foot":["足;足状の部分"],"forced":["強いられた・強制的な"],"forest":["森林・山林"],"forever":["永久に・永遠に"],"forget":["忘れる"],"forgets":["忘れる","forget"],"forgetting":["忘れる","forget"],"forgive":["‘を'許す・大目に見る"],"forgot":["忘れた"],"forgotten":["忘れられた"],"fortune":["運・運勢"],"forty":["40;40の記号"],"forward":["前方へ・前方に"],"fought":["戦う・格闘する","fight"],"founders":["鋳物師","founder"],"fountain":["泉;水源"],"fourth":["第4の・4番目の"],"fox":["キツネ・雄ギツネ"],"framed":["骨組み","frame"],"free":["自由な・自由の身の"],"freezing":["凍るように寒い・氷混じりの"],"fresh":["新鮮な・生きのいい"],"frog":["フロッグ"],"front":["前面・表;正面;最前部"],"frost":["霜;霜が降りること"],"frosted":["霜;霜が降りること","frost"],"froze":["凍る;冷凍される","freeze"],"fuel":["燃料;燃料"],"fully":["十分に・完全に"],"fun":["楽しみ・慰み"],"funny":["おかしい"],"fur":["毛皮"],"furious":["怒り狂った"],"further":["もっと遠い・さらに先の"],"gained":["…‘を'得る・手に入れる","gain"],"game":["かたわの・不具の"],"games":["魅力的な脚・すんなりした脚","gam"],"gaps":["割れ目・すき間","gap"],"garden":["庭・庭園"],"gardener":["植木屋・庭師"],"gardens":["庭・庭園","garden"],"gargoyle":["屋根の雨水の落とし口"],"gate":["門"],"gatekeeper":["門番・門衛"],"gates":["ピストル・はじき","gat"],"gathered":["‘を'集める・集合させる","gather"],"gear":["歯車・ギヤ"],"gears":["歯車・ギヤ","gear"],"generations":["同時代の人人・[同]世代","generation"],"generously":["気前よく・物惜しみせず"],"gentle":["優しい・物柔らかな"],"gently":["優しく・親切に"],"ghost":["幽霊・亡霊"],"giant":["大男;巨人"],"gift":["贈り物・寄贈品"],"giggled":["くすくす笑う・忍び笑いする;くす…","giggle"],"giggling":["くすくす笑う・忍び笑いする;くす…","giggle"],"glacier":["氷河"],"glass":["ガラス"],"glittering":["きらきら光る"],"gloss":["注釈・解説"],"glow":["赤々と燃える"],"glowed":["赤々と燃える","glow"],"glowing":["白熱した・まっかに熱した"],"glows":["赤々と燃える","glow"],"goblin":["人に害やいたずらを働く奇怪な姿の…"],"gold":["金・黄金"],"golden":["金の・金製の"],"goodness":["優秀さ・質のよさ"],"graduation":["卒業"],"graduations":["卒業","graduation"],"grandfather":["祖父"],"grandma":["おばあちゃん"],"grandpa":["おじいちゃん"],"grandson":["孫息子"],"granted":["‘を'かなえる・聞き入れる","grant"],"grass":["草;牧草;イネ科の植物"],"grate":["…‘を'おろす"],"grateful":["感謝している・恩を感じている"],"gray":["灰色の・ねずみ色の"],"green":["緑の・緑色の"],"grew":["成長する・育つ","grow"],"grid":["格子;焼き網"],"grief":["深い悲しみ・悲嘆"],"grieved":["悲しむ・嘆く","grieve"],"griffin":["グリフィン"],"grinning":["歯を見せて[にやりと]笑う","grin"],"groans":["うなり声・うめき声","groan"],"ground":["‘を'ひく・細かく砕く","grind"],"grow":["成長する・育つ"],"grown":["成長する・育つ","grow"],"grows":["成長する・育つ","grow"],"grumpy":["むっつりとした・気楠しい"],"guard":["見張り・番人;歩哨"],"guarded":["用心深い・慎重な"],"guardian":["保護者・監視人"],"guarding":["見張り・番人;歩哨","guard"],"guards":["見張り・番人;歩哨","guard"],"gulp":["‘を'急いでごくりと飲む・ぐっと…"],"gurgle":["ゴボゴボ流れ出る・ドクドク流れる"],"gust":["突風"],"guy":["男・やつ"],"hair":["毛;毛"],"haired":["毛;毛","hair"],"half":["半分・2分の1;約半分"],"halfway":["中間の"],"hall":["会館・公会堂"],"halls":["会館・公会堂","hall"],"hammer":["金づち・ハンマー"],"handwriting":["肉筆・手書き"],"happen":["恐らく"],"happened":["恐らく","happen"],"happening":["事件・でき事"],"happens":["恐らく","happen"],"harbor":["港"],"hard":["堅い・堅固な"],"hardened":["堅くなった・心を堅くした;無情の…"],"harder":["堅い・堅固な","hard"],"harmless":["無害の"],"harmony":["調和;一致・和合;調和"],"harvest":["収穫・取り入れ"],"hat":["帽子"],"hated":["帽子","hat"],"he'd":["he had; he would…"],"he'll":["he will; he shal…"],"he's":["he is・he hasの短縮形"],"heading":["表題・見出し"],"heal":["‘を'直す"],"healing":["‘を'直す","heal"],"heap":["山・塊"],"heart":["心臓;胸"],"heartbeat":["心臓の鼓動"],"hearts":["心臓;胸","heart"],"heat":["発情・金・銭・緊迫、プレッシャー…"],"heaviest":["重い・重量のある","heavy"],"heavily":["重く・どさりと"],"heavy":["重い・重量のある"],"hedgehog":["ハリネズミ"],"helmet":["ヘルメット・鉄かぶと"],"helping":["助力・手助け"],"helplessly":["どうすることもできず・頼るものも…"],"herald":["使者"],"herb":["草・草本"],"here's":["here isの短縮形"],"hermit":["世捨て人・隠者"],"hero":["英雄・勇士"],"hesitate":["ためらう・ちゅうちょする"],"hey":["おや・おい"],"hid":["皮","hide"],"hidden":["隠された・隠れた"],"hide":["皮"],"hiding":["むちで打つこと"],"hills":["丘・小山","hill"],"hisses":["シュッと音をたてる","hiss"],"hissing":["シュッと音をたてる","hiss"],"history":["歴史;歴史学"],"hit":["‘を'打つ・なぐる"],"holding":["しっかり握ること・保持"],"hole":["穴・割れ目;破れ穴"],"holes":["穴・割れ目;破れ穴","hole"],"hollow":["うつろな・空洞"],"hollows":["うつろな・空洞","hollow"],"homesick":["ホームショクの・自分の家をなつか…"],"honest":["正直な・信頼できる"],"hook":["掛けくぎ;留め金・ホック"],"hop":["ホップ"],"hope":["…‘を'望む・期待する"],"hopeless":["希望を失った"],"hopped":["ホップ","hop"],"hops":["ホップ","hop"],"horizon":["地平線・水平線"],"horn":["角;触角;耳"],"horns":["角;触角;耳","horn"],"hour":["1時間"],"hours":["1時間","hour"],"howls":["遠ぼえする","howl"],"huge":["巨大な・ばく大な;たいへんな"],"hugged":["…‘を'抱き締める;…‘を'ぎゅ…","hug"],"hugs":["…‘を'抱き締める;…‘を'ぎゅ…","hug"],"hum":["ブンブンいう・ブーンと鳴る"],"human":["人間の・人の"],"hummed":["ブンブンいう・ブーンと鳴る","hum"],"hums":["ブンブンいう・ブーンと鳴る","hum"],"hung":["…‘を'掛ける・下げる","hang"],"hunt":["‘を'狩る・‘を'狩る"],"hunts":["‘を'狩る・‘を'狩る","hunt"],"hurry":["急ぐ・あわてて行く"],"hurt":["‘に'苦痛を与える;‘に'けがを…"],"hurting":["‘に'苦痛を与える;‘に'けがを…","hurt"],"hurts":["‘に'苦痛を与える;‘に'けがを…","hurt"],"husband":["夫"],"ice":["氷"],"ideas":["考え・思考;考えること","idea"],"idiot":["白痴"],"image":["像・映像"],"images":["像・映像","image"],"imitates":["…‘を'見習う・手本にする","imitate"],"imp":["小悪魔;悪魔の子"],"important":["重要な・重大な"],"impossible":["不可能な・できない"],"inches":["インチ","inch"],"ink":["のインク"],"inn":["宿屋"],"inside":["内部・内側;内面"],"instead":["その代りとして・それよりも"],"introduce":["‘を'紹介する・引き合わせる"],"invisible":["目に見えない;見えない"],"iron":["鉄"],"island":["島"],"item":["項目;種目・品目;箇条"],"jade":["玉・ひすい"],"jar":["…‘を'[ガタガタ]震動させる"],"jars":["…‘を'[ガタガタ]震動させる","jar"],"jaws":["あご","jaw"],"jelly":["ゼリー"],"job":["職・勤め口;仕事"],"join":["‘を'つなぐ・結合する;…‘を'…"],"joined":["‘を'つなぐ・結合する;…‘を'…","join"],"jokes":["冗談・笑い話","joke"],"jug":["水入れ・かめ"],"jumped":["跳ぶ・跳躍する","jump"],"jumps":["跳ぶ・跳躍する","jump"],"keeper":["守る人・管理人"],"keys":["岩礁群・砂州","key"],"kids":["‘を'からかう;‘を'だます","kid"],"king":["王"],"kingdom":["王国"],"kings":["王","king"],"kiss":["…‘に'口づけする・キスする"],"kisses":["…‘に'口づけする・キスする","kiss"],"kitchen":["台所・調理場"],"knee":["ひざ・ひざがしら"],"kneeling":["ひざまずく・ひざをつく","kneel"],"knees":["ひざ・ひざがしら","knee"],"knelt":["ひざまずく・ひざをつく","kneel"],"knife":["ナイフ・小刀;包丁;短刀"],"knight":["騎士"],"knowing":["知ったかぶりの・物知り顔の"],"knuckles":["指のつけ根の関節","knuckle"],"labels":["はり札・ラベル;荷札","label"],"ladder":["はしご"],"ladders":["はしご","ladder"],"lads":["若者・少年","lad"],"lake":["深紅色の顔料"],"lamp":["ランプ・灯火"],"land":["陸・陸地"],"landed":["土地を所有する"],"lands":["陸・陸地","land"],"language":["言語・言葉"],"lantern":["ランタン"],"lanterns":["ランタン","lantern"],"late":["遅れた・遅い"],"laugh":["笑う"],"laughed":["笑う","laugh"],"laughing":["笑っている;笑っているように見え…"],"laughs":["笑う","laugh"],"laughter":["笑い・笑い声"],"lava":["溶岩;火山岩"],"lavender":["ラベンダー"],"lay":["俗人の"],"leading":["先導する・先頭の"],"leads":["鉛","lead"],"leaf":["葉"],"leans":["傾く","lean"],"leaps":["ぴょんと飛ぶ・はねる","leap"],"learned":["学問のある・博学な"],"learner":["学習者;初学者"],"learning":["学ぶこと・学習"],"leaves":["葉","leaf"],"led":["leadの過拒・過去分詞"],"legs":["脚","leg"],"length":["長さ"],"less":["もっと少ない・いっそう少ない;も…"],"lesson":["授業・けいこ"],"let's":["let usの短縮形"],"letter":["文字・字"],"letters":["文字・字","letter"],"level":["平らな・水平な"],"librarians":["司書・図書館員","librarian"],"library":["図書館"],"lid":["ふた"],"lies":["うそ・希り","lie"],"lifts":["…‘を'持ち上げる・引き上げる","lift"],"lighter":["はしけ"],"lighthouse":["灯台"],"lightning":["いなずま・雷光"],"limp":["ぐにゃぐにゃの・柔軟な"],"limping":["ぐにゃぐにゃの・柔軟な","limp"],"limps":["ぐにゃぐにゃの・柔軟な","limp"],"line":["‘に'裏を付ける"],"lined":["‘に'裏を付ける","line"],"lines":["‘に'裏を付ける","line"],"lion":["ライオン・しし"],"list":["…‘を'望ム"],"listen":["聞く・耳を澄ます"],"listened":["聞く・耳を澄ます","listen"],"listening":["聞く・耳を澄ます","listen"],"lit":["literature"],"living":["生きている"],"lizard":["トカゲ"],"loading":["荷・積み荷","load"],"locked":["髪のふさ・巻き毛","lock"],"lonely":["ひとりの・孤独の"],"longer":["長たらしく退屈な箇所・だれ場"],"loose":["結んでない・解けている"],"lose":["‘を'失う・なくす"],"losing":["負ける・損をする"],"lost":["‘を'失う・なくす","lose"],"lot":["くじ"],"loud":["大きい・大きな音を出す"],"loudly":["大声で・騒々しく"],"lovers":["誠する人・恋人恋人同士","lover"],"loving":["愛する・愛情深い"],"lowered":["顔をしかめる・まゆをひそめる","lower"],"lowers":["顔をしかめる・まゆをひそめる","lower"],"luck":["運・巡り合わせ"],"lullabies":["子守歌","lullaby"],"lullaby":["子守歌"],"lump":["…‘を'我慢する・じっとこらえる"],"lunch":["昼食"],"lying":["うそ・希り","lie"],"ma'am":["奥様・先生"],"machine":["機械"],"magma":["マグマ)"],"main":["おもな・主要な"],"majesty":["威厳・尊厳;威容"],"mama":["おかあちゃん"],"mane":["たてがみ"],"map":["地図;天体図"],"marches":["国境[地方]・境界[地域]","march"],"margin":["へり・縁"],"margins":["へり・縁","margin"],"mask":["仮面・覆面"],"master":["主人・支配者"],"matched":["匹敵する相手・好敵手","match"],"matching":["匹敵する相手・好敵手","match"],"mattered":["物質・物体","matter"],"maw":["口・のど;食道"],"may":["…かもしれない・たぶん…だろう"],"mean":["中庸・中道"],"meaning":["目的・意義"],"means":["方法・手段"],"meant":["中庸・中道","mean"],"measurement":["測定・測量"],"melody":["美しい音の流れ・快い調べ"],"melted":["溶ける・溶解する","melt"],"memories":["記憶・思い出"],"memory":["記憶・思い出"],"mentioned":["…‘を'簡潔に述べる","mention"],"mercy":["慈悲・寛大"],"message":["伝書・通信"],"middle":["まん中の"],"might":["巨大な力・強い影響力"],"mighty":["強力な・勢力のある"],"milk":["動物が分泌する)乳・牛乳"],"mimic":["‘を'まねてからかう"],"mind":["心・精神"],"miner":["鉱夫・坑夫"],"miners":["鉱夫・坑夫","miner"],"mint":["造幣局"],"miss":["‘を'打ち損なう・‘を'外す"],"missed":["‘を'打ち損なう・‘を'外す","miss"],"mole":["モル・グラム分子"],"moment":["瞬間・瞬時"],"money":["金・金銭;通貨"],"monolith":["一枚石"],"monster":["怪物・化け物"],"monsters":["怪物・化け物","monster"],"months":["月","month"],"moon":["月"],"moonlight":["月光・月明かり"],"morning":["朝・午前"],"moss":["コケ"],"mostly":["たいてい・ほとんど;主として"],"moth":["ガ;イガ"],"mountain":["山"],"mountains":["山","mountain"],"mouth":["口・口腔"],"moving":["動く・動いている"],"mud":["泥;ぬかるみ"],"mumbles":["…‘を'もぐもぐ言う","mumble"],"munching":["…‘を'むしゃむしゃ種べる","munch"],"museum":["博物館;美術館"],"mushroom":["キノコ・食用キノコ"],"must":["…ねばならない・すべきである"],"muttering":["つぶやく","mutter"],"narrowed":["狭い・細い","narrow"],"near":["「ほとんど…・ほぼ…」の意を表す"],"nearby":["すぐ近くの・そばの"],"nearly":["ほとんど・もう少しで"],"neat":["きちんと整った・小ぎれいな"],"neck":["首;首の骨"],"needle":["針・縫い針;かぎ針"],"needles":["針・縫い針;かぎ針","needle"],"neither":["どちらの…も…ない・…のどちらも…"],"neon":["ネオン"],"news":["報道・記事;知らせ"],"nicely":["見事に・気持ちよく;うまく"],"nickname":["あだ名・通り名"],"nights":["夜な夜な・毎晩"],"nobody":["だれも…ない"],"nodded":["うなずく・会釈する","nod"],"noise":["音・物音"],"none":["どれも何も・だれも"],"north":["北;北方"],"note":["覚え書き・控え"],"notebook":["ノート・筆記帳"],"nothing":["何も…ない"],"notice":["人目を引くこと・注意"],"novel":["小説"],"nowhere":["どこにも…ない"],"number":["数・数量"],"object":["物・物体"],"oblivion":["人から忘れられている状態"],"offered":["…‘を'申し出る・すすめる","offer"],"officer":["公務員・役人役員"],"ogre":["人食い鬼"],"oozes":["泥・軟泥","ooze"],"opt":["選ぶ;選ぶ"],"opts":["選ぶ;選ぶ","opt"],"orb":["球・球体"],"order":["命令・指図"],"ordered":["整然とした・規則正しい"],"orders":["命令・指図","order"],"ordinary":["いつもの"],"outside":["外側・外部"],"owe":["…‘を'借りている・借金している"],"owl":["フクロウ"],"owner":["持ち主・所有者"],"owners":["持ち主・所有者","owner"],"pad":["足音を立てずに歩く"],"page":["給仕・ボーイ"],"pages":["給仕・ボーイ","page"],"pain":["苦痛・痛み"],"painful":["痛い・苦痛の"],"painted":["ペンキ・塗料","paint"],"pair":["組・対"],"pale":["などに用いる先のとがった)くい"],"palm":["ヤシ・シュロ"],"papa":["パパ・おとうちゃん"],"paper":["紙"],"parade":["行進・行列;示威行進"],"parents":["親;両親","parent"],"parties":["社交的な集まり・パーティー","party"],"party":["社交的な集まり・パーティー"],"pass":["通り過ぎる・通る"],"passed":["通り過ぎる・通る","pass"],"passenger":["乗客・旅客;船客"],"passengers":["乗客・旅客;船客","passenger"],"past":["過ぎ去った・終わった"],"path":["小道・細道;庭内の道"],"pay":["‘を'支払う;…‘に'支払う"],"peace":["平和"],"peacefully":["平和に;穏やかに・静かに"],"peeks":["こっそりちらっとのぞく","peek"],"perch":["スズキの類"],"perfect":["完全な・欠点のない"],"perhaps":["おそらく・ことによると"],"petal":["花弁・花びら"],"petals":["花弁・花びら","petal"],"phantom":["幽霊・お化け"],"phase":["段階・局面"],"phone":["音・音声単音"],"photo":["写真[photographの短縮…"],"photograph":["写真"],"pick":["「ほじる道具」の意を表す"],"pickaxe":["つるはし"],"picked":["精選された"],"picture":["絵・絵画"],"pictures":["絵・絵画","picture"],"piece":["部分・断片"],"pieces":["部分・断片","piece"],"pig":["豚;子豚"],"pile":["柔らかい毛・綿毛"],"pillar":["柱;記念柱"],"pillars":["柱;記念柱","pillar"],"pine":["やつれる・やせ衰える"],"pink":["ピューンという音を出す"],"pinned":["ピン・留め針・ピンの働きをする物","pin"],"pip":["…‘を'打ち負かす"],"placed":["3着までに入賞する"],"plant":["植物・草木・草"],"planted":["植物・草木・草","plant"],"planting":["植物・草木・草","plant"],"plants":["植物・草木・草","plant"],"platform":["（駅の）ホーム"],"plume":["羽毛羽毛飾り・前立"],"pocket":["ポケット"],"poem":["詩"],"poems":["詩","poem"],"point":["とがった先・先端"],"pointed":["先のとがった・鋭い"],"points":["とがった先・先端","point"],"pokes":["前の縁がひさしのように突き出た婦…","poke"],"pole":["極"],"poles":["政治家","pol"],"pool":["賭け玉突き"],"popped":["ポピュラー音楽","pop"],"pops":["ポピュラー音楽","pop"],"post":["郵便[制度]"],"poured":["‘を'注ぐ・つぐ","pour"],"pouring":["‘を'注ぐ・つぐ","pour"],"prayer":["祈る人"],"precious":["高価な;貴重な・大切な"],"prepare":["‘の'準備をする・用意をする"],"prepares":["‘の'準備をする・用意をする","prepare"],"pretended":["装ったふりをした・偽りの"],"pretty":["きれいな・かわいらしい;きれいな"],"price":["値段・価格"],"priestess":["尼僧"],"princess":["王女・皇女"],"prologue":["序詞・序幕"],"promise":["約束・誓い"],"promised":["約束・誓い","promise"],"promises":["約束・誓い","promise"],"proof":["証拠・証明;証拠となるもの"],"properly":["適切に・妥当に"],"protect":["…‘を'守る・保護する"],"protected":["…‘を'守る・保護する","protect"],"protects":["…‘を'守る・保護する","protect"],"proud":["得意な・誇らしげな"],"proves":["…‘を'証明する","prove"],"puddle":["水たまり"],"puffs":["一吹き;パッと吹き出す音","puff"],"pulled":["‘を'引く・引っ張る","pull"],"pulling":["‘を'引く・引っ張る","pull"],"pulls":["‘を'引く・引っ張る","pull"],"puppet":["操り人形"],"purpose":["目的・目標"],"push":["…‘を'押す・押して動かす"],"pushed":["押し迫られている・窮している"],"queen":["女王"],"quest":["探求・探索"],"question":["質問・問い;疑問文"],"quickly":["速く・すみやかに"],"quiet":["静かな・ひっそりした"],"quietly":["静かに"],"quite":["全く・完全に"],"rabbit":["ウサギ;ウサギ"],"race":["人種;民族"],"rain":["雨・雨降り"],"raised":["…‘を'上げる・持ち上げる;‘を…","raise"],"raises":["…‘を'上げる・持ち上げる;‘を…","raise"],"rang":["鳴る","ring"],"rare":["生焼けの・半煮えの"],"rather":["いくぶん・やや"],"raven":["ワタリガラス・大ガラスよりも大型…"],"reach":["‘に'着く・到着する;‘に'届く"],"reached":["‘に'着く・到着する;‘に'届く","reach"],"reaches":["‘に'着く・到着する;‘に'届く","reach"],"reader":["読者;読書家"],"readers":["読者;読書家","reader"],"reading":["読書"],"ready":["準備ができた・仕上がった"],"really":["実際に・現実に"],"reason":["理由・わけ"],"recall":["…‘を'思い出す・…‘が'思い出…"],"recipe":["作り方・処方"],"recipes":["reciprocal","recip"],"recognize":["…‘を'確かに認める;…‘を'見…"],"recognized":["…‘を'確かに認める;…‘を'見…","recognize"],"record":["記録・記録すること"],"recovered":["‘を'取り戻す・回復する","recover"],"recruits":["‘を'入れる・募る","recruit"],"red":["赤・赤色;赤い絵の具"],"reflection":["反射・反響;反射光"],"refused":["廃物・くず","refuse"],"regrets":["…‘を'後悔する;…‘を'残念に…","regret"],"regretted":["…‘を'後悔する;…‘を'残念に…","regret"],"remained":["残る・存続する","remain"],"remains":["残り・残り物"],"remember":["…‘を'思い出す"],"remembered":["…‘を'思い出す","remember"],"remembering":["…‘を'思い出す","remember"],"remembers":["…‘を'思い出す","remember"],"remind":["‘に'思い出させる・念を押す:"],"reminded":["‘に'思い出させる・念を押す:","remind"],"repeating":["〈自分がすでに一度言ったこと)‘…","repeat"],"rest":["残り・残与"],"rested":["残り・残与","rest"],"result":["結果・結末;成果"],"retreated":["退却する・後退する","retreat"],"return":["帰る・戻る"],"returned":["帰る・戻る","return"],"returning":["帰る・戻る","return"],"revealing":["露出する・暴露する"],"reveals":["‘を'明らかにする・あばく","reveal"],"revive":["‘を'生き返らせる・‘を'回復さ…"],"revived":["‘を'生き返らせる・‘を'回復さ…","revive"],"rhythm":["律動・リズム;韻律"],"ribbon":["リボン"],"ribbons":["リボン","ribbon"],"rich":["金持ちの・富んだ"],"ride":["乗って行く・乗っている;乗馬をす…"],"ridiculous":["おかしな・ばかばかしい・とんでも…"],"ringing":["鳴る","ring"],"rings":["鳴る","ring"],"rise":["立ち上がる"],"rises":["立ち上がる","rise"],"river":["川"],"road":["道路・道;街道"],"roar":["ほえる・うなる;わめく"],"roars":["ほえる・うなる;わめく","roar"],"robe":["ローブ"],"rock":["…‘を'前後にそっと揺り動かす"],"rocked":["…‘を'前後にそっと揺り動かす","rock"],"rode":["乗って行く・乗っている;乗馬をす…","ride"],"rolled":["転がる・転がって行く;回る","roll"],"rolls":["開業弁護士名簿"],"roof":["屋根;屋上;家・家庭"],"root":["声援する・成功を願う"],"roots":["声援する・成功を願う","root"],"rose":["ロゼ・ロゼワイン"],"roses":["ロゼ・ロゼワイン","rose"],"rough":["粗い・ざらざらした"],"row":["騒々しいけんか"],"rows":["騒々しいけんか","row"],"royal":["王の・女王の"],"ruby":["紅玉・ルビー"],"ruined":["破滅した・崩壊した"],"ruins":["遺跡"],"rule":["規則・規定;法則"],"rumors":["うわさ・うわさ話","rumor"],"running":["走ること・競走"],"rushed":["突進する・速く動く","rush"],"rust":["さび"],"rusted":["さび","rust"],"rusty":["さびた"],"sadness":["悲嘆"],"safe":["安全な・危険のない"],"safely":["安全に・無事に"],"sage":["セージ;その葉"],"sailed":["帆;一隻の帆全部","sail"],"sailor":["水夫・船員"],"sails":["帆;一隻の帆全部","sail"],"sake":["ため;利益;理由・目的"],"sale":["販売・売却"],"salt":["塩食塩"],"sang":["歌う;歌って聞かせる;歌う・鳴く…","sing"],"sank":["沈む・下降する・落ちる・量が減る","sink"],"save":["…を除いて"],"saved":["…を除いて","save"],"saving":["…を除いて・…以外は"],"saying":["言うこと;言われた言葉"],"sayings":["言うこと;言われた言葉","saying"],"scale":["段階・等級"],"scales":["段階・等級","scale"],"scarecrow":["かかし"],"scared":["傷跡;傷跡","scar"],"scares":["傷跡;傷跡","scar"],"scary":["恐ろしい・こわい"],"scattered":["散在する・ばらばらの"],"scattering":["まき散らすこと・散布"],"scent":["におい・かおり"],"scolded":["‘を'しかる・‘に'小言を言う","scold"],"scratched":["…‘を'ひっかく・‘に'ひっかき…","scratch"],"scratches":["…‘を'ひっかく・‘に'ひっかき…","scratch"],"screen":["金網・網戸"],"scuttled":["小走りに急ぐ・せかせか走る","scuttle"],"sea":["海・海洋"],"seal":["印"],"sealed":["密封した;印を押した"],"searching":["油断のない・注意深い"],"seasick":["船に酔った"],"seat":["腰掛け"],"seconds":["お代わり・欠陥のある格安の衣料"],"secret":["秘密の・人目につかない"],"seek":["…‘を'捜し求める・捜す;捜し出…"],"seem":["見える・思われる"],"seemed":["見える・思われる","seem"],"seems":["見える・思われる","seem"],"sell":["…‘を'売る・売却する"],"selling":["…‘を'売る・売却する","sell"],"send":["‘を'送る・届ける;‘を'行かせ…"],"sent":["‘を'送る・届ける;‘を'行かせ…","send"],"sentence":["文・文章"],"serpent":["ヘビ"],"served":["‘に'仕える・‘の'役に立つ;‘…","serve"],"serves":["‘に'仕える・‘の'役に立つ;‘…","serve"],"set":["…‘を'置く・すえる・…‘を'つ…"],"settled":["変りのない・固定した"],"sew":["縫い物をする・ミシンをかける"],"sewing":["裁縫・針仕事;縫い物"],"shade":["陰;日陰"],"shadow":["陰・暗がり"],"shadows":["陰・暗がり","shadow"],"shakes":["…‘を'振る・揺り動かす","shake"],"shaking":["振ること・一振り;身震い"],"shame":["恥ずかしさ・羞恥心"],"shape":["形・外形"],"shaped":["表面が平らでない"],"shard":["瀬戸物のかけら"],"shark":["サメ・フカ"],"sharp":["鋭い・よく切れる"],"sharper":["詐欺師・ぺてん師"],"shattered":["‘を'粉々に打ち砕く・粉砕する","shatter"],"shaved":["‘を'そる","shave"],"she'd":["she had・she woul…"],"she's":["she is・she hasの短…"],"shell":["貝がら・貝;堅い殻"],"shelves":["たな","shelf"],"shining":["輝く・光る"],"shiny":["光る・輝く"],"ships":["船・大型船","ship"],"shoe":["靴;短靴"],"shoes":["靴;短靴","shoe"],"shone":["shine の過去・過去分詞"],"shook":["shake の過去"],"shop":["店"],"shopping":["買物・買物の・買物のための"],"shops":["店","shop"],"shoulders":["肩;上背部","shoulder"],"shovel":["シャベル;パワーシャベル"],"shower":["にわか雨・にわか雪 ・雨"],"showing":["見せること・示すこと;展示;展示…"],"shrank":["縮む","shrink"],"shrine":["聖堂・神社"],"shut":["‘を'閉める・閉じる"],"sick":["病気の;病人の[ための];病気を…"],"sickness":["病気でいること;病気"],"sideways":["横へ・横から"],"sigh":["ため息をつく;嘆いてため息をつく"],"sighed":["ため息をつく;嘆いてため息をつく","sigh"],"signal":["信号・合図"],"signed":["表れ・印","sign"],"silence":["静けさ・音がしないこと"],"silent":["音がしない・静かな"],"silver":["銀"],"simplest":["薬草・薬用植物","simple"],"simply":["簡単に・分かり易く"],"sin":["sine"],"since":["…以後[ずっと]・…以来[ずっと…"],"sing":["歌う;歌って聞かせる;歌う・鳴く…"],"singing":["歌・歌唱"],"single":["たった一つの・単独の;ただ一つ"],"sings":["歌う;歌って聞かせる;歌う・鳴く…","sing"],"sinks":["沈む・下降する・落ちる・量が減る","sink"],"sir":["あなた・だんな"],"sitting":["座ること・着席・座ること"],"sketch":["スケッチ・素描"],"skin":["皮膚・肌"],"skull":["頭がい骨・しゃれこうべ"],"sky":["空・上空"],"sleeve":["そで・たもと"],"slid":["滑る・滑って進む","slide"],"slides":["滑る・滑って進む","slide"],"slime":["ねば土; 粘液・ぬめり; 嫌な物…"],"slip":["液状陶土"],"slipped":["液状陶土","slip"],"slow":["遅い・のろい"],"slowed":["遅い・のろい","slow"],"slowly":["遅く・ゆっくり"],"slug":["…‘を'げんこつでぶんなぐる"],"smelled":["…‘を'かぐ・‘の'においをかぐ","smell"],"smelling":["…‘を'かぐ・‘の'においをかぐ","smell"],"smile":["ほほえむ・にっこりする・好意を示…"],"smiled":["ほほえむ・にっこりする・好意を示…","smile"],"smiles":["ほほえむ・にっこりする・好意を示…","smile"],"smiling":["にこにこした・微笑している"],"smoke":["煙;煙状のもの"],"smooth":["滑らかな・すべすべした;平らな平…"],"smuggler":["密輸業者"],"smugglers":["密輸業者","smuggler"],"snail":["カタツムリ"],"snapped":["パチンと音をたてる・ポキッと折れ…","snap"],"snaps":["パチンと音をたてる・ポキッと折れ…","snap"],"snores":["いびきをかく","snore"],"snoring":["いびきをかく","snore"],"snorts":["強く鼻を鳴らす","snort"],"snow":["雪"],"soaked":["ずぶぬれの・びしょぬれの"],"sofa":["長いす・ソファー"],"soft":["柔らかい"],"soil":["‘を'汚す・きたくなくする"],"soldier":["軍人・下士官"],"solid":["固体の・固形の"],"somebody":["だれか・ある人・ひとかどの人物"],"someday":["いつか・そのうち"],"someone":["だれか・ある人"],"something":["何か・あるもの"],"somewhere":["どこかに・どこかへ"],"son":["息子・子孫・子・後継者・・お前さ…"],"song":["歌・歌曲"],"songs":["歌・歌曲","song"],"soot":["すす"],"sorrow":["悲しみ・悲哀"],"sound":["海峡・瀬戸"],"sounds":["海峡・瀬戸","sound"],"soup":["スープ"],"space":["空間・広がり"],"sparkle":["きらきら輝く・きらめく"],"sparkles":["きらきら輝く・きらめく","sparkle"],"sparks":["火花・火の粉;スパーク;閃光","spark"],"spell":["呪文"],"spider":["クモ"],"spikes":["穂","spike"],"spine":["せき柱・背骨"],"spins":["‘を'紡ぐ・‘を'紡ぐ","spin"],"spiraled":["らせん","spiral"],"spirit":["精神・心"],"spits":["くし・焼きぐし","spit"],"splash":["‘を'はねかける・はね散らす・‘…"],"split":["…‘を'縦に割る・裂く"],"spreads":["‘を'広げる・伸ばす","spread"],"spring":["春;春"],"sprite":["よう精・小よう精"],"spun":["‘を'紡ぐ・‘を'紡ぐ","spin"],"square":["正方形;四角な物;目・ます目"],"staff":["つえ・棒"],"staircase":["階段・はしご段"],"stairs":["段","stair"],"stamps":["‘を'踏みつける;‘を'踏み鳴ら…","stamp"],"standing":["身分・地位;名声"],"star":["星;恒"],"stared":["星;恒","star"],"stares":["星;恒","star"],"staring":["ひどく目立つ・けばけばしい"],"starlight":["星明かり・星の光"],"stars":["星;恒","star"],"station":["駅"],"statue":["像・彫像"],"stay":["支索"],"stayed":["支索","stay"],"steal":["‘を'盗む"],"steered":["去勢された食用の雄ウシ[の子]","steer"],"step":["一歩・歩み;一歩の距離"],"stepped":["大草原","steppe"],"stew":["‘を'とろ火で煮る・シチューにす…"],"stick":["厳しい処罰・おきゅう"],"sticky":["ねばねばした"],"stole":["‘を'盗む","steal"],"stomps":["‘を'踏みつける","stomp"],"stone":["石・石材"],"stones":["石・石材","stone"],"stopping":["詰めること"],"storage":["貯蔵すること・保管"],"stories":["階","story"],"storm":["嵐"],"story":["階"],"straight":["まっすぐな・一直線の"],"strange":["奇妙な・異常な"],"strangely":["奇妙に・変に奇妙なことに"],"strangers":["見知らぬ人","stranger"],"street":["街路・通り;…街"],"streets":["街路・通り;…街","street"],"stretches":["‘を'いっぱいに伸ばす","stretch"],"strike":["‘を'なぐる;‘を'たたく・打つ"],"strikes":["‘を'なぐる;‘を'たたく・打つ","strike"],"strings":["ひも・糸","string"],"strong":["力の強い"],"stronger":["力の強い","strong"],"stubborn":["がん固な・強情な"],"stubbornness":["がん固さ・強情"],"stuck":["stick の過去・過去分詞"],"student":["学生・生徒"],"students":["学生・生徒","student"],"studies":["勉強・学習すること","study"],"stump":["切り株"],"stupid":["ばかな・愚かな"],"suddenly":["突然に・だしぬけに"],"suffered":["苦しむ・悩む","suffer"],"suit":["スーツ"],"sun":["太陽・日"],"sung":["sing の過去分詞"],"sunken":["sink の過去分詞"],"sunlight":["日光"],"sunset":["日没・日の入り"],"supposed":["想像上の・推定上の"],"surface":["表面・外面;水面"],"survive":["…の後まで生きる・…より長生きす…"],"survived":["…の後まで生きる・…より長生きす…","survive"],"swallows":["‘を'飲み込む","swallow"],"swam":["泳ぐ・水泳をする","swim"],"swamp":["沼沢地・沼地"],"swarm":["…に抱きついて登る"],"swaying":["前後に動く・揺れる","sway"],"swear":["誓う・宣誓する"],"sweetly":["甘く・うまく;快く"],"swims":["泳ぐ・水泳をする","swim"],"swinging":["揺れる・揺れ動く"],"swings":["…‘を'振る・揺り動かす","swing"],"swirl":["うず巻く・旋回する"],"swishes":["シュッシュッという音・サラサラい…","swish"],"swoops":["さっと舞い降りる・急襲する","swoop"],"sword":["剣"],"swore":["swear の過去"],"symbols":["象徴・シンボル","symbol"],"table":["テーブル・食卓;台"],"tabs":["つまみ;ひもの輪;付け札・ラベル","tab"],"tail":["尾・しっぽ"],"taking":["取ること・獲得"],"tall":["高い"],"tank":["タンク"],"tar":["水夫"],"taught":["‘を'教える・‘に'教える","teach"],"tavern":["居酒屋"],"teach":["‘を'教える・‘に'教える"],"teacher":["先生・教える人"],"teaching":["教えること・教授"],"tear":["涙"],"tears":["涙","tear"],"teeth":["tooth の複数形"],"telling":["効きめのある・有効な"],"tend":["‘の'世話をする・めんどうをみる"],"tense":["ぴんと張った"],"tent":["テント・天幕"],"tenth":["第10の・10番目の"],"terrible":["恐ろしい・怖い"],"terribly":["恐ちしく・ものすごく"],"terrified":["‘を'恐れさせる・おびやすか","terrify"],"test":["試験・考査"],"that's":["that is の短縮形"],"there's":["there is・there h…"],"they'll":["they willの短縮形"],"they're":["they are の短縮形"],"thieves":["泥棒・こそどろ","thief"],"thin":["薄い"],"thinking":["思考力のある・考える;思慮深い"],"thirteen":["13;13の記号"],"thirteenth":["第13・13番目[のもの]"],"thirty":["30;30の記号"],"thorn":["とげ・針:No"],"thorns":["とげ・針:No","thorn"],"thorny":["とげのある・とげの多い;とげのよ…"],"though":["…にもかかわらず・…だけれども)…"],"thread":["糸"],"threads":["糸","thread"],"threw":["throw の過去"],"throne":["王座"],"throw":["…‘を'投げる・ほうる"],"throwing":["…‘を'投げる・ほうる","throw"],"thunder":["雷鳴"],"ticket":["切符"],"ticking":["じょうぶな綿布"],"tide":["潮[の干満]・潮流"],"tied":["シ","ti"],"tightly":["しっかりと・きつく"],"tilts":["…‘を'傾ける","tilt"],"timetable":["時間表・時間割り;時刻表"],"tiny":["とても小さい・ちっぽけな"],"tipped":["…‘を'傾ける","tip"],"tips":["…‘を'傾ける","tip"],"tired":["疲れた"],"toad":["ヒキガェル・大形のカエル"],"toads":["ヒキガェル・大形のカエル","toad"],"toast":["祝杯を上げること・乾杯すること"],"together":["いっしょに・共に"],"tom":["雄;雄猫"],"top":["こま"],"torch":["たいまつ"],"tore":["tear の過去"],"torn":["tear の過去分詞"],"totem":["トーテム"],"touched":["感動した"],"touches":["…‘を'さわる・‘に'触れる","touch"],"toward":["…のほうへ・に向かって"],"tower":["塔・タワー"],"towers":["塔・タワー","tower"],"town":["町"],"toys":["おもちゃ・玩具","toy"],"trail":["…‘の'後について行く"],"trailing":["…‘の'後について行く","trail"],"train":["列車"],"trains":["列車","train"],"transfer":["‘を'移す・移転させる"],"transparent":["透明な・透き通った"],"traveler":["旅行者・旅人"],"travelers":["旅行者・旅人","traveler"],"traveling":["旅行すること"],"treasure":["宝物・財宝"],"tree":["木・樹木;"],"trees":["木・樹木;","tree"],"trembled":["震える","tremble"],"trembling":["震え・おののき"],"troubled":["心配そうな・当惑した"],"truly":["偽りなく・心から"],"trust":["信頼・信任"],"trusting":["信頼する・信用する"],"truth":["真実・事実"],"trying":["try の現在分詞"],"tune":["曲・節"],"tunnel":["トンネル・地下道"],"tunnels":["トンネル・地下道","tunnel"],"turning":["曲がり角"],"turtle":["海ガメ"],"tusks":["きば","tusk"],"twelve":["12;12の記号"],"twenty":["20;20の記号・20時・20分…"],"twice":["2回・2度"],"twin":["双生児の一人;双生児・ふたご"],"twisted":["‘を'よる・より合わせる…‘を'…","twist"],"type":["型・タイプ"],"unable":["できない"],"uncoiled":["‘を'ほどく・解く","uncoil"],"underrated":["‘を'過小評価する・見くびる","underrate"],"understand":["‘を'理解する・‘の'意味をつか…"],"understood":["‘を'理解する・‘の'意味をつか…","understand"],"undo":["‘を'開く・ゆるめる"],"unfamiliar":["よく知らない・未知の見慣ない"],"unfinished":["未完成の"],"unfolded":["‘を'広げる・開く","unfold"],"unfolds":["‘を'広げる・開く","unfold"],"unforgivable":["許せない・勘弁できない"],"uniform":["不変の・一定の"],"uniforms":["不変の・一定の","uniform"],"unleashes":["…‘の'皮ひもおはずす","unleash"],"unless":["もし…でなければ・…でないかぎり"],"unlucky":["不運な・つきのない"],"unraveled":["‘を'解く;‘を'ほどく","unravel"],"unwritten":["書かれていない・記録されていない…"],"upon":["…の上に"],"useful":["役に立つ・有用な"],"using":["我々を・私たちを","us"],"vanish":["見えなくなる・消える"],"vanished":["見えなくなる・消える","vanish"],"vending":["‘を'売る・行商する","vend"],"victory":["勝利・戦勝"],"village":["村"],"vine":["つる植物"],"vines":["つる植物","vine"],"violently":["激しく・猛烈に"],"violet":["{C}スミレ"],"visit":["'を'訪問する・尋ねる"],"visitors":["訪問者・泊り客","visitor"],"voice":["声"],"voices":["声","voice"],"void":["無効な"],"voyage":["航海・航行"],"waddled":["よたよた歩く","waddle"],"waiting":["待つこと・待機"],"waits":["聖歌隊"],"wake":["物が通った跡・航跡"],"wakes":["物が通った跡・航跡","wake"],"walking":["歩くこと・歩行"],"wall":["{C}壁・へい"],"walls":["{C}壁・へい","wall"],"wandered":["あてもなく歩き回る・さまよう","wander"],"war":["戦争・戦争状態;交戦期間;戦争"],"warehouse":["倉庫"],"watch":["…‘を'じっと見つめる・凝視する"],"watcher":["見張り人・番人"],"watching":["…‘を'じっと見つめる・凝視する","watch"],"waterway":["水路"],"wave":["揺れる・ひらめく"],"waved":["揺れる・ひらめく","wave"],"waves":["揺れる・ひらめく","wave"],"we'd":["we had・we should"],"we'll":["we will・we shall…"],"we're":["we are の短縮形"],"weak":["弱い"],"weapon":["武器・兵器"],"weapons":["武器・兵器","weapon"],"wear":["<服・靴・帽子・装飾品・ひげなど…"],"wearing":["疲労させる・消耗させる"],"wears":["<服・靴・帽子・装飾品・ひげなど…","wear"],"weaver":["織り手・織工"],"web":["巣"],"wedding":["結婚式・婚礼"],"weeds":["喪服","weed"],"week":["週・1週間"],"weight":["重さ・重量"],"welcome":["ようこそ;いらっしゃい"],"welcomed":["ようこそ;いらっしゃい","welcome"],"wept":["涙を流す・泣く","weep"],"wet":["ぬれた・湿った"],"whale":["…‘を'打つ・打ちのめす　ひどく…"],"what's":["what is・what has…"],"whatever":["…するものは何でも"],"wheels":["自動車・運搬車"],"whenever":["…するときはいつでも;…[する]…"],"whether":["…かどうか[ということ];…かそ…"],"whirs":["ブンブン回る音;ヒューヒュー飛ぶ…","whir"],"whisper":["ささやく・ひそひそ話す"],"whispered":["ささやく・ひそひそ話す","whisper"],"whispering":["ささやく[ような]・小声で話す"],"whispers":["ささやく・ひそひそ話す","whisper"],"white":["白・白色"],"who'll":["who will・who sha…"],"who's":["who is・who has の…"],"whole":["全体の・全部の"],"wide":["暴投球"],"wife":["妻・女房"],"wilted":["しぼむ・しおれる","wilt"],"win":["勝つ・優勝する"],"wind":["‘を'吹く・‘を'吹き鳴らして合…"],"window":["窓;窓口;飾り窓"],"windowsill":["窓の下枠・窓台"],"wing":["翼・羽"],"wings":["翼・羽","wing"],"winter":["冬・冬季"],"wipe":["‘を'ふく・ふぐう"],"wise":["やり方・方法"],"wisely":["賢明にも・思慮深く"],"wish":["…であればよいのにと思う"],"wished":["…であればよいのにと思う","wish"],"wishes":["…であればよいのにと思う","wish"],"wisp":["房・一握り"],"witch":["女の魔法使い・魔女"],"withered":["しぼむ・しおれる","wither"],"woke":["wake の過去"],"wolf":["オオカミ"],"wonder":["驚くべきもの・驚異[の的]"],"wondered":["驚くべきもの・驚異[の的]","wonder"],"wonderful":["驚くべき・不思議な;すばらしい"],"wooden":["木製の・木造の"],"woods":["森"],"wore":["<服・靴・帽子・装飾品・ひげなど…","wear"],"work":["仕事・労働;努力"],"worked":["仕事・労働;努力","work"],"worm":["虫"],"worn":["<服・靴・帽子・装飾品・ひげなど…","wear"],"worried":["心配そうな"],"worry":["心配する・くよくよする"],"worse":["もっと悪い・いっそう不当な"],"worst":["…を負かす・打ち破る"],"wound":["傷・負傷"],"wounded":["負傷した;傷つけられた"],"wraith":["生霊"],"wrapped":["…‘を'巻きつける・掛ける","wrap"],"wrapping":["包装材料・包装紙"],"wraps":["…‘を'巻きつける・掛ける","wrap"],"wriggles":["体をくねらせる・もじもじする","wriggle"],"wrist":["手首関節;そで口"],"writer":["作家・著者;記者"],"writes":["【法】令状; 書き物 〔古〕 w…","writ"],"writing":["書くこと"],"written":["write の過去分詞"],"wrong":["正しくない・間違っている"],"wyvern":["飛竜"],"yawned":["あくびをする","yawn"],"yelled":["大声で叫ぶ;大声をあげる","yell"],"you'd":["you had・you woul…"],"you'll":["you will・you sha…"],"you're":["you are の短縮形"],"you've":["you have の短縮形"],"younger":["息子"]};

/* ===== RPGの読みやすさ：単語の色分け・訳のときの意味と用法・ログ・進み具合 ===== */
/* 用法のポイント（よく出る形を見つけて、ひとことで説明する） */
const RPG_PP = "been|done|gone|seen|known|taken|given|made|found|left|lost|told|said|heard|felt|kept|held|brought|thought|forgotten|written|broken|chosen|spoken|hidden|fallen|grown|thrown|drawn|shown|worn|torn|born|become|come|run|begun|sung|built|sent|spent|caught|taught|bought|fought|stood|understood|led|fed|met|read|put|set|cut|hit|shut|let";
const RPG_POINTS = [
  [/\b(has|have|'ve|'s) (never |already |just |not |ever )?(\w+ed|PP)\b/i, "現在完了（have＋過去分詞）：～したことがある／～してしまった／ずっと～している"],
  [/\bhad (never |already |just |not )?(\w+ed|PP)\b/i, "過去完了（had＋過去分詞）：過去のある時点までに～していた"],
  [/\b(was|were|is|are|am|be|been|being) (\w+ed|PP)\b(?! (to|by the way))/i, "受け身（be＋過去分詞）：～される・～されている"],
  [/\b(was|were|is|are|am|'m|'re) (\w{2,}ing)\b/i, "進行形（be＋～ing）：～している（ところだ）"],
  [/\bused to\b/i, "used to＋動詞の原形：以前は～したものだ"],
  [/\bhad better\b/i, "had better＋原形：～したほうがいい（強め）"],
  [/\bwould rather\b/i, "would rather＋原形：むしろ～したい"],
  [/\bas if\b|\bas though\b/i, "as if＋文：まるで～のように"],
  [/\btoo \w+ to\b/i, "too ～ to …：～すぎて…できない"],
  [/\bso \w+ that\b/i, "so ～ that …：とても～なので…"],
  [/\bsuch (a |an )?\w+( \w+)? that\b/i, "such ～ that …：とても～なので…"],
  [/\bnot only\b/i, "not only A but (also) B：AだけでなくBも"],
  [/\beven (if|though)\b/i, "even if／even though：たとえ～でも／～なのに"],
  [/\bno longer\b|\bnot \w+ any ?more\b/i, "no longer／not ～ anymore：もう～ない"],
  [/\bas soon as\b/i, "as soon as：～するとすぐに"],
  [/\bin order to\b|\bso that\b/i, "in order to／so that：～するために（目的）"],
  [/\bIf\b[^.?!]*\b(were|had)\b[^.?!]*\bwould\b|\bI wish\b|\bif only\b/i, "仮定法：もし～なら…だろうに（現実とちがう話）"],
  [/\b(would|could|might|should) have (\w+ed|PP)\b/i, "助動詞＋have＋過去分詞：～したかもしれない／～すべきだった（過去への推量・後悔）"],
  [/\b(must|can't|cannot) (be|have)\b/i, "must be／can't be：～にちがいない／～のはずがない"],
  [/, (who|which)\b|\b\w+ (who|which|whose|whom) \w+/i, "関係代名詞（who／which）：前の名詞をうしろから説明"],
  [/\bwhat (I|you|we|they|he|she|it) \w+/i, "関係代名詞 what：～すること・～するもの"],
  [/\bIt (is|was|'s) \w+ (for \w+ )?to\b/i, "It is ～ to …：…するのは～だ（It は仮の主語）"],
  [/\bThere (is|are|was|were)\b/i, "There is／are：～がある・いる"],
  [/\b(stop|keep|finish|enjoy|mind|avoid|remember|forget)(s|ed|ping|ing)? \w+ing\b/i, "動詞＋～ing（動名詞）：～することを…する"],
  [/\b(want|need|hope|decide|try|tried|tries|seem|seems|seemed|promise|refuse|manage|plan)(s|ed|d)? to \w+/i, "動詞＋to＋原形：～することを…する"],
  [/\bthe \w+er\b[^.]*,\s*the \w+er\b|\bthe more\b[^.]*,\s*the\b/i, "the 比較級 ～, the 比較級 …：～すればするほど…"],
  [/\b(look|looked|looking) (for|after|forward to|up to|down on|into)\b/i, "look ＋前置詞の熟語：look for＝探す／look after＝世話する／look forward to＝楽しみにする"],
  [/\b(give|gave|given) up\b/i, "give up：あきらめる"], [/\bfind out\b|\bfound out\b/i, "find out：（調べて）わかる・知る"],
  [/\b(turn|turned) out\b/i, "turn out (to be)：～だとわかる"], [/\bat last\b/i, "at last：ついに"], [/\bat least\b/i, "at least：少なくとも"],
  [/\bin fact\b/i, "in fact：実際は"], [/\bafter all\b/i, "after all：結局・やはり"], [/\binstead of\b/i, "instead of：～の代わりに"], [/\bbecause of\b/i, "because of：～のために（理由）"],
  [/\b(be|is|are|was|were|am|'m) (afraid|proud|tired|full|fond|aware) of\b/i, "be ～ of：be afraid of（こわい）／proud of（誇りに思う）／tired of（あきた）など"],
  [/\b(be|is|are|was|were|am|'m) able to\b/i, "be able to：～できる"], [/\b(be|is|are|was|were|am|'m) about to\b/i, "be about to：今にも～しようとしている"],
  [/\b(have|has|had) to\b/i, "have to：～しなければならない"], [/\bmake sure\b/i, "make sure：確かめる・必ず～する"], [/\btake care of\b/i, "take care of：世話をする・大事にする"]
].map(([re, t]) => [new RegExp(re.source.replace(/PP/g, RPG_PP), re.flags), t]);
function rpgPoints(en) { const out = []; for (const [re, t] of RPG_POINTS) { if (re.test(en) && !out.includes(t)) out.push(t); if (out.length >= 3) break; } return out; }

/* 単語の色分け：まだ定着していないターゲット単語＝黄色、ほかの難しめの単語＝うすい点線 */
function rpgMarkAll(en) {
  const d = rpgDict(), seen = (S.words && S.words.w) || {}, target = [], other = [];
  const html = esc(en).replace(/[A-Za-z]+(?:&#39;[a-z]+)?/g, t => {
    const low = t.toLowerCase(), w = d.get(low);
    if (w) { const known = ((seen[w[2]] || [])[0] || 0) >= 3; if (!target.includes(w)) target.push(w); return known ? `<u class="ok">${t}</u>` : `<u>${t}</u>`; }
    const g = typeof RPG_GLOSS !== "undefined" && RPG_GLOSS[low];
    if (g) { if (!other.some(o => o[0] === (g[1] || low))) other.push([g[1] || low, g[0]]); return `<u class="g">${t}</u>`; }
    return t;
  });
  return { html, target, other };
}
function rpgGlossAll(m, en) {
  const pts = rpgPoints(en);
  return `<div class="rpg-gloss">${m.target.map(w => `<span class="t"><b>${esc(w[0])}</b>${esc(rpgShort(w[1]))}</span>`).join("")}${m.other.map(([w, g]) => `<span><b>${esc(w)}</b>${esc(g)}</span>`).join("")}</div>` +
    (pts.length ? `<div class="rpg-points">${pts.map(p => `<p>${esc(p)}</p>`).join("")}</div>` : "");
}

/* 会話の箱：本文だけ。訳・次へ・ログは下に独立したボタン（誤タップ防止） */
gTextBox = function (n, ja) {
  let c = gCast(n.who); const m = rpgMarkAll(n.en);
  if (n.who === "ren" && G.st.flags.ren_coat && typeof RPG_FACE !== "undefined" && RPG_FACE.rentravel_neutral) c = { ...c, face: "rentravel" };
  return `<div class="g-win g-say">
    ${c ? `<div class="g-head"><span class="g-name">${esc(ja ? c.ja : c.name)}</span></div>` : ""}
    <div class="g-line">${rpgFace(c, n.face)}<p>${m.html}</p></div>
    ${ja ? `<p class="g-ja">${esc(n.ja)}</p>` + rpgGlossAll(m, n.en) : ""}</div>
    <div class="g-tbar"><button type="button" data-g="log">ログ</button><button type="button" class="g-tr2${ja ? " on" : ""}" data-g="tr">訳</button><button type="button" class="g-next" data-g="next">次へ ▶</button></div>`;
};
/* ログ：直前の会話を見返す */
function rpgLogPush(n) { if (!G || !n || !n.en) return; G.log = G.log || []; const last = G.log[G.log.length - 1]; if (last && last.en === n.en) return; G.log.push({ en: n.en, ja: n.ja, who: n.who }); if (G.log.length > 40) G.log.shift(); }
function rpgLogHtml() {
  const L = (G.log || []).slice(-12).reverse();
  return `<div class="g-win g-logwin"><div class="g-head"><span class="g-name">ログ（新しい順）</span><button type="button" class="g-tr" data-g="logclose">とじる</button></div>
    ${L.length ? L.map(x => { const c = gCast(x.who); return `<div class="g-logrow">${c ? `<small>${esc(c.ja)}</small>` : ""}<p>${rpgMarkAll(x.en).html}</p><p class="g-ja">${esc(x.ja || "")}</p></div>`; }).join("") : "<p class='g-msgja'>まだログはない</p>"}</div>`;
}
/* ストーリーの進み具合（章のクリア数） */
const RPG_CH_IDS = ["p0", "c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8", "c9", "c10", "c11", "c12", "ep", "ex"];
const RPG_CH_JA = { p0: "プロローグ", ep: "エピローグ", ex: "番外編" };
function rpgProgress() {
  const cl = new Set([...((S.rpg && S.rpg.cleared) || []), ...((G && G.cleared) || [])]);
  const done = RPG_CH_IDS.filter(id => cl.has(id)).length, next = RPG_CH_IDS.find(id => !cl.has(id));
  return { done, total: RPG_CH_IDS.length, pct: Math.round(100 * done / RPG_CH_IDS.length), next: next ? (RPG_CH_JA[next] || "第" + next.slice(1) + "章") : "全部クリア" };
}
function rpgProgHtml() { const p = rpgProgress(); return `<div class="rpg-prog-g"><div class="bar-p"><i style="width:${p.pct}%"></i></div><span>${p.pct}%・いま：${esc(p.next)}</span></div>`; }
function gTopProgress() {
  const top = document.querySelector("#game .g-top"); if (!top || !G) return;
  let el = $("gProg"); if (!el) { el = document.createElement("div"); el.id = "gProg"; el.className = "g-prog"; top.after(el); }
  const p = rpgProgress(); el.innerHTML = `<i style="width:${p.pct}%"></i><span>物語 ${p.pct}%　${esc(p.next)}</span>`;
}

/* ---------- カードの塔：カードと敵のデータ ----------
   カードの効果は fx（命令の並び）で書く。説明文は fx から自動で作る（dkDesc）。
   r: 0=最初のデッキ -1=戦いの中だけで出るカード（小刀・状態異常） 1〜3=レア度（値段は DK_PRICE）
   g: 系統（psn=毒 str=力 blk=守り exh=消す spd=手数 neu=どれでも）
   art: 絵（DK_GLYPH のキー） */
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
const DK_PRICE = [0, 100, 250, 500];
const DK_GROUP = { psn: "毒", str: "力", blk: "守り", exh: "消す", spd: "手数", neu: "基本" };
const DK_CARDS = {
  // 最初のデッキ
  utsu: { n: "打つ", c: 1, t: "atk", r: 0, g: "neu", art: "utsu", fx: [["dmg", 6]] },
  mamoru: { n: "守る", c: 1, t: "skl", r: 0, g: "neu", art: "mamoru", fx: [["blk", 5]] },
  fumikomi: { n: "踏み込み", c: 2, t: "atk", r: 0, g: "neu", art: "fumikomi", fx: [["dmg", 8], ["vuln", 2]] },
  // 戦いの中だけで出るカード
  kogatana: { n: "小刀", c: 0, t: "atk", r: -1, g: "spd", art: "kogatana", ex: true, fx: [["dmg", 4]] },
  kizu: { n: "傷", c: -1, t: "bad", r: -1, art: "kizu", fx: [], d: "使えない" },
  yakedo: { n: "やけど", c: -1, t: "bad", r: -1, art: "yakedo", fx: [], d: "使えない。ターンの終わりに手札にあると2ダメージ" },
  memai: { n: "めまい", c: -1, t: "bad", r: -1, art: "memai", fx: [], d: "使えない。ターンの終わりに手札にあると消える" },

  /* ===== ふつう（36） ===== */
  nidan: { n: "二段斬り", c: 1, t: "atk", r: 1, g: "str", art: "nidan", fx: [["dmg", 5, 2]] },
  ashibarai: { n: "足払い", c: 1, t: "atk", r: 1, g: "neu", art: "ashibarai", fx: [["dmg", 7], ["weak", 2]] },
  nagi: { n: "なぎ払い", c: 1, t: "atk", r: 1, g: "neu", art: "nagi", fx: [["dmgAll", 8]] },
  kirikaeshi: { n: "切り返し", c: 1, t: "atk", r: 1, g: "spd", art: "kirikaeshi", fx: [["dmg", 6], ["draw", 1]] },
  hangeki: { n: "反撃", c: 1, t: "atk", r: 1, g: "blk", art: "hangeki", fx: [["dmg", 5], ["blk", 5]] },
  kobushi: { n: "拳", c: 0, t: "atk", r: 1, g: "str", art: "kobushi", fx: [["dmg", 4]] },
  omoi: { n: "重い一撃", c: 2, t: "atk", r: 1, g: "str", art: "omoi", fx: [["dmg", 14]] },
  takeru: { n: "猛る", c: 0, t: "skl", r: 1, g: "str", art: "takeru", fx: [["strTmp", 3]] },
  tsuranuki: { n: "貫き", c: 1, t: "atk", r: 1, g: "neu", art: "tsuranuki", fx: [["dmg", 8], ["ifT", "vuln", ["draw", 1]]] },
  teppeki: { n: "鉄壁", c: 2, t: "skl", r: 1, g: "blk", art: "teppeki", fx: [["blk", 12]] },
  ukenagashi: { n: "受け流し", c: 1, t: "skl", r: 1, g: "blk", art: "ukenagashi", fx: [["blk", 5], ["draw", 1]] },
  taiatari: { n: "体当たり", c: 1, t: "atk", r: 1, g: "blk", art: "taiatari", fx: [["slam"]] },
  kamae: { n: "構え", c: 1, t: "skl", r: 1, g: "blk", art: "kamae", fx: [["blk", 8]] },
  mamorinuki: { n: "守り抜く", c: 1, t: "skl", r: 1, g: "blk", art: "mamorinuki", fx: [["blk", 5], ["blkNext", 5]] },
  mikiri: { n: "見切り", c: 1, t: "skl", r: 1, g: "blk", art: "mikiri", fx: [["blk", 6], ["weak", 1]] },
  dokuha: { n: "毒の刃", c: 1, t: "atk", r: 1, g: "psn", art: "dokuha", fx: [["dmg", 4], ["psn", 3]] },
  dokubari: { n: "毒針", c: 1, t: "skl", r: 1, g: "psn", art: "dokubari", fx: [["psn", 5]] },
  kemuri: { n: "煙玉", c: 1, t: "skl", r: 1, g: "psn", art: "kemuri", fx: [["psnAll", 3]] },
  eguri: { n: "傷口えぐり", c: 1, t: "atk", r: 1, g: "psn", art: "eguri", fx: [["dmg", 6], ["ifT", "psn", ["psn", 3]]] },
  shibire: { n: "しびれ薬", c: 1, t: "skl", r: 1, g: "psn", art: "shibire", fx: [["weak", 2], ["psn", 2]] },
  suteishi: { n: "捨て石", c: 0, t: "skl", r: 1, g: "exh", art: "suteishi", fx: [["exhRand", 1], ["blk", 6]] },
  kakugo: { n: "覚悟", c: 1, t: "skl", r: 1, g: "exh", art: "kakugo", ex: true, fx: [["blk", 11]] },
  moyasu: { n: "燃やす", c: 1, t: "atk", r: 1, g: "exh", art: "moyasu", fx: [["dmg", 10], ["exhRand", 1]] },
  tegaru: { n: "捨て身", c: 0, t: "atk", r: 1, g: "exh", art: "tegaru", ex: true, fx: [["dmg", 7]] },
  aseri: { n: "焦り", c: 0, t: "skl", r: 1, g: "exh", art: "aseri", ex: true, fx: [["draw", 2]] },
  tobidougu: { n: "小刀投げ", c: 1, t: "skl", r: 1, g: "spd", art: "tobidougu", fx: [["add", "kogatana", 2, "hand"]] },
  renda: { n: "連打", c: 1, t: "atk", r: 1, g: "str", art: "renda", fx: [["dmg", 3, 3]] },
  hitoiki: { n: "一息", c: 0, t: "skl", r: 1, g: "spd", art: "hitoiki", fx: [["blk", 3], ["draw", 1]] },
  sokkou: { n: "速攻", c: 0, t: "atk", r: 1, g: "spd", art: "sokkou", fx: [["dmg", 3], ["draw", 1]] },
  mitoshi: { n: "見通し", c: 1, t: "skl", r: 1, g: "spd", art: "yomi", fx: [["draw", 2]] },
  teate: { n: "手当て", c: 1, t: "skl", r: 1, g: "neu", art: "teate", ex: true, fx: [["heal", 6]] },
  ikaku: { n: "威嚇", c: 0, t: "skl", r: 1, g: "neu", art: "ikaku", fx: [["weak", 1], ["vuln", 1]] },
  fumidasu: { n: "踏み出す", c: 1, t: "atk", r: 1, g: "neu", art: "fumidasu", fx: [["dmg", 7], ["vuln", 1]] },
  juuji: { n: "十字斬り", c: 2, t: "atk", r: 1, g: "str", art: "juuji", fx: [["dmg", 9, 2]] },
  tsubute: { n: "石つぶて", c: 1, t: "atk", r: 1, g: "spd", art: "tsubute", fx: [["dmgRand", 4, 3]] },
  todome: { n: "とどめ", c: 1, t: "atk", r: 1, g: "neu", art: "todome", fx: [["dmg", 7], ["ifT", "half", ["dmg", 7]]] },

  /* ===== めずらしい（30） ===== */
  kiai: { n: "気合い", c: 1, t: "pow", r: 2, g: "str", art: "kiai", fx: [["str", 2]] },
  abareuchi: { n: "暴れ打ち", c: 2, t: "atk", r: 2, g: "str", art: "abareuchi", fx: [["dmg", 3, 4]] },
  ikari: { n: "怒りの拳", c: 1, t: "atk", r: 2, g: "str", art: "ikari", fx: [["dmg", 7], ["str", 1]] },
  chikai: { n: "血の誓い", c: 0, t: "skl", r: 2, g: "str", art: "chikai", fx: [["hurt", 3], ["str", 2]] },
  sougeki: { n: "双撃", c: 2, t: "atk", r: 2, g: "str", art: "sougeki", fx: [["dmgAll", 5, 2]] },
  dokugiri: { n: "毒霧", c: 1, t: "skl", r: 2, g: "psn", art: "dokugiri", fx: [["psnAll", 4]] },
  hebi: { n: "蛇の牙", c: 1, t: "atk", r: 2, g: "psn", art: "hebi", fx: [["dmg", 5], ["psn", 5]] },
  kirisame: { n: "毒の霧雨", c: 2, t: "pow", r: 2, g: "psn", art: "kirisame", fx: [["pw", "psnTurnAll", 2]] },
  dokubaku: { n: "毒爆", c: 1, t: "skl", r: 2, g: "psn", art: "dokubaku", fx: [["dmgPer", 0, 1, "psn"]] },
  nuridoku: { n: "塗り毒", c: 1, t: "pow", r: 2, g: "psn", art: "nuridoku", fx: [["pw", "psnOnHit", 2]] },
  tate: { n: "盾の構え", c: 1, t: "pow", r: 2, g: "blk", art: "tate", fx: [["pw", "blkTurn", 4]] },
  tateuchi: { n: "盾打ち", c: 2, t: "atk", r: 2, g: "blk", art: "tateuchi", fx: [["blk", 7], ["slam"]] },
  kenshu: { n: "堅守", c: 1, t: "pow", r: 2, g: "blk", art: "kenshu", fx: [["dex", 2]] },
  nijuu: { n: "二重の盾", c: 1, t: "skl", r: 2, g: "blk", art: "nijuu", ex: true, fx: [["dblBlk"]] },
  toge: { n: "とげの鎧", c: 1, t: "pow", r: 2, g: "blk", art: "toge", fx: [["pw", "thorns", 3]] },
  uketome: { n: "受け止め", c: 2, t: "skl", r: 2, g: "blk", art: "uketome", fx: [["blk", 11], ["draw", 1]] },
  kajiba: { n: "火事場", c: 1, t: "skl", r: 2, g: "exh", art: "kajiba", fx: [["exhNonAtk", 5]] },
  hai: { n: "灰の力", c: 1, t: "pow", r: 2, g: "exh", art: "hai", fx: [["pw", "exhBlk", 3]] },
  shoukyaku: { n: "焼却", c: 1, t: "skl", r: 2, g: "exh", art: "shoukyaku", fx: [["exhRand", 2], ["draw", 3]] },
  saigo: { n: "最後の一撃", c: 2, t: "atk", r: 2, g: "exh", art: "saigo", fx: [["dmgPer", 8, 3, "exh"]] },
  shuchu: { n: "集中", c: 0, t: "skl", r: 2, g: "exh", art: "shuchu", ex: true, fx: [["en", 2]] },
  senbon: { n: "千本小刀", c: 1, t: "pow", r: 2, g: "spd", art: "senbon", fx: [["pw", "shivTurn", 1]] },
  yomi: { n: "読み", c: 1, t: "skl", r: 2, g: "spd", art: "yomi", fx: [["draw", 3]] },
  renzoku: { n: "連続技", c: 1, t: "atk", r: 2, g: "spd", art: "renzoku", fx: [["dmgPer", 4, 3, "played"]] },
  migaru: { n: "身軽", c: 0, t: "skl", r: 2, g: "spd", art: "migaru", fx: [["blk", 3], ["drawNext", 1]] },
  junbi: { n: "準備", c: 1, t: "skl", r: 2, g: "spd", art: "junbi", fx: [["enNext", 1], ["drawNext", 2]] },
  zenryoku: { n: "全力の一撃", c: 2, t: "atk", r: 2, g: "neu", art: "zenryoku", fx: [["dmg", 20]] },
  otakebi: { n: "雄叫び", c: 1, t: "skl", r: 2, g: "neu", art: "otakebi", fx: [["weakAll", 2], ["vulnAll", 1]] },
  mawashi: { n: "回し蹴り", c: 2, t: "atk", r: 2, g: "neu", art: "mawashi", fx: [["dmgAll", 10], ["weakAll", 1]] },
  izumi: { n: "生命の泉", c: 2, t: "pow", r: 2, g: "neu", art: "izumi", fx: [["pw", "regen", 3]] },

  /* ===== 伝説（18） ===== */
  dotou: { n: "怒涛", c: 2, t: "atk", r: 3, g: "str", art: "dotou", fx: [["dmg", 7, 3]] },
  fukutsu: { n: "不屈", c: 2, t: "pow", r: 3, g: "neu", art: "fukutsu", fx: [["pw", "enTurn", 1]] },
  moudoku: { n: "猛毒", c: 1, t: "skl", r: 3, g: "psn", art: "moudoku", ex: true, fx: [["psnMul", 2]] },
  kongo: { n: "金剛の構え", c: 2, t: "skl", r: 3, g: "blk", art: "kongo", ex: true, fx: [["blk", 30]] },
  suitori: { n: "吸い取り", c: 2, t: "atk", r: 3, g: "neu", art: "suitori", ex: true, fx: [["dmg", 12], ["drain"]] },
  senken: { n: "先見", c: 1, t: "pow", r: 3, g: "spd", art: "senken", fx: [["pw", "drawTurn", 1]] },
  kakusei: { n: "覚醒", c: 1, t: "skl", r: 3, g: "str", art: "kakusei", ex: true, fx: [["str", 3]] },
  kishin: { n: "鬼神", c: 2, t: "pow", r: 3, g: "str", art: "kishin", fx: [["pw", "strTurn", 2]] },
  jouheki: { n: "城壁", c: 2, t: "pow", r: 3, g: "blk", art: "jouheki", fx: [["pw", "barricade", 1]] },
  kaihou: { n: "力の解放", c: 1, t: "skl", r: 3, g: "str", art: "kaihou", ex: true, fx: [["dblStr"]] },
  fushoku: { n: "腐食", c: 1, t: "pow", r: 3, g: "psn", art: "fushoku", fx: [["pw", "psnKeep", 1]] },
  ekibyou: { n: "疫病", c: 2, t: "skl", r: 3, g: "psn", art: "ekibyou", ex: true, fx: [["psnAll", 5], ["psnMulAll", 2]] },
  moetsuki: { n: "燃え尽き", c: 1, t: "pow", r: 3, g: "exh", art: "moetsuki", fx: [["pw", "exhDraw", 1]] },
  gouka: { n: "業火", c: 2, t: "pow", r: 3, g: "exh", art: "gouka", fx: [["pw", "exhDmg", 4]] },
  senjin: { n: "千刃", c: 2, t: "pow", r: 3, g: "spd", art: "senjin", fx: [["pw", "cardDmg", 3]] },
  mugen: { n: "無限の刃", c: 2, t: "skl", r: 3, g: "spd", art: "mugen", fx: [["add", "kogatana", 5, "hand"]] },
  gokui: { n: "盾の極意", c: 2, t: "pow", r: 3, g: "blk", art: "gokui", fx: [["pw", "blkDmg", 3]] },
  hissatsu: { n: "必殺", c: 3, t: "atk", r: 3, g: "neu", art: "hissatsu", ex: true, fx: [["dmg", 40]] }
};
const DK_TYPE = { atk: "攻撃", skl: "技", pow: "能力", bad: "状態" };
const DK_PW = {
  blkTurn: n => `毎ターン、ブロック${n}`, enTurn: n => `毎ターン、エネルギー+${n}`, drawTurn: n => `毎ターン、${n}枚多く引く`,
  thorns: n => `攻撃されるたび${n}ダメージ返す`, psnOnHit: n => `攻撃が当たるたび毒${n}`, psnTurnAll: n => `毎ターン、全員に毒${n}`,
  strTurn: n => `毎ターン、力+${n}`, barricade: () => "ブロックがターンをこえて残る", exhBlk: n => `カードが消えるたびブロック${n}`,
  exhDraw: n => `カードが消えるたび${n}枚引く`, exhDmg: n => `カードが消えるたび全員に${n}ダメージ`, shivTurn: n => `毎ターン、「小刀」を${n}枚手札に加える`,
  cardDmg: n => `カードを使うたび、ランダムな相手に${n}ダメージ`, psnKeep: () => "相手の毒がへらなくなる", regen: n => `ターンの終わりに${n}回復`,
  blkDmg: n => `ブロックを得るたび、ランダムな相手に${n}ダメージ`
};
const DK_PW_SHORT = { blkTurn: "盾", enTurn: "不屈", drawTurn: "先見", thorns: "とげ", psnOnHit: "塗り毒", psnTurnAll: "霧雨", strTurn: "鬼神", barricade: "城壁", exhBlk: "灰", exhDraw: "燃え尽き", exhDmg: "業火", shivTurn: "千本", cardDmg: "千刃", psnKeep: "腐食", regen: "泉", blkDmg: "極意" };
const DK_SRC = { psn: "相手の毒", exh: "この戦いで消えたカード", played: "このターン使ったカード" };
const DK_IF = { psn: "相手が毒なら", vuln: "相手がすきなら", half: "相手のHPが半分以下なら" };
function dkOpDesc(o) {
  const [k, a, b, c] = o;
  const h = b > 1 ? `を${b}回` : "";
  switch (k) {
    case "dmg": return `${a}ダメージ${h}`;
    case "dmgAll": return `全員に${a}ダメージ${h}`;
    case "dmgRand": return `ランダムな相手に${a}ダメージ${h}`;
    case "blk": return `ブロック${a}`;
    case "blkNext": return `次のターン、ブロック${a}`;
    case "draw": return `${a}枚引く`;
    case "en": return `エネルギー+${a}`;
    case "enNext": return `次のターン、エネルギー+${a}`;
    case "drawNext": return `次のターン、${a}枚多く引く`;
    case "str": return `力+${a}`;
    case "strTmp": return `このターン力+${a}`;
    case "dex": return `堅さ+${a}`;
    case "weak": return `ひるみ${a}`;
    case "vuln": return `すき${a}`;
    case "weakAll": return `全員にひるみ${a}`;
    case "vulnAll": return `全員にすき${a}`;
    case "psn": return `毒${a}`;
    case "psnAll": return `全員に毒${a}`;
    case "psnMul": return `相手の毒を${a}倍にする`;
    case "psnMulAll": return `全員の毒を${a}倍にする`;
    case "heal": return `${a}回復`;
    case "hurt": return `HPを${a}失う`;
    case "slam": return "ブロックと同じダメージ";
    case "drain": return "与えた分回復";
    case "dblBlk": return "ブロックを2倍にする";
    case "dblStr": return "力を2倍にする";
    case "add": return `「${DK_CARDS[a].n}」を${b}枚${c === "hand" ? "手札に加える" : "捨て札に加える"}`;
    case "exhRand": return `手札を${a}枚消す`;
    case "exhNonAtk": return `攻撃以外の手札をすべて消し、1枚につきブロック${a}`;
    case "dmgPer": return a ? `${a}ダメージ。${DK_SRC[c]}1枚につき+${b}` : `${DK_SRC[c]}と同じダメージ`;
    case "pw": return DK_PW[a](b);
    case "ifT": return `${DK_IF[a]}${dkOpDesc(b)}`;
  }
  return "";
}
function dkDesc(c) {
  if (c.d) return c.d;
  return c.fx.map(dkOpDesc).join("。") + (c.ex ? "。使うと消える" : "");
}

/* ---------- 敵 ----------
   行動（move）：a=攻撃 h=回数 b=ブロック s=力（自分） sAll=力（仲間全員） w=ひるみ v=すき fr=もろい p=毒（あなたに）
   add=[カード, 枚数, "disc"/"draw"/"hand"] heal=回復（自分） healAll=仲間を回復 summon=仲間を呼ぶ charge=力をためる（何もしない）
   drain=与えた分回復 enLoss=次のターンのエネルギー-
   A は階ごとの基本の攻撃力。 */
const DK_KINDS = {
  brute: { ja: "荒くれ", moves: A => [{ a: A }, { a: A }, { a: Math.round(A * 1.6) }] },
  turtle: { ja: "甲羅", curl: 7, moves: A => [{ b: Math.round(A * 1.3), a: Math.round(A * 0.5) }, { a: A }] },
  hexer: { ja: "呪い", moves: A => [{ w: 2, v: 1 }, { a: A }, { add: ["kizu", 2, "disc"], a: Math.round(A * 0.5) }] },
  rager: { ja: "怒り", ritual: 1, moves: A => [{ a: Math.round(A * 0.8) }, { a: Math.round(A * 0.45), h: 2 }] },
  venom: { ja: "毒吐き", moves: A => [{ a: Math.round(A * 0.6), p: 3 }, { a: A }] },
  burner: { ja: "火吹き", moves: A => [{ add: ["yakedo", 2, "disc"] }, { a: A }, { a: Math.round(A * 1.3) }] },
  spiky: { ja: "とげ", thorns: 3, moves: A => [{ b: Math.round(A * 0.9) }, { a: A }, { a: A }] },
  charger: { ja: "溜め", moves: A => [{ charge: 1 }, { a: Math.round(A * 2.3) }, { a: Math.round(A * 0.6) }] },
  thief: { ja: "盗み", moves: A => [{ a: Math.round(A * 0.7), enLoss: 1 }, { a: A }, { b: A }] },
  leech: { ja: "吸血", moves: A => [{ a: A, drain: 1 }, { a: Math.round(A * 0.6), w: 1 }] },
  shaman: { ja: "鼓舞", moves: A => [{ sAll: 2, b: Math.round(A * 0.6) }, { a: A }, { a: A }] },
  healer: { ja: "癒し", moves: A => [{ healAll: Math.round(A * 1.2) }, { a: Math.round(A * 0.8) }] },
  binder: { ja: "縛り", moves: A => [{ fr: 2, w: 1 }, { a: A }, { a: Math.round(A * 1.2) }] },
  splitter: { ja: "分裂", split: 1, moves: A => [{ a: A }, { a: Math.round(A * 0.7), h: 2 }] },
  bomber: { ja: "爆弾", bomb: 3, moves: A => [{ a: Math.round(A * 0.5) }] },
  dazer: { ja: "惑わし", moves: A => [{ add: ["memai", 2, "draw"], a: Math.round(A * 0.6) }, { a: A }] },
  swarm: { ja: "群れ", moves: A => [{ a: Math.round(A * 0.55) }, { a: Math.round(A * 0.35), h: 2 }] }
};
const DK_KIND_LIST = Object.keys(DK_KINDS).filter(k => k !== "swarm");
const dkKindOf = mon => DK_KIND_LIST[(mon * 7 + 3) % DK_KIND_LIST.length];
// 強敵（固定の顔ぶれ）
const DK_ELITES = {
  knight: { mon: 99, ja: "鉄の騎士", hp: 1.0, moves: A => [{ b: 14, s: 2 }, { a: Math.round(A * 1.4) }, { a: Math.round(A * 0.7), h: 2 }] },
  beast: { mon: 95, ja: "うろこの獣", hp: 1.1, enrage: 1, moves: A => [{ a: A }, { a: Math.round(A * 1.5) }, { b: 10, a: Math.round(A * 0.6) }] },
  mage: { mon: 63, ja: "キノコの魔道士", hp: 0.85, moves: A => [{ add: ["memai", 2, "hand"], w: 2 }, { a: Math.round(A * 1.3) }, { a: Math.round(A * 0.5), h: 3 }] },
  twins: { mon: 91, ja: "ふたごガエル", hp: 0.55, pair: true, moves: A => [{ a: Math.round(A * 0.8), v: 1 }, { a: Math.round(A * 0.5), h: 2 }, { b: 8, s: 1 }] }
};
// 塔の主（3体から1体）
const DK_BOSSES = {
  glacier: { mon: 101, ja: "氷河の巨人", hp: 125, phase: { s: 3, add: ["memai", 2, "draw"] },
    moves: () => [{ b: 22, s: 2 }, { a: 9, h: 2 }, { charge: 1 }, { a: 28 }, { a: 14, fr: 2 }] },
  dragon: { mon: 88, ja: "あおい竜王", hp: 120, ritual: 1,
    moves: () => [{ a: 6, h: 3 }, { add: ["yakedo", 2, "disc"], b: 12 }, { a: 16, w: 2 }, { a: 12 }] },
  witch: { mon: 86, ja: "月の魔女", hp: 105, summonFirst: 1,
    moves: () => [{ w: 2, v: 2, fr: 2, add: ["kizu", 2, "draw"] }, { a: 15 }, { summon: 2 }, { heal: 12, sAll: 1 }, { a: 7, h: 2 }] },
  yoru: { mon: 72, ja: "夜の竜", hp: 150, ritual: 1, phase: { s: 2, add: ["memai", 2, "draw"] },
    moves: () => [{ a: 7, h: 3 }, { b: 20, w: 2, v: 2 }, { add: ["yakedo", 2, "draw"], a: 10 }, { charge: 1 }, { a: 30 }] }
};
const DK_MINION = [17, 1, 32, 21, 51, 96, 110, 59];


/* ---------- 島めぐり ----------
   島ごとに10階。頂上の主をたおすと灯がともり、次の島への船が出る（初めて渡るときだけ船賃）。
   h・a は敵のHPと攻撃の倍率（bh・ba は塔の主）。2つ目の島からは、小判で強いカードを買わないと進みにくい。 */
const DK_PLAY_COST = 5, DK_SHIP_COST = 50;
const DK_ISLES = [
  { ja: "霧の島", boss: "witch", h: 0.8, a: 0.85, bh: 0.6, ba: 0.75, bg: [["ruins", "village"], ["forest"]] },
  { ja: "氷の島", boss: "glacier", h: 1.1, a: 1.05, bh: 0.95, ba: 0.95, bg: [["cave"], ["cellar", "cave"]] },
  { ja: "嵐の島", boss: "dragon", h: 1.25, a: 1.12, bh: 1.1, ba: 1.02, bg: [["harbor", "canal"], ["storm", "sea"]] },
  { ja: "星の島", boss: "yoru", h: 1.35, a: 1.18, bh: 1.15, ba: 1.06, bg: [["gate", "castle"], ["night_hall", "throne", "hall"]] }
];
/* 最初から使えるカード（系統ごとに少しずつ） */
const DK_FREE = ["nidan", "takeru", "dokuha", "shibire", "ukenagashi", "taiatari", "hitoiki", "suteishi"];
/* 灯守の道（この塔専用のパス）。塔で遊ぶと経験値がたまり、段が上がるごとにカードが使えるようになる。
   5段ごとに「めずらしい」カード。ここに無いカードは小判で買う */
const DK_PASS_R1 = ["kobushi", "kamae", "dokubari", "tobidougu", "ashibarai", "kakugo", "omoi", "mikiri", "kemuri", "sokkou", "teate", "moyasu", "renda", "hangeki", "eguri", "mitoshi", "nagi", "tegaru", "juuji", "mamorinuki", "kirikaeshi", "aseri", "tsuranuki", "ikaku", "fumidasu", "tsubute", "todome", "teppeki"];
const DK_PASS_R2 = ["kiai", "dokugiri", "tate", "yomi", "kajiba", "otakebi", "hebi"];
const DK_PASS = (() => { const a = [], r1 = DK_PASS_R1.slice(), r2 = DK_PASS_R2.slice(); for (let t = 1; t <= 35; t++) a.push(t % 5 === 0 ? r2.shift() : r1.shift()); return a; })();
const dkPassNeed = t => 60 + 12 * t;   // t段に上がるのに必要な経験値（前の段から）
function dkPassInfo(xp) { let t = 0, left = xp || 0; while (t < DK_PASS.length && left >= dkPassNeed(t + 1)) { left -= dkPassNeed(t + 1); t++; } return { tier: t, cur: left, need: t < DK_PASS.length ? dkPassNeed(t + 1) : 0 }; }
const dkPassOf = id => DK_PASS.indexOf(id) + 1;   // 何段で使えるようになるか（0＝道には無い）
const DK_XP = { fight: 4, elite: 10, boss: 25, rest: 1, shrine: 1, chest: 1, event: 1 };

/* 物語：島に着いたとき（0）と、各階（1〜10）、灯をともしたとき（11） */
const DK_STORY = [
  ["霧の海に浮かぶ島々。むかしは塔の灯が航路を照らし、船が行き来していた。ある夜、灯がひとつ残らず消え、海は霧に閉ざされた。灯守の見習いのあなたは、最初の島の塔の前に立っている。",
   "塔の入口。苔むした石段が上へ続いている。足もとに、だれかが落とした古い手帳があった。",
   "手帳には「灯は奪われた。頂の主が、灯の火を抱えて眠っている」と書いてある。",
   "壁に爪あと。霧が出てから、魔物が塔に住みつくようになったらしい。",
   "窓の外は真っ白な霧。それでも、上の方がかすかに明るい気がする。",
   "半分まで来た。手帳の続き：「月の魔女は、灯の光で自分の夜を明るくしたかった」",
   "踊り場に小さな祭壇。花が供えてある。この島の人たちは、まだ灯を待っている。",
   "上の階から、笑い声のような風の音が聞こえる。",
   "手帳の最後のページ：「灯守は、ひとりで登りきった者がなる」",
   "頂上の扉の前。月の模様が刻まれている。息をととのえる。",
   "扉が開くと、灯の火を胸に抱いた魔女が待っていた。「この光は、もうわたしのもの」",
   "魔女が消えると、灯の火があなたの手に戻った。塔の頂で灯をともすと、霧の向こうに次の島の影が見えた。港に船が来ている。"],
  ["船は凍った海を進み、氷の島に着いた。島の塔は、まるごと氷に閉じこめられている。",
   "氷の割れ目から中に入る。吐く息が白い。",
   "壁の氷の中に、むかしの灯守たちの道具が見える。",
   "どこからか、地ひびきのような足音。塔そのものが揺れている。",
   "凍った階段で足をすべらせそうになる。手すりの氷が溶けた跡がある。だれかが先に登った？",
   "溶けた跡をたどると、小さなたき火の燃えかす。まだ少し温かい。",
   "燃えかすのそばに、前の島の手帳と同じ字のメモ。「氷河の巨人は、熱いものすべてを凍らせる」",
   "塔の中なのに雪が降っている。灯の熱が奪われているせいだ。",
   "メモの続き：「わたしは登りきれなかった。次の灯守に託す」",
   "頂上の扉が、内側から凍りついている。手のひらの灯の火をかざすと、少しずつ氷が溶けた。",
   "氷河の巨人が、凍った灯を抱えて立ちはだかる。",
   "巨人がくずれ落ち、凍っていた灯に火が戻った。塔の氷が音を立てて溶けていく。南の空に、雷雲をまとった島が見えた。"],
  ["嵐の島。港に着いたとたん、横なぐりの雨。塔の頂を、青い竜が回っている。",
   "塔の入口は流れこむ雨で川のよう。",
   "壁に、竜の鱗が刺さっている。一枚が手のひらより大きい。",
   "雷が落ちるたびに、塔の中が一瞬だけ真昼のように明るくなる。",
   "メモがまた見つかった。「竜王は、灯の火で嵐を起こしている」",
   "嵐の音が強くなる。上へ行くほど、風で体が持っていかれそうになる。",
   "メモの主の名前が書いてあった。あなたに灯守の仕事を教えてくれた、師匠の字だった。",
   "師匠はこの島で消息を絶ったと聞いていた。上にいるのかもしれない。",
   "壁に師匠の伝言。「最後の島の竜が、すべての灯を集めて夜を作ろうとしている」",
   "頂上の扉。雷鳴と、竜の咆哮が重なる。",
   "あおい竜王が、灯を雷雲に変えて待ちかまえている。",
   "竜王がたおれ、嵐がやんだ。灯をともすと、雲の切れ間に星空が見えた。その一番高いところに、最後の島が浮かんでいる。"],
  ["星の島。空の上にある、最後の島。ここだけは霧も嵐もなく、ただ静かな夜が続いている。",
   "塔の中は星明かりだけ。足音がやけに大きく響く。",
   "壁一面に、消えた灯の絵が描かれている。島々の灯が、ここに集められていた。",
   "古い灯守の衣が落ちていた。師匠のものだ。",
   "衣のポケットに手紙。「夜の竜は、灯を消せば夜がずっと続くと信じている」",
   "手紙の続き：「夜が嫌いなわけではない。朝を知らないだけなのだ」",
   "窓から下を見ると、これまでの島の灯が小さく光っている。あなたがともした灯だ。",
   "階段の途中で、師匠が眠っていた。息はある。まずは先へ進む。",
   "師匠が目をさまして言った。「最後の灯は、おまえがともせ」",
   "頂上の扉。夜そのものが、扉の向こうで息をしている。",
   "夜の竜が、星の光をまとって翼を広げる。",
   "夜の竜が静かに目を閉じると、空の端から朝が来た。すべての塔に灯がともり、霧の海に船が行き交う。あなたは、一人前の灯守になった。"]
];

/* ふしぎな出来事。opt は2つ。効果は deck.js の dkEvent で */
const DK_EVENTS = [
  { k: "izumi", ja: "光る泉", txt: "澄んだ水がわいている。飲むと体が軽くなりそうだ。", opt: [["heal", "飲む（HPを25%回復）"], ["maxhp", "顔を洗う（最大HP+4）"]] },
  { k: "saidan", ja: "古い祭壇", txt: "祭壇に、カードが1枚置かれている。手を伸ばすと、少し痛みが走る。", opt: [["rare", "取る（HP-8、めずらしいカード）"], ["leave", "立ち去る"]] },
  { k: "shounin", ja: "旅の商人", txt: "フードの商人が手招きしている。「そのカード、別のと取りかえてやろう」", opt: [["swap", "デッキのカード1枚を、別のカードに取りかえる"], ["leave", "断る"]] },
  { k: "kaze", ja: "追い風", txt: "窓から強い風が吹きこんできた。背中を押されるようだ。", opt: [["card", "カードを1枚えらんで入れる"], ["heal", "ひと休み（HPを25%回復）"]] },
  { k: "kagami", ja: "くもった鏡", txt: "鏡の中のあなたが、デッキの1枚を指さしている。", opt: [["dup", "そのカードを写す（同じカードが増える）"], ["leave", "見なかったことにする"]] }
];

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

/* ===== ミッション：部門ごとに段階つき。達成すると右上に右からポップが出る =====
   達成かどうかは毎回記録から計算するので、巻き戻らない。小判は econ() で足す。 */
const MIS_CAT = [
  ["time", "勉強時間"], ["habit", "習慣"], ["words", "英単語"], ["japanese", "古文・政経"],
  ["skill", "文法・演習"], ["fit", "体づくり"], ["rpg", "冒険"], ["yokai", "お化け"]
];
let misCache = null, misAt = 0, misBusy = false;
function misStats() {
  const e = econ(), keys = Object.keys(S.days);
  const vals = st => Object.values((st && st.w) || {});
  const fastSum = st => vals(st).reduce((a, s) => a + (s[1] || 0), 0);
  const known = (st, n) => vals(st).filter(s => (s[0] || 0) >= n).length;
  let best = 0, run = 0, prev = null, goalDays = 0, maxDay = 0, early = 0;
  for (const k of keys.sort()) {
    const m = minOf(k); maxDay = Math.max(maxDay, m);
    const ok = m >= targetFor(modeOf(k)); if (ok) goalDays++;
    run = ok && prev && addDays(prev, 1) === k ? run + 1 : ok ? 1 : 0; if (ok) prev = k; best = Math.max(best, run);
    if ((S.days[k] || {}).goal) early++;
  }
  const fitDays = keys.filter(fitOk).length, cardioTot = keys.reduce((a, k) => a + cardioMin(k), 0);
  const postDays = keys.filter(postureOk).length, snackDays = keys.filter(k => fitOf(k).snack === true).length, weighDays = keys.filter(k => fitOf(k).weight).length;
  const r = S.rpg || {}, g = r.game || {}, lv = Math.max(0, ...((g.party || []).map(h => h.lv || 0)));
  const reviews = keys.filter(k => (S.days[k] || {}).review).length;
  const quizOk = Object.values((S.seikei && S.seikei.quiz) || {}).reduce((a, x) => a + (x[0] || 0), 0);
  const gram = Object.values(S.grammar.units || {}).filter(u => u.passed).length;
  return {
    h: e.totalMin / 60, maxDay: maxDay / 60, goalDays, best, streak: Math.max(best, streakNow()), pomos: e.pomos, clears: e.clears, early, reviews,
    wFast: fastSum(S.words), wKnown: known(S.words, 3), wMaster: known(S.words, 5),
    kFast: fastSum(S.kobun), kKnown: known(S.kobun, 3), sFast: fastSum(S.seikei), quizOk,
    cloze: S.cloze.correct || 0, gram, scores: (S.scores || []).length, bests: e.bests,
    fitDays, cardioTot, postDays, snackDays, weighDays,
    ch: (r.cleared || []).length, lv, dex: Object.keys(r.dex || {}).length, steps: g.steps || 0, gold: g.gold || 0,
    own: Object.keys(S.game.owned || {}).length, gacha: S.game.gacha || 0, outfits: ((S.game.outfits || {}).owned || []).length, tier: typeof passTier === "function" ? passTier() : 0
  };
}
/* [部門, 指標, 段階の数字, 名前(n), 単位, 小判の倍率] */
const MIS_DEF = [
  ["time", "h", [1, 5, 10, 25, 50, 75, 100, 150, 200, 300, 400, 500, 650, 800, 1000, 1100], n => "累計" + n + "時間", "h", 1],
  ["time", "maxDay", [3, 5, 8, 10, 12], n => "1日に" + n + "時間", "h", 2],
  ["time", "goalDays", [1, 3, 7, 14, 30, 50, 75, 100], n => "目標時間を達成した日 " + n + "日", "日", 1.5],
  ["habit", "streak", [2, 3, 5, 7, 14, 21, 30, 60], n => "連続達成 " + n + "日", "日", 2],
  ["habit", "clears", [1, 3, 7, 15, 30, 50, 80], n => "ノルマ全クリア " + n + "日", "日", 1.5],
  ["habit", "pomos", [1, 10, 25, 50, 100, 200, 300, 500], n => "ポモドーロ " + n + "セット", "セット", 1],
  ["habit", "early", [1, 5, 15, 30], n => "今日の目標を書いた日 " + n + "日", "日", 1],
  ["habit", "reviews", [1, 5, 15, 30], n => "夜の振り返り " + n + "日", "日", 1],
  ["words", "wFast", [50, 200, 500, 1000, 2000, 3500, 5000, 8000, 12000], n => "英単語を即答 のべ" + n + "回", "回", 1],
  ["words", "wKnown", [50, 100, 300, 500, 800, 1000, 1200, 1500], n => "英単語 " + n + "語を定着（3回連続即答）", "語", 1.5],
  ["words", "wMaster", [100, 500, 1000, 1500], n => "英単語 " + n + "語を完璧に（5回連続）", "語", 2],
  ["words", "cloze", [10, 50, 150, 300, 600], n => "穴埋め " + n + "問正解", "問", 1],
  ["japanese", "kFast", [30, 150, 400, 800, 1500, 2500], n => "古文単語を即答 のべ" + n + "回", "回", 1],
  ["japanese", "kKnown", [30, 100, 200, 317], n => "古文単語 " + n + "語を定着", "語", 1.5],
  ["japanese", "sFast", [50, 300, 800, 1500, 3000], n => "政経を即答 のべ" + n + "回", "回", 1],
  ["japanese", "quizOk", [20, 100, 300, 600], n => "政経4択 " + n + "問正解", "問", 1],
  ["skill", "gram", [1, 5, 10, 14, 20, 27, 34], n => "文法 " + n + "単元に合格", "単元", 2],
  ["skill", "scores", [1, 3, 5, 10, 20, 30], n => "過去問・模試を " + n + "回記録", "回", 2],
  ["skill", "bests", [1, 3, 5, 10], n => "自己ベスト更新 " + n + "回", "回", 2],
  ["fit", "fitDays", [1, 3, 6, 12, 24, 36, 52, 78], n => "筋トレ完了 " + n + "回", "回", 1.5],
  ["fit", "cardioTot", [20, 100, 300, 600, 1000, 2000], n => "有酸素 合計" + n + "分", "分", 1],
  ["fit", "postDays", [1, 7, 14, 30, 60, 100], n => "姿勢リセット " + n + "日", "日", 1],
  ["fit", "snackDays", [1, 7, 14, 30, 60], n => "間食100kcal以内 " + n + "日", "日", 1],
  ["fit", "weighDays", [1, 4, 8, 16, 26], n => "体重を記録 " + n + "回", "回", 1],
  ["rpg", "ch", [1, 2, 4, 6, 8, 10, 12], n => "物語 " + n + "章クリア", "章", 2],
  ["rpg", "lv", [5, 10, 20, 30, 40, 50, 60], n => "パーティーがLv" + n + "に", "Lv", 1.5],
  ["rpg", "dex", [10, 25, 50, 75, 100], n => "モンスター図鑑 " + n + "種", "種", 1.5],
  ["rpg", "steps", [500, 2000, 5000, 10000], n => n + "歩 歩く", "歩", 1],
  ["yokai", "own", [3, 5, 10, 15, 20, 24], n => "お化けを " + n + "体集める", "体", 1.5],
  ["yokai", "gacha", [1, 10, 30, 50, 100], n => "ガチャを " + n + "回まわす", "回", 1],
  ["yokai", "outfits", [1, 3, 5, 10], n => "小物を " + n + "個集める", "個", 1],
  ["yokai", "tier", [1, 5, 10, 20, 30], n => "百鬼の道 " + n + "段", "段", 1.5]
];
const MISSIONS = MIS_DEF.flatMap(([cat, key, steps, name, unit, mul]) => steps.map((n, i) => ({
  id: key + "_" + n, cat, key, n, name: name(n), unit, koban: Math.round((10 + i * 15) * mul / 5) * 5
})));
const MIS_BY_ID = Object.fromEntries(MISSIONS.map(m => [m.id, m]));
// 着せ替えはやめたので、小物のミッションは画面に出さない（もらった小判は減らさない）
const MIS_SHOWN = MISSIONS.filter(m => m.key !== "outfits");
function misState() {
  if (misCache && Date.now() - misAt < 1500) return misCache;
  let st; misBusy = true; try { st = misStats(); } catch (e) { st = {}; } finally { misBusy = false; }
  // 一度達成したものは S.game.mis に残すので、連続が切れたり冒険をはじめからにしても消えない
  const kept = (S.game && S.game.mis) || [];
  misCache = { st, done: new Set([...kept.filter(id => MIS_BY_ID[id]), ...MISSIONS.filter(m => (st[m.key] || 0) >= m.n).map(m => m.id)]) }; misAt = Date.now();
  return misCache;
}
function missionKoban() { if (misBusy) return 0; const d = misState().done; return MISSIONS.reduce((a, m) => a + (d.has(m.id) ? m.koban : 0), 0); }

/* ---- 達成ポップ（右上・右からニョキっと） ---- */
const MIS_SEEN = "kr-mis-seen";
let misQueue = [], misShowing = false, misSaving = false; const misPopped = new Set();
function missionCheck() {
  if (typeof allLoaded === "function" && !allLoaded()) return;
  const d = misState().done;
  const kept = new Set((S.game && S.game.mis) || []), add = [...d].filter(id => !kept.has(id));
  if (add.length && backend && !misSaving) { misSaving = true; patchDoc("game", v => { v.mis = [...new Set([...(v.mis || []), ...add])]; }).catch(() => {}).finally(() => { misSaving = false; }); }
  // 出すのは「クラウドの達成記録（S.game.mis）にまだ無いもの」だけ。端末の記録は消えることがあるので使わない
  let seen = []; try { seen = JSON.parse(localStorage.getItem(MIS_SEEN) || "[]") || []; } catch (e) {}
  const sn = new Set(seen), fresh = MISSIONS.filter(m => d.has(m.id) && !kept.has(m.id) && !sn.has(m.id) && !misPopped.has(m.id));
  for (const id of d) { misPopped.add(id); sn.add(id); }
  try { localStorage.setItem(MIS_SEEN, JSON.stringify([...sn])); } catch (e) {}
  if (!fresh.length || !kept.size) return; // 記録がまだ空のときは、今までの分を黙って記録するだけ
  misQueue.push(...fresh.slice(-5)); misNext();
}
function misNext() {
  if (misShowing || !misQueue.length) return;
  misShowing = true; const m = misQueue.shift();
  const el = document.createElement("div"); el.className = "mpop"; el.setAttribute("role", "status");
  el.innerHTML = `<span class="mpop-ic"><svg><use href="#i-star"/></svg></span><span class="mpop-tx"><small>ミッション達成</small><b>${esc(m.name)}</b></span><span class="mpop-rw"><i class="koban"></i>+${m.koban}</span>`;
  el.onclick = () => { go("record"); misTab = m.cat; misOpen = true; renderMissions(); };
  document.body.appendChild(el); sfx("coin");
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("in")));
  setTimeout(() => { el.classList.remove("in"); el.classList.add("out"); setTimeout(() => { el.remove(); misShowing = false; misNext(); }, 420); }, 2800);
}

/* ---- 一覧（記録タブ） ---- */
let misTab = "time", misOpen = false;
function renderMissions() {
  const box = $("misList"); if (!box) return;
  const { st, done } = misState();
  $("misSum").textContent = done.size + " / " + MIS_SHOWN.length;
  const chips = MIS_CAT.map(([id, nm]) => { const all = MIS_SHOWN.filter(m => m.cat === id), n = all.filter(m => done.has(m.id)).length; return `<button type="button" data-mc="${id}" aria-pressed="${id === misTab}">${nm}<small>${n}/${all.length}</small></button>`; }).join("");
  const list = MIS_SHOWN.filter(m => m.cat === misTab);
  const keys = [...new Set(list.map(m => m.key))];
  const next = keys.map(k => list.find(m => m.key === k && !done.has(m.id))).filter(Boolean), got = list.filter(m => done.has(m.id));
  const row = m => { const v = st[m.key] || 0, ok = done.has(m.id), pct = clamp(100 * v / m.n, 0, 100);
    return `<li class="mis${ok ? " ok" : ""}"><span class="mis-ic"><svg><use href="#i-${ok ? "check" : "star"}"/></svg></span><div><b>${esc(m.name)}</b>${ok ? "" : `<div class="bar-p"><i style="width:${pct}%"></i></div><small>${Math.floor(v * 10) / 10} / ${m.n}${esc(m.unit)}</small>`}</div><span class="mis-rw"><i class="koban"></i>${m.koban}</span></li>`; };
  const h = `<div class="mischips">${chips}</div><ul class="mislist">${next.map(row).join("") || '<li class="mis-sep">この部門は全部達成！</li>'}</ul>` +
    (got.length ? `<details class="misgot"><summary>達成したミッション ${got.length}</summary><ul class="mislist">${got.slice().reverse().map(row).join("")}</ul></details>` : "") +
    `<div class="note" style="text-align:center;margin-top:6px">この部門 ${got.length} / ${list.length}</div>`;
  if (box.dataset.v !== h) { box.innerHTML = h; box.dataset.v = h; }
  const c = $("misCard"); if (misOpen && c && !c.open) { c.open = true; c.scrollIntoView({ block: "start", behavior: "smooth" }); misOpen = false; }
}
function bindMissions() {
  const box = $("misList"); if (!box) return;
  box.addEventListener("click", e => { const b = e.target.closest("[data-mc]"); if (!b) return; misTab = b.dataset.mc; renderMissions(); sfx("tap"); });
}

/* ===== 勉強時間を自動で数える =====
   1) タイマーが止まっているあいだも、勉強タブと冒険タブで操作していた時間は勉強時間に足す。
      操作と操作の間が90秒以内ならその間を数える（それより空いたら、離れていたとみなす）。
   2) アプリを開いたら、タイマーを自動で始める（設定で切れる）。
      開いてすぐ（2分以内）にアプリを離れたら、確認だけとみなして記録しない。 */
const AT_GAP = 90e3, AT_FIRST = 5e3;
let atLast = 0, atSubj = "en", atAcc = 0, atT = 0;
const timerWorking = () => { const t = S.timer || {}; return !!(t.running && (!t.phase || t.phase === "work") && !t.paused); };
function atSubjNow() {
  if (currentView === "learn") return learnTab === "kobun" ? "ja" : learnTab === "seikei" ? "se" : "en";
  return "en";
}
function studyTick() {
  if (timerWorking() || !backend || !allLoaded()) { atLast = 0; return; }
  const now = Date.now(), subj = atSubjNow();
  if (atLast && subj !== atSubj) atFlush();
  atAcc += atLast && now - atLast < AT_GAP ? now - atLast : AT_FIRST;
  atLast = now; atSubj = subj;
  clearTimeout(atT); atT = setTimeout(() => { atFlush(); atLast = 0; }, AT_GAP);
  if (atAcc >= 60e3) atFlush();
}
function atFlush() {
  const min = Math.floor(atAcc / 6000) / 10; // 0.1分きざみ。端数は次に回す
  if (min <= 0) return;
  atAcc -= min * 60000;
  commitStudy(dayKey(), min, atSubj, false).catch(() => {});
}

/* ---- 開いたら自動でタイマー ---- */
let atAuto = null, atHiddenAt = 0;
function autoTimerOn() { return S.settings.autoTimer !== false; }
function nextSubj() { const t = typeof nextTask === "function" ? nextTask() : null; return (t && t.subj && t.subj !== "fit") ? t.subj : "en"; }
async function autoStart() {
  if (!autoTimerOn() || !backend || !allLoaded() || (S.timer && S.timer.running) || busy) return;
  tSubj = nextSubj();
  await timerStart();
  atAuto = { at: Date.now(), touched: false };
  toast("タイマーを自動で始めた（" + SUBJ[tSubj] + "）");
}
async function autoDiscard() {
  // 開いてすぐ離れた：記録せずに止める
  if (!atAuto || atAuto.touched || !S.timer || !S.timer.running || busy) return;
  atAuto = null; busy = true;
  try { await backend.save("timer", { running: false }); } finally { busy = false; }
}
function bindAutoTime() {
  for (const id of ["v-learn", "v-rpg"]) { const el = $(id); if (el) el.addEventListener("pointerdown", studyTick, { capture: true, passive: true }); }
  document.addEventListener("pointerdown", () => { if (atAuto) atAuto.touched = Date.now() - atAuto.at > 4000; }, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      atFlush(); atLast = 0; atHiddenAt = Date.now();
      if (atAuto && Date.now() - atAuto.at < 120e3) autoDiscard();
    } else {
      if (atHiddenAt && Date.now() - atHiddenAt > 60e3) autoStart();
      atHiddenAt = 0;
    }
  });
  // 起動時：読み込みが終わったら1回だけ
  const once = setInterval(() => { if (backend && allLoaded()) { clearInterval(once); autoStart(); } }, 500);
  setTimeout(() => clearInterval(once), 30000);
  $("runbar").onclick = e => { if (e.target.closest("[data-rb=stop]")) { if (atAuto) atAuto = null; timerStop(); return; } go("timer"); };
  setInterval(renderRunbar, 1000);
}
/* ---- どの画面でも見える「計測中」の帯 ---- */
function renderRunbar() {
  const t = S.timer || {}, el = $("runbar"); if (!el) return;
  const show = !!t.running && currentView !== "timer";
  el.hidden = !show; if (!show) return;
  const v = timerView(); let clock;
  if (v.phase === "legacy") { const s = Math.floor(v.el / 1000); clock = pad(Math.floor(s / 60)) + ":" + pad(s % 60); }
  else { const s = Math.ceil((v.left || 0) / 1000); clock = pad(Math.floor(s / 60)) + ":" + pad(s % 60); }
  const lab = t.phase === "break" ? "休憩中" : t.paused ? "一時停止" : "計測中・" + (SUBJ[t.subject] || "英語");
  const h = `<span class="rb-dot${t.phase === "break" || t.paused ? " off" : ""}"></span><b>${lab}</b><span class="num rb-clock">${clock}</span><button type="button" data-rb="stop">止める</button>`;
  if (el.dataset.v !== h) { el.innerHTML = h; el.dataset.v = h; }
}

/* ===== 聞き流し（バックグラウンド英単語モード） =====
   方式：音声ファイルを1つの <audio> で順番に再生する（Media Session でロック画面から操作）。
   「間」もタイマーではなく無音ファイル（0.5秒）をくり返して作る。iPhone は裏に回るとタイマーが遅れるため。
   1語＝1セット。通常：英語 → 間 → 日本語 → 短い間。チャレンジ：ピコン → 英語 → 回答時間 → 日本語 → 短い間。
   一時停止して再開すると、止めた「段階」の頭からやり直す（英語の途中で止めたら英語をもう一度）。
   正解・不正解は記録しない（頭の中で答える形なので）。記録するのは再生の履歴だけ。 */
const LISTEN_DEF = { gap: 0.5, freq: 10, ans: 4, src: "miss", review: 0, vol: 1 };
const LS = { state: "stop", queue: [], qi: 0, steps: [], si: 0, rep: 0, cur: null, chal: false, toChal: 0, token: 0, done: 0, hist: {}, msg: "" };
let lsAudio = null;
const lsSet = () => ({ ...LISTEN_DEF, ...((S.settings && S.settings.listen) || {}) });
const lsPack = () => (typeof AUDIO_PACK !== "undefined" && AUDIO_PACK) || {};
const lsHas = id => { const p = lsPack(); return !!(p[id + "_en"] && p[id + "_ja"]); };
const lsKnown = id => ((((S.words && S.words.w) || {})[id] || [])[0] || 0) >= 3;
const lsMiss = id => ((((S.words && S.words.w) || {})[id] || [])[2] || 0);

/* 順番表（キュー）を先に作る：定着した語は外す → 重みづけ → シャッフル → 復習枠を混ぜる */
function lsBuildQueue() {
  const set = lsSet(), items = DECKS.en.items.filter(w => lsHas(w.id)), seen = (S.words && S.words.w) || {};
  const hist = { ...(((S.game || {}).listen) || {}), ...LS.hist };
  let pool = items.filter(w => !lsKnown(w.id));
  if (set.src === "unknown") pool = pool.filter(w => !seen[w.id] || (seen[w.id][1] || 0) === 0).concat(pool.filter(w => seen[w.id] && (seen[w.id][1] || 0) > 0)).slice(0, Math.max(1, pool.length));
  const weight = w => {
    let x = 1;
    if (set.src === "miss") x += lsMiss(w.id) * 3;
    if (set.src === "unknown" && !(seen[w.id] && seen[w.id][1])) x += 2;
    const h = hist[w.id]; if (h && h[2]) { const hrs = (Date.now() - h[2]) / 36e5; if (hrs < 2) x *= 0.3; else if (hrs > 48) x *= 1.5; } // 最近流しすぎた語は減らし、長く流れていない語は増やす
    return x;
  };
  // 重みつきシャッフル（重いものほど前に来やすい）
  const q = pool.map(w => ({ id: w.id, k: Math.pow(Math.random(), 1 / weight(w)) })).sort((a, b) => b.k - a.k).map(x => x.id);
  if (set.review > 0) { const known = items.filter(w => lsKnown(w.id)).map(w => w.id).sort(() => Math.random() - 0.5); for (let i = set.review - 1, j = 0; i < q.length && j < known.length; i += set.review, j++) q.splice(i, 0, known[j]); }
  return q;
}
function lsSteps(chal) {
  const set = lsSet(), g = n => n > 0 ? { k: "gap", n: Math.max(1, Math.round(n / 0.5)) } : null;
  return (chal ? [{ k: "pikon" }, g(0.5), { k: "en" }, g(set.ans), { k: "ja" }, g(1)] : [{ k: "en" }, g(set.gap), { k: "ja" }, g(1)]).filter(Boolean);
}
function lsNextChalCount() { const f = Math.max(2, lsSet().freq); return Math.max(1, Math.round(f * (0.6 + Math.random() * 0.8))); }
/* 次のセットへ（前のセットが完全に終わってから呼ぶ） */
function lsNextSet() {
  // 再生中にほかの練習で定着した語は、ここで飛ばす
  while (LS.qi < LS.queue.length && lsKnown(LS.queue[LS.qi]) && lsSet().review === 0) LS.qi++;
  if (LS.qi >= LS.queue.length) { LS.queue = lsBuildQueue(); LS.qi = 0; }
  if (!LS.queue.length) { LS.msg = "再生できる単語がない"; lsStop(); return false; }
  const id = LS.queue[LS.qi++], w = DECKS.en.items[DECKS.en.index.get(id)];
  LS.toChal--; LS.chal = LS.toChal <= 0; if (LS.chal) LS.toChal = lsNextChalCount();
  LS.cur = { id, en: w ? w.q : id, ja: w ? lsShortJa(w.a) : "" }; LS.steps = lsSteps(LS.chal); LS.si = 0; LS.rep = 0; LS.showJa = false;
  const h = LS.hist[id] || [...((((S.game || {}).listen) || {})[id] || [0, 0, 0])]; h[0] = (h[0] || 0) + (LS.chal ? 0 : 1); h[1] = (h[1] || 0) + (LS.chal ? 1 : 0); h[2] = Date.now(); LS.hist[id] = h;
  if (++LS.done % 10 === 0) lsSaveHist();
  lsMeta(); return true;
}
function lsShortJa(a) { return String(a).replace(/<br\s*\/?>/g, "　").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").split("　")[0].replace(/^①/, ""); }
/* いまの段階を鳴らす。終わったら ended で次の段階へ */
function lsPlayStep() {
  const st = LS.steps[LS.si]; if (!st) { if (!lsNextSet()) return; return lsPlayStep(); }
  const p = lsPack(), src = st.k === "en" ? p[LS.cur.id + "_en"] : st.k === "ja" ? p[LS.cur.id + "_ja"] : st.k === "pikon" ? p._pikon : p._gap;
  if (st.k === "ja") LS.showJa = true;
  lsAudio.src = src; lsAudio.volume = Math.min(1, Math.max(0, lsSet().vol)); const tk = LS.token;
  const pr = lsAudio.play(); if (pr && pr.catch) pr.catch(() => { if (tk === LS.token && LS.state === "play") { LS.state = "pause"; renderListen(); } });
  renderListen();
}
function lsEnded() {
  if (LS.state !== "play") return;
  const st = LS.steps[LS.si];
  if (st && st.k === "gap" && ++LS.rep < st.n) return lsPlayStep();
  LS.si++; LS.rep = 0;
  if (LS.si >= LS.steps.length) { if (!lsNextSet()) return; }
  lsPlayStep();
}
function lsEnsureAudio() {
  if (lsAudio) return;
  // iPhone（Safari 16.4以降）：音楽の再生として扱わせる → 消音モードでも鳴り、裏に回っても止まりにくい
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}
  lsAudio = new Audio(); lsAudio.preload = "auto"; lsAudio.setAttribute("playsinline", "");
  lsAudio.addEventListener("ended", () => lsEnded());
  if ("mediaSession" in navigator) {
    const ms = navigator.mediaSession, h = (a, f) => { try { ms.setActionHandler(a, f); } catch (e) {} };
    h("play", () => lsPlay()); h("pause", () => lsPause()); h("stop", () => lsStop()); h("nexttrack", () => lsSkip());
  }
}
function lsMeta() {
  if (!("mediaSession" in navigator) || !LS.cur) return;
  try { navigator.mediaSession.metadata = new MediaMetadata({ title: (LS.chal ? "チャレンジ！ " : "") + LS.cur.en.replace(/<[^>]+>/g, ""), artist: "聞き流し英単語", album: "FLASH PASS" }); } catch (e) {}
}
function lsPlay() {
  lsEnsureAudio(); LS.msg = "";
  try { if (navigator.audioSession && navigator.audioSession.type !== "playback") navigator.audioSession.type = "playback"; } catch (e) {}
  if (LS.state === "pause" && LS.cur) { LS.state = "play"; LS.rep = 0; lsPlayStep(); }
  else { LS.token++; LS.state = "play"; LS.queue = lsBuildQueue(); LS.qi = 0; LS.toChal = lsNextChalCount(); if (!lsNextSet()) return; lsPlayStep(); }
  if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "playing";
  renderListen();
}
function lsPause() { if (LS.state !== "play") return; LS.state = "pause"; LS.token++; try { lsAudio.pause(); } catch (e) {} lsSaveHist(); if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "paused"; renderListen(); }
function lsStop() { LS.state = "stop"; LS.token++; try { if (lsAudio) { lsAudio.pause(); lsAudio.removeAttribute("src"); lsAudio.load(); } } catch (e) {} LS.cur = null; lsSaveHist(); if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "none"; renderListen(); }
function lsSkip() { if (!LS.cur) return; LS.token++; LS.si = LS.steps.length; LS.rep = 0; if (!lsNextSet()) return; if (LS.state === "play") lsPlayStep(); else renderListen(); }
function lsSaveHist() {
  const add = LS.hist; if (!Object.keys(add).length || typeof backend === "undefined" || !backend || !allLoaded()) return;
  LS.hist = {};
  patchDoc("game", v => { v.listen = v.listen || {}; for (const [id, h] of Object.entries(add)) v.listen[id] = h; }).catch(() => {});
}

/* ---- 画面（勉強タブ「聞き流し」） ---- */
function renderListen() {
  const box = $("listenBox"); if (!box) return;
  const set = lsSet(), n = Object.keys(lsPack()).filter(k => /_en$/.test(k)).length, c = LS.cur, playing = LS.state === "play";
  const now = c ? `<div class="ls-now${LS.chal ? " chal" : ""}">${LS.chal ? '<span class="ls-tag">チャレンジ</span>' : ""}<b>${c.en}</b><span class="ls-ja">${LS.chal && !LS.showJa ? "？" : LS.showJa ? esc(c.ja) : "…"}</span></div>`
    : `<div class="ls-now idle"><b>聞き流し</b><span class="ls-ja">${esc(LS.msg || "英語と訳を流し続ける。ピコンが鳴ったらチャレンジ")}</span></div>`;
  const ctl = `<div class="ls-ctl"><button type="button" class="big-btn ls-main" data-ls="${playing ? "pause" : "play"}">${playing ? "一時停止" : LS.state === "pause" ? "再開" : "再生"}</button>
    <button type="button" class="btn" data-ls="skip"${c ? "" : " disabled"}>次の語</button><button type="button" class="btn" data-ls="stop"${LS.state === "stop" ? " disabled" : ""}>停止</button></div>`;
  const h = now + ctl + `<p class="note">${esc(lsPackInfo || "音声がある語：" + n + "語")}。定着した語は除外${LS.done ? "　この回：" + LS.done + "語" : ""}</p>`;
  if (box.dataset.v !== h) { box.innerHTML = h; box.dataset.v = h; }
  const f = $("listenSet"); if (f && !f.dataset.init) {
    f.dataset.init = "1";
    for (const [k, v] of Object.entries(set)) { const el = f.querySelector(`[name="${k}"]`); if (el) el.value = v; }
  }
}
function bindListen() {
  if (window.KR_AUDIO) setTimeout(() => lsLoadPack(false), 3000);
  const up = $("lsUpload"); if (up) up.addEventListener("change", e => { const f = e.target.files && e.target.files[0]; if (f) lsUploadPack(f); e.target.value = ""; });
  $("listenBox").addEventListener("click", e => { const b = e.target.closest("[data-ls]"); if (!b) return; const k = b.dataset.ls; if (k === "play") lsPlay(); else if (k === "pause") lsPause(); else if (k === "stop") lsStop(); else if (k === "skip") lsSkip(); });
  $("listenSet").addEventListener("change", e => {
    const f = e.currentTarget, v = {};
    for (const el of f.querySelectorAll("[name]")) v[el.name] = el.name === "src" ? el.value : Number(el.value);
    if (typeof ready === "function" && backend && allLoaded()) backend.save("settings", { ...S.settings, listen: v });
    if (LS.state !== "stop") { LS.queue = lsBuildQueue(); LS.qi = 0; } // 選び方が変わったら順番表を作り直す（いまの語は最後まで流す）
    toast("設定を変えた"); renderListen();
  });
}

/* ---- 音声パック（アプリ版）：Supabase の非公開の保管場所から1回だけ取り込み、端末に保存して使う ---- */
const LS_BUCKET = "kouryaku-audio", LS_CACHE = "kr-audio-v1";
let lsPackInfo = "";
function lsParsePack(buf) {
  const dv = new DataView(buf), n = dv.getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n, out = {};
  for (const [name, [off, len]] of Object.entries(head.files)) out[name] = URL.createObjectURL(new Blob([new Uint8Array(buf, base + off, len)], { type: "audio/mpeg" }));
  return { ver: head.ver, files: out };
}
async function lsLoadPack(force) {
  const A = window.KR_AUDIO; if (!A || !A.file) return;
  try {
    let buf = null, cache = null;
    try { cache = await caches.open("kr-audio-v2"); const hit = await cache.match(A.file); if (hit && !force) buf = await hit.arrayBuffer(); } catch (e) {}
    if (!buf) {
      lsPackInfo = "音声をダウンロード中…（初回のみ・約15MB）"; renderListen();
      const r = await fetch(A.file); if (!r.ok) throw new Error(r.status);
      buf = await r.arrayBuffer();
      try { if (cache) { for (const k of await cache.keys()) await cache.delete(k); await cache.put(A.file, new Response(buf)); } } catch (e) {}
    }
    const u = new Uint8Array(buf), plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: u.slice(0, 12) }, A.key, u.slice(12));
    const p = lsParsePack(plain); window.AUDIO_PACK = p.files;
    lsPackInfo = "音声：" + Object.keys(p.files).filter(k => /_en$/.test(k)).length + "語・ダウンロード済み"; renderListen();
  } catch (e) { lsPackInfo = "音声を読めなかった。電波のいいところで開き直して"; renderListen(); }
}
async function lsUploadPack(file) {
  const sb = window.KR_SB; if (!sb) return toast("アップロードはアプリ版（PCのブラウザ）で開いてやって");
  try { lsParsePack(await file.arrayBuffer()); } catch (e) { return toast("音声パックのファイルではないみたい（audio_pack.bin を選んで）"); }
  toast("アップロード中… " + Math.round(file.size / 1048576) + "MB");
  const { error } = await sb.storage.from(LS_BUCKET).upload("audio_pack.bin", file, { upsert: true, contentType: "application/octet-stream" });
  if (error) return toast("アップロードできなかった：" + error.message);
  toast("アップロードした！"); lsLoadPack(true);
}

/* ---- PCで音声を作るための単語リスト（audio_words.json）を保存 ---- */
function lsJaText(m) {
  return String(m).split(/[；;]/).slice(0, 2).map(s => s.replace(/（.*?）|\(.*?\)|〈.*?〉|［.*?］|\[.*?\]|…|～/g, "").trim().replace(/^(を|に|が|と|で|から|の)/, "").replace(/^[ ，,、]+|[ ，,、]+$/g, "")).filter(Boolean).join("、");
}
async function lsSaveWords() {
  const list = (typeof TARGET_WORDS !== "undefined" ? TARGET_WORDS : []).map(w => [w[2], w[0], lsJaText(w[1])]);
  if (!list.length) return toast("単語データが読み込めていない");
  const dl = await claude.use("downloads").catch(() => null);
  if (!dl) return toast("この画面ではファイル保存が使えない");
  try { await dl.save({ filename: "audio_words.json", data: JSON.stringify(list) }); toast("保存した（" + list.length + "語）"); } catch (e) { toast("保存しなかった"); }
}
document.addEventListener("click", e => { if (e.target.closest("[data-lswords]")) lsSaveWords(); });

/* ===== 11/25 追加：偉人の言葉・ホームのミッション・小判の内訳・間違いノート・1/3/5分モード・
   単語の読み上げ・タイマー後のメモ・週のふり返り・全クリアの記録 ===== */

/* ---- 共通：下から出るシート ---- */
function openSheet(html) {
  let el = $("sheet");
  if (!el) { el = document.createElement("div"); el.id = "sheet"; el.className = "sheet"; document.body.appendChild(el); el.addEventListener("click", e => { if (e.target === el || e.target.closest("[data-sh=close]")) closeSheet(); }); }
  el.innerHTML = `<div class="sheet-in" role="dialog" aria-modal="true">${html}</div>`; el.hidden = false;
  requestAnimationFrame(() => el.classList.add("in"));
}
function closeSheet() { const el = $("sheet"); if (!el) return; el.classList.remove("in"); setTimeout(() => { el.hidden = true; }, 250); }

/* ---- 偉人の言葉（ホーム） ---- */
const IJIN = [
  { id: "edison", name: "トーマス・エジソン", what: "発明家", q: "私は失敗したことがない。うまくいかない方法を1万通り見つけただけだ。" },
  { id: "einstein", name: "アルベルト・アインシュタイン", what: "物理学者", q: "大切なのは、疑問を持ち続けることだ。" },
  { id: "lincoln", name: "エイブラハム・リンカーン", what: "アメリカ大統領", q: "私は歩くのが遅い。だが、決して後戻りはしない。" },
  { id: "gandhi", name: "マハトマ・ガンディー", what: "インド独立の指導者", q: "明日死ぬかのように生きよ。永遠に生きるかのように学べ。" },
  { id: "newton", name: "アイザック・ニュートン", what: "物理学者", q: "私が遠くを見渡せたのは、巨人の肩の上に立っていたからだ。" },
  { id: "confucius", name: "孔子", what: "思想家", q: "学びて思はざれば則ち罔し。思ひて学ばざれば則ち殆し。" },
  { id: "noguchi", name: "野口英世", what: "細菌学者", q: "誰よりも三倍、四倍、五倍勉強する者、それが天才だ。" },
  { id: "fukuzawa", name: "福沢諭吉", what: "教育者", q: "賢人と愚人との別は、学ぶと学ばざるとによりて出来るものなり。" },
  { id: "ryoma", name: "坂本龍馬", what: "幕末の志士", q: "世の人は我を何とも言はば言へ。我が成す事は我のみぞ知る。" },
  { id: "shoin", name: "吉田松陰", what: "思想家・教育者", q: "至誠にして動かざる者は、未だこれ有らざるなり。" },
  { id: "keller", name: "ヘレン・ケラー", what: "教育者", q: "人生は、勇気ある冒険か、無か、そのどちらかだ。" },
  { id: "curie", name: "マリー・キュリー", what: "物理学者・化学者", q: "人生で恐れるものは何もない。ただ理解すべきものがあるだけだ。" },
  { id: "franklin", name: "ベンジャミン・フランクリン", what: "政治家・科学者", q: "失った時間は、二度と見つからない。" },
  { id: "youzan", name: "上杉鷹山", what: "米沢藩主", q: "為せば成る、為さねば成らぬ何事も。成らぬは人の為さぬなりけり。" }
];
let ijinI = null;
function renderIjin() {
  const box = $("ijinCard"); if (!box) return;
  const list = typeof IJIN_IMG !== "undefined" && Object.keys(IJIN_IMG).length ? IJIN.filter(x => IJIN_IMG[x.id]) : IJIN;
  if (ijinI == null) { const d = new Date(); ijinI = (d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate()) % list.length; }
  const x = list[ijinI % list.length], img = typeof IJIN_IMG !== "undefined" && IJIN_IMG[x.id];
  const h = `<div class="ijin-ph">${img ? `<img src="${img}" alt="${esc(x.name)}の肖像">` : `<span>${esc(x.name.slice(0, 1))}</span>`}</div>
    <div class="ijin-tx"><p>${esc(x.q)}</p><b>${esc(x.name)}</b><small>${esc(x.what)}</small></div>`;
  if (box.dataset.v !== h) { box.innerHTML = h; box.dataset.v = h; }
}

/* ---- ホーム：あと少しのミッション ---- */
function renderHomeMis() {
  const box = $("homeMis"); if (!box || typeof misState !== "function") return;
  const { st, done } = misState();
  const keys = [...new Set(MIS_SHOWN.map(m => m.key))];
  const cand = keys.map(k => MIS_SHOWN.find(m => m.key === k && !done.has(m.id))).filter(Boolean)
    .map(m => ({ m, r: Math.min(1, (st[m.key] || 0) / m.n) })).filter(x => x.r > 0).sort((a, b) => b.r - a.r).slice(0, 2);
  const list = cand.length ? cand : keys.map(k => MIS_SHOWN.find(m => m.key === k && !done.has(m.id))).filter(Boolean).slice(0, 2).map(m => ({ m, r: 0 }));
  const h = `<div class="head"><div class="eyebrow">あと少しのミッション</div><button type="button" class="linkbtn" data-goto-mis="1">全部見る</button></div>` +
    list.map(({ m, r }) => `<div class="hm-row"><span class="sic sm c-gold"><svg><use href="#i-star"/></svg></span><div><b>${esc(m.name)}</b><div class="bar-p"><i style="width:${Math.round(r * 100)}%"></i></div></div><span class="mis-rw"><i class="koban"></i>${m.koban}</span></div>`).join("");
  if (box.dataset.v !== h) { box.innerHTML = h; box.dataset.v = h; }
}

/* ---- 小判の内訳（右上の小判を押す） ---- */
const SPEND_JA = { gacha: "ガチャ", outfit: "着せ替え", pass: "百鬼の道", bonus: "ボーナス", game: "ゲーム券", video: "動画券", card: "カードの塔" };
function openCoinSheet() {
  const e = econ(), sp = {};
  for (const x of S.game.spend || []) sp[x.kind || "other"] = (sp[x.kind || "other"] || 0) + (x.cost || 0);
  const row = (n, v, neg) => `<div class="cs-row"><span>${esc(n)}</span><b class="num${neg ? " neg" : ""}">${neg ? "−" : "＋"}${Math.abs(v).toLocaleString()}</b></div>`;
  openSheet(`<div class="sheet-head"><b>小判の内訳</b><button type="button" class="sheet-x" data-sh="close" aria-label="とじる">✕</button></div>
    <div class="cs-total"><i class="koban"></i><b class="num">${e.koban.toLocaleString()}</b></div>
    <div class="cs-sec">もらった ${e.kobanEarn.toLocaleString()}</div>${e.parts.filter(p => p[1]).map(p => row(p[0], p[1])).join("") || '<div class="note">まだなし</div>'}
    <div class="cs-sec">使った ${e.kobanSpent.toLocaleString()}</div>${Object.entries(sp).filter(([, v]) => v).map(([k, v]) => row(SPEND_JA[k] || k, v, v > 0)).join("") || '<div class="note">まだ使っていない</div>'}
    <p class="note">もらった小判は消えない。減るのは使った分だけ</p>`);
}

/* ---- 単語の読み上げ（設定でオン／オフ） ---- */
function speakWord(text) {
  if (S.settings.tts === false || !("speechSynthesis" in window)) return;
  try { const u = new SpeechSynthesisUtterance(String(text).replace(/<[^>]+>/g, "")); u.lang = "en-US"; u.rate = 0.95; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {}
}

/* ---- 1分・3分・5分モード ---- */
let quickMin = 1;
function startQuick(min) { quickMin = min; if (ready()) startWords(deckOfTab(), "quick"); }
setInterval(() => {
  if (typeof sess === "undefined" || !sess || !sess.until) return;
  const el = $("qmRest"), rest = Math.max(0, Math.ceil((sess.until - Date.now()) / 1000));
  if (el) el.textContent = "残り " + Math.floor(rest / 60) + ":" + pad(rest % 60);
  if (rest <= 0 && sess.phase === "ask") nextWord();
}, 500);

/* ---- 間違いノート（勉強タブ） ---- */
function renderMiss() {
  const box = $("missBox"); if (!box) return;
  const weak = st => Object.entries((st && st.w) || {}).filter(([, s]) => (s[2] || 0) > 0 && (s[0] || 0) < 3);
  const rows = [["words", "en", "英単語", weak(S.words)], ["kobun", "ko", "古文単語", weak(S.kobun)], ["seikei", "se", "政経", weak(S.seikei)]];
  const gm = Object.entries(S.grammar.miss || {}).sort((a, b) => b[1] - a[1]);
  const wordList = (dk, list) => { const D = DECKS[dk]; return list.sort((a, b) => (b[1][2] || 0) - (a[1][2] || 0)).slice(0, 8).map(([id, s]) => { const w = D.items[D.index.get(id)]; return w ? `<li><b>${w.q}</b>${w.kana ? `<small>${esc(w.kana)}</small>` : ""}<span>${w.a}</span><em>×${s[2]}</em></li>` : ""; }).join(""); };
  const h = `<div class="head"><div><div class="eyebrow">間違いノート</div><h2>間違えたものだけ</h2></div></div>
    ${rows.map(([tab, dk, nm, list]) => `<div class="mn-sec"><div class="mn-head"><b>${nm}</b><span class="note">${list.length}${DECKS[dk].unit}</span>${list.length ? `<button type="button" class="btn pri sm" data-mn="${tab}" data-dk="${dk}">復習する</button>` : ""}</div>${list.length ? `<ul class="mn-list">${wordList(dk, list)}</ul>` : '<p class="note">なし</p>'}</div>`).join("")}
    <div class="mn-sec"><div class="mn-head"><b>文法・古文の助動詞</b><span class="note">${gm.length}問</span>${gm.length ? `<button type="button" class="btn pri sm" data-mn="grammar">復習する</button>` : ""}</div>
      ${gm.length ? `<ul class="mn-list">${gm.slice(0, 6).map(([k, n]) => { const [u, j] = k.split(":"), q = (GQ[u] || [])[Number(j)]; return q ? `<li><span>${esc(q[0])}</span><span>→ ${esc(q[1][q[2]])}</span><em>×${n}</em></li>` : ""; }).join("")}</ul>` : '<p class="note">なし</p>'}</div>
    <p class="note">正解すると消える（単語は3回連続即答で）</p>`;
  if (box.dataset.v !== h) { box.innerHTML = h; box.dataset.v = h; }
}

/* ---- タイマー後のひとことメモ ---- */
const MEMO_OPTS = ["英単語", "英文法", "英語長文", "過去問", "古文", "現代文", "漢字", "政経", "その他"];
function askMemo(min) {
  if (min < 3) return;
  openSheet(`<div class="sheet-head"><b>${hrs(min)}時間、何をやった？</b><button type="button" class="sheet-x" data-sh="close" aria-label="とじる">✕</button></div>
    <div class="memo-opts">${MEMO_OPTS.map(o => `<button type="button" data-memo="${o}">${o}</button>`).join("")}</div><p class="note">タップで記録</p>`);
  $("sheet").onclick = e => {
    const b = e.target.closest("[data-memo]"); if (!b) return;
    patchDay(dayKey(), d => { d.memo = [...(d.memo || []), { at: Date.now(), min: Math.round(min * 10) / 10, what: b.dataset.memo }]; }).catch(() => {});
    sfx("ok"); toast("「" + b.dataset.memo + "」で記録した"); closeSheet();
  };
}
{
  const stop = timerStop;
  timerStop = async function () {
    const t = S.timer || {}; let add = 0;
    if (t.running && t.phase === "work" && !t.paused) add = Math.min((Date.now() - t.startedAt) / 60000, t.durMin);
    await stop(); if (add) askMemo(add);
  };
}

/* ---- 週のふり返り（記録タブ） ---- */
function weekRange(off) { const k = dayKey(), w = dow(k), mon = addDays(k, -((w + 6) % 7) - 7 * off); return Array.from({ length: 7 }, (_, i) => addDays(mon, i)); }
function renderWeek() {
  const box = $("weekCard"); if (!box) return;
  const cur = weekRange(0), prev = weekRange(1);
  const sum = ks => ks.reduce((a, k) => a + minOf(k), 0), subj = ks => { const o = {}; for (const k of ks) for (const [s, m] of Object.entries((S.days[k] || {}).subj || {})) o[s] = (o[s] || 0) + m; return o; };
  const a = sum(cur), b = sum(prev), sj = subj(cur), tot = Object.values(sj).reduce((x, y) => x + y, 0) || 1;
  const memo = {}; for (const k of cur) for (const m of (S.days[k] || {}).memo || []) memo[m.what] = (memo[m.what] || 0) + m.min;
  const best = cur.reduce((x, k) => minOf(k) > minOf(x) ? k : x, cur[0]);
  const diff = a - b, colors = { en: "var(--lantern)", ja: "var(--c-pink)", se: "var(--c-green)" };
  const h = `<div class="head"><div><div class="eyebrow">今週のふり返り（月〜日）</div><h2 class="num">${hrs(a)}時間</h2></div><span class="wk-diff ${diff >= 0 ? "up" : "down"}">先週より ${diff >= 0 ? "＋" : "−"}${hrs(Math.abs(diff))}h</span></div>
    <div class="wk-days">${cur.map(k => { const m = minOf(k), tg = targetFor(modeOf(k)); return `<div class="${k > dayKey() ? "fut" : ""}"><i style="height:${Math.min(100, 100 * m / Math.max(1, tg))}%"></i><small>${"月火水木金土日"[(dow(k) + 6) % 7]}</small></div>`; }).join("")}</div>
    <div class="wk-split">${Object.entries(sj).map(([s, m]) => `<i style="width:${100 * m / tot}%;background:${colors[s] || "var(--muted)"}"></i>`).join("")}</div>
    <div class="note">${Object.entries(sj).map(([s, m]) => `${SUBJ[s] || s} ${hrs(m)}h`).join("　") || "まだ記録なし"}${a ? `　／　いちばんやった日：${labelDay(best)}` : ""}</div>
    ${Object.keys(memo).length ? `<div class="wk-memo">${Object.entries(memo).sort((x, y) => y[1] - x[1]).map(([w, m]) => `<span>${esc(w)} ${hrs(m)}h</span>`).join("")}</div>` : ""}`;
  if (box.dataset.v !== h) { box.innerHTML = h; box.dataset.v = h; }
}

/* ---- 全クリアした日は印をつける（あとでノルマが変わっても消えない） ---- */
let acBusy = false;
function markClear() {
  if (acBusy || !backend || !allLoaded()) return;
  const k = dayKey(), d = S.days[k];
  if (d && !d.ac && allClearNow(k)) { acBusy = true; patchDay(k, x => { x.ac = 1; }).finally(() => { acBusy = false; }); }
}

/* ---- つなぎこみ ---- */
{
  const rh = renderHome; renderHome = function () { rh(); renderIjin(); renderHomeMis(); };
  const rr = renderRecord; renderRecord = function () { rr(); renderWeek(); };
  const rl = renderLearn; renderLearn = function () {
    rl(); const m = learnTab === "miss"; $("lt-miss").hidden = !m; if (m) renderMiss();
    const ls = learnTab === "listen"; $("lt-listen").hidden = !ls; if (ls && typeof renderListen === "function") renderListen();
    // 漢字タブ：文法の画面を借りて、漢字のカードだけ出す
    const kj = learnTab === "kanji", g = learnTab === "grammar";
    if (kj) { $("lt-grammar").hidden = false; renderGrammar(); renderGQ(); }
    document.querySelectorAll("#lt-grammar .gcard").forEach(c => { c.hidden = kj; });
    document.querySelectorAll("#lt-grammar .kjcard").forEach(c => { c.hidden = !kj; });
    if (kj && typeof renderKR === "function") renderKR();
  };
}
function bindExtras() {
  onChange(() => setTimeout(markClear, 0));
  const coin = document.querySelector(".wallet .chip"); if (coin) { coin.style.cursor = "pointer"; coin.setAttribute("role", "button"); coin.onclick = openCoinSheet; }
  $("coinBreak") && ($("coinBreak").onclick = openCoinSheet);
  $("homeMis").addEventListener("click", e => { if (e.target.closest("[data-goto-mis]") || e.target.closest(".hm-row")) { go("record"); misOpen = true; renderMissions(); } });
  $("ijinCard").onclick = () => { ijinI = (ijinI || 0) + 1; renderIjin(); sfx("tap"); };
  $("missBox").addEventListener("click", e => { const b = e.target.closest("[data-mn]"); if (!b || !ready()) return; const k = b.dataset.mn; if (k === "grammar") return startGQ(null, Object.keys(S.grammar.miss || {})); learnTab = k; startWords(b.dataset.dk, "weak"); });
  $("quickRow").addEventListener("click", e => { const b = e.target.closest("[data-qm]"); if (b) startQuick(Number(b.dataset.qm)); });
}

/* ---- 漢字ドリルで答えた数は、今日のノルマ「漢字」に自動で足す ---- */
{
  const pg = pickGQ;
  pickGQ = function (i) {
    const before = gq && gq.picked, q = gq && gq.qs[gq.n];
    pg(i);
    const pre = String((q && q.key) || "").slice(0, 2), tid = { kj: "kanji", id: "idiom", kb: "kogo", kh: "kogo" }[pre];
    if (gq && before == null && gq.picked != null && tid && tasksOf(dayKey()).some(t => t.id === tid))
      patchDay(dayKey(), d => { d.tasks = d.tasks || {}; d.tasks[tid] = (d.tasks[tid] || 0) + 1; }).catch(() => {});
  };
}

/* ---- Museに渡す：勉強の現状をまとめて、共有シートかコピーで渡す ----
   Muse に頼まれた形（mistakes / daily_norm / study_log）に、試験・成績・体づくりを足した JSON。 */
function museData() {
  const k = dayKey(), e = econ(), goal = Number(S.settings.goalHours) || 1100;
  const strip = h => String(h || "").replace(/<br\s*\/?>/g, " / ").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
  const weak = (dk, cat) => { const D = DECKS[dk], st = S[D.store]; return Object.entries((st && st.w) || {}).filter(([, s]) => (s[2] || 0) > 0 && (s[0] || 0) < 3)
    .sort((a, b) => (b[1][2] || 0) - (a[1][2] || 0)).slice(0, 60).map(([id, s]) => { const w = D.items[D.index.get(id)] || {}; return { category: cat, no: id, word: strip(w.q), reading: w.kana || undefined, meaning: strip(w.a), wrong_count: s[2] || 0, last_seen: s[3] || undefined }; }); };
  const gram = Object.entries(S.grammar.miss || {}).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([key, n]) => {
    const [u, j] = key.split(":"), q = (GQ[u] || [])[Number(j)]; if (!q) return null;
    const cat = { kj: "漢字", kb: "古文助動詞", kh: "古文の品詞", id: "英熟語" }[u.slice(0, 2)] || "英文法";
    return { category: cat, unit: gqName(u), question: q[0], answer: q[1][q[2]], choices: q[1], note: q[3], wrong_count: n };
  }).filter(Boolean);
  const days = []; for (let i = 13; i >= 0; i--) { const d = addDays(k, -i), x = S.days[d] || {}; days.push({ date: d, minutes: Math.round(minOf(d)), target_minutes: Math.round(targetFor(modeOf(d))), by_subject: x.subj || {}, norm_all_clear: allClear(d), words_answered_fast: wordsTodayCount(d), memo: (x.memo || []).map(m => m.what + " " + Math.round(m.min) + "分") }); }
  const f = fitOf(k), ws = Object.keys(S.days).sort().filter(d => fitOf(d).weight);
  const lastW = ws.length ? fitOf(ws[ws.length - 1]) : null;
  const { st, done } = misState();
  return {
    generated_at: new Date().toISOString(), today: k,
    exams: nextExams().map(x => ({ name: x.label.replace(/（.*?）/g, ""), date: x.key, days_left: Math.ceil((x.at - Date.now()) / 864e5) })),
    progress: { total_hours: Math.round(e.totalMin / 6) / 10, goal_hours: goal, deadline: S.settings.deadline, streak_days: streakNow(), all_clear_days: e.clears, pomodoros: e.pomos, phase: phaseOf(k).name },
    daily_norm: { date: k, target_minutes: Math.round(targetFor(modeOf(k))), studied_minutes: Math.round(minOf(k)), tasks: tasksOf(k).map(t => ({ task: t.name, subject: SUBJ[t.subj] || "", done: t.count, goal: t.goal, unit: t.unit })) },
    study_log: days,
    mistakes: [...weak("en", "英単語"), ...weak("ko", "古文単語"), ...weak("se", "政経"), ...gram],
    learned: { english_words_known: Object.values(S.words.w || {}).filter(s => (s[0] || 0) >= 3).length, english_words_total: DECKS.en.items.length, kobun_known: Object.values(S.kobun.w || {}).filter(s => (s[0] || 0) >= 3).length,
      grammar_units_passed: Object.entries(S.grammar.units || {}).filter(([, u]) => u.passed).map(([id]) => gqName(id)) },
    scores: (S.scores || []).map(s => ({ date: s.date, kind: s.kind, name: s.name, score: s.score, max: s.max })),
    fitness: { workouts_total: Object.keys(S.days).filter(fitOk).length, cardio_minutes_total: Object.keys(S.days).reduce((a, d) => a + cardioMin(d), 0), today_workout_done: fitOk(k),
      latest_weight_kg: lastW ? lastW.weight : null, latest_body_fat_pct: lastW && lastW.bf ? lastW.bf : null, body_fat_device: lastW ? lastW.bfSrc || null : null },
    missions_almost: MIS_SHOWN.filter(m => !done.has(m.id)).map(m => ({ m, r: (st[m.key] || 0) / m.n })).filter(x => x.r > 0).sort((a, b) => b.r - a.r).slice(0, 5).map(x => ({ mission: x.m.name, progress: Math.round(x.r * 100) + "%" }))
  };
}
function museText() {
  return "これは私の受験勉強アプリから書き出した最新データです。前に決めた読みやすいルールで返してください。\n" +
    "この内容をもとに、①今の状況をひとことで ②今日やること3つ ③間違いノート（mistakes）から今夜のクイズ5問 を作ってください。クイズの答えは、私が答えてから返してください。\n\n" +
    "```json\n" + JSON.stringify(museData()) + "\n```";
}
async function sendToMuse(mode) {
  if (!ready()) return;
  const text = museText();
  if (mode !== "copy" && navigator.share) { try { await navigator.share({ text }); toast("共有した"); return; } catch (e) { if (e && e.name === "AbortError") return; } }
  try { await navigator.clipboard.writeText(text); toast("コピーした"); sfx("ok"); }
  catch (e) { openSheet(`<div class="sheet-head"><b>書き出しデータ</b><button type="button" class="sheet-x" data-sh="close" aria-label="とじる">✕</button></div><p class="note">下を長押ししてコピーして</p><textarea class="field" rows="12" readonly style="font-size:11px;user-select:text;-webkit-user-select:text">${esc(text)}</textarea>`); }
}
document.addEventListener("click", e => { const b = e.target.closest("[data-muse]"); if (b) sendToMuse(b.dataset.muse); });

/* ---- 総ざらい：まだ定着していない語を全部、1語2秒で回す（前日の詰め込み用） ---- */
document.addEventListener("click", e => { if (e.target.closest("[data-sweep]") && ready()) startWords(deckOfTab(), "sweep"); });

/* ---- Museに問題データを全部送る（英単語・古文単語・政経）。ファイルで共有、だめならコピー ---- */
function museList(kind) {
  const strip = h => String(h || "").replace(/<br\s*\/?>/g, " ").replace(/<[^>]+>/g, "").replace(/\{|\}/g, "").replace(/&amp;/g, "&").trim();
  const known = st => n => (((st && st.w) || {})[n] || [])[0] >= 3 ? "済" : (((st && st.w) || {})[n] || [])[2] > 0 ? "苦手" : "";
  if (kind === "en") { const k = known(S.words); return { name: "target1900.txt", text: "ターゲット1900（Part1〜2）全" + TW.length + "語。形式：番号｜単語｜読み｜意味｜状態（済＝定着、苦手＝間違えたことあり）\n" + TW.map(w => [w[2], w[0], w[5] || "", w[1], k(w[2])].join("｜")).join("\n") }; }
  if (kind === "ko") { const k = known(S.kobun); return { name: "kobun315.txt", text: "重要古文単語 全" + KO.length + "語。形式：番号｜古語｜漢字｜品詞｜意味｜状態\n" + KO.map(w => [w.n, w.word, w.kanji || "", w.pos || "", w.mean.map(strip).join(" / "), k(w.n)].join("｜")).join("\n") }; }
  const k = known(S.seikei);
  return { name: "seikei.txt", text: "政経 一問一答 全" + SQA.length + "問。形式：単元｜問題｜答え｜状態\n" + SQA.map(q => [q.unit, q.q, q.a, k(q.id)].join("｜")).join("\n") +
    "\n\n政経 4択演習 全" + SQZ.length + "問。形式：単元｜問題｜選択肢｜正解番号｜解説\n" + SQZ.map(q => [q.unit, q.q, String(q.sel).replace(/\n/g, " "), q.ans, q.ex || ""].join("｜")).join("\n") };
}
async function sendListToMuse(kind) {
  if (!ready()) return;
  const { name, text } = museList(kind), head = "これは私の受験勉強アプリの問題データ（" + name + "）です。覚えておいて、これからのクイズや復習に使ってください。「苦手」の語を優先してください。\n\n";
  try { const f = new File([head + text], name, { type: "text/plain" }); if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], text: head.trim() }); toast("共有した"); return; } } catch (e) { if (e && e.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(head + text); toast("コピーした（" + Math.round(text.length / 1000) + "千字）"); sfx("ok"); }
  catch (e) { toast("コピーできなかった。もう一度押して"); }
}
document.addEventListener("click", e => { const b = e.target.closest("[data-muselist]"); if (b) sendListToMuse(b.dataset.muselist); });

/* ===== スクショモード（宣伝用の画像を撮るためだけ。撮り終わったらこのファイルごと消す） =====
   画面上の「FLASH PASS」を長押し（1.2秒）でオン。
   オンの間は：保存を全部止める（クラウドにも端末にも書かない）→ 画面だけ「よく勉強している人」の数字にする。
   もう一度長押しすると、ページを読み込み直して本当のデータに戻る。 */
let SHOT = false;
function shotDays() {
  const today = dayKey(), days = {}, keys = Object.keys(SUBJ);
  const split = (min) => { const o = {}; keys.forEach((s, i) => { o[s] = Math.round(min * [0.5, 0.3, 0.2][i] || 0); }); return o; };
  // 60日分。直近12日は毎日10時間以上、13日前だけ少し届かず（＝12日連続）
  const plan = [];
  for (let i = 1; i <= 60; i++) plan.push(i <= 12 ? 610 + ((i * 37) % 130) : i === 13 ? 540 : 520 + ((i * 53) % 190));
  plan.forEach((min, j) => {
    const k = addDays(today, -(j + 1));
    days[k] = { date: k, mode: "normal", min, subj: split(min), pomos: Math.round(min / 30), mood: 3 + ((j * 7) % 3), energy: 3 + ((j * 5) % 3), ac: min >= 600 };
  });
  days[today] = { date: today, mode: "normal", min: 360, subj: split(360), pomos: 12, mood: 4, energy: 4 };
  return days;
}
function shotOn() {
  SHOT = true;
  // 1) 保存を止める
  const noop = () => Promise.resolve();
  if (backend) for (const k of Object.keys(backend)) if (typeof backend[k] === "function" && /^(save|add|del|remove|update|set|put|write)/i.test(k)) backend[k] = noop;
  cacheSave = () => {}; missionCheck = () => {};
  // 2) 画面に出す数字を入れ替える（メモリの中だけ）
  const s = S.settings;
  s.exams = "2027-01-16 共通テスト";
  s.normal = s.refresh = "07:00-17:00 勉強"; // 1日の目標＝10時間
  s.startDate = addDays(dayKey(), -60);
  S.days = shotDays();
  S.scores = [
    { id: "s1", date: addDays(dayKey(), -50), kind: "past", name: "過去問 英語", score: 58, max: 100 },
    { id: "s2", date: addDays(dayKey(), -38), kind: "past", name: "過去問 国語", score: 64, max: 100 },
    { id: "s3", date: addDays(dayKey(), -27), kind: "mock", name: "模試", score: 132, max: 200 },
    { id: "s4", date: addDays(dayKey(), -15), kind: "past", name: "過去問 英語", score: 72, max: 100 },
    { id: "s5", date: addDays(dayKey(), -4), kind: "past", name: "過去問 英語", score: 79, max: 100, best: true }
  ];
  // ノルマは5つのうち3つ終わった状態
  const real = tasksOf;
  tasksOf = k => { const l = real(k).slice(0, 5); return k === dayKey() ? l.map((t, i) => ({ ...t, count: i < 3 ? t.goal : Math.floor(t.goal * 0.4) })) : l.map(t => ({ ...t, count: t.goal })); };
  document.body.classList.add("shot");
  emit();
}
(function () {
  const b = document.querySelector(".brand"); if (!b) return;
  let t = 0;
  const start = () => { clearTimeout(t); t = setTimeout(() => { if (SHOT) location.reload(); else { shotOn(); toast("スクショモード"); } }, 1200); };
  const stop = () => clearTimeout(t);
  b.addEventListener("pointerdown", start); b.addEventListener("pointerup", stop); b.addEventListener("pointerleave", stop); b.addEventListener("pointercancel", stop);
  b.style.webkitUserSelect = b.style.userSelect = "none"; b.style.webkitTouchCallout = "none";
})();

/* ===== 画面の切り替え・毎秒の更新・起動 ===== */
const VIEWS = ["home", "timer", "learn", "yokai", "rpg", "record"];
let currentView = "home";
function go(v) {
  if (!VIEWS.includes(v)) v = "home";
  if (location.hash.slice(1) !== v) { try { history.replaceState(null, "", "#" + v); } catch (e) { location.hash = v; } }
  const leaving = currentView; currentView = v;
  for (const x of VIEWS) $("v-" + x).hidden = x !== v;
  document.querySelectorAll(".tabs button").forEach(b => b.setAttribute("aria-current", b.dataset.v === v ? "page" : "false"));
  if (v === "home") buddyKey = "";
  if (leaving !== v) window.scrollTo(0, 0);
  render();
}
function renderWallet() {
  const e = econ(), L = levelOf(e.totalMin);
  $("wKoban").textContent = e.koban; $("wTicket").textContent = e.ticket; $("wLv").textContent = "Lv." + L.lv;
}
function render() {
  renderWallet();
  if (currentView === "home") renderHome();
  if (currentView === "timer") renderTimer();
  if (currentView === "learn") renderLearn();
  if (currentView === "yokai") renderYokai();
  if (currentView === "record") renderRecord();
  if (currentView === "rpg") renderRPG();
}
let rq = 0;
function schedule() { if (rq) return; rq = requestAnimationFrame(() => { rq = 0; render(); migrate(); checkUnlocks(); missionCheck(); }); }
onChange(schedule);

/* 古い設定を新しい計画に合わせる（1回だけ。印をつけて二度とやらない） */
let migrating = false;
function migrate() {
  if (!backend || !allLoaded() || migrating) return;
  const s = S.settings, fix = {};
  if (!s.m1129) { fix.m1129 = 1; if (!/2026-11-29/.test(s.exams || "")) fix.exams = "2026-11-29 東洋 年内入試\n" + (s.exams || ""); }
  if (!s.m_clean) { fix.m_clean = 1; const e = (s.exams || "").replace(/（要[^）]*）/g, ""); if (e !== s.exams) fix.exams = e; }
  if (!s.m_refresh2h) { fix.m_refresh2h = 1; const g = sums(parseSchedule(s.refresh)).game; if (g !== 120) fix.refresh = DEFAULTS.refresh; }
  const g = S.game;
  // 名簿を総入れ替えしたら、仲間・相棒・節目の受け取りをまっさらにする（小判・着せ替えはそのまま）
  const reset = g.roster !== ROSTER_VER;
  const sid = starterId(), needStarter = !reset && sid && !YK[g.partner] && !Object.keys(g.owned || {}).some(k => YK[k]);
  if (!Object.keys(fix).length && !reset && !needStarter) return;
  migrating = true;
  const ps = [];
  if (Object.keys(fix).length) ps.push(backend.save("settings", { ...s, ...fix }));
  if (reset || needStarter) ps.push(patchDoc("game", v => {
    if (reset) { v.owned = {}; v.partner = null; v.claims = []; v.freeRolls = 0; v.roster = ROSTER_VER; }
    if (sid) { v.owned = v.owned || {}; v.owned[sid] = { at: Date.now(), exp: 0, from: "start" }; v.partner = sid; }
  }));
  Promise.all(ps).finally(() => { migrating = false; });
}

let lastDay = dayKey();
function tick() {
  timerTick(); ticketTick();
  if (dayKey() !== lastDay) { lastDay = dayKey(); render(); return; }
  if (currentView === "home") { renderCountdown(); renderActiveTicket("homeTicket"); if (S.timer.running) { renderTasks(); renderWallet(); } }
  if (currentView === "timer") { renderTimer(); renderWallet(); }
  if (currentView === "yokai" && yokaiTab === "tix") renderActiveTicket("tixActive");
}

function bindMain() {
  $("tabs").onclick = e => { const b = e.target.closest("button[data-v]"); if (b) { go(b.dataset.v); sfx("tap"); } };
  document.addEventListener("click", e => { const b = e.target.closest("[data-goto]"); if (b) go(b.dataset.goto); });
  window.addEventListener("hashchange", () => go(location.hash.slice(1)));
  $("homeMode").onclick = () => { if (!ready()) return; const k = dayKey(), m = modeOf(k) === "refresh" ? "normal" : "refresh"; patchDay(k, d => { d.mode = m; }); toast(m === "refresh" ? "今日はリフレッシュ日。ゲームは2時間まで。" : "今日は通常日。"); };
  document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });
  bindHome(); bindTimer(); bindLearn(); bindYokai(); bindRecord(); bindFit(); bindRPG(); bindMissions(); bindAutoTime(); bindExtras(); bindKR(); bindListen();
}

async function boot() {
  cacheLoad();
  bindMain();
  go(location.hash.slice(1) || "home");
  setInterval(tick, 1000);
  let db = null;
  try { db = window.claude && window.claude.use ? await window.claude.use("db") : null; } catch (e) { db = null; }
  backend = makeBackend(db);
  setSync(backend.kind);
  schedule();
}
boot();
