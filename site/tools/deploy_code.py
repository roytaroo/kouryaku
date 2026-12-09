"""プログラムと見た目だけ反映する（minecraft/private が無くても使える）。
   gh-pages の作業フォルダ（git worktree）を渡す：python3 site/tools/deploy_code.py <gh-pagesフォルダ>
   app.js・index.html・sw.js を作り直す。data.enc と音声はそのまま。push は自分でする。"""
import json, pathlib, re, sys, time
ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "site"))
import build  # noqa: E402
SITE = ROOT / "site"
out = pathlib.Path(sys.argv[1])
old = (out / "index.html").read_text(encoding="utf-8")
m = re.search(r"window\.KR_CONFIG = (\{.*?\});</script>", old)
cfg_old = json.loads(m.group(1))
ver = str(int(time.time()))
cfg = json.loads((SITE / "pwa" / "config.json").read_text(encoding="utf-8"))
(out / "app.js").write_text("\n".join((SITE / "js" / f"{n}.js").read_text(encoding="utf-8") for n in build.JS), encoding="utf-8")
# index.html は今の版の「<head>〜」部分を流用し、本文（app.html・CSS・起動スクリプト）だけ作り直す
css = (SITE / "style.css").read_text(encoding="utf-8") + (SITE / "pwa" / "gate.css").read_text(encoding="utf-8")
html = (SITE / "app.html").read_text(encoding="utf-8").replace('<meta name="claude:viewport-fit-sides" content="cover">\n', "")
head = old[:old.index("<meta charset")]  # <!doctype html><html><head>
head += old[old.index("<meta charset"):old.index('<link rel="apple-touch-icon" href="apple-touch-icon.png">') + len('<link rel="apple-touch-icon" href="apple-touch-icon.png">')] + "\n"
gate = (SITE / "pwa" / "gate.html").read_text(encoding="utf-8")
sb = re.search(r'<script src="([^"]+)"></script>', old[old.index("window.KR_CONFIG"):]).group(1)
boot = f'<script>window.KR_CONFIG = {json.dumps({**cfg, "ver": ver, "audio": cfg_old.get("audio", "")})};</script>\n<script src="{sb}"></script>\n<script>{(SITE / "pwa" / "boot.js").read_text(encoding="utf-8")}</script>'
html = head + html.replace("/*@CSS@*/", css).replace("<script>/*@JS@*/</script>", gate + boot) + "\n</html>\n"
html = html.replace('<header class="bar">', '</head><body>\n<header class="bar">', 1) if "<body" not in html else html
(out / "index.html").write_text(html, encoding="utf-8")
sw = (SITE / "pwa" / "sw.js").read_text(encoding="utf-8").replace("@VER@", ver)
(out / "sw.js").write_text(sw, encoding="utf-8")
print("ver", ver)
