const $ = id => document.getElementById(id);

const DB_NAME = "standby-hk-v4";
const DB_VERSION = 1;
const PHOTO_STORE = "photos";
const SETTINGS_KEY = "standby-hk-v4-settings";

const defaultSettings = {
  dashboardStart: "06:30",
  dashboardEnd: "09:30",
  nightStart: "23:30",
  nightEnd: "06:00",
  calendarEndpoint: "",
  slideSeconds: 20
};

const state = {
  data: null,
  config: null,
  photos: [],
  photoIndex: 0,
  activeLayer: "A",
  currentMode: null,
  weatherStatus: "天氣載入中", busStatus: "巴士載入中", calendarStatus: "尚未連接 Calendar",
  busy: {}, stopCache: {}, calendarGeneration: 0,
  manualMode: null,
  slideshowTimer: null,
  refreshTimers: [],
  toastTimer: null,
  importing: false
};

function readSettings() {
  try {
    return Object.assign({}, defaultSettings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}"));
  } catch (error) {
    return Object.assign({}, defaultSettings);
  }
}

function writeSettings(settings) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); return true; } catch (error) { return false; }
}

const HK_WEEK = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const HK_MONTH = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
function hongKongDate(date = new Date()) { return new Date(date.getTime()+8*3600000); }
function twoDigits(n) { return ("0"+n).slice(-2); }
function formatTime(date = new Date()) {
  const hk=hongKongDate(date);
  return twoDigits(hk.getUTCHours())+":"+twoDigits(hk.getUTCMinutes());
}
function formatDate(date = new Date()) {
  const hk=hongKongDate(date);
  return HK_WEEK[hk.getUTCDay()].slice(0,3)+" "+hk.getUTCDate()+" "+HK_MONTH[hk.getUTCMonth()]+" · HKT";
}
function updateClocks() {
  const now=new Date();
  const time=formatTime(now), date=formatDate(now);
  ["photoTime","dashTime","nightTime"].forEach(id=>$(id).textContent=time);
  ["photoDate","dashDate"].forEach(id=>$(id).textContent=date);
  $("nightDate").textContent=HK_WEEK[hongKongDate(now).getUTCDay()]+" · HKT";
}

function toMinutes(value) {
  const [hour, minute] = value.split(":").map(Number);
  return hour * 60 + minute;
}

function isWithin(minutes, startText, endText) {
  const start = toMinutes(startText);
  const end = toMinutes(endText);
  return start <= end ? minutes >= start && minutes < end : minutes >= start || minutes < end;
}

function scheduledMode() {
  if (state.manualMode) return state.manualMode;
  const settings = readSettings();
  const now = hongKongDate();
  const minutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  if (isWithin(minutes, settings.nightStart, settings.nightEnd)) return "night";
  const isWeekday = now.getUTCDay() >= 1 && now.getUTCDay() <= 5;
  if (isWeekday && isWithin(minutes, settings.dashboardStart, settings.dashboardEnd)) return "dashboard";
  return "photo";
}

function setMode(mode) {
  state.currentMode = mode;
  document.querySelectorAll(".mode").forEach(node => node.classList.remove("active"));
  $(`${mode}Mode`).classList.add("active");
  document.querySelectorAll(".mode-segment button").forEach(button => button.classList.toggle("active", state.manualMode ? button.dataset.mode === mode : button.id === "autoMode"));
  if (mode === "photo") startSlideshow(); else stopSlideshow();
}

function applyScheduledMode() {
  const mode = scheduledMode();
  if (mode !== state.currentMode) setMode(mode);
}

async function getJson(path) {
  // Timeout also works on Safari versions without AbortController.
  return new Promise((resolve, reject) => {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const options = { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" };
    if (controller) options.signal = controller.signal;
    const timer = setTimeout(() => { if (controller) controller.abort(); reject(new Error("Request timeout")); }, 15000);
    fetch(path, options).then(response => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); }).then(value => { clearTimeout(timer); resolve(value); }, error => { clearTimeout(timer); reject(error); });
  });
}

async function loadData() {
  [state.data, state.config] = await Promise.all([getJson("./data.json"), getJson("./config.json")]);
  renderAll();
  scheduleRefresh();
  refreshWeather();
  refreshBus();
}

function normalizedIcon(icon) {
  return ["sun", "rain", "storm", "cloud"].includes(icon) ? icon : "cloud";
}

function renderAll() {
  renderWeather();
  renderForecast();
  renderTransport();
  renderCalendar();
  renderDynamicCard();
  renderPhotoAmbient();
  $("dashUpdated").textContent = "v4.1.1 · 香港官方公開資料";
}

function renderWeather() {
  const weather = state.data.weather;
  $("weatherCurrent").textContent = weather.current;
  $("weatherRange").textContent = weather.range == null ? `H:${weather.high} L:${weather.low}` : weather.range;
  $("weatherCondition").textContent = weather.condition;
  $("weatherSuggestion").textContent = weather.suggestion;
  $("weatherWarning").textContent = weather.warning || "";
  $("photoTemp").textContent = weather.current;
  $("photoCondition").textContent = weather.condition;
  [$("dashWeatherIcon"), $("photoWeatherIcon")].forEach(icon => {
    icon.className = icon.id === "dashWeatherIcon" ? "weather-glyph large" : "weather-glyph";
    icon.classList.add(normalizedIcon(weather.icon));
  });
}

function renderForecast() {
  const container = $("forecast");
  container.innerHTML = "";
  (state.data.weather.forecast || []).slice(0, 4).forEach(item => {
    const node = document.createElement("div");
    node.className = "forecast-item";
    node.innerHTML = `<div class="forecast-day">${escapeHtml(item.day)}</div><div class="forecast-icon ${normalizedIcon(item.icon)}"></div><div class="forecast-temp">${escapeHtml(item.high)}<span>${escapeHtml(item.low)}</span></div>`;
    container.appendChild(node);
  });
}

function renderTransport() {
  const container = $("transportList");
  container.innerHTML = "";
  (state.data.transport || []).slice(0, 4).forEach(item => {
    const row = document.createElement("div");
    row.className = "transport-row";
    row.innerHTML = `<div class="route">${escapeHtml(item.route)}</div><div><div class="to">${escapeHtml(item.to)}</div><div class="from">${escapeHtml(item.from)}</div></div><div class="eta-primary">${escapeHtml((item.eta && item.eta[0]) || "—")}</div><div class="eta-secondary">${escapeHtml((item.eta && item.eta[1]) || "—")}</div>`;
    container.appendChild(row);
  });
  $("busUpdated").textContent = state.busStatus;
}

function renderCalendar() {
  const container = $("calendarList");
  container.innerHTML = "";
  (state.data.calendar || []).slice(0, 3).forEach(item => {
    const row = document.createElement("div");
    row.className = "calendar-row";
    row.innerHTML = `<div class="calendar-time">${escapeHtml(item.time)}</div><div class="calendar-title">${escapeHtml(item.title)}</div><div class="calendar-person color-${escapeHtml(item.color || "blue")}">${escapeHtml(item.person || "")}</div>`;
    container.appendChild(row);
  });
  $("calendarUpdated").textContent = state.calendarStatus;
}

function renderDynamicCard() {
  const flight = state.data.flight;
  const departure = state.data.departure;
  const showFlight = Boolean(flight && flight.enabled && flight.flightNo);
  $("flightView").classList.toggle("hidden", !showFlight);
  $("departureView").classList.toggle("hidden", showFlight);
  if (showFlight) {
    $("flightPerson").textContent = flight.person || "";
    $("flightNo").textContent = flight.flightNo || "";
    $("flightRoute").textContent = flight.route || "";
    $("flightDeparture").textContent = flight.departure || "—";
    $("flightLeave").textContent = flight.leaveHome || "—";
  } else if (departure) {
    $("departureTime").textContent = departure.leaveBy || "—";
    $("departureEvent").textContent = departure.nextEvent || "";
    $("departureNote").textContent = departure.note || "";
    const items = $("departureItems");
    items.innerHTML = "";
    (departure.take || []).forEach(text => {
      const chip = document.createElement("span");
      chip.className = "departure-chip";
      chip.textContent = text;
      items.appendChild(chip);
    });
  }
}

function renderPhotoAmbient() {
  const first = (state.data.transport || [])[0];
  if (!first) return;
  $("photoRoute").textContent = first.route;
  $("photoEta").textContent = (first.eta && first.eta[0]) || "—";
}

function escapeHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>'"]/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[character]));
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PHOTO_STORE)) db.createObjectStore(PHOTO_STORE, { keyPath: "id", autoIncrement: true });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("IndexedDB 無法開啟"));
  });
}

async function readAllPhotoRecords() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(PHOTO_STORE, "readonly");
    const store = transaction.objectStore(PHOTO_STORE);
    const records = [];
    const request = store.openCursor();
    request.onsuccess = () => { const cursor = request.result; if (cursor) { records.push(cursor.value); cursor.continue(); } else resolve(records); };
    request.onerror = () => reject(request.error || new Error("無法讀取相片"));
    transaction.oncomplete = () => db.close();
  });
}

async function writePhotoRecord(blob, name) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(PHOTO_STORE, "readwrite");
    transaction.objectStore(PHOTO_STORE).add({ blob, name, createdAt: Date.now() });
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => { const error = transaction.error || new Error("無法儲存相片"); db.close(); reject(error); };
    transaction.onabort = () => { const error = transaction.error || new Error("相片儲存被中止"); db.close(); reject(error); };
  });
}

async function clearPhotoRecords() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(PHOTO_STORE, "readwrite");
    transaction.objectStore(PHOTO_STORE).clear();
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => { const error = transaction.error || new Error("無法清除相片"); db.close(); reject(error); };
  });
}

function loadImageFromBlob(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("相片格式未能解碼")); };
    image.src = url;
  });
}

async function normalizePhoto(file) {
  try {
    const image = await loadImageFromBlob(file);
    const maxDimension = 2200;
    const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { alpha: false });
    context.fillStyle = "#000";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", .88));
    if (!blob || !blob.size) throw new Error("相片轉換失敗");
    return blob;
  } catch (error) {
    throw new Error("未能解碼相片，請轉為 JPEG 或 PNG");
  }
}

function releasePhotoUrls() {
  state.photos.forEach(photo => photo.url && URL.revokeObjectURL(photo.url));
}

async function refreshPhotoLibrary() {
  const records = await readAllPhotoRecords();
  releasePhotoUrls();
  ["photoA", "photoB"].forEach(id => $(id).style.backgroundImage = "none");
  state.photos = records.filter(record => record.blob instanceof Blob && record.blob.size > 0).map(record => Object.assign({}, record, { url: URL.createObjectURL(record.blob) }));
  state.photoIndex = 0;
  $("photoEmpty").classList.toggle("hidden", state.photos.length > 0);
  $("photoCount").textContent = state.photos.length ? `已加入 ${state.photos.length} 張相片` : "尚未加入相片";
  if (state.photos.length) showPhoto(0, true);
}

function showPhoto(index, immediate = false) {
  if (!state.photos.length) return;
  const outgoing = state.activeLayer === "A" ? $("photoA") : $("photoB");
  const incoming = state.activeLayer === "A" ? $("photoB") : $("photoA");
  incoming.style.backgroundImage = `url("${state.photos[index].url}")`;
  if (immediate) {
    outgoing.classList.remove("active");
    incoming.classList.add("active");
  } else {
    requestAnimationFrame(() => {
      outgoing.classList.remove("active");
      incoming.classList.add("active");
    });
  }
  state.activeLayer = state.activeLayer === "A" ? "B" : "A";
}

function startSlideshow() {
  stopSlideshow();
  if (state.photos.length < 2) return;
  state.slideshowTimer = setInterval(() => {
    state.photoIndex = (state.photoIndex + 1) % state.photos.length;
    showPhoto(state.photoIndex);
  }, Math.max(8, readSettings().slideSeconds) * 1000);
}

function stopSlideshow() {
  if (state.slideshowTimer) clearInterval(state.slideshowTimer);
  state.slideshowTimer = null;
}

function showImportOverlay(title, progress) {
  $("importTitle").textContent = title;
  $("importProgress").textContent = progress;
  $("importOverlay").classList.add("show");
  $("importOverlay").setAttribute("aria-hidden", "false");
}

function hideImportOverlay() {
  $("importOverlay").classList.remove("show");
  $("importOverlay").setAttribute("aria-hidden", "true");
}

function showToast(message) {
  clearTimeout(state.toastTimer);
  $("toast").textContent = message;
  $("toast").classList.add("show");
  state.toastTimer = setTimeout(() => $("toast").classList.remove("show"), 3200);
}

async function importSelectedPhotos(fileList) {
  if (state.importing) return;
  const files = Array.from(fileList || []).filter(file => file.type.startsWith("image/") || /\.(heic|heif|jpe?g|png|webp)$/i.test(file.name));
  if (!files.length) {
    showToast("未有選擇相片");
    return;
  }

  state.importing = true;
  let saved = 0;
  let failed = 0;
  showImportOverlay("正在加入相片", `0 / ${files.length}`);

  try {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    for (let index = 0; index < files.length; index += 1) {
      $("importProgress").textContent = `${index + 1} / ${files.length}`;
      try {
        const normalized = await normalizePhoto(files[index]);
        await writePhotoRecord(normalized, files[index].name || `photo-${Date.now()}.jpg`);
        saved += 1;
      } catch (error) {
        console.error("Photo import failed", error);
        failed += 1;
      }
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    await refreshPhotoLibrary();
    if (state.currentMode === "photo") startSlideshow(); else stopSlideshow();
    closeSettings();
    if (saved) showToast(failed ? `已加入 ${saved} 張，${failed} 張未能加入` : `已加入 ${saved} 張相片`);
    else showToast("相片未能加入，請先試一張普通相片");
  } catch (error) {
    console.error(error);
    showToast(`加入失敗：${error.message || "未知錯誤"}`);
  } finally {
    hideImportOverlay();
    state.importing = false;
    $("photoInput").value = "";
  }
}

function openPhotoPicker() {
  $("photoInput").click();
}

function openSettings() {
  const settings = readSettings();
  $("dashboardStart").value = settings.dashboardStart;
  $("dashboardEnd").value = settings.dashboardEnd;
  $("nightStart").value = settings.nightStart;
  $("nightEnd").value = settings.nightEnd;
  $("calendarEndpoint").value = settings.calendarEndpoint || "";
  $("settingsSheet").classList.add("open");
  $("settingsSheet").setAttribute("aria-hidden", "false");
}

function closeSettings() {
  $("settingsSheet").classList.remove("open");
  $("settingsSheet").setAttribute("aria-hidden", "true");
}

function saveSettingsFromSheet() {
  const settings = readSettings();
  settings.dashboardStart = $("dashboardStart").value;
  settings.dashboardEnd = $("dashboardEnd").value;
  settings.nightStart = $("nightStart").value;
  settings.nightEnd = $("nightEnd").value;
  settings.calendarEndpoint = $("calendarEndpoint").value.trim();
  if (settings.calendarEndpoint && !/^https:\/\//i.test(settings.calendarEndpoint)) { showToast("Calendar 必須使用 HTTPS"); return; }
  if (!writeSettings(settings)) { showToast("未能儲存設定"); return; }
  applyScheduledMode();
  closeSettings();
  refreshCalendar();
  showToast("設定已儲存");
}

function bindInterface() {
  $("photoMode").addEventListener("click", event => {
    if (event.target.closest("button") || state.importing) return;
    state.manualMode = "dashboard";
    setMode("dashboard");
  });
  $("backToPhotos").addEventListener("click", () => {
    state.manualMode = "photo";
    setMode("photo");
  });

  ["photoSettings", "dashboardSettings", "nightSettings"].forEach(id => $(id).addEventListener("click", openSettings));
  $("closeSettings").addEventListener("click", closeSettings);
  $("saveSettings").addEventListener("click", saveSettingsFromSheet);
  document.querySelectorAll("[data-close-settings]").forEach(node => node.addEventListener("click", closeSettings));

  ["choosePhotosEmpty", "choosePhotosSettings"].forEach(id => $(id).addEventListener("click", openPhotoPicker));
  $("photoInput").addEventListener("change", event => importSelectedPhotos(event.target.files));
  $("clearPhotos").addEventListener("click", async () => {
    if (!confirm("確定清除本機所有已加入相片？")) return;
    try {
      await clearPhotoRecords();
      await refreshPhotoLibrary();
      stopSlideshow();
      showToast("已清除相片");
    } catch (error) {
      showToast(`清除失敗：${error.message || "未知錯誤"}`);
    }
  });

  document.querySelectorAll("[data-mode]").forEach(button => {
    button.addEventListener("click", () => {
      state.manualMode = button.dataset.mode;
      setMode(state.manualMode);
      closeSettings();
    });
  });
  $("autoMode").addEventListener("click", () => {
    state.manualMode = null;
    setMode(scheduledMode());
    closeSettings();
  });
}

function clearCalendar(status) {
  if (!state.data) return;
  state.data.calendar = [];
  state.data.flight = { enabled: false };
  state.data.departure = { leaveBy: "—", nextEvent: "", note: "未有出門時間資料", take: [] };
  state.calendarStatus = status;
  renderCalendar(); renderDynamicCard();
}
async function refreshCalendar() {
  if (!state.data) return;
  const generation = ++state.calendarGeneration;
  const endpoint = readSettings().calendarEndpoint;
  clearCalendar(endpoint ? "正在更新私人行程" : "尚未連接 Calendar");
  if (!endpoint || !/^https:\/\//i.test(endpoint)) return;
  try {
    const payload = await getJson(endpoint);
    if (generation !== state.calendarGeneration) return;
    if (!Array.isArray(payload.events)) throw new Error("Invalid calendar response");
    state.data.calendar = payload.events.filter(item => item && typeof item.title === "string").slice(0, 3);
    state.data.flight = payload.flight && payload.flight.enabled && payload.flight.flightNo ? payload.flight : { enabled: false };
    state.calendarStatus = "Calendar " + formatTime() + (state.data.calendar.length ? " 已更新" : " · 今日無行程");
    renderCalendar(); renderDynamicCard();
  } catch (error) {
    if (generation === state.calendarGeneration) clearCalendar("Calendar 暫時未能更新");
  }
}
const weatherBase = "https://data.weather.gov.hk/weatherAPI/opendata/weather.php?lang=tc&dataType=";
function weatherIcon(code) {
  code = Number(code);
  if (code === 50 || code === 51 || (code >= 76 && code <= 81)) return "sun";
  if (code === 65) return "storm";
  if (code >= 60 && code <= 64) return "rain";
  return "cloud";
}
function weatherLabel(code) {
  const labels = {50:"陽光充沛",51:"間有陽光",52:"短暫陽光",53:"多雲",54:"陰天",60:"有雨",61:"驟雨",62:"大雨",63:"大驟雨",64:"狂風驟雨",65:"雷暴",85:"潮濕",90:"炎熱",91:"溫暖",92:"清涼",93:"寒冷"};
  return labels[code] || "香港天氣";
}
function emptyWeather() { return {current:"—",high:"—",low:"—",range:"—",condition:"暫無天氣資料",suggestion:"—",warning:"香港天文台暫未能更新",icon:"cloud",forecast:[]}; }
async function refreshWeather() {
  if (state.busy.weather || !state.data) return;
  state.busy.weather = true;
  try {
    const results = await Promise.all([getJson(weatherBase+"rhrread"),getJson(weatherBase+"fnd"),getJson(weatherBase+"warnsum").catch(() => null)]);
    const current = results[0], forecast = results[1], warning = results[2];
    const observations = current.temperature && current.temperature.data || [];
    const temp = observations.find(x => /荃灣/.test(x.place)) || observations.find(x => /天文台/.test(x.place));
    if (!temp || typeof temp.value !== "number") throw new Error("Missing temperature");
    const stamp = Date.parse(current.updateTime || (current.temperature && current.temperature.recordTime));
    if (!isFinite(stamp) || Math.abs(Date.now()-stamp)>2*60*60*1000) throw new Error("Stale weather");
    const days = (forecast.weatherForecast || []).slice(0,4);
    const code = (current.icon || [])[0];
    const icon = weatherIcon(code);
    const clothes = temp.value < 13 ? "厚外套" : temp.value < 20 ? "長袖｜外套" : temp.value < 25 ? "薄外套" : "短袖";
    const alertText = warning ? Object.keys(warning).map(k => warning[k] && warning[k].actionCode !== "CANCEL" && warning[k].name).filter(Boolean).join("、") : "警告資料未能更新";
    state.data.weather = {
      current:temp.value+"°", range:days[0] && days[0].forecastDate === new Date(Date.now()+8*3600000).toISOString().slice(0,10).replace(/-/g,"") ? "H:"+days[0].forecastMaxtemp.value+"° L:"+days[0].forecastMintemp.value+"°" : "", high:"—", low:"—", condition:weatherLabel(code), icon:icon,
      suggestion:clothes+((icon==="rain"||icon==="storm"||days.some(d => /雨/.test(d.forecastWeather || "")))?"｜帶遮":""),
      warning:alertText || ("天文台 " + formatTime(new Date(stamp)) + " · " + temp.place),
      forecast:days.map(d => ({day:d.week || d.forecastDate,icon:weatherIcon(d.ForecastIcon),high:d.forecastMaxtemp.value+"°",low:d.forecastMintemp.value+"°"}))
    };
    state.weatherStatus = "香港天文台 " + formatTime(new Date(stamp));
  } catch(error) { state.data.weather=emptyWeather(); state.weatherStatus="天氣未能更新"; }
  finally { state.busy.weather=false; renderWeather(); renderForecast(); }
}
const kmb = "https://data.etabus.gov.hk/v1/transport/kmb/";
const ctb = "https://rt.data.gov.hk/v1/transport/citybus-nwfb/";
async function resolveStop(item) {
  const cache = state.stopCache[item.route];
  if (cache && Date.now()-cache.time < 86400000) return cache;
  const city = item.route === "930X";
  const dirs = ["outbound","inbound"];
  // Resolve the first stop and validate the name to avoid showing the opposite direction.
  const candidates = await Promise.all(dirs.map(async direction => {
    try {
      const routePath = city ? ctb+"route-stop/ctb/"+item.route+"/"+direction : kmb+"route-stop/"+item.route+"/"+direction+"/1";
      const response = await getJson(routePath);
      const first = (response.data || []).find(s => Number(s.seq)===1);
      if (!first || !first.stop) return null;
      const info = await getJson((city?ctb:kmb)+"stop/"+first.stop);
      const name = info.data && info.data.name_tc || "";
      if (!(city ? /愉景新城/.test(name) : /灣景花園/.test(name))) return null;
      return {stop:first.stop,dir:direction==="outbound"?"O":"I",time:Date.now()};
    } catch(error) { return null; }
  }));
  const matches = candidates.filter(Boolean);
  if (matches.length !== 1) throw new Error("Stop not uniquely verified");
  state.stopCache[item.route] = matches[0];
  return matches[0];
}
async function routeEta(item) {
  const stop=await resolveStop(item);
  const city=item.route==="930X";
  const response=await getJson(city ? ctb+"eta/ctb/"+stop.stop+"/"+item.route : kmb+"eta/"+stop.stop+"/"+item.route+"/1");
  if (!Array.isArray(response.data)) throw new Error("Invalid ETA");
  const timestamp=Date.parse(response.generated_timestamp);
  if (isFinite(timestamp) && Math.abs(Date.now()-timestamp)>5*60*1000) throw new Error("Stale ETA");
  const entries=response.data.filter(e => e.dir===stop.dir && Number(e.seq)===1 && (!e.route || e.route===item.route));
  const arrivals=entries.map(e => e.eta ? Date.parse(e.eta) : NaN).filter(t => isFinite(t) && t>=Date.now()-60000).sort((a,b)=>a-b);
  const eta=arrivals.slice(0,2).map(t=>Math.max(0,Math.ceil((t-Date.now())/60000))+" min");
  return Object.assign({},item,{eta:eta.length?eta:["暫無班次"], live:true});
}
async function refreshBus() {
  if (state.busy.bus || !state.data) return;
  state.busy.bus=true;
  try {
    state.data.transport=await Promise.all(state.data.transport.map(item=>routeEta(item).catch(()=>Object.assign({},item,{eta:["未能更新"],live:false}))));
    const count=state.data.transport.filter(item=>item.live).length;
    state.busStatus=count ? "官方 ETA "+formatTime()+" · "+count+"/4 路線" : "巴士 ETA 未能更新";
    renderTransport(); renderPhotoAmbient();
  } finally { state.busy.bus=false; }
}
function scheduleRefresh() {
  state.refreshTimers.forEach(clearInterval);
  state.refreshTimers = [];
  const config = state.config.refresh || {};
  state.refreshTimers.push(setInterval(refreshCalendar, (config.calendarSeconds || 300)*1000));
  state.refreshTimers.push(setInterval(refreshWeather, (config.weatherSeconds || 900)*1000));
  state.refreshTimers.push(setInterval(refreshBus, Math.max(30,config.busSeconds || 60)*1000));
}
async function init() {
  updateClocks();
  setInterval(updateClocks, 1000);
  bindInterface();
  setMode(scheduledMode());
  const dataTask = loadData().then(refreshCalendar).catch(() => showToast("資料載入失敗，請重新整理"));
  const photosTask = refreshPhotoLibrary().then(() => {if (state.currentMode==="photo") startSlideshow();}).catch(() => showToast("本機相片未能讀取"));
  setInterval(applyScheduledMode, 30000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) { updateClocks(); applyScheduledMode(); refreshWeather(); refreshBus(); refreshCalendar(); }
  });
  await Promise.all([dataTask,photosTask]);
}
init();
