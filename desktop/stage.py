from hashlib import sha256
from pathlib import Path
import re
import shutil
import struct


here = Path(__file__).resolve().parent
base = here.parent
web = here / "build" / "web"
if web.exists():
    shutil.rmtree(web)
(web / "assets").mkdir(parents=True)
shutil.copy2(here / "desktop-runtime.js", web / "assets" / "desktop-runtime.js")
shutil.copy2(base / "LICENSE", web / "LICENSE")
shutil.copytree(base / "dist/assets", web / "assets", dirs_exist_ok=True)
for name in ("marked", "purify"):
    source = web / "assets/vendor" / (name + ".mjs")
    source.rename(source.with_suffix(".js"))
for file in ("render.js", "syntax.js"):
    path = web / "assets" / file
    content = path.read_text(encoding="utf-8")
    for name in ("marked", "purify"):
        content = content.replace("vendor/" + name + ".mjs", "vendor/" + name + ".js")
    path.write_text(content, encoding="utf-8")

csp = ("default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self' 'unsafe-inline'; "
       "img-src 'self' https: data: blob:; connect-src 'self' data: https://api.github.com http://127.0.0.1:38130; font-src 'self'; "
       "object-src 'none'; base-uri 'none'; frame-src 'none'; form-action 'none'")
html = (base / "dist/index.html").read_text(encoding="utf-8")
html = html.replace('<meta name="color-scheme"', f'<meta http-equiv="Content-Security-Policy" content="{csp}">\n  <meta name="color-scheme"')
html = html.replace('<script type="module" src="./assets/app.js">', '<script defer src="./assets/desktop-runtime.js"></script>\n  <script type="module" src="./assets/app.js">')
html = re.sub(r'^\s*<button type="button" data-action="sync">[^<]+</button>\n', '\n', html, flags=re.M)
(web / "index.html").write_text(html, encoding="utf-8")

app = web / "assets/app.js"
text = app.read_text(encoding="utf-8")
text = text.replace("state.settings = { ...defaults, ...state.settings };", "state.settings = { ...defaults, ...state.settings, cloud: false };")
text = text.replace("已保存到此浏览器", "已保存到此电脑")
text = text.replace('      await navigator.clipboard.writeText(plain);',
    '      if (!(await window.MoyeDesktop?.copy("", plain))) await navigator.clipboard.writeText(plain);')
text = text.replace(
    '    if (navigator.clipboard?.write && globalThis.ClipboardItem) {',
    '    if (await window.MoyeDesktop?.copy(await html, plainText)) {\n'
    '      copied = true;\n'
    '    } else if (navigator.clipboard?.write && globalThis.ClipboardItem) {'
)
app.write_text(text, encoding="utf-8")

loader = here / "sdk/WebView2Loader.dll"
license = here / "sdk/WebView2Loader-LICENSE.txt"
files = [("site/" + path.relative_to(web).as_posix(), path) for path in sorted(web.rglob("*")) if path.is_file()]
files.extend([("native/WebView2Loader.dll", loader), ("native/WebView2Loader-LICENSE.txt", license)])
assert len(files) > 12
bundle = here / "bundle.bin"
with bundle.open("wb") as output:
    output.write(b"MOYEAPP1" + struct.pack("<I", len(files)))
    for key, file in files:
        name, body = key.encode("ascii"), file.read_bytes()
        output.write(struct.pack("<II", len(name), len(body)) + name + body)
whole = sha256(bundle.read_bytes()).hexdigest()[:12]
# Public v1.0.0 was cut from this pre-release editor revision.
commit = "1f6f709" if whole == "245e6c856287" else whole
(here / "bundle-build.h").write_text(
    '#define MOYE_BUNDLE_TAG u"app-' + whole + '"\n#define MOYE_SOURCE_REVISION "' + commit + '"\n',
    encoding="utf-8",
)
print(f"Packaged {len(files)} files from {commit}, {bundle.stat().st_size:d} bytes")
