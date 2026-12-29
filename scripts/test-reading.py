"""Playwright test. Supply a readable local 3+ page PDF with at least one bookmark.
Set MOYE_SITE=desktop/build/web for the staged WebView resources.
"""
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from playwright.sync_api import sync_playwright, expect
import sys, threading, os

class H(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

def run():
    sample=Path(sys.argv[1]).resolve()
    s=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=os.getenv('MOYE_SITE','out')))
    threading.Thread(target=s.serve_forever,daemon=True).start()
    with sync_playwright() as playwright:
        b=playwright.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--disable-gpu','--disable-dev-shm-usage','--disable-software-rasterizer','--disable-webgl','--disable-extensions'])
        p=b.new_page(viewport=dict(width=1600,height=960))
        p.set_default_timeout(40000)
        errors=[];remote=[]
        p.on("pageerror",lambda e:errors.append(str(e)))
        p.on("request",lambda r:remote.append(r.url) if r.url.startswith("https:") else None)
        p.on("console",lambda m:print("console",m.text[:130]) if m.type=="error" else None)
        p.goto(f'http://127.0.0.1:{s.server_port}/')
        l=p.locator
        def click(css):l(css).first.click()
        def painted():
            l(".reader-page").wait_for()
            l(".reader-note").wait_for(state="hidden")
            l(".reader-crop:enabled").wait_for()
        def shot(name):
            if os.getenv("MOYE_SHOTS"):p.screenshot(path=os.path.join(os.getenv("MOYE_SHOTS"),name+".png"))
        expect(l('.week-strip button')).to_have_count(7,timeout=25000)
        p.wait_for_timeout(600)
        shot("new-main")
        click(".week-head")
        l(".focus-durations input[name=focus]").fill("1")
        l(".focus-durations input[name=focus]").blur()
        click(".focus-start")
        p.wait_for_timeout(1100)
        click(".focus-start")
        value=l(".focus-face strong").inner_text()
        assert value.startswith("00:"),value
        shot("new-focus")
        p.keyboard.press("Escape")
        click("#new-button")
        l("#editor").fill("# 测试文稿\n\n原文保留")
        p.wait_for_timeout(650)
        p.reload()
        click("#focus-shortcut")
        assert l(".focus-face strong").inner_text()==value
        assert l(".write-day.written").count()==2
        click(".focus-start")
        # Simulate elapsed wall time without waiting a minute.
        p.evaluate("()=>{const now=Date.now();Date.now=()=>now+61000}")
        expect(l('.focus-caption')).to_contain_text('休息',timeout=20000)
        assert "1 分钟" in l(".month-stats").inner_text()
        click(".month-prev");click(".month-today");p.keyboard.press("Escape")
        p.reload()
        assert "原文保留" in l("#editor").input_value()
        print("PASS calendar edits, paused reload, completion, rest and month switch")
        with p.expect_file_chooser() as chooser: click(".pdf-launch")
        chooser.value.set_files(sample)
        painted()
        l(".reader-toc:enabled").wait_for()
        print("PASS PDF render",l(".reader-toc").get_attribute("title"))
        initial=l(".reader-page").bounding_box()
        click(".reader-next");painted()
        assert l(".reader-num").input_value()=="2"
        click(".reader-toc");click(".reader-index nav button");painted()
        l(".reader-num").fill("3");l(".reader-num").press("Enter");painted()
        assert l(".reader-num").input_value()=="3"
        click(".reader-turn");painted()
        assert abs(initial['height']-l(".reader-page").bounding_box()['height'])>25
        click(".reader-inc");painted()
        assert l(".reader-fit").inner_text()=="120%"
        click(".reader-close");l(".reader").wait_for(state="hidden")
        # Exercise the workspace drop handler using a real local File.
        l('#pdf-input').evaluate('''async (el)=>{const data=new DataTransfer();window._testDrop=data;}''')
        with p.expect_file_chooser() as chooser:
            p.evaluate("""()=>{const input=document.createElement("input");input.type="file";input.onchange=()=>{
                window._testDrop.items.add(input.files[0]);document.querySelector("#editor").dispatchEvent(new DragEvent("drop",{bubbles:true,cancelable:true,dataTransfer:window._testDrop}));input.remove()};document.body.append(input);input.click()}""")
        chooser.value.set_files(sample);painted()
        assert l(".reader-num").input_value()=="3"
        click(".reader-prev");painted()
        click(".reader-prev");painted()
        l("#editor").fill("# 交点与实根\n\n一幅图，一道题。\n\n$$\nx^2=4\n$$")
        expect(l('#paper')).to_contain_text('交点与实根',timeout=20000)
        click(".reader-crop")
        pos=l('.reader-page').bounding_box()
        p.mouse.move(pos['x']+40,pos['y']+70)
        p.mouse.down()
        p.mouse.move(pos['x']+250,pos['y']+200,steps=4)
        p.mouse.up()
        click('.crop-confirm')
        l('#paper img').first.wait_for()
        assert 'moye-image:' in l('#editor').input_value()
        print("PASS drop, resume page, rotate, zoom, crop, live preview")
        click(".reader-hide");assert not l(".reader-scroll").is_visible()
        click(".reader-hide");painted()
        grip=l(".reader-grip")
        width=l("#reader").bounding_box()["width"]
        grip.focus();p.keyboard.press("ArrowRight")
        assert l("#reader").bounding_box()["width"]>width
        grip.dblclick()
        click(".reader-arrange")
        assert l("#workspace").get_attribute("data-reading-layout")=="stack"
        click(".reader-arrange")
        click("#sidebar-toggle");click("#media-button")
        l(".media-tile").first.wait_for()
        click(".media-close")
        for width in (1366,1150,1024,850,760,390,320):
            p.set_viewport_size(dict(width=width,height=795));p.wait_for_timeout(480)
            painted()
            info=p.evaluate("""[...document.querySelectorAll('#reader,.reader-top,.reader-bar,.format-toolbar,.preview-toolbar,.statusbar')].filter(e=>e.offsetWidth>0&&e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.scrollWidth,e.clientWidth])""")
            assert not info,(width,info)
            assert l("#reader").is_visible() and l("#editor").is_visible()
            if width>840:assert l(".preview-panel").is_visible()
            else:
                click("[data-view=preview]");assert l(".preview-panel").is_visible() and l("#reader").is_visible()
                click("[data-view=source]")
            if width in (1024,390):shot("layout-"+str(width))
        click(".reader-close")
        assert not l(".reader").is_visible()
        print("PASS adaptive layouts, library, sidebar, fold and resizable divider")
        l("#file-input").set_input_files(dict(name="bad.pdf",mimeType="application/pdf",buffer=b"invalid pdf"))
        expect(l('.reader-note')).to_contain_text('无法读取',timeout=30000)
        click(".reader-close")
        assert "交点与实根" in l("#editor").input_value()
        assert not remote,remote
        assert not errors,errors
        print("PASS bad PDF, original document retained, zero external HTTPS requests")
        b.close()
    s.shutdown()
if __name__=="__main__": run()
