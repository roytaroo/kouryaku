"""音声フォルダ（<番号>_en.mp3・<番号>_ja.mp3・_pikon.mp3・_gap.mp3）を1つのファイル audio_pack.bin にまとめる。
   形：先頭4バイト＝目次の長さ（リトルエンディアン）→ 目次JSON {"ver":..., "files":{名前:[位置,長さ]}} → 音声をつなげたもの。
   使い方：python pack_audio.py <音声フォルダ> [出力ファイル]"""
import json, struct, sys, time, pathlib
src = pathlib.Path(sys.argv[1]); out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else src / "audio_pack.bin")
files, blob, pos = {}, bytearray(), 0
for p in sorted(src.glob("*.mp3")):
    b = p.read_bytes(); files[p.stem] = [pos, len(b)]; blob += b; pos += len(b)
head = json.dumps({"ver": int(time.time()), "files": files}, separators=(",", ":")).encode()
out.write_bytes(struct.pack("<I", len(head)) + head + bytes(blob))
words = len({k[:-3] for k in files if k.endswith("_en")} & {k[:-3] for k in files if k.endswith("_ja")})
print(f"{out}  {len(files)} files  {words} words  {out.stat().st_size // 1024} KB")
