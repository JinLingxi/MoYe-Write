// Public image delivery is confined to a detached clipboard snapshot.
const key = 'moye.image-transfer.v1';
let secret = '', bound = '';
const defaults = { repo:'', folder:'moye', delivery:'raw', embed:true };
function settings() {
  try { return {...defaults,...JSON.parse(localStorage.getItem(key))}; }
  catch { return {...defaults}; }
}
function el(tag, text='', cls='') {
  const node=document.createElement(tag);
  node.textContent=text; node.className=cls;
  return node;
}
function validate(cfg) {
  if (!/^[a-z0-9-]+\/[a-z0-9_.-]+$/i.test(cfg.repo) || !/^[a-z0-9_./-]+$/i.test(cfg.folder) ||
      (cfg.repo+'/'+cfg.folder).split('/').some(x=>!x || x==='.' || x==='..' || x.toLowerCase()==='.github'))
    throw Error('请填写 用户名/仓库名 和有效目录（英文、数字、短横线或下划线）。');
}
async function api(cfg, token, signal, path='', body) {
  const response=await fetch('https://api.github.com/repos/'+cfg.repo+path,{
    method:body?'PUT':'GET',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',
    signal:AbortSignal.any([signal,AbortSignal.timeout(25000)]),
    headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json',...(body?{'Content-Type':'application/json'}:{})},
    body:body && JSON.stringify(body)
  });
  if (path && !body && response.status===404) return null;
  if (!response.ok) throw Error(({401:'令牌无效或已过期',403:'检查仓库写权限或 API 限额',404:'检查仓库名和授权范围',409:'仓库冲突，请重试',422:'检查分支保护、路径和权限'})[response.status] || 'GitHub 请求失败 '+response.status);
  return response.json();
}
async function check(cfg,token,signal) {
  validate(cfg);
  if (!token) throw Error('请输入本次会话使用的 GitHub 令牌。');
  const repo=await api(cfg,token,signal);
  if (repo.private!==false || repo.full_name?.toLowerCase()!==cfg.repo.toLowerCase()) throw Error('仅支持名称匹配的公开仓库。');
  if (!repo.default_branch || repo.archived || repo.permissions?.push===false) throw Error('仓库不可写，请检查权限。');
  return repo.default_branch;
}
const hex = buf=>Array.from(new Uint8Array(buf),x=>x.toString(16).padStart(2,'0')).join('');
function load(src,signal) {
  return new Promise((resolve,reject)=>{
    const image=new Image();
    image.referrerPolicy='no-referrer';
    if (src.startsWith('https:')) image.crossOrigin='anonymous';
    const fail=()=>{image.removeAttribute('src');reject(Error('图片不可读，请检查链接、跨域权限或改用本地图片。'));};
    if (signal.aborted) return fail();
    const timeout=setTimeout(fail,15000);
    signal.addEventListener('abort',fail,{once:true});
    function finish(){clearTimeout(timeout);signal.removeEventListener('abort',fail);}
    image.onerror=()=>{finish();fail();};
    image.onload=()=>{finish();resolve(image);};
    image.src=src;
  });
}
async function png(src,signal) {
  const im=await load(src,signal);
  const w=im.naturalWidth,h=im.naturalHeight;
  if (!w || !h || w*h>24000000 || Math.max(w,h)>12000) throw Error('图片尺寸过大或无效，请先压缩。');
  const canvas=Object.assign(document.createElement('canvas'),{width:w,height:h});
  canvas.getContext('2d').drawImage(im,0,0);
  const url=canvas.toDataURL('image/png');
  canvas.width=canvas.height=1;
  if (!url.startsWith('data:image/png;') || url.length>14e6) throw Error('转为 PNG 后超过限制，请先压缩。');
  return url;
}
export async function publishPNG(cfg,token,branch,data,signal) {
  validate(cfg);
  const content=data.split(',')[1];
  const bytes=Uint8Array.from(atob(content),ch=>ch.charCodeAt(0));
  const digest=hex(await crypto.subtle.digest('SHA-256',bytes));
  const path=cfg.folder+'/'+digest+'.png';
  const resource='/contents/'+path;
  const existing=await api(cfg,token,signal,resource+'?ref='+encodeURIComponent(branch));
  let ref=branch;
  if (!existing) {
    const result=await api(cfg,token,signal,resource,{message:'Add MoYe image '+digest.slice(0,10),branch,content});
    ref=result.commit.sha;
  } else {
    const blob=await new Blob(['blob '+bytes.length+'\0',bytes]).arrayBuffer();
    if (existing.type!=='file' || existing.sha!==hex(await crypto.subtle.digest('SHA-1',blob))) throw Error('同名文件内容不同，已停止覆盖。');
  }
  const url=cfg.delivery==='cdn'?'https://cdn.jsdelivr.net/gh/'+cfg.repo+'@'+encodeURIComponent(ref)+'/'+path:
    'https://raw.githubusercontent.com/'+cfg.repo+'/'+ref.split('/').map(encodeURIComponent).join('/')+'/'+path;
  try { await load(url,signal); }
  catch { throw Error('仓库已有图片，外链尚不可读，请稍后重试。'); }
  return {url,reused:!!existing};
}
function windowPanel(title) {
  const d=el('dialog','','dialog transfer');
  d.setAttribute('aria-label',title);
  const head=el('div','','dialog-header'), close=el('button','×','icon-button');
  close.setAttribute('aria-label','关闭');close.onclick=()=>d.close();
  head.append(el('h2',title),close);
  const body=el('div','','dialog-content'),foot=el('div','','dialog-actions'),status=el('small','','transfer-status');
  status.setAttribute('role','status');foot.append(status);
  d.append(head,body,foot);document.body.append(d);
  const controller=new AbortController();
  d.onclose=()=>{controller.abort();d.remove();};
  return {d,body,foot,status,signal:controller.signal};
}
function configFields(body){
  const cfg=settings(), repo=el('input'),folder=el('input'),delivery=el('select'),password=el('input');
  repo.value=cfg.repo;repo.placeholder='username/article-images';folder.value=cfg.folder;
  delivery.add(new Option('GitHub Raw','raw'));delivery.add(new Option('jsDelivr · 仅限合适的开源资源','cdn'));delivery.value=cfg.delivery;
  password.type='password';password.autocomplete='off';password.placeholder='仅当前窗口有效';
  const hint=()=>{password.placeholder=secret&&bound===repo.value.trim()?'已填写，留空可沿用':'仅当前窗口有效';};
  hint();repo.oninput=hint;
  const grid=el('div','','transfer-grid');
  for(const [title,input] of [['公开仓库',repo],['存储目录',folder],['图片链接',delivery],['GitHub 令牌',password]]){
    const label=el('label',title);label.append(input);grid.append(label);
  }
  const help=el('details'),summary=el('summary','如何配置 GitHub？');
  help.append(summary,el('p','创建专用公开仓库并添加 README。在 GitHub 设置的 Developer settings → Personal access tokens → Fine-grained tokens 创建令牌，仅选此仓库并授予 Contents 读写。令牌只在当前窗口使用，不随文稿同步。'));
  body.append(grid,help);
  return ()=>{
    const cfg={repo:repo.value.trim(),folder:folder.value.trim(),delivery:delivery.value};
    return {cfg,token:password.value.trim() || (bound===cfg.repo?secret:'')};
  };
}
function save(cfg,token) {
  localStorage.setItem(key,JSON.stringify(cfg));bound=cfg.repo;secret=token;
}
function notice(body,title,detail) {
  const card=el('div','','transfer-note');
  card.append(el('strong',title),el('p',detail));body.append(card);
}
function message(e) {
  return e.name==='TimeoutError'?'请求超时，请重试。':e instanceof TypeError?'网络不可用，请检查连接。':e.message;
}
export function singleCopy(src,status,signal) {
  const button=el('button','复制单图','plain-button transfer-single');
  button.title='以 PNG 图片复制，粘贴时请将光标放在正文空行';
  button.onclick=async()=>{
    button.disabled=true;
    try{
      if (!navigator.clipboard?.write || !globalThis.ClipboardItem) throw Error();
      const file=png(src,signal).then(data=>new Blob([Uint8Array.from(atob(data.split(',')[1]),c=>c.charCodeAt(0))],{type:'image/png'}));
      await navigator.clipboard.write([new ClipboardItem({'image/png':file})]);
      status.textContent='已复制单图，请在正文空行粘贴。';
    }catch{status.textContent='无法复制，请检查图片读取权限或使用图片包。';}
    finally{button.disabled=false;}
  };
  return button;
}
function imageRow(src,nodes,i,status,signal) {
  const row=el('div','','transfer-item'),thumb=el('img'),caption=el('div'),label=el('span','图片 '+(i+1)+' · '+(nodes[0].alt||'未命名')),note=el('small','待处理');
  thumb.referrerPolicy='no-referrer';thumb.src=src;thumb.alt='';
  caption.append(label,note);row.append(thumb,caption,singleCopy(src,status,signal));
  return {row,note};
}
export function imageSettings(root) {
  const {d,body,foot,status,signal}=windowPanel('图床与图片传输');
  notice(body,'知乎 · 可选 GitHub 图床','复制前逐张预览。确认后才上传本地图片，仓库及提交历史公开可见。正文和公式不上传。');
  const read=configFields(body);
  const label=el('label','','transfer-check'),embed=el('input');
  embed.type='checkbox';embed.checked=settings().embed;label.append(embed,'公众号和 B 站复制时内嵌 PNG');
  body.append(label,el('p','静态图在本机转换。动图可能只保留第一帧，外链需允许跨域读取。此设置不改变「存草稿」。'));
  const unique=new Map();
  for(const img of root.querySelectorAll('img[src]:not([data-tex])')){
    if(img.src.startsWith('data:image/')||img.src.startsWith('https://'))unique.set(img.src,img);
  }
  if(unique.size){
    const panel=el('details'),summary=el('summary','本稿插图 · '+unique.size+' 张，点此单独复制');
    panel.append(summary);
    panel.ontoggle=()=>{
      if(!panel.open||panel.children.length>1)return;
      for(const [i,[src,img]] of [...unique].entries()){
        const {row,note}=imageRow(src,[img],i,status,signal);
        note.textContent=src.startsWith('https:')?'外链':'本机图片';
        panel.append(row);
      }
    };
    body.append(panel);
  }
  const remove=el('button','断开图床','plain-button'),test=el('button','测试连接','plain-button'),apply=el('button','保存','copy-button dialog-primary');
  remove.onclick=()=>{save({...defaults,embed:embed.checked},'');d.close();};
  test.onclick=async()=>{
    const {cfg,token}=read();status.textContent='正在检查仓库…';test.disabled=true;
    try{const branch=await check(cfg,token,signal);status.textContent='公开仓库可读 · '+branch+'（未试写）';}
    catch(e){status.textContent=message(e);}finally{test.disabled=false;}
  };
  apply.onclick=()=>{
    const {cfg,token}=read();
    try {if(cfg.repo||token)validate(cfg);save({...cfg,embed:embed.checked},token);d.close();}
    catch(e){status.textContent=message(e);}
  };
  foot.append(remove,test,apply);d.showModal();
}
export function imageTransfer(section,platform) {
  const groups=new Map(), github=platform==='zhihu';
  if (!github && !settings().embed) return;
  for(const img of section.querySelectorAll('img:not([data-tex])')){
    const src=img.getAttribute('src')||'';
    if(!src.startsWith('data:image/') && (github || !src.startsWith('https://'))) continue;
    if(!github && src.startsWith('data:image/png;base64,')) continue;
    if(!groups.has(src)) groups.set(src,[]);
    groups.get(src).push(img);
  }
  if(!groups.size)return;
  return new Promise(resolve=>{
    const {d,body,foot,status,signal}=windowPanel(github?'知乎 · 确认公开图片':'准备内嵌图片');
    let outcome=false, busy=false;
    d.addEventListener('close',()=>resolve(outcome));
    notice(body,github?'以下图片将公开，任何人都能查看':'只处理本次复制的图片',github?'图片会写入 GitHub 提交历史。请检查隐私和授权。可跳过上传直接复制，但知乎可能丢图。':'在本机转换为 PNG，动态图只保留第一帧。原文不变。');
    const read=github?configFields(body):null;
    const list=el('div','','transfer-list');body.append(list);
    const items=[...groups].map(([src,nodes],i)=>{
      const {row,note}=imageRow(src,nodes,i,status,signal);
      list.append(row);
      return {src,nodes,note};
    });
    const skip=el('button',github?'跳过上传，直接复制':'保留原格式','plain-button'),run=el('button',github?'确认公开并上传':'开始转换','copy-button dialog-primary');
    foot.append(skip,run);
    skip.onclick=()=>{if(!busy){outcome=true;d.close();}};
    let ready=false;
    status.textContent=items.length+' 张 · 相同来源已合并';
    run.onclick=async()=>{
      if(busy)return;
      if(ready){
        for(const item of items)for(const img of item.nodes){img.src=item.url;img.removeAttribute('srcset');}
        outcome=true;d.close();return;
      }
      busy=run.disabled=skip.disabled=true;
      const fields=body.querySelectorAll('input,select');fields.forEach(n=>n.disabled=true);
      try{
        const {cfg,token}=read?.()||{};
        const dest=JSON.stringify(cfg);
        status.textContent=github?'核对公开仓库…':'准备转换…';
        const branch=github?await check(cfg,token,signal):'';
        if(github)save({...cfg,embed:settings().embed},token);
        for(const [i,item] of items.entries()){
          if(signal.aborted || !d.open)return;
          if(item.url && item.dest===dest)continue;
          item.url='';item.note.textContent='处理中…';status.textContent=(i+1)+' / '+items.length;
          try{
            const data=await png(item.src,signal);
            const result=github?await publishPNG(cfg,token,branch,data,signal):{url:data};
            item.url=result.url;item.dest=dest;item.note.textContent=github?(result.reused?'已复用':'已上传'):'已内嵌';
          }catch(e){item.note.textContent=message(e);}
        }
        const failed=items.filter(x=>!x.url).length;
        ready=!failed;
        status.textContent=failed?failed+' 张失败，成功项保留':'全部就绪 · 原文未修改';
        run.textContent=failed?'重试失败项':'复制全文';
        if(!failed){
          body.querySelector('.transfer-grid')?.remove();
          body.querySelector('details')?.remove();
          skip.hidden=true;
          const card=body.querySelector('.transfer-note');
          card.querySelector('strong').textContent=github?'公开图片链接已就绪':'图片已内嵌';
          card.querySelector('p').textContent='点「复制全文」后粘贴到正文。若个别图片丢失，可从「发布 → 图床与图片传输」单独复制。';
        }
      }catch(e){status.textContent=message(e);}
      finally{busy=run.disabled=false;skip.disabled=ready;fields.forEach(n=>n.disabled=false);}
    };
    d.showModal();
    if(!github)run.click();
  });
}
