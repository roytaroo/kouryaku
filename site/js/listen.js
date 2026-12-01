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
  if (!LS.queue.length) { LS.msg = "流せる単語がない（全部定着ずみ、または音声がまだない）。"; lsStop(); return false; }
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
    : `<div class="ls-now idle"><b>聞き流し</b><span class="ls-ja">${esc(LS.msg || "英語 → 間 → 日本語 を流しつづける。ときどき「ピコン」でチャレンジ。")}</span></div>`;
  const ctl = `<div class="ls-ctl"><button type="button" class="big-btn ls-main" data-ls="${playing ? "pause" : "play"}">${playing ? "一時停止" : LS.state === "pause" ? "再開" : "再生"}</button>
    <button type="button" class="btn" data-ls="skip"${c ? "" : " disabled"}>次の語</button><button type="button" class="btn" data-ls="stop"${LS.state === "stop" ? " disabled" : ""}>停止</button></div>`;
  const h = now + ctl + `<p class="note">${esc(lsPackInfo || "音声がある語：" + n + "語（いまはテスト用の仮の音声）")}。定着した語（3回連続で即答）は流さない。${LS.done ? "　この回：" + LS.done + "語" : ""}</p>`;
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
      lsPackInfo = "本番の音声を取り込み中…（最初の1回だけ・約15MB）"; renderListen();
      const r = await fetch(A.file); if (!r.ok) throw new Error(r.status);
      buf = await r.arrayBuffer();
      try { if (cache) { for (const k of await cache.keys()) await cache.delete(k); await cache.put(A.file, new Response(buf)); } } catch (e) {}
    }
    const u = new Uint8Array(buf), plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: u.slice(0, 12) }, A.key, u.slice(12));
    const p = lsParsePack(plain); window.AUDIO_PACK = p.files;
    lsPackInfo = "本番の音声：" + Object.keys(p.files).filter(k => /_en$/.test(k)).length + "語（東北きりたん・端末に保存ずみ）"; renderListen();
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
