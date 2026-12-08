const API_URL = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson";

let seenIds = new Set();
let lastFetch = Date.now();
let latestTime = null;
let magChart = null;
let hourChart = null;

function $(id) { return document.getElementById(id); }

function timeAgo(ms) {
  const s = Math.floor((Date.now() - ms) / 1000);
  if (s < 60) return s + "s ago";
  const m = Math.floor(s / 60);
  if (m < 60) return m + " min ago";
  return Math.floor(m / 60) + "h " + (m % 60) + "m ago";
}

// ---------- Data fetch (async) ----------
async function loadData() {
  try {
    const res = await fetch(API_URL);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    const quakes = data.features
      .filter(f => f.properties.mag !== null)
      .map(f => ({
        id: f.id,
        mag: f.properties.mag,
        place: f.properties.place,
        time: f.properties.time
      }))
      .sort((a, b) => b.time - a.time);

    checkNewQuakes(quakes);
    render(quakes);
    lastFetch = Date.now();
    setTimeout(loadData, 60000);       // next fetch after 60 seconds
  } catch (err) {
    console.error(err);
    $("alertBanner").textContent = "Failed to load data. Retrying in 10 seconds...";
    $("alertBanner").className = "alert alert-warning";
    setTimeout(loadData, 10000);       // retry after an error
  }
}

// ---------- Detect new earthquakes ----------
function checkNewQuakes(quakes) {
  if (seenIds.size > 0) {
    const fresh = quakes.filter(q => !seenIds.has(q.id));
    if (fresh.length > 0) {
      const box = $("newQuakeNotice");
      box.textContent = fresh.length + " new earthquake(s) detected! Latest: M" +
        fresh[0].mag + " - " + fresh[0].place;
      box.classList.remove("hidden");
      setTimeout(() => box.classList.add("hidden"), 15000);
    }
  }
  seenIds = new Set(quakes.map(q => q.id));
}

// ---------- Update the screen ----------
function render(quakes) {
  const total = quakes.length;
  const big = quakes.filter(q => q.mag >= 5);
  const strongest = quakes.reduce((a, b) => (b.mag > a.mag ? b : a), quakes[0]);
  const latest = quakes[0];
  latestTime = latest.time;

  $("totalCount").textContent = total;
  $("strongestMag").textContent = "M" + strongest.mag.toFixed(1);
  $("strongestPlace").textContent = strongest.place;
  $("latestPlace").textContent = latest.place;
  $("bigCount").textContent = big.length;

  // Alert banner (insight)
  const banner = $("alertBanner");
  if (big.length > 0) {
    banner.textContent = "Alert: " + big.length +
      " earthquake(s) of magnitude 5+ in the last 24 hours. Strongest: M" +
      strongest.mag.toFixed(1) + " (" + strongest.place + ")";
    banner.className = "alert alert-danger";
  } else if (strongest.mag >= 4) {
    banner.textContent = "Notice: the strongest earthquake in the last 24 hours is M" +
      strongest.mag.toFixed(1) + " (" + strongest.place + ")";
    banner.className = "alert alert-warning";
  } else {
    banner.textContent = "No major earthquakes in the last 24 hours. Strongest: M" +
      strongest.mag.toFixed(1) + " (" + strongest.place + ")";
    banner.className = "alert alert-info";
  }

  renderList(quakes.slice(0, 10));
  renderCharts(quakes);
}

function renderList(list) {
  $("quakeList").innerHTML = list.map(q => {
    let cls = "mag-badge";
    if (q.mag >= 5) cls += " mag-high";
    else if (q.mag >= 4) cls += " mag-mid";
    return `<li class="quake-item">
      <span>${q.place}</span>
      <span><span class="${cls}">M${q.mag.toFixed(1)}</span> ${timeAgo(q.time)}</span>
    </li>`;
  }).join("");
}

// ---------- Charts ----------
function renderCharts(quakes) {
  // Chart 1: magnitude ranges
  const ranges = [0, 0, 0, 0, 0];
  quakes.forEach(q => {
    if (q.mag < 2) ranges[0]++;
    else if (q.mag < 3) ranges[1]++;
    else if (q.mag < 4) ranges[2]++;
    else if (q.mag < 5) ranges[3]++;
    else ranges[4]++;
  });

  // Chart 2: earthquakes per hour (last 24 hours)
  const hours = new Array(24).fill(0);
  const now = Date.now();
  quakes.forEach(q => {
    const h = Math.floor((now - q.time) / 3600000);
    if (h >= 0 && h < 24) hours[23 - h]++;
  });
  const hourLabels = hours.map((_, i) => (23 - i) + "h");

  if (!magChart) {
    magChart = new Chart($("magChart"), {
      type: "bar",
      data: {
        labels: ["<2", "2-3", "3-4", "4-5", "5+"],
        datasets: [{ label: "Earthquakes", data: ranges, backgroundColor: "#2563eb" }]
      },
      options: { plugins: { legend: { display: false } } }
    });
    hourChart = new Chart($("hourChart"), {
      type: "line",
      data: {
        labels: hourLabels,
        datasets: [{ label: "Per hour", data: hours, borderColor: "#dc2626", tension: 0.3 }]
      },
      options: { plugins: { legend: { display: false } } }
    });
  } else {
    magChart.data.datasets[0].data = ranges;
    magChart.update();
    hourChart.data.datasets[0].data = hours;
    hourChart.update();
  }
}

// ---------- "Updated ago" counter every second (setInterval) ----------
setInterval(() => {
  const s = Math.floor((Date.now() - lastFetch) / 1000);
  $("updated").textContent = "Last updated: " + s + " seconds ago";
  if (latestTime) $("latestAgo").textContent = timeAgo(latestTime);
}, 1000);

loadData();