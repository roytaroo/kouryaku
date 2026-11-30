"""PCで音声を作るための単語リスト words.json を書き出す（[[番号, 英単語, 日本語で読む文], ...]）。
   ターゲットの中身なので minecraft/private/ に置く（公開しない）。日本語は意味を2つまで「、」でつなぐ。"""
import json, re, sys, pathlib
ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "site")); import build  # noqa
def ja(m):
    out = []
    for s in re.split(r"[；;]", m)[:2]:
        s = re.sub(r"（.*?）|\(.*?\)|〈.*?〉|［.*?］|\[.*?\]|…|～", "", s).strip()
        s = re.sub(r"^(を|に|が|と|で|から|の)", "", s).strip(" ，,、")
        if s: out.append(s)
    return "、".join(out)
words = [[w[2], w[0], ja(w[1])] for w in build.load_words()]
p = ROOT / "minecraft/private/audio_words.json"; p.write_text(json.dumps(words, ensure_ascii=False), encoding="utf-8")
print(p, len(words)); print(words[:5])
