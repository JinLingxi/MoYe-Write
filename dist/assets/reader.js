// A single local page at a time. File slices are read on demand, never sent to the connector.
const base = new URL("./vendor/pdfjs/",import.meta.url);
const local = part => new URL(part,base).href;
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
export const isPDF = file => file.type==="application/pdf" || /\.pdf$/i.test(file.name);
const phone = matchMedia("(max-width:840px)");
const midsize = matchMedia("(max-width:1149px)");

export function setupReader({workspace,icon,toast,closePopover,insertImages,showSource,updateLayout,active}) {
  const input=document.querySelector("#pdf-input"), panel=document.querySelector("#reader");
  const pick=()=>input.click();
  panel.innerHTML=`
    <div class="reader-top">
      <button class="reader-name" title="选择另一份 PDF">${icon("open-book")}<span>对照阅读</span></button>
      <button class="reader-toc" title="查看 PDF 书签" disabled>目录</button>
      <button class="reader-arrange" title="切换阅读布局">布局</button>
      <button class="reader-hide" title="收起 PDF" aria-label="收起 PDF">收起</button>
      <button class="reader-close" aria-label="关闭 PDF" title="关闭 PDF">${icon("close")}</button>
    </div>
    <div class="reader-bar">
      <button class="reader-prev" aria-label="上一页" title="上一页">‹</button>
      <label><input class="reader-num" inputmode="numeric" aria-label="PDF 页码" value="1"> / <span>–</span></label>
      <button class="reader-next" aria-label="下一页" title="下一页">›</button>
      <i></i><button class="reader-dec" aria-label="缩小 PDF">−</button>
      <button class="reader-fit" title="切换适宽与整页">适宽</button>
      <button class="reader-inc" aria-label="放大 PDF">+</button>
      <button class="reader-turn" aria-label="顺时针旋转" title="顺时针旋转">↻</button>
      <button class="reader-crop" aria-pressed="false" title="框选页面内容作为图片插入文稿">截取</button>
    </div>
    <div class="reader-crop-tools" hidden><small>在页面上拖出选区</small><button class="crop-cancel">取消</button><button class="crop-confirm" disabled>插入选区</button></div>
    <section class="reader-index" aria-label="PDF 书签" hidden>
      <div><input placeholder="搜索书签" aria-label="搜索书签" type="search"><button>返回</button></div>
      <nav></nav>
    </section>
    <div class="reader-scroll" tabindex="0" aria-label="PDF 页面">
      <div class="reader-page" hidden><canvas></canvas><div class="reader-text"></div><div class="reader-box" hidden></div></div>
    </div>
    <div class="reader-note" role="status" hidden></div>
    <div class="reader-grip" role="separator" tabindex="0" aria-label="调整 PDF 区域大小" title="拖动调整，双击复原"></div>`;
  const $=s=>panel.querySelector(s), pageBox=$(".reader-page"), scroller=$(".reader-scroll"), title=$(".reader-name span");
  const toc=$(".reader-index"), number=$(".reader-num"), fit=$(".reader-fit"), prev=$(".reader-prev"), next=$(".reader-next");
  const area=$(".reader-box"), crop=$(".reader-crop"), tools=$(".reader-crop-tools"), confirm=$(".crop-confirm");
  let pdfjs, loading, pdf, fileName="", page=1, angle=0, zoom=1, mode="width", paint=0, generation=0;
  let renderTask, layer, resizeTimer, loadedPage, lastWidth, lastHeight, outline=[], savedKey="";
  let region, first, drawing, dragTimer, manualLayout=false;
  const note=msg=>{ $(".reader-note").textContent=msg; $(".reader-note").hidden=!msg; };
  function layout() {
    if(!manualLayout) workspace.dataset.readingLayout=midsize.matches?"stack":"columns";
    $(".reader-arrange").textContent=workspace.dataset.readingLayout==="stack"?"三栏":"上下";
    $(".reader-grip").setAttribute("aria-orientation",phone.matches?"horizontal":"vertical");
    $(".reader-grip").setAttribute("aria-valuenow",String(Math.round(phone.matches ? panel.offsetHeight : panel.offsetWidth)));
  }
  const resetWidth=()=>{workspace.style.removeProperty("--read-width");workspace.style.removeProperty("--read-height");};
  $(".reader-arrange").onclick=()=>{
    manualLayout=true;
    workspace.dataset.readingLayout=workspace.dataset.readingLayout==="stack"?"columns":"stack";
    layout();
  };
  for (const query of [phone,midsize]) query.addEventListener("change",()=>{manualLayout=false;resetWidth();layout();});
  function stopPage() {
    paint++;
    renderTask?.cancel();renderTask=null;
    layer?.cancel();layer=null;
    loadedPage?.cleanup(); loadedPage=null;
    clearTimeout(resizeTimer);
    selecting(false);
  }
  function release() {
    generation++;
    stopPage();
    loading?.destroy().catch(()=>{});loading=pdf=null;
    $(".reader-text").replaceChildren();
    $("canvas").width=1;$("canvas").height=1;
    pageBox.hidden=true;
    toc.hidden=true;outline=[];$(".reader-index nav").replaceChildren();
    $(".reader-toc").disabled=true;
    $(".reader-index input").value="";
    note("");
  }
  function close() {
    release();
    panel.hidden=true;
    workspace.classList.remove("reading","reader-folded");
    updateLayout();
    document.querySelector("#editor").focus({preventScroll:true});
  }
  $(".reader-close").onclick=close;
  $(".reader-name").onclick=pick;
  function fold(value) {
    workspace.classList.toggle("reader-folded",value);
    const button=$(".reader-hide");
    button.title=button.ariaLabel=value?"展开 PDF":"收起 PDF";
    button.textContent=value?"展开":"收起";
    if (value) {toc.hidden=true;selecting(false);}
    else if(pdf) schedule();
  }
  $(".reader-hide").onclick=()=>fold(!workspace.classList.contains("reader-folded"));
  function updatePageControls() {
    number.value=page;
    number.disabled=!pdf;
    $(".reader-bar label span").textContent=pdf?.numPages||"–";
    prev.disabled=!pdf||page<=1;
    next.disabled=!pdf||page>=pdf.numPages;
    fit.textContent=mode==="page"?"整页":zoom===1?"适宽":Math.round(zoom*100)+"%";
    crop.disabled=!pdf||pageBox.hidden;
  }
  function showBookmarks() {
    const list=$(".reader-index nav"), query=$(".reader-index input").value.trim().toLowerCase();
    list.replaceChildren();
    for (const {entry,depth} of outline) {
      if (!entry.title.toLowerCase().includes(query)) continue;
      const button=document.createElement("button");
      button.textContent=entry.title;
      button.style.paddingLeft=(10+Math.min(depth,6)*15)+"px";
      button.onclick=async()=>{
        const doc=pdf;
        try {
          const dest=typeof entry.dest==="string"?await doc.getDestination(entry.dest):entry.dest;
          const index=Number.isInteger(dest[0])?dest[0]:await doc.getPageIndex(dest[0]);
          if (doc===pdf) {toc.hidden=true;goto(index+1);}
        }catch{if(doc===pdf)toast("书签位置不可用","请直接输入页码。","error");}
      };
      list.append(button);
    }
    if (!list.childElementCount) list.textContent="没有匹配的书签";
  }
  $(".reader-toc").onclick=()=>{
    toc.hidden=!toc.hidden;
    if (!toc.hidden) {selecting(false);showBookmarks();$(".reader-index input").focus();}
  };
  $(".reader-index input").oninput=showBookmarks;
  $(".reader-index button").onclick=()=>{toc.hidden=true;};
  async function readBookmarks(doc) {
    try {
      const tree=await doc.getOutline();
      if (doc!==pdf || !tree) return;
      function flatten(items,depth) {
        for (const entry of items) {
          if (entry.dest && entry.title) outline.push({entry,depth});
          if(entry.items?.length) flatten(entry.items,depth+1);
        }
      }
      flatten(tree,0);
      $(".reader-toc").disabled=!outline.length;
      $(".reader-toc").title=outline.length?outline.length+" 个书签":"这份 PDF 没有可跳转的书签";
    }catch{ /* Broken bookmarks must not prevent reading. */ }
  }
  async function open(file) {
    closePopover();
    release();
    const serial=generation;
    fileName=file.name;title.textContent=fileName;title.title=fileName+" · 点击更换";
    page=1;zoom=1;angle=0;mode="width";lastWidth=lastHeight=0;
    panel.hidden=false;workspace.classList.add("reading");fold(false);layout();updateLayout();
    updatePageControls();note("正在本机打开 PDF…");
    try {
      pdfjs ||= await import("./vendor/pdfjs/pdf.js");
      if(serial!==generation)return;
      pdfjs.GlobalWorkerOptions.workerSrc=local("pdf.worker.js");
      const bytes=async(start,end)=>new Uint8Array(await file.slice(start,end).arrayBuffer());
      const chunk=512*1024;
      class FileRange extends pdfjs.PDFDataRangeTransport {
        requestDataRange(start,end) {
          bytes(start,end).then(data=>{
            if (serial===generation) this.onDataRange(start,data);
          }).catch(()=>{
            if (serial===generation) {release();note("文件读取失败，请重新打开。");}
          });
        }
        abort(){}
      }
      const initial=await bytes(0,Math.min(file.size,chunk));
      if(serial!==generation)return;
      if(!initial.length)throw Error("Empty file");
      const source=file.size<=chunk?{data:initial}:{range:new FileRange(file.size,initial,true),rangeChunkSize:chunk,disableAutoFetch:true,disableStream:true};
      loading=pdfjs.getDocument({...source,isEvalSupported:false,cMapUrl:local("cmaps/"),cMapPacked:true,
        standardFontDataUrl:local("standard_fonts/"),wasmUrl:local("wasm/"),iccUrl:local("iccs/"),useWorkerFetch:true});
      const doc=await loading.promise;
      if (serial!==generation) return;
      pdf=doc;
      savedKey="moye.pdfPosition."+doc.fingerprints[0];
      try {page=clamp(Number(localStorage.getItem(savedKey))||1,1,doc.numPages);}catch{}
      updatePageControls();void readBookmarks(doc);void draw(true);
    }catch(error){
      if(serial!==generation)return;
      release();updatePageControls();
      note(error.name==="PasswordException"?"此 PDF 需要密码。请使用你有权打开的无密码副本。":"无法读取 PDF。请检查文件是否完整，或点击上方文件名重新选择。");
    }
  }
  function goto(target) {
    if(!pdf)return;
    page=clamp(Math.trunc(Number(target))||page,1,pdf.numPages);
    toc.hidden=true;updatePageControls();void draw(true);
  }
  number.onchange=()=>goto(number.value);
  number.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();number.blur();}};
  prev.onclick=()=>goto(page-1); next.onclick=()=>goto(page+1);
  scroller.onkeydown=e=>{
    if (["PageUp","PageDown","ArrowLeft","ArrowRight"].includes(e.key)) {
      e.preventDefault();goto(page+(/Up|Left/.test(e.key)?-1:1));
    }
  };
  function scale(delta) {if (pdf){mode="width";zoom=clamp(Math.round((zoom+delta)*10)/10,.5,4);void draw(false);}}
  $(".reader-dec").onclick=()=>scale(-.2);
  $(".reader-inc").onclick=()=>scale(.2);
  fit.onclick=()=>{mode=mode==="width"&&zoom===1?"page":"width";zoom=1;void draw(false);};
  $(".reader-turn").onclick=()=>{angle=(angle+90)%360;void draw(true);};
  async function draw(top) {
    if (!pdf || !scroller.clientWidth || !scroller.clientHeight) return;
    stopPage();
    const id=paint;
    const scrollRatio=top?0:scroller.scrollTop/Math.max(1,scroller.scrollHeight);
    lastWidth=scroller.clientWidth;lastHeight=scroller.clientHeight;
    note("正在渲染第 "+page+" 页…");
    crop.disabled=true;
    try {
      const current=await pdf.getPage(page);
      if(paint!==id)return;
      loadedPage=current;
      const rotation=(current.rotate+angle)%360;
      const unit=current.getViewport({scale:1,rotation});
      const fitWidth=Math.max(30,lastWidth-28)/unit.width;
      const factor=mode==="page"?Math.min(fitWidth,Math.max(30,lastHeight-28)/unit.height):fitWidth*zoom;
      const view=current.getViewport({scale:factor,rotation});
      const resolution=Math.min(Math.max(devicePixelRatio,2),Math.sqrt(8000000/(view.width*view.height)),8192/Math.max(view.width,view.height));
      const canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.round(view.width*resolution)); canvas.height=Math.max(1,Math.round(view.height*resolution));
      renderTask=current.render({canvas,viewport:view,transform:[resolution,0,0,resolution,0,0],background:"white"});
      await renderTask.promise;
      if(paint!==id)return;
      renderTask=null;
      $("canvas").replaceWith(canvas);
      pageBox.style.width=view.width+"px";pageBox.style.height=view.height+"px";
      pageBox.hidden=false;
      const text=$(".reader-text");
      text.replaceChildren();
      text.style.setProperty("--total-scale-factor",String(view.scale*view.userUnit));
      scroller.scrollTop=scrollRatio*scroller.scrollHeight;
      if(top)scroller.scrollLeft=0;
      try {localStorage.setItem(savedKey,String(page));}catch{}
      updatePageControls();note("");
      layer=new pdfjs.TextLayer({textContentSource:current.streamTextContent(),container:text,viewport:view});
      layer.render().catch(()=>{ /* Scanned pages can still be clipped. */ });
    }catch{
      if(paint!==id)return;
      pageBox.hidden=true;note("本页显示失败，请尝试其他页或重新打开。");
    }
  }
  function schedule() {
    clearTimeout(resizeTimer);
    resizeTimer=setTimeout(()=>void draw(false),120);
  }
  new ResizeObserver(()=>{
    if(pdf && scroller.clientWidth && (lastWidth!==scroller.clientWidth||lastHeight!==scroller.clientHeight)) schedule();
  }).observe(scroller);
  // Select in CSS pixels, then crop the higher resolution bitmap.
  function selecting(on) {
    tools.hidden=!on;area.hidden=true;crop.setAttribute("aria-pressed",String(on));
    pageBox.classList.toggle("select-region",on);region=first=drawing=null;confirm.disabled=true;
    $(".reader-crop-tools small").textContent="在页面上拖出选区";
  }
  crop.onclick=()=>{toc.hidden=true;selecting(tools.hidden);};
  $(".crop-cancel").onclick=()=>selecting(false);
  function point(e) {
    const r=pageBox.getBoundingClientRect();
    return {x:clamp(e.clientX-r.left,0,r.width),y:clamp(e.clientY-r.top,0,r.height)};
  }
  pageBox.onpointerdown=e=>{
    if(tools.hidden||!e.isPrimary||e.button!==0)return;
    e.preventDefault();first=point(e);drawing=e.pointerId;region=null;area.hidden=true;confirm.disabled=true;
    pageBox.setPointerCapture(e.pointerId);
  };
  pageBox.onpointermove=e=>{
    if(e.pointerId!==drawing||!first)return;
    const end=point(e);
    const x=Math.min(first.x,end.x), y=Math.min(first.y,end.y), w=Math.abs(end.x-first.x), h=Math.abs(end.y-first.y);
    area.hidden=false;Object.assign(area.style,{left:x+"px",top:y+"px",width:w+"px",height:h+"px"});
    region={x,y,w,h};confirm.disabled=w<5||h<5;
  };
  pageBox.onpointerup=e=>{if(drawing===e.pointerId){pageBox.onpointermove(e);drawing=null;}};
  pageBox.onpointercancel=()=>{drawing=null;};
  confirm.onclick=async()=>{
    if(!region||!pdf||confirm.disabled)return;
    const {x,y,w,h}=region, source=$("canvas"), r=pageBox.getBoundingClientRect(), a=source.width/r.width,b=source.height/r.height;
    const output=document.createElement("canvas");
    output.width=Math.round(w*a);output.height=Math.round(h*b);
    output.getContext("2d").drawImage(source,x*a,y*b,w*a,h*b,0,0,output.width,output.height);
    const key=active(), revision=paint;
    confirm.disabled=true;
    const blob=await new Promise(resolve=>output.toBlob(resolve,"image/png"));
    if(key!==active() || revision!==paint || tools.hidden)return;
    if(!blob){confirm.disabled=false;toast("截图失败","请缩小选区再试。","error");return;}
    selecting(false);showSource();
    await insertImages([new File([blob],"PDF-第"+page+"页.png",{type:"image/png"})]);
  };
  panel.addEventListener("keydown",e=>{
    if(e.key==="Escape"){toc.hidden=true;selecting(false);}
  });
  const grip=$(".reader-grip");
  function resize(value) {
    const vertical=phone.matches;
    const size=vertical?workspace.clientHeight:workspace.clientWidth;
    const length=clamp(value,vertical?Math.min(size*.38,155):295,size*(vertical ? .68 : workspace.dataset.readingLayout==="stack" ? .63 : .48));
    workspace.style.setProperty(vertical?"--read-height":"--read-width",length+"px");
    grip.setAttribute("aria-valuenow",String(Math.round(length)));
  }
  grip.onpointerdown=e=>{if(e.button===0)grip.setPointerCapture(e.pointerId);};
  grip.onpointermove=e=>{
    if(!grip.hasPointerCapture(e.pointerId))return;
    const r=workspace.getBoundingClientRect();
    resize(phone.matches?e.clientY-r.top:e.clientX-r.left);
  };
  grip.ondblclick=resetWidth;
  grip.onkeydown=e=>{
    if(e.key.startsWith("Arrow")){e.preventDefault();resize((phone.matches?panel.offsetHeight:panel.offsetWidth)+(/Right|Down/.test(e.key)?20:-20));}
  };
  input.onchange=()=>{const file=input.files[0];input.value="";if(file)void open(file);};
  const isFileDrag=e=>e.dataTransfer?.types.includes("Files")&&!document.querySelector("dialog[open]");
  const clearDrag=()=>{clearTimeout(dragTimer);workspace.classList.remove("pdf-dragging");};
  document.addEventListener("dragover",e=>{
    if(!isFileDrag(e))return;
    e.preventDefault();
    if([...e.dataTransfer.items].some(item=>item.type==="application/pdf")){
      e.stopPropagation();workspace.classList.add("pdf-dragging");clearTimeout(dragTimer);dragTimer=setTimeout(clearDrag,280);
    }
  },true);
  document.addEventListener("drop",e=>{
    clearDrag();if(!isFileDrag(e))return;
    const files=[...e.dataTransfer.files], file=files.find(isPDF);
    if(!file)return;
    e.preventDefault();e.stopPropagation();
    document.querySelector(".source-canvas")?.classList.remove("is-dragging");
    void open(file);
    if(files.length>1)toast("已选择第一份 PDF","一次对照一份资料，其他文件未导入。");
  },true);
  return {pick,open};
}
