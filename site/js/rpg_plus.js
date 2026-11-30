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
