"""Run after npm run build. Requires Python Playwright and a Chromium browser."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect
import os, threading, json

class Silent(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

def run():
    site = os.getenv("MOYE_SITE","out")
    server = ThreadingHTTPServer(("127.0.0.1",0), partial(Silent, directory=site))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as w:
        b = w.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),args=["--disable-dev-shm-usage","--disable-gpu","--disable-software-rasterizer","--disable-webgl","--disable-extensions"])
        p = b.new_page(viewport={"width":1440,"height":920},permissions=["clipboard-read","clipboard-write"])
        errors = []
        p.on("pageerror",lambda e:errors.append(str(e)))
        p.set_default_timeout(30000)
        p.goto(f"http://127.0.0.1:{server.server_port}/")
        loc = p.locator
        wait = p.wait_for_timeout
        def click(css):
            loc(css).first.click()
        def ready():
            loc(".media-library:not([aria-busy])").wait_for()
        def open_media():
            click("#media-button")
            ready()
        def number(n):
            assert loc(".media-tile").count()==n, loc(".media-library").inner_text()
        def import_media(files):
            loc(".media-library input[type=file]").set_input_files(files)
            ready()
        editor=loc("#editor")
        editor.wait_for()
        # Pre-upgrade record format: no added date, old UUID link, unused image from trash.
        p.evaluate("""async () => {
          const mod=await import("./assets/local.js");
          const a=await (await fetch("./assets/moye-dream.png")).blob();
          const legacy=await mod.saveImage(a,"旧图.png");
          const trashed=await mod.saveImage(a,"已回收.png");
          const db=await new Promise(r=>{let q=indexedDB.open("moye-local-content",1);q.onsuccess=()=>r(q.result)});
          await new Promise((resolve,reject)=>{
            const tx=db.transaction("images","readwrite");
            tx.objectStore("images").put({id:legacy.id,blob:a,name:"旧图.png"});
            tx.oncomplete=resolve; tx.onerror=reject;
          });
          db.close();
          const link=id=>"![旧图](<moye-image:"+id+">)";
          const doc={id:"old",name:"第一章",source:"# 第一章\\n\\n"+link(legacy.id)};
          const trash={id:"recycled",name:"回收",source:link(trashed.id),trashedAt:Date.now()};
          localStorage.setItem("moye-markdown-workspace-v1",JSON.stringify({active:doc.id,docs:[doc],trash:[trash],settings:{}}));
        }""")
        p.reload()
        loc("#paper img").first.wait_for()
        old=editor.input_value()
        legacy_id=old.split("moye-image:")[1].split(">")[0]
        open_media(); number(1)
        click("[data-filter=here]"); number(1)
        assert loc(".media-remove").count()==0
        click(".media-star"); ready(); click(".media-close")
        click("#new-button")
        editor.fill("前文后文")
        editor.evaluate("(e)=>e.setSelectionRange(2,2)")
        open_media(); click("[data-filter=here]"); number(0)
        click("[data-filter=star]"); number(1)
        loc(".media-filters input").fill("第一章"); number(1)
        click(".media-insert")
        assert editor.input_value().startswith("前文\n\n![") and editor.input_value().endswith("\n\n后文")
        assert legacy_id in editor.input_value()
        wait(600); open_media()
        assert "引用文稿 · 2" in loc(".media-refs").inner_text()
        print("PASS legacy, trash, cross-article reuse and caret")
        click(".media-view"); click(".media-zoom button")
        click(".media-detail .transfer-single")
        expect(loc('.media-foot')).to_contain_text('已复制',timeout=13000)
        assert "image/png" in p.evaluate("async()=>(await navigator.clipboard.read())[0].types")
        image="dist/assets/guide-zoom.png"
        png=dict(name="guide-zoom.png",mimeType="image/png",buffer=Path(image).read_bytes())
        svg=dict(name="discriminant.svg",mimeType="image/svg+xml",buffer=Path("docs/images/discriminant.svg").read_bytes())
        import_media([png,png,svg,svg,dict(name="bad.png",mimeType="image/png",buffer=b"bad")])
        number(3)
        assert "复用 2 张" in loc(".media-foot").inner_text() and "1 张失败" in loc(".media-foot").inner_text()
        click(".media-rename");loc(".media-alias").fill("判别式对照");loc(".media-alias").press("Enter"); ready()
        assert "判别式对照.png" in loc(".media-name").inner_text()
        click("[data-filter=unused]");number(2)
        loc(".media-filters input").fill("zoom"); number(1)
        click(".media-shrink summary");click(".media-compress");ready(); number(4)
        assert "压缩.webp" in loc(".media-name").inner_text()
        assert "原图未改动" in loc(".media-foot").inner_text()
        click(".media-remove");click(".media-remove");ready();number(3)
        loc(".media-filters select").select_option("name")
        click("[data-filter=unused]");number(2)
        for i in [1,0]:
            loc(".media-pick").nth(i).click()
        ids=loc(".media-tile").evaluate_all("rows=>rows.map(r=>r.dataset.id).reverse()")
        with p.expect_download() as d:
            click(".media-export")
        with ZipFile(d.value.path()) as pack:
            assert pack.testzip()==None and len(pack.namelist())==2
            assert any(pack.read(name)==Path(image).read_bytes() for name in pack.namelist())
        ready();click(".media-insert")
        text=editor.input_value()
        assert text.index(ids[0])<text.index(ids[1])
        wait(850)
        print("PASS PNG, SVG, import validation, compression, export, insertion order")
        p.reload();open_media();number(3)
        assert "判别式对照.png" in loc(".media-grid").inner_text()
        click("[data-filter=star]");number(1);click(".media-close")
        assert editor.input_value()==text
        saved=p.evaluate("JSON.parse(localStorage.getItem('moye-markdown-workspace-v1'))")
        assert next(doc["source"] for doc in saved["docs"] if doc["id"]=="old")==old
        click("#export-button")
        with p.expect_download() as d:
            click("#export-menu [data-export=backup]")
        with ZipFile(d.value.path()) as pack:
            manifest=json.loads(pack.read("manifest.json"))
            assert len(manifest["images"])==3 and len(manifest["docs"])==2
            assert not pack.testzip()
        p.evaluate("sessionStorage.setItem('moye-library','another')")
        p.reload()
        open_media(); number(0)
        click(".media-close")
        p.evaluate("sessionStorage.removeItem('moye-library')")
        p.reload()
        print("PASS persistence, namespace isolation and article backups")
        for size in (1920,1521,1440,1351,1280,1230,1180,1024,960,841,800,600,390,320):
            p.set_viewport_size(dict(width=size,height=780))
            wait(100)
            overflow=p.evaluate("""[...document.querySelectorAll('.appbar,.brand-group,.header-document,.platform-pair,.primary-menus,.sidebar,.preview-toolbar,.format-toolbar,.format-bands')].filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.clientWidth,e.scrollWidth])""")
            assert not overflow,(size,overflow)
        click("#sidebar-toggle"); open_media();number(3)
        click(".media-preview"); loc(".media-detail").wait_for()
        assert loc(".media-library").evaluate("e=>e.scrollWidth<=e.clientWidth")
        click(".media-back"); click(".media-close")
        p.set_viewport_size(dict(width=1380,height=860))
        for mode in ("soft","dark","light"):
            click("#appearance-button");click('#appearance-menu button[value='+mode+']')
            open_media();number(3)
            assert p.evaluate("document.documentElement.dataset.appearance")==mode
            click(".media-close")
        assert not errors,errors
        print("PASS 14 viewport widths, mobile, light, soft, dark")
        b.close()
    server.shutdown()
if __name__=="__main__":
    run()
