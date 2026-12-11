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
const dkPassNeed = t => 60 + 8 * t;   // t段に上がるのに必要な経験値（前の段から）
function dkPassInfo(xp) { let t = 0, left = xp || 0; while (t < DK_PASS.length && left >= dkPassNeed(t + 1)) { left -= dkPassNeed(t + 1); t++; } return { tier: t, cur: left, need: t < DK_PASS.length ? dkPassNeed(t + 1) : 0 }; }
const dkPassOf = id => DK_PASS.indexOf(id) + 1;   // 何段で使えるようになるか（0＝道には無い）
const DK_XP = { fight: 10, elite: 25, boss: 60, rest: 5, shrine: 5, chest: 5, event: 5 };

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
