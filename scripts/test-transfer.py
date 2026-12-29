from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
import threading,os,base64,hashlib,json
from playwright.sync_api import sync_playwright
# Run after npm run build with Python Playwright and Chromium installed.
class H(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
s=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory='out'))
threading.Thread(target=s.serve_forever,daemon=True).start()
w=sync_playwright().start()
b=w.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-software-rasterizer','--disable-webgl','--disable-extensions'])
p=b.new_page(viewport={'width':1300,'height':850},permissions=['clipboard-read','clipboard-write'])
p.set_default_timeout(30000)
p.on('pageerror',lambda e:print('ERROR',e))
p.on('console',lambda m:print('console',m.text[:110]) if m.type=='error' else None)
p.goto(f'http://127.0.0.1:{s.server_port}');wait=p.wait_for_timeout; wait(1200)
l=p.locator
def click(x):l(x).first.click();wait(270)
def show(n):l('.transfer').screenshot(path='/tmp/'+n+'.png')
def copyhtml():return p.evaluate('async()=>await (await (await navigator.clipboard.read())[0].getType("text/html")).text()')
def md(f):return '![图片](data:image/png;base64,'+base64.b64encode(open(f,'rb').read()).decode()+')'
click('#publish-tools-button');click('[data-action=image-transfer]');show('settings')
l('.transfer-grid input').first.fill('example/pictures');l('.transfer input[type=password]').fill('mock_token')
click('.transfer .dialog-primary')
print('saved',p.evaluate("localStorage.getItem('moye.image-transfer.v1')"))
assert 'mock_token' not in p.evaluate('JSON.stringify(localStorage)')
one=md('dist/assets/moye-dream.png');two=md('dist/assets/guide-zoom.png')
ed=l('#editor');ed.fill('# 标题\n\n'+one+'\n\n'+two+'\n\n'+one+'\n\n$$\nx^2=9\n$$');wait(950)
print('paper images',l('#paper img').count())
repo={};writes=[];private=True
headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, PUT, OPTIONS','Access-Control-Allow-Headers':'authorization, content-type'}
def api(r):
 req=r.request;url=req.url.split('?')[0]
 def send(obj,code=200):r.fulfill(status=code,headers=headers,json=obj)
 if req.method=='OPTIONS':return send({})
 if '/contents/' not in url:return send({'private':private,'full_name':'example/pictures','default_branch':'main'})
 name=url.split('/')[-1]
 if req.method=='GET':
  if name not in repo:return send({},404)
  raw=repo[name];return send({'type':'file','sha':hashlib.sha1(b'blob '+str(len(raw)).encode()+b'\0'+raw).hexdigest()})
 writes.append(name)
 if len(writes)==2:return send({},403)
 repo[name]=base64.b64decode(req.post_data_json['content']);send({'commit':{'sha':'a'*40}},201)
p.route('https://api.github.com/**',api)
p.route('https://raw.githubusercontent.com/**',lambda r:r.fulfill(headers=headers,body=repo[r.request.url.split('/')[-1]],content_type='image/png'))
click('[data-copy=zhihu]');show('review')
click('.transfer-single');assert 'image/png' in p.evaluate('async()=>(await navigator.clipboard.read())[0].types')
go='.transfer .dialog-primary'
click(go);print(l('.transfer-status').inner_text());assert not writes
private=False
click(go);wait(700);print(l('.transfer').inner_text()[-135:]);assert len(writes)==2
click(go);wait(600);print(l('.transfer').inner_text()[-100:]);assert len(writes)==3
click(go);h=copyhtml();print('zhihu',h.count('raw.githubusercontent.com'),len(h));assert h.count('raw.githubusercontent.com')==3 and 'data-tex' in h and 'mock_token' not in h
click('[data-copy=zhihu]');click(go);wait(500);assert len(writes)==3 and '已复用' in l('.transfer').inner_text();click(go)
for target in ['wechat','bilibili']:
 click('[data-copy='+target+']');wait(650);h=copyhtml();print(target,len(h),h.count('data:image/png'));assert h.count('data:image/png')>=3 and 'raw.githubusercontent' not in h
p.route('https://example.org/**',lambda r:r.fulfill(headers=headers,body=open('dist/assets/moye-dream.png','rb').read(),content_type='image/png'))
ed.fill('![测试](https://example.org/test.png)');wait(500)
click('[data-copy=bilibili]');wait(500);print(l('.transfer').inner_text());click(go);assert 'data:image/png' in copyhtml()
click('#publish-tools-button');click('[data-action=image-transfer]');click('.transfer details:last-child summary');assert l('.transfer-single').count()==1;p.set_viewport_size({'width':390,'height':660});wait(300);assert l('.transfer').evaluate('d=>d.scrollWidth<=d.clientWidth');show('mini')
print('PASS')
