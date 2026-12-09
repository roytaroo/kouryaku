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
