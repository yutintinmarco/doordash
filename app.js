async function loadData() {
  try {
    const response = await fetch("./data.json", { cache: "no-store" });
    return await response.json();
  } catch (error) {
    console.error("Failed to load data.json", error);
    return null;
  }
}

function updateClock() {
  const now = new Date();
  const time = now.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
  const date = now.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short"
  });

  document.getElementById("time").textContent = time;
  document.getElementById("date").textContent = date;
}

function renderTransport(routes) {
  const list = document.getElementById("transport-list");
  list.innerHTML = "";

  routes.forEach((item) => {
    const row = document.createElement("div");
    row.className = "transport-row";

    row.innerHTML = `
      <div class="route">${item.route}</div>
      <div class="destination">
        <div class="to">${item.to}</div>
        <div class="from">${item.from}</div>
      </div>
      <div class="eta-primary">${item.eta?.[0] ?? "—"}</div>
      <div class="eta-secondary">${item.eta?.[1] ?? "—"}</div>
    `;

    list.appendChild(row);
  });
}

function renderCalendar(events) {
  const list = document.getElementById("calendar-list");
  list.innerHTML = "";

  events.slice(0, 3).forEach((event) => {
    const row = document.createElement("div");
    row.className = "calendar-row";
    row.innerHTML = `
      <div class="calendar-time">${event.time}</div>
      <div class="calendar-title">${event.title}</div>
    `;
    list.appendChild(row);
  });
}

function renderFlight(flight) {
  const card = document.getElementById("flight-card");

  if (!flight || !flight.enabled) {
    card.classList.add("hidden");
    return;
  }

  card.classList.remove("hidden");
  document.getElementById("flight-no").textContent = flight.flightNo;
  document.getElementById("flight-route").textContent = flight.route;
  document.getElementById("flight-departure").textContent = flight.departure;
  document.getElementById("leave-home").textContent = flight.leaveHome;
}

async function renderDashboard() {
  const data = await loadData();
  if (!data) return;

  document.getElementById("weather-main").textContent = `${data.weather.range} ${data.weather.condition}`;
  document.getElementById("weather-suggestion").textContent = data.weather.suggestion;
  document.getElementById("weather-warning").textContent = data.weather.warning || "";

  renderTransport(data.transport);
  renderCalendar(data.calendar);
  renderFlight(data.flight);

  document.getElementById("updated").textContent = `Updated ${data.meta.updated}`;
}

updateClock();
setInterval(updateClock, 1000);
renderDashboard();
