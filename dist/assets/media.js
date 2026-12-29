import { imageExtension, isImage, localImageIDs, mediaRecords, rememberMedia, normalizeImage, addMedia, storedImage } from "./local.js";
import { singleCopy } from "./transfer.js";

const size = n => n >= 1048576 ? (n/1048576).toFixed(2) + " MB" : n >= 1024 ? (n/1024).toFixed(1) + " KB" : n + " B";
const stem = name => name.replace(/\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i, "").trim() || "图片";
const fileName = item => stem(item.name).replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").slice(0,90) + "." + (imageExtension(item.blob.type) || "png");
const el = (tag, cls, text = "") => Object.assign(document.createElement(tag), {className:cls, textContent:text});
const digest = async blob => new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer())).join(".");
async function decode(blob) {
  const image = new Image();
  const url = URL.createObjectURL(blob);
  try {
    image.src = url;
    await image.decode();
    return image;
  } finally { URL.revokeObjectURL(url); }
}

async function compress(item, max, quality) {
  const image = await decode(item.blob);
  const factor = Math.min(1, max / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * factor));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * factor));
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const result = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", quality));
  if (result?.type !== "image/webp") throw Error("当前浏览器无法生成 WebP。");
  return new File([result], stem(item.name) + "-压缩.webp", {type:result.type});
}

export function openMedia({namespace, docs, active, insert, downloadBlob, icon}) {
  const dialog = el("dialog", "dialog media-library");
  dialog.setAttribute("aria-labelledby","media-title");
  // Static markup only. File names and document titles are always assigned as text.
  dialog.innerHTML = `
    <header class="media-head">
      <div><h2 id="media-title">图片素材库</h2><p>当前文稿库 · 本机保存</p></div>
      <div class="media-head-tools">
        <button class="plain-button media-export" title="导出筛选结果中的原图">${icon("export")}导出</button>
        <button class="copy-button dialog-primary media-add">${icon("plus")}导入图片</button>
        <input type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml,image/avif,image/bmp" multiple hidden>
        <button class="icon-button media-close" aria-label="关闭图片素材库">${icon("close")}</button>
      </div>
    </header>
    <div class="media-main">
      <section class="media-browser">
        <div class="media-filters">
          <label class="search-box">${icon("search")}<input type="search" aria-label="搜索素材" placeholder="搜索图片名或文稿名" autofocus></label>
          <select aria-label="素材排序"><option value="time">最新加入</option><option value="name">按名称</option><option value="size">从大到小</option></select>
        </div>
        <div class="media-tabs" role="group" aria-label="筛选素材">
          <button data-filter="all">全部</button><button data-filter="here">本文</button>
          <button data-filter="star">收藏</button><button data-filter="unused">未使用</button>
          <small></small>
        </div>
        <div class="media-grid"></div>
      </section>
      <aside class="media-detail" aria-label="图片详情"></aside>
    </div>
    <footer class="media-foot">
      <span role="status"></span>
      <button class="plain-button media-clear" hidden>取消选择</button>
      <button class="copy-button dialog-primary media-insert" disabled>插入文稿</button>
    </footer>`;
  document.body.append(dialog);
  const $ = selector => dialog.querySelector(selector);
  const grid = $(".media-grid"), info = $(".media-detail"), search = $("input[type=search]"), sort = $("select");
  const status = $("[role=status]"), input = $("input[type=file]"), add = $(".media-add"), backup = $(".media-export");
  const submit = $(".media-insert"), clear = $(".media-clear");
  const pool = new Map(), picked = new Set(), controller = new AbortController();
  let current, visible = [], tab = "all", busy = false, missing = 0;
  const note = text => {status.textContent = text || (missing ? missing + " 张原图缺失，请用原文稿包恢复。" : "可拖入或粘贴图片。未使用的素材请单独导出备份。");};
  const url = item => item.url ||= URL.createObjectURL(item.blob);
  const revoke = item => { if (item.url) URL.revokeObjectURL(item.url); };
  dialog.onclose = () => {
    controller.abort();
    pool.forEach(revoke);
    dialog.remove();
  };
  dialog.oncancel = event => {
    if (dialog.classList.contains("show-detail")) {
      event.preventDefault();
      dialog.classList.remove("show-detail");
    }
  };
  $(".media-close").onclick = () => dialog.close();
  dialog.showModal();

  function selection() {
    clear.hidden = picked.size === 0;
    submit.disabled = busy || !visible.length;
    submit.textContent = picked.size ? "插入 " + picked.size + " 张" : "插入文稿";
    backup.disabled = busy || !visible.length;
    backup.title = picked.size ? "导出已选 " + picked.size + " 张" : "导出筛选结果中的全部图片";
    const order=new Map([...picked].map((id,i)=>[id,i]));
    grid.querySelectorAll(".media-pick").forEach(button => {
      const index = order.get(button.dataset.id) ?? -1;
      button.setAttribute("aria-pressed", String(index >= 0));
      button.textContent = index >= 0 ? index + 1 : "";
    });
  }
  const selected = () => Array.from(picked, id => pool.get(id));
  submit.onclick = () => {
    if (!current || busy) return;
    dialog.close();
    insert(picked.size ? selected() : [current]);
  };
  clear.onclick = () => {picked.clear(); selection();};
  async function task(message, fn) {
    if (busy) return;
    busy = true;
    add.disabled = true;
    dialog.setAttribute("aria-busy","true");
    note(message);
    selection();
    try { await fn(); }
    catch (err) { note(err?.name === "QuotaExceededError" ? "本机存储空间不足，请先备份。" : "未能完成操作，请检查文件或浏览器存储权限。"); }
    finally {
      busy = false;
      add.disabled = false;
      dialog.removeAttribute("aria-busy");
      selection();
    }
  }

  function focusItem(item, mobile = false) {
    if (!dialog.open) return;
    current = item;
    grid.querySelectorAll(".media-tile").forEach(tile => tile.classList.toggle("is-current",tile.dataset.id === item?.id));
    dialog.classList.toggle("show-detail", Boolean(item && mobile && matchMedia("(max-width: 740px)").matches));
    info.replaceChildren();
    if (!item) {
      const empty = el("div","media-empty");
      empty.innerHTML = '<img alt="" src="./assets/photo-paper.svg"><strong>把常用插图放在手边</strong><p>选中一张图片，即可查看尺寸、引用文稿和压缩选项。</p>';
      info.append(empty);
      return;
    }
    info.innerHTML = `
      <button class="plain-button media-back">‹ 返回列表</button>
      <button class="media-view" aria-label="查看大图"><img alt=""></button>
      <div class="media-name"><strong></strong><button class="icon-button media-rename" title="修改素材名称" aria-label="修改素材名称">${icon("pen")}</button><button class="icon-button media-star">${icon("star")}</button></div>
      <p class="media-dims"></p><div class="media-refs"></div>
      <div class="media-ops"><button class="plain-button media-save">下载原图</button></div>
      <details class="media-shrink"><summary>压缩为副本</summary>
        <label>最长边<select aria-label="最长边"><option>960</option><option selected>1600</option><option>2400</option></select> px</label>
        <label>画质<input type="range" min="40" max="100" value="85"><output>85%</output></label>
        <p>保留原图，生成静态 WebP。动图仅保留一帧。</p>
        <button class="plain-button media-compress">生成副本</button>
      </details>`;
    $(".media-back").onclick = () => dialog.classList.remove("show-detail");
    const pic = $(".media-view img"), dims = $(".media-dims"), star = $(".media-star");
    $(".media-name strong").textContent = item.name;
    $(".media-rename").onclick = () => {
      const row = $(".media-name");
      const field = el("input","media-alias");
      field.maxLength = 80;
      field.setAttribute("aria-label","素材名称");
      field.value = stem(item.name);
      const save = el("button","icon-button"), cancel = el("button","icon-button");
      save.innerHTML = icon("check"); save.title = "保存名称";
      cancel.innerHTML = icon("close"); cancel.title = "取消修改";
      row.replaceChildren(field,save,cancel);
      field.focus(); field.select();
      save.onclick = () => {
        const label = field.value.trim().replace(/[\r\n]+/g," ");
        if (!label) {field.focus();note("请填写素材名称。");return;}
        const alias = label + "." + (imageExtension(item.blob.type)||"png");
        task("正在保存名称…",async()=>{
          await rememberMedia(namespace,{...item,alias});
          item.name=item.alias=alias;
          search.value="";
          render();note("已在本库改名，原文中的图注和文件保持不变。");
        });
      };
      cancel.onclick = () => focusItem(item,true);
      field.onkeydown = e => {
        if (e.isComposing) return;
        if (e.key==="Enter") {e.preventDefault();save.click();}
        if (e.key==="Escape") {e.preventDefault();cancel.click();}
      };
    };
    const meta = (imageExtension(item.blob.type)||"").toUpperCase() + " · " + size(item.blob.size);
    dims.textContent = meta;
    pic.onload = () => {dims.textContent = pic.naturalWidth + " × " + pic.naturalHeight + " · " + meta;};
    pic.onerror = () => {dims.textContent = "预览失败 · " + meta;};
    pic.src = url(item);
    $(".media-view").onclick = () => {
      const zoom = el("dialog","media-zoom");
      zoom.innerHTML = '<button class="icon-button" aria-label="关闭大图">' + icon("close") + '</button><img alt="">';
      zoom.querySelector("img").src = url(item);
      zoom.onclick = () => zoom.close();
      zoom.onclose = () => zoom.remove();
      dialog.append(zoom);
      zoom.showModal();
    };
    const refs = $(".media-refs");
    refs.append(el("small","",item.refs.length ? "引用文稿 · " + item.refs.length : "尚未插入文稿"));
    for (const ref of item.refs) refs.append(el("span","",ref.title + (ref.id===active?" · 本文":"")));
    star.title = item.star ? "取消收藏" : "收藏";
    star.setAttribute("aria-label",star.title);
    star.setAttribute("aria-pressed",String(!!item.star));
    star.onclick = () => task("保存中…", async () => {
      const changed = {...item, star: !item.star, pinned: item.pinned || !item.refs.length};
      await rememberMedia(namespace, changed);
      Object.assign(item,changed);
      render();
      note(item.star ? "已收藏，可在其他文稿中复用。" : "已取消收藏。");
    });
    $(".media-save").onclick = () => downloadBlob(item.blob,fileName(item));
    $(".media-ops").append(singleCopy(url(item),status,controller.signal));
    const slider = $(".media-shrink input");
    slider.oninput = () => { $(".media-shrink output").textContent = slider.value + "%"; };
    $(".media-compress").onclick = () => task("正在压缩…", async () => {
      const file = await compress(item, Number($(".media-shrink select").value), Number(slider.value)/100);
      if (!dialog.open) return;
      const copy = await addFile(file);
      showAdded(copy, true);
      note("原图 " + size(item.blob.size) + " → 副本 " + size(copy.blob.size) + "，原图未改动。" +
        (copy.blob.size>=item.blob.size?"副本没有变小，建议保留原图。":""));
    });
    if (!item.refs.length) {
      const remove = el("button","plain-button media-remove","移出素材库");
      remove.title = "仅移除本库记录，保留历史版本中的图片。";
      remove.onclick = () => {
        if (remove.dataset.confirm !== "yes") {
          remove.textContent = "确认移出";
          remove.dataset.confirm = "yes";
          note("移出后此处不再显示，建议先下载原图。");
          return;
        }
        task("正在移出…", async () => {
          await rememberMedia(namespace,{id:item.id});
          pool.delete(item.id); picked.delete(item.id); revoke(item);
          render(); note("已移出本库，未删除文稿或历史版本中的图片。");
        });
      };
      info.append(remove);
    }
    info.scrollTop=0;
  }

  function render() {
    if (!dialog.open) return;
    const query = search.value.trim().toLowerCase();
    visible = Array.from(pool.values()).filter(item => {
      if (tab === "here" && !item.refs.some(ref=>ref.id===active)) return false;
      if (tab === "star" && !item.star) return false;
      if (tab === "unused" && item.refs.length) return false;
      return !query || [item.name,...item.refs.map(r=>r.title)].some(v=>v.toLowerCase().includes(query));
    });
    visible.sort((a,b) => sort.value === "name" ? a.name.localeCompare(b.name,"zh-CN") :
      sort.value === "size" ? b.blob.size-a.blob.size : (b.added||0)-(a.added||0));
    const ids = new Set(visible.map(item=>item.id));
    for (const id of picked) if (!ids.has(id)) picked.delete(id);
    dialog.querySelectorAll("[data-filter]").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.filter === tab)));
    $(".media-tabs small").textContent = visible.length + " 张";
    const scroll = grid.scrollTop;
    grid.replaceChildren();
    if (!visible.length) {
      const box = el("div","media-empty");
      box.innerHTML = '<img alt="" src="./assets/photo-paper.svg">';
      const filtered = pool.size || tab!=="all" || query;
      box.append(el("strong","",filtered ? "没有符合条件的素材" : "把图片拖到这里"));
      box.append(el("p","",filtered ? "换个关键词，或查看全部图片。" : "本库文稿里的本地图片也会出现在这里。"));
      const button = el("button","plain-button",filtered ? "查看全部" : "选择本机图片");
      button.onclick = () => filtered ? reset() : input.click();
      box.append(button);grid.append(box);
    }
    for (const item of visible) {
      const tile = el("div","media-tile"), preview = el("button","media-preview"), select = el("button","media-pick");
      const img = el("img",""); img.alt=""; img.loading="lazy"; img.src=url(item);
      preview.append(img,el("strong","",item.name),el("small","",(item.star ? "★  " : "") + size(item.blob.size) + " · " + (item.refs.length ? item.refs.length+" 篇引用" : "未使用")));
      preview.title = item.name;
      preview.onclick = () => {
        if (picked.size && !picked.has(item.id)) { picked.clear(); selection(); }
        focusItem(item,true);
      };
      tile.dataset.id = select.dataset.id = item.id;
      select.title = "多选 · " + item.name;
      select.setAttribute("aria-label",select.title);
      select.onclick = () => {
        if (picked.has(item.id)) picked.delete(item.id); else picked.add(item.id);
        focusItem(item);
        selection();
      };
      tile.append(preview,select);
      grid.append(tile);
    }
    grid.scrollTop=scroll;
    focusItem(visible.includes(current) ? current : visible[0]);
    selection();
  }
  function reset() {
    tab="all"; search.value=""; grid.scrollTop=0; render();
  }
  function showAdded(item, mobile=false) {
    current=item; picked.clear(); sort.value="time"; reset();
    focusItem(item,mobile);
    grid.querySelector(".is-current")?.scrollIntoView({block:"nearest"});
  }
  for (const button of dialog.querySelectorAll("[data-filter]")) button.onclick = () => {
    tab=button.dataset.filter; grid.scrollTop=0; render(); note();
  };
  search.oninput=sort.onchange=()=>{grid.scrollTop=0;render();};
  backup.onclick = () => {
    const items = picked.size ? selected() : [...visible];
    task("正在打包原图…", async () => {
      const zip=new globalThis.JSZip();
      items.forEach((item,i)=>zip.file(String(i+1).padStart(3,"0")+"-"+fileName(item),item.blob));
      const result=await zip.generateAsync({type:"blob"});
      if (dialog.open) { downloadBlob(result,"墨页素材-"+items.length+"张.zip"); note("已打包 "+items.length+" 张原图。"); }
    });
  };

  async function addFile(file) {
    const blob = await normalizeImage(file);
    const hash = await digest(blob);
    for (const item of pool.values()) {
      if (item.blob.size !== blob.size) continue;
      item.hash ||= await digest(item.blob);
      if (item.hash === hash) {
        if (!item.pinned) {
          await rememberMedia(namespace,{...item,pinned:true});
          item.pinned=true;
        }
        return item;
      }
    }
    await decode(blob);
    if (!dialog.open) throw Error();
    const name = file.name?.toLowerCase().endsWith(".svg") ? stem(file.name)+".png" : file.name || "截图";
    const item = {...await addMedia(namespace,name,blob), pinned:true, refs:[], hash};
    pool.set(item.id,item);
    return item;
  }
  function importFiles(files) {
    if (!files.length) return;
    task("正在导入…", async () => {
      const n = pool.size;
      let last, failed=0;
      for (const [i,file] of files.entries()) {
        if (!dialog.open) return;
        note("正在导入 " + (i+1) + " / " + files.length);
        try {
          if (!isImage(file)) throw Error();
          last = await addFile(file);
        } catch { failed++; }
      }
      if (last && dialog.open) showAdded(last);
      note("新增 " + (pool.size-n) + " 张，复用 " + (files.length-failed-pool.size+n) + " 张。" +
        (failed ? failed + " 张失败，请检查格式和可用空间。" : ""));
    });
  }
  add.onclick = () => input.click();
  input.onchange = () => {importFiles([...input.files]); input.value="";};
  dialog.ondragover = event => {event.preventDefault();dialog.classList.add("is-dropping");};
  dialog.ondragleave = event => {if(!dialog.contains(event.relatedTarget))dialog.classList.remove("is-dropping");};
  dialog.ondrop = event => {event.preventDefault();dialog.classList.remove("is-dropping");importFiles([...event.dataTransfer.files]);};
  dialog.onpaste = event => {
    const files=[...event.clipboardData.files].filter(isImage);
    if (files.length) {event.preventDefault();importFiles(files);}
  };
  task("正在整理本机素材…", async () => {
    const index = new Map((await mediaRecords(namespace)).map(row => [row.id,{...row,refs:[]}]));
    for (const doc of docs) {
      for (const id of localImageIDs(doc.source)) {
        if (!index.has(id)) index.set(id,{id,refs:[]});
        index.get(id).refs.push({id:doc.id,title:doc.title});
      }
    }
    const entries = [...index.values()];
    for (let i=0;i<entries.length && dialog.open;i+=24) {
      const group=entries.slice(i,i+24);
      const records=await Promise.all(group.map(row=>storedImage(row.id)));
      records.forEach((record,k)=>{
        if (record?.blob) pool.set(record.id,{...record,...group[k],name:group[k].alias || record.name || "图片"});
        else missing++;
      });
    }
    render(); note();
  });
}
