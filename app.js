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
  currentMode: "photo",
  manualMode: null,
  slideshowTimer: null,
  refreshTimers: [],
  toastTimer: null,
  importing: false
};

function readSettings() {
  try {
    return { ...defaultSettings, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") };
  } catch {
    return { ...defaultSettings };
  }
}

function writeSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function formatTime(date = new Date()) {
  return date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
}

function formatDate(date = new Date()) {
  return date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

function updateClocks() {
  const now = new Date();
  const time = formatTime(now);
  const date = formatDate(now);
  ["photoTime", "dashTime", "nightTime"].forEach(id => $(id).textContent = time);
  ["photoDate", "dashDate"].forEach(id => $(id).textContent = date);
  $("nightDate").textContent = now.toLocaleDateString("en-GB", { weekday: "long" });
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
  const now = new Date();
  const minutes = now.getHours() * 60 + now.getMinutes();
  if (isWithin(minutes, settings.nightStart, settings.nightEnd)) return "night";
  const isWeekday = now.getDay() >= 1 && now.getDay() <= 5;
  if (isWeekday && isWithin(minutes, settings.dashboardStart, settings.dashboardEnd)) return "dashboard";
  return "photo";
}

function setMode(mode) {
  state.currentMode = mode;
  document.querySelectorAll(".mode").forEach(node => node.classList.remove("active"));
  $(`${mode}Mode`).classList.add("active");
  document.querySelectorAll(".mode-segment button").forEach(button => button.classList.toggle("active", button.dataset.mode === mode || (!state.manualMode && button.id === "autoMode")));
  if (mode === "photo") startSlideshow(); else stopSlideshow();
}

function applyScheduledMode() {
  const mode = scheduledMode();
  if (mode !== state.currentMode) setMode(mode);
}

async function getJson(path) {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

async function loadData() {
  [state.data, state.config] = await Promise.all([getJson("./data.json"), getJson("./config.json")]);
  renderAll();
  scheduleRefresh();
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
  $("dashUpdated").textContent = `Updated ${state.data.meta?.updated || formatTime()}`;
}

function renderWeather() {
  const weather = state.data.weather;
  $("weatherCurrent").textContent = weather.current;
  $("weatherRange").textContent = `H:${weather.high} L:${weather.low}`;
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
    row.innerHTML = `<div class="route">${escapeHtml(item.route)}</div><div><div class="to">${escapeHtml(item.to)}</div><div class="from">${escapeHtml(item.from)}</div></div><div class="eta-primary">${escapeHtml(item.eta?.[0] || "—")}</div><div class="eta-secondary">${escapeHtml(item.eta?.[1] || "—")}</div>`;
    container.appendChild(row);
  });
  $("busUpdated").textContent = `Bus updated ${formatTime()}`;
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
  $("calendarUpdated").textContent = `Calendar updated ${formatTime()}`;
}

function renderDynamicCard() {
  const flight = state.data.flight;
  const departure = state.data.departure;
  const showFlight = Boolean(flight?.enabled);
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
  const first = state.data.transport?.[0];
  if (!first) return;
  $("photoRoute").textContent = first.route;
  $("photoEta").textContent = first.eta?.[0] || "—";
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>'"]/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[character]));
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
    const request = transaction.objectStore(PHOTO_STORE).getAll();
    request.onsuccess = () => resolve(request.result || []);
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
    return blob || file;
  } catch {
    return file;
  }
}

function releasePhotoUrls() {
  state.photos.forEach(photo => photo.url && URL.revokeObjectURL(photo.url));
}

async function refreshPhotoLibrary() {
  releasePhotoUrls();
  const records = await readAllPhotoRecords();
  state.photos = records.filter(record => record.blob instanceof Blob && record.blob.size > 0).map(record => ({ ...record, url: URL.createObjectURL(record.blob) }));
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
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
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
    startSlideshow();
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
  writeSettings(settings);
  applyScheduledMode();
  closeSettings();
  showToast("設定已儲存");
}

function bindInterface() {
  $("photoMode").addEventListener("click", event => {
    if (event.target.closest("button") || state.importing || !$("photoEmpty").classList.contains("hidden")) return;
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
    applyScheduledMode();
    closeSettings();
  });
}

async function refreshCalendar() {
  const endpoint = readSettings().calendarEndpoint;
  if (!endpoint) return;
  try {
    const response = await fetch(endpoint, { cache: "no-store" });
    if (!response.ok) throw new Error(String(response.status));
    const payload = await response.json();
    if (Array.isArray(payload.events)) state.data.calendar = payload.events.slice(0, 3);
    if (payload.flight) state.data.flight = payload.flight;
    renderCalendar();
    renderDynamicCard();
  } catch (error) {
    console.error("Calendar refresh failed", error);
    $("calendarUpdated").textContent = "Calendar 暫時未能更新";
  }
}

function scheduleRefresh() {
  state.refreshTimers.forEach(clearInterval);
  state.refreshTimers = [];
  const seconds = state.config.refresh?.calendarSeconds;
  if (seconds) state.refreshTimers.push(setInterval(refreshCalendar, seconds * 1000));
}

async function init() {
  updateClocks();
  setInterval(updateClocks, 1000);
  bindInterface();
  try {
    await Promise.all([loadData(), refreshPhotoLibrary()]);
  } catch (error) {
    console.error(error);
    showToast("載入失敗，請重新整理");
  }
  applyScheduledMode();
  setInterval(applyScheduledMode, 30000);
  await refreshCalendar();
}

init();
