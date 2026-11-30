"""聞き流しの本番音声を、だいきの Windows PC で作る。
   英語：Piper（pip install piper-tts。声は en_US-lessac-medium など）／日本語：VOICEVOX（起動しておく。http://127.0.0.1:50021）
   MP3 への変換は lameenc（pip install lameenc）。ffmpeg はいらない。
   入力：words.json（[[番号, 英単語, 日本語で読む文], ...]。アプリ側で作って PC に置く。ターゲットの中身なので公開しない）
   使い方：python make_audio_win.py words.json 出力フォルダ --voice en_US-lessac-medium.onnx --speaker 8
   すでにあるファイルは作り直さない。最後に作り漏れを数えて表示する。"""
import argparse, io, json, pathlib, sys, time, urllib.parse, urllib.request, wave
import lameenc

ap = argparse.ArgumentParser()
ap.add_argument("words"); ap.add_argument("out")
ap.add_argument("--voice", required=True, help="Piper の声（.onnx。同じ名前の .onnx.json も同じ場所に置く）")
ap.add_argument("--speaker", type=int, default=8, help="VOICEVOX の話者ID（8＝春日部つむぎ・ノーマル など）")
ap.add_argument("--vv", default="http://127.0.0.1:50021")
a = ap.parse_args()
out = pathlib.Path(a.out); out.mkdir(parents=True, exist_ok=True)
words = json.loads(pathlib.Path(a.words).read_text(encoding="utf-8"))

def to_mp3(pcm: bytes, rate: int, path: pathlib.Path):
    enc = lameenc.Encoder(); enc.set_bit_rate(32); enc.set_in_sample_rate(rate); enc.set_channels(1); enc.set_quality(2)
    path.write_bytes(enc.encode(pcm) + enc.flush())

def wav_pcm(b: bytes):
    with wave.open(io.BytesIO(b)) as w:
        pcm, rate, ch = w.readframes(w.getnframes()), w.getframerate(), w.getnchannels()
    if ch == 2:  # モノラルにする
        import array
        s = array.array("h", pcm); pcm = array.array("h", ((s[i] + s[i + 1]) // 2 for i in range(0, len(s), 2))).tobytes()
    return pcm, rate

from piper import PiperVoice  # noqa: E402
voice = PiperVoice.load(a.voice)
def english(text, path):
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w: voice.synthesize_wav(text, w)
    to_mp3(*wav_pcm(buf.getvalue()), path)

def japanese(text, path):
    q = urllib.request.urlopen(urllib.request.Request(f"{a.vv}/audio_query?" + urllib.parse.urlencode({"text": text, "speaker": a.speaker}), method="POST"), timeout=60).read()
    qj = json.loads(q); qj["speedScale"] = 1.1; qj["prePhonemeLength"] = 0.05; qj["postPhonemeLength"] = 0.05
    wav = urllib.request.urlopen(urllib.request.Request(f"{a.vv}/synthesis?speaker={a.speaker}", data=json.dumps(qj).encode(), headers={"Content-Type": "application/json"}), timeout=120).read()
    to_mp3(*wav_pcm(wav), path)

# 効果音（ピコン）と0.5秒の無音も作る
import math, struct
def tone(path):
    rate, pcm = 22050, bytearray()
    for f, d in ((1320, 0.12), (1760, 0.18)):
        for i in range(int(rate * d)):
            env = min(1, i / 200, (int(rate * d) - i) / 400)
            pcm += struct.pack("<h", int(12000 * env * math.sin(2 * math.pi * f * i / rate)))
    to_mp3(bytes(pcm), rate, path)
if not (out / "_pikon.mp3").exists(): tone(out / "_pikon.mp3")
if not (out / "_gap.mp3").exists(): to_mp3(bytes(int(22050 * 0.5) * 2), 22050, out / "_gap.mp3")

t0, made = time.time(), 0
for i, (no, en, ja) in enumerate(words, 1):
    for kind, fn, text in (("en", english, en), ("ja", japanese, ja)):
        p = out / f"{no}_{kind}.mp3"
        if p.exists() and p.stat().st_size > 0: continue
        try: fn(text, p); made += 1
        except Exception as e: print("失敗", no, kind, text, e, file=sys.stderr)
    if i % 50 == 0: print(f"{i}/{len(words)} 語  {made} ファイル作成  {int(time.time() - t0)}秒", flush=True)
missing = [f"{no}_{k}" for no, _, _ in words for k in ("en", "ja") if not (out / f"{no}_{k}.mp3").exists()]
print(f"できた：{len(words) * 2 - len(missing)} / {len(words) * 2} ファイル（今回 {made} 個作成）")
if missing: print("作れなかったもの：", " ".join(missing[:40]), "…" if len(missing) > 40 else "")
# 1つのファイル audio_pack.bin にまとめる（アプリの「音声パックをアップロード」で選ぶファイル）
files, blob, pos = {}, bytearray(), 0
for p in sorted(out.glob("*.mp3")):
    b = p.read_bytes(); files[p.stem] = [pos, len(b)]; blob += b; pos += len(b)
head = json.dumps({"ver": int(time.time()), "files": files}, separators=(",", ":")).encode()
pack = out.parent / "audio_pack.bin"
pack.write_bytes(struct.pack("<I", len(head)) + head + bytes(blob))
print(f"まとめた：{pack}（{len(files)}ファイル・{pack.stat().st_size // 1048576}MB）")
