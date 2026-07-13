const $=id=>document.getElementById(id);
const DB="standby-hk", STORE="photos", SETTINGS="standby-hk-settings";
const defaults={dashboardStart:"06:30",dashboardEnd:"09:30",nightStart:"23:30",nightEnd:"06:00",calendarEndpoint:"",slideSeconds:20};
const state={data:null,config:null,photos:[],index:0,layer:"A",manual:null,current:"photo",slide:null,timers:[]};

function getSettings(){try{return {...defaults,...JSON.parse(localStorage.getItem(SETTINGS)||"{}")}}catch{return {...defaults}}}
function putSettings(v){localStorage.setItem(SETTINGS,JSON.stringify(v))}
function timeText(d=new Date()){return d.toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit",hour12:false})}
function dateText(d=new Date()){return d.toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short"})}
function tick(){const d=new Date(),t=timeText(d),dt=dateText(d);["photoTime","dashTime","nightTime"].forEach(id=>$(id).textContent=t);["photoDate","dashDate"].forEach(id=>$(id).textContent=dt);$("nightDate").textContent=d.toLocaleDateString("en-GB",{weekday:"long"})}
function mins(s){const[a,b]=s.split(":").map(Number);return a*60+b}
function inRange(n,a,b){a=mins(a);b=mins(b);return a<=b?n>=a&&n<b:n>=a||n<b}
function scheduledMode(){if(state.manual)return state.manual;const s=getSettings(),d=new Date(),n=d.getHours()*60+d.getMinutes();if(inRange(n,s.nightStart,s.nightEnd))return"night";if(d.getDay()>=1&&d.getDay()<=5&&inRange(n,s.dashboardStart,s.dashboardEnd))return"dashboard";return"photo"}
function setMode(m){state.current=m;document.querySelectorAll(".mode").forEach(x=>x.classList.remove("active"));$(`${m}Mode`).classList.add("active");m==="photo"?startSlides():stopSlides()}
function applyMode(){const m=scheduledMode();if(m!==state.current)setMode(m)}
async function json(path){const r=await fetch(path,{cache:"no-store"});if(!r.ok)throw Error(`${path} ${r.status}`);return r.json()}
async function load(){[state.data,state.config]=await Promise.all([json("./data.json"),json("./config.json")]);render();scheduleRefresh()}

function iconClass(v){return["sun","rain","storm","cloud"].includes(v)?v:"cloud"}
function render(){
 const d=state.data,w=d.weather;
 $("weatherCurrent").textContent=w.current;$("weatherRange").textContent=`H:${w.high} L:${w.low}`;$("weatherCondition").textContent=w.condition;
 $("weatherSuggestion").textContent=w.suggestion;$("weatherWarning").textContent=w.warning||"";$("photoTemp").textContent=w.current;$("photoCondition").textContent=w.condition;
 [$("dashWeatherIcon"),$("photoWeatherIcon")].forEach(el=>{el.className=el.id==="dashWeatherIcon"?"weather-icon large":"weather-icon";el.classList.add(iconClass(w.icon))});
 const fc=$("forecast");fc.innerHTML="";(w.forecast||[]).slice(0,4).forEach(x=>{const e=document.createElement("div");e.className="forecast-item";e.innerHTML=`<div class="forecast-day">${x.day}</div><div class="forecast-icon ${iconClass(x.icon)}"></div><div class="forecast-temp">${x.high}<span>${x.low}</span></div>`;fc.appendChild(e)});
 renderTransport();renderCalendar();renderDynamic();
 const first=d.transport?.[0];if(first){$("photoRoute").textContent=first.route;$("photoEta").textContent=first.eta?.[0]||"—"}
 $("dashUpdated").textContent=`Updated ${d.meta?.updated||timeText()}`;
}
function renderTransport(){const box=$("transportList");box.innerHTML="";(state.data.transport||[]).slice(0,4).forEach(x=>{const r=document.createElement("div");r.className="transport-row";r.innerHTML=`<div class="route">${x.route}</div><div><div class="to">${x.to}</div><div class="from">${x.from}</div></div><div class="eta1">${x.eta?.[0]||"—"}</div><div class="eta2">${x.eta?.[1]||"—"}</div>`;box.appendChild(r)});$("busUpdated").textContent=`Bus updated ${timeText()}`}
function renderCalendar(){const box=$("calendarList");box.innerHTML="";(state.data.calendar||[]).slice(0,3).forEach(x=>{const r=document.createElement("div");r.className="calendar-row";r.innerHTML=`<div class="calendar-time">${x.time}</div><div class="calendar-title">${x.title}</div><div class="calendar-person ${x.color||"blue"}">${x.person||""}</div>`;box.appendChild(r)});$("calendarUpdated").textContent=`Calendar updated ${timeText()}`}
function renderDynamic(){const f=state.data.flight,d=state.data.departure,show=!!f?.enabled;$("flightView").classList.toggle("hidden",!show);$("departureView").classList.toggle("hidden",show);if(show){$("flightPerson").textContent=f.person||"";$("flightNo").textContent=f.flightNo||"";$("flightRoute").textContent=f.route||"";$("flightDeparture").textContent=f.departure||"—";$("flightLeave").textContent=f.leaveHome||"—"}else{$("departureTime").textContent=d?.leaveBy||"—";$("departureEvent").textContent=d?.nextEvent||"";$("departureNote").textContent=d?.note||"";const items=$("departureItems");items.innerHTML="";(d?.take||[]).forEach(t=>{const c=document.createElement("span");c.className="departure-chip";c.textContent=t;items.appendChild(c)})}}

function openDb(){return new Promise((ok,no)=>{const q=indexedDB.open(DB,1);q.onupgradeneeded=()=>{const db=q.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:"id",autoIncrement:true})};q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)})}
async function allPhotos(){const db=await openDb();return new Promise((ok,no)=>{const q=db.transaction(STORE).objectStore(STORE).getAll();q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)})}
async function addPhoto(file){const db=await openDb(),blob=new Blob([await file.arrayBuffer()],{type:file.type||"image/jpeg"});return new Promise((ok,no)=>{const q=db.transaction(STORE,"readwrite").objectStore(STORE).add({name:file.name,blob,createdAt:Date.now()});q.onsuccess=ok;q.onerror=()=>no(q.error)})}
async function wipePhotos(){const db=await openDb();return new Promise((ok,no)=>{const q=db.transaction(STORE,"readwrite").objectStore(STORE).clear();q.onsuccess=ok;q.onerror=()=>no(q.error)})}
function revoke(){state.photos.forEach(x=>x.url&&URL.revokeObjectURL(x.url))}
async function refreshPhotos(){revoke();state.photos=(await allPhotos()).map(x=>({...x,url:URL.createObjectURL(x.blob)}));state.index=0;$("photoCount").textContent=state.photos.length?`已匯入 ${state.photos.length} 張相`:"尚未匯入相片";$("photoEmpty").classList.toggle("hidden",state.photos.length>0);if(state.photos.length)showPhoto(0,true)}
function showPhoto(i,now=false){if(!state.photos.length)return;const a=state.layer==="A"?$("photoA"):$("photoB"),b=state.layer==="A"?$("photoB"):$("photoA");b.style.backgroundImage=`url("${state.photos[i].url}")`;if(now){a.classList.remove("active");b.classList.add("active")}else requestAnimationFrame(()=>{a.classList.remove("active");b.classList.add("active")});state.layer=state.layer==="A"?"B":"A"}
function startSlides(){stopSlides();if(!state.photos.length)return;state.slide=setInterval(()=>{state.index=(state.index+1)%state.photos.length;showPhoto(state.index)},getSettings().slideSeconds*1000)}
function stopSlides(){if(state.slide)clearInterval(state.slide);state.slide=null}

function openSettings(){const s=getSettings();$("dashboardStart").value=s.dashboardStart;$("dashboardEnd").value=s.dashboardEnd;$("nightStart").value=s.nightStart;$("nightEnd").value=s.nightEnd;$("calendarEndpoint").value=s.calendarEndpoint||"";$("settingsSheet").classList.add("open")}
function closeSettings(){$("settingsSheet").classList.remove("open")}
function bind(){
 $("photoMode").addEventListener("click",e=>{if(e.target.closest("button"))return;state.manual="dashboard";setMode("dashboard")});
 $("backToPhotos").onclick=()=>{state.manual="photo";setMode("photo")};
 ["photoSettings","nightSettings"].forEach(id=>$(id).onclick=openSettings);$("closeSettings").onclick=closeSettings;document.querySelectorAll("[data-close]").forEach(x=>x.onclick=closeSettings);
 $("photoInput").onchange=async e=>{for(const f of [...e.target.files])await addPhoto(f);e.target.value="";await refreshPhotos();startSlides()};
 $("clearPhotos").onclick=async()=>{await wipePhotos();await refreshPhotos();stopSlides()};
 document.querySelectorAll("[data-mode]").forEach(b=>b.onclick=()=>{state.manual=b.dataset.mode;setMode(state.manual);closeSettings()});
 $("autoMode").onclick=()=>{state.manual=null;applyMode();closeSettings()};
 $("saveSettings").onclick=()=>{const s=getSettings();s.dashboardStart=$("dashboardStart").value;s.dashboardEnd=$("dashboardEnd").value;s.nightStart=$("nightStart").value;s.nightEnd=$("nightEnd").value;s.calendarEndpoint=$("calendarEndpoint").value.trim();putSettings(s);applyMode();closeSettings()}
}
async function refreshCalendar(){const u=getSettings().calendarEndpoint;if(!u)return;try{const r=await fetch(u,{cache:"no-store"});if(!r.ok)throw Error(r.status);const p=await r.json();if(Array.isArray(p.events))state.data.calendar=p.events.slice(0,3);if(p.flight)state.data.flight=p.flight;renderCalendar();renderDynamic()}catch(e){console.error(e);$("calendarUpdated").textContent="Calendar 暫時未能更新"}}
function scheduleRefresh(){state.timers.forEach(clearInterval);state.timers=[];const sec=state.config.refresh?.calendarSeconds;if(sec)state.timers.push(setInterval(refreshCalendar,sec*1000))}
async function init(){tick();setInterval(tick,1000);bind();await Promise.all([load(),refreshPhotos()]);applyMode();setInterval(applyMode,30000);await refreshCalendar()}
init().catch(e=>{console.error(e);document.body.insertAdjacentHTML("beforeend",`<div style="position:fixed;left:20px;bottom:20px;background:#fff3cd;color:#6a4c00;padding:12px 15px;border-radius:12px;z-index:99">載入失敗，請重新整理。</div>`)});
