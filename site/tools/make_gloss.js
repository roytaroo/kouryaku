/* RPGの英文に出てくる単語の意味表（RPG_GLOSS）を作る。
   辞書はパブリックドメインの英和辞書 EJDict-hand（npm の ejdict パッケージに入っているもの）。
   使い方：node site/tools/make_gloss.js <ejdict の lib/data フォルダ>  → site/js/rpg_gloss.js */
const fs = require("fs"), path = require("path");
const DATA = process.argv[2], ROOT = path.join(__dirname, "..");
const dict = {}; for (const f of fs.readdirSync(path.join(DATA, "dictionary"))) Object.assign(dict, JSON.parse(fs.readFileSync(path.join(DATA, "dictionary", f), "utf8")));
const irr = {}; for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(path.join(DATA, "irregular_verbs.json"), "utf8")))) for (const f of k.split(/,\s*/)) irr[f] = v;
// 中学で習うごく基本の語は出さない（多すぎると読みにくいので）
const BASIC = new Set(`a an the and or but if so as at by for from in into of off on onto out over to up with without about above after again against all also am are be been being before below between both can could did do does doing done down during each else even ever every few had has have having he her here hers herself him himself his how i is it its itself just me more most my myself no nor not now of once only other our ours ourselves own same she should some such than that their theirs them themselves then there these they this those through too under until very was we were what when where which while who whom why will would you your yours yourself yourselves yes oh ok okay mr mrs ms
one two three four five six seven eight nine ten first second third hundred thousand
go goes went gone going come came comes coming get got gets getting make made makes making take took taken takes say said says see saw seen sees look looked looks know knew known knows think thought thinks want wanted wants give gave given gives tell told tells ask asked asks use used find found put let lets keep kept like liked call called try tried feel felt leave left help need needed turn turned run ran walk walked open opened close closed stop stopped start started play played live lived love loved stand stood sit sat hear heard speak spoke talk talked read write wrote eat ate drink sleep wait waited hold held bring brought begin began show showed meet met move moved
good bad big small new old long little many much well better best great high low right left same last next own sure true real full kind dear nice happy sad cold hot warm young
man men woman women boy girl child children people person friend mother father sister brother family day days night time times year years way thing things world life home house school room door hand hands head eye eyes face name place word words water light dark back side end part
again away back still yet already always never often sometimes soon later today tonight tomorrow yesterday maybe please thank thanks sorry hello hi goodbye`.split(/\s+/));
const short = m => {
  let s = String(m).split(" / ")[0].replace(/〈[^〉]*〉|《[^》]*》|\([^)]*\)|（[^）]*）|=.*/g, "").replace(/[『』]/g, "").trim();
  const parts = s.split(/[,，]/).map(x => x.trim()).filter(Boolean).slice(0, 2);
  s = parts.join("・"); return s.length > 16 ? s.slice(0, 16) + "…" : s;
};
function lemma(w) {
  const c = [w];
  if (irr[w]) c.push(irr[w]);
  if (w.endsWith("ies")) c.push(w.slice(0, -3) + "y"); if (w.endsWith("es")) c.push(w.slice(0, -2)); if (w.endsWith("s")) c.push(w.slice(0, -1));
  if (w.endsWith("ied")) c.push(w.slice(0, -3) + "y"); if (w.endsWith("ed")) { c.push(w.slice(0, -2), w.slice(0, -1)); if (/(.)\1ed$/.test(w)) c.push(w.slice(0, -3)); }
  if (w.endsWith("ing")) { c.push(w.slice(0, -3), w.slice(0, -3) + "e"); if (/(.)\1ing$/.test(w)) c.push(w.slice(0, -4)); }
  if (w.endsWith("er")) c.push(w.slice(0, -2), w.slice(0, -1)); if (w.endsWith("est")) c.push(w.slice(0, -3), w.slice(0, -2));
  if (w.endsWith("ier")) c.push(w.slice(0, -3) + "y"); if (w.endsWith("iest")) c.push(w.slice(0, -4) + "y");
  if (w.endsWith("n't")) return null;
  for (const x of c) {
    if (!x || !dict[x] || BASIC.has(x)) continue;
    // 「forgetの過去分詞」のような見出しは、もとの語の意味を使う
    const ref = String(dict[x]).match(/^\s*([a-z]+)の(過去|過去分詞|現在分詞|複数|比較級|最上級|三人称)/);
    if (ref && dict[ref[1]]) return BASIC.has(ref[1]) ? null : ref[1];
    return x;
  }
  return null;
}
// RPG の英文を集める（"..." の中で英単語が3つ以上あるもの）
const files = fs.readdirSync(path.join(ROOT, "js")).filter(f => /^(rpg_story|rpg_side|mon_lines|game_data|game\.js)/.test(f));
const words = new Set();
for (const f of files) {
  const src = fs.readFileSync(path.join(ROOT, "js", f), "utf8");
  for (const m of src.matchAll(/(["`])((?:\\.|(?!\1).)*)\1/g)) { const t = m[2]; if ((t.match(/[A-Za-z]{2,}/g) || []).length < 3 || /[ぁ-んァ-ン一-龯]/.test(t)) continue; for (const w of t.match(/[A-Za-z]+(?:'[a-z]+)?/g) || []) words.add(w.toLowerCase()); }
}
// 物語の場面に合わない最初の意味を直す
const OVERRIDE = { station: "駅", platform: "（駅の）ホーム", train: "列車", ticket: "切符", conductor: "車掌", lantern: "ランタン", sword: "剣", knight: "騎士", castle: "城", queen: "女王", king: "王", spell: "呪文", memory: "記憶・思い出", memories: "記憶・思い出", forget: "忘れる", forgotten: "忘れられた", forgot: "忘れた", village: "村", elder: "長老", photograph: "写真", hollow: "うつろな・空洞", mist: "霧", ruins: "遺跡", library: "図書館", harbor: "港", throne: "王座", gate: "門", canal: "運河", storm: "嵐", beach: "浜辺", inn: "宿屋", shop: "店" };
const out = {}; let n = 0;
for (const w of [...words].sort()) { if (BASIC.has(w) || w.length < 3) continue; if (OVERRIDE[w]) { out[w] = [OVERRIDE[w]]; n++; continue; } const l = lemma(w); if (!l) continue; const s = OVERRIDE[l] || short(dict[l]); if (!s) continue; out[w] = l === w ? [s] : [s, l]; n++; }
fs.writeFileSync(path.join(ROOT, "js", "rpg_gloss.js"), "/* RPGの英文に出てくる単語の意味（自動生成：site/tools/make_gloss.js。辞書はパブリックドメインの EJDict-hand） */\nconst RPG_GLOSS = " + JSON.stringify(out) + ";\n");
console.log("words", words.size, "glossed", n, "bytes", fs.statSync(path.join(ROOT, "js", "rpg_gloss.js")).size);
console.log(["almost", "empty", "platform", "station", "forgotten", "whispered", "lantern"].map(w => w + "=" + JSON.stringify(out[w])).join("  "));
