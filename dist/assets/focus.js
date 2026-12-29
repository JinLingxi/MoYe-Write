// All boundaries use local calendar days. Timers use an absolute end time to survive sleep.
const pad = n => String(n).padStart(2,"0");
const dayKey = d => [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join("-");
const today = () => dayKey(new Date());
const labels = ["一","二","三","四","五","六","日"];
const clock = ms => {
  const seconds = Math.ceil(Math.max(0,ms)/1000);
  return pad(Math.floor(seconds/60))+":"+pad(seconds%60);
};

export function setupFocus({namespace,icon,toast}) {
  const storageKey="moye.writing.v1."+namespace, shortcut=document.querySelector("#focus-shortcut");
  const card=document.querySelector("#writing-card");
  const defaults=()=>({mode:"focus",focus:25,rest:5,remaining:1500000,end:0,days:{}});
  let memory=false, state=load(), currentDay=today(), chosen=currentDay, dialog=null, lastSecond;
  function load() {
    try {
      const saved=JSON.parse(localStorage.getItem(storageKey));
      if(saved && saved.days && ["focus","rest"].includes(saved.mode) &&
          [saved.focus,saved.rest,saved.remaining,saved.end].every(Number.isFinite)) return saved;
    }catch {memory=true;}
    return defaults();
  }
  function save(){
    try{localStorage.setItem(storageKey,JSON.stringify(state));}
    catch{if(!memory)toast("计时仅在此窗口有效","本机存储不可用。","error"); memory=true;}
  }
  const remaining=()=>state.end?Math.max(0,state.end-Date.now()):state.remaining;
  const length=()=>state[state.mode]*60000;
  const record=key=>state.days[key]??={count:0,minutes:0};
  const modeText=()=>state.mode==="focus"?"专注":"休息";
  const select=s=>dialog.querySelector(s);
  function reset(mode) {
    state.mode=mode;state.end=0;state.remaining=length();save();refresh();
  }
  function toggle() {
    if (state.end && Date.now()>=state.end) return tick();
    if(state.end){state.remaining=remaining();state.end=0;}
    else state.end=Date.now()+state.remaining;
    save();refresh();
  }
  function tick() {
    if (state.end && Date.now()>=state.end) {
      if(!memory) {
        const actual=load();
        if(actual.end!==state.end){state=actual;refresh();return;}
      }
      const focus=state.mode==="focus";
      if(focus) {
        const item=record(dayKey(new Date(state.end)));
        item.count++;item.minutes+=state.focus;
      }
      reset(focus?"rest":"focus");
      const title=focus?"这轮写作完成了":"休息结束";
      const detail=focus?"站起来活动一下吧。准备好后点「开始休息」。":"准备好后可以开始下一轮。";
      if(dialog?.open) select(".focus-message").textContent=title+"，"+detail;
      else toast(title,detail);
    }
    if(currentDay!==today()){currentDay=today();chosen=currentDay;refresh();}
    const text=clock(remaining());
    if(text!==lastSecond){lastSecond=text;renderClock();}
  }
  function displayLine(key) {
    const entry=state.days[key];
    if (!entry?.count) return entry?.edit?"有写作记录 · 未完成专注计时":"暂无记录";
    return (entry.edit?"有写作记录 · ":"")+"专注 "+entry.count+" 次 · "+entry.minutes+" 分钟";
  }
  card.innerHTML=`
    <button class="week-head" title="打开写作日历"><strong>写作日历</strong><span></span></button>
    <div class="week-strip"></div>
    <div class="week-clock"><button title="设置专注时长">${icon("clock")}<span></span></button><button class="quick-toggle"></button></div>`;
  card.querySelector(".quick-toggle").onclick=toggle;
  card.querySelector(".week-head").onclick=card.querySelector(".week-clock button").onclick=()=>open();
  function dateCell(d,mini) {
    const key=dayKey(d), btn=document.createElement("button");
    btn.type="button";
    btn.className="write-day";
    btn.title=key+" · "+displayLine(key);
    btn.setAttribute("aria-label",btn.title);
    if(mini) {
      const label=document.createElement("small");label.textContent=labels[(d.getDay()+6)%7];btn.append(label);
    }
    const num=document.createElement("span");num.textContent=d.getDate();btn.append(num);
    if(key===currentDay)btn.setAttribute("aria-current","date");
    if(key===chosen&&!mini)btn.setAttribute("aria-pressed","true");
    if(state.days[key]?.edit)btn.classList.add("written");
    if(state.days[key]?.count)btn.classList.add("focused");
    btn.onclick=()=>{if(mini)return open(key);chosen=key;month();};
    return btn;
  }
  function refresh() {
    const now=new Date(), start=now.getDate()-(now.getDay()+6)%7;
    const days=card.querySelector(".week-strip");
    card.querySelector(".week-head span").textContent=(now.getMonth()+1)+" 月 "+now.getDate()+" 日";
    days.replaceChildren();
    for(let i=0;i<7;i++)days.append(dateCell(new Date(now.getFullYear(),now.getMonth(),start+i),true));
    if(dialog?.open)month();
    renderClock();
  }
  function renderClock() {
    const text=clock(remaining()), run=state.end?"暂停":state.remaining<length()?"继续":"开始";
    card.querySelector(".week-clock span").textContent=modeText()+" "+text;
    card.querySelector(".quick-toggle").textContent=run;
    shortcut.querySelector("span").textContent=modeText()+(state.end || state.remaining<length() || state.mode==="rest"?" "+text:"");
    shortcut.classList.toggle("ticking",!!state.end);
    if(!dialog?.open)return;
    select(".focus-caption").textContent=modeText()+(state.end?"中":state.remaining<length()?"已暂停":"计时");
    select(".focus-face strong").textContent=text;
    select(".focus-face").style.setProperty("--elapsed",clampProgress(1-remaining()/length())+"%");
    select(".focus-start").textContent=run+modeText();
    select(".focus-skip").textContent=state.mode==="focus"?"切到休息":"切到专注";
    for(const control of dialog.querySelectorAll(".focus-durations input")){
      control.disabled=!!state.end || state.remaining<length();
      if(document.activeElement!==control)control.value=state[control.name];
    }
  }
  function clampProgress(fraction){return Math.min(100,Math.max(0,fraction*100));}
  function month() {
    const [year,m,d]=chosen.split("-").map(Number);
    select(".month-title").textContent=year+" 年 "+m+" 月";
    const dates=select(".month-grid");
    dates.replaceChildren();
    for(const label of labels){const small=document.createElement("small");small.textContent=label;dates.append(small);}
    const first=(new Date(year,m-1,1).getDay()+6)%7;
    for(let i=0;i<first;i++)dates.append(document.createElement("span"));
    for(let i=1;i<=new Date(year,m,0).getDate();i++)dates.append(dateCell(new Date(year,m-1,i),false));
    select(".chosen-day").textContent=m+" 月 "+d+" 日 · "+displayLine(chosen);
    const entries=Object.entries(state.days).filter(([key])=>key.startsWith(chosen.slice(0,7))).map(([,value])=>value);
    select(".month-stats").textContent="本月写作 "+entries.filter(e=>e.edit).length+" 天 · 专注 "+entries.reduce((n,e)=>n+e.minutes,0)+" 分钟";
  }
  function open(key=today()) {
    chosen=key;
    if(dialog?.open)return;
    dialog=document.createElement("dialog");
    dialog.className="dialog focus-panel";
    dialog.setAttribute("aria-label","写作日历与番茄钟");
    dialog.innerHTML=`
      <div class="dialog-header"><h2>写作日历与番茄钟</h2><button class="icon-button" title="关闭" aria-label="关闭">${icon("close")}</button></div>
      <div class="focus-grid">
        <div class="focus-calendar">
          <div class="focus-month"><button class="plain-button month-prev" aria-label="上个月">‹</button><strong class="month-title"></strong><button class="plain-button month-next" aria-label="下个月">›</button><button class="plain-button month-today">今天</button></div>
          <div class="month-grid"></div><p class="chosen-day"></p><strong class="month-stats"></strong>
          <p class="focus-key">紫点表示改过正文，短线表示完成了专注计时。</p>
        </div>
        <div class="focus-timer">
          <div class="focus-face"><span class="focus-caption"></span><strong></strong></div>
          <div class="focus-ops"><button class="copy-button dialog-primary focus-start"></button><button class="plain-button focus-reset">重置</button><button class="plain-button focus-skip"></button></div>
          <div class="focus-durations"><label>专注<input type="number" min="1" max="120" name="focus">分</label><label>休息<input type="number" min="1" max="60" name="rest">分</label></div>
          <p class="focus-message" role="status">收起窗口后继续计时。完成一轮才计入日历。</p>
        </div>
      </div>`;
    document.body.append(dialog);
    select(".dialog-header button").onclick=()=>dialog.close();
    dialog.onclose=e=>{e.target.remove();};
    for(const [name,by] of [["prev",-1],["next",1]]) select(".month-"+name).onclick=()=>{
      const [year,m]=chosen.split("-").map(Number);
      chosen=dayKey(new Date(year,m-1+by,1));month();
    };
    select(".month-today").onclick=()=>{chosen=today();month();};
    select(".focus-start").onclick=()=>{toggle();select(".focus-message").textContent=state.end?"收起窗口后继续计时。":"暂停期间不计时，点重置可调整时长。";};
    select(".focus-reset").onclick=()=>{reset(state.mode);select(".focus-message").textContent="可调整时长，单位为分钟。";};
    select(".focus-skip").onclick=()=>{reset(state.mode==="focus"?"rest":"focus");select(".focus-message").textContent="已切换模式，上一轮未计入日历。";};
    for (const control of dialog.querySelectorAll(".focus-durations input")) {
      control.onchange=()=>{
        const value=Number(control.value);
        if (!Number.isInteger(value)||value<1||value>Number(control.max)) {
          control.value=state[control.name];select(".focus-message").textContent="请输入 1 至 "+control.max+" 的整数。";return;
        }
        state[control.name]=value;reset(state.mode);
      };
    }
    dialog.showModal();refresh();
  }
  window.addEventListener("storage",e=>{if(e.key===storageKey){state=load();refresh();}});
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)tick();});
  tick();refresh();setInterval(tick,500);
  return {open, recordEdit(){
    if (state.days[today()]?.edit) return;
    record(today()).edit=true;save();refresh();
  }};
}
