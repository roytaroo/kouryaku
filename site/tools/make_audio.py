"""英単語モードの音声を作る（英語と日本語を別ファイル、モノラル32kbpsのMP3）。
   いまは仮の音声（espeak-ng）。本番はだいきのPCで Piper（英語）と VOICEVOX（日本語）に差しかえる。
   使い方：python3 site/tools/make_audio.py [語数]   → minecraft/private/audio/<番号>_en.mp3 / _ja.mp3
   すでにあるファイルは作り直さない（足りない分だけ作る）。"""
import json, re, subprocess, sys, pathlib, tempfile
ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / "minecraft/private/audio"; OUT.mkdir(parents=True, exist_ok=True)
sys.path.insert(0, str(ROOT / "site")); import build  # noqa
words = build.load_words()
n = int(sys.argv[1]) if len(sys.argv) > 1 else 10
def mp3(wav, out):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-ac", "1", "-ar", "22050", "-b:a", "32k", str(out)], check=True)
def say(text, voice, out):
    with tempfile.NamedTemporaryFile(suffix=".wav") as t:
        subprocess.run(["espeak-ng", "-v", voice, "-s", "150", "-w", t.name, text], check=True); mp3(t.name, out)
def meaning(m):  # いちばん目の意味だけ、頭の助詞をとって読む
    s = re.split(r"[；;，,]", m)[0]; s = re.sub(r"（.*?）|\(.*?\)|〈.*?〉|…", "", s).strip()
    return re.sub(r"^(を|に|が|と|で|から)", "", s) or s
made = 0
for w in words[:n]:
    no = w[2]
    if not (OUT / f"{no}_en.mp3").exists(): say(w[0], "en-us", OUT / f"{no}_en.mp3"); made += 1
    if not (OUT / f"{no}_ja.mp3").exists(): say(meaning(w[1]), "ja", OUT / f"{no}_ja.mp3"); made += 1
# 効果音（ピコン）と0.5秒の無音
if not (OUT / "_pikon.mp3").exists():
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=1320:duration=0.12", "-f", "lavfi", "-i", "sine=frequency=1760:duration=0.18",
                    "-filter_complex", "[0][1]concat=n=2:v=0:a=1,volume=0.6", "-ac", "1", "-b:a", "32k", str(OUT / "_pikon.mp3")], check=True)
if not (OUT / "_gap.mp3").exists():
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "anullsrc=r=22050:cl=mono", "-t", "0.5", "-b:a", "32k", str(OUT / "_gap.mp3")], check=True)
files = sorted(OUT.glob("*.mp3"))
print("made", made, "files", len(files), "KB", sum(f.stat().st_size for f in files) // 1024)
