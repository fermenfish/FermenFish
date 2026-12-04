// ============================================================================
// KONFIGURASI EMQX CLOUD & GOOGLE SPREADSHEET (app.js)
// ============================================================================
const CONFIG = {
  mqttUrl: "wss://m2ef59e1.ala.asia-southeast1.emqxsl.com:8084/mqtt",
  mqttUser: "fermenfish",
  mqttPass: "fermenfish123",
  topicMain: "fermenfish/esp32-02/telemetry",
  topicPh: "fermenfish/esp32-01/ph",
  googleScriptUrl: "https://script.google.com/macros/s/AKfycbzBRBhG7ExtdI1yQaf9wDe1_sqy9zrtCvBv7gVd9A7IisW00OsFbJS1w5ECca-lMrS5/exec",
  maxChartPoints: 30,
  sheetRefreshMs: 60000
};

// ============================================================================
// ANIMASI LOADING SCREEN OTOMATIS
// ============================================================================
(function jalankanLoadingScreen() {
  const screen = document.getElementById("loadingScreen");
  const fill = document.getElementById("progressFill");
  const status = document.getElementById("loaderStatus");
  if (!screen || !fill || !status) return;

  const langkah = [
    { waktu: 100,  persen: 30,  teks: "Memuat antarmuka dashboard..." },
    { waktu: 650,  persen: 65,  teks: "Menghubungkan ke EMQX Cloud..." },
    { waktu: 1250, persen: 92,  teks: "Menyinkronkan riwayat data..." },
    { waktu: 1850, persen: 100, teks: "Siap" }
  ];

  langkah.forEach(item => {
    setTimeout(() => {
      fill.style.width = `${item.persen}%`;
      status.textContent = item.teks;
    }, item.waktu);
  });

  setTimeout(() => {
    screen.classList.add("fade-out");
    document.body.classList.remove("is-loading");
  }, 2200);
})();

// ============================================================================
// INISIALISASI GRAFIK CHART.JS
// ============================================================================
const ctx = document.getElementById("telemetryChart").getContext("2d");
const telemetryChart = new Chart(ctx, {
  type: "line",
  data: {
    labels: [],
    datasets: [
      {
        label: "Suhu (°C)",
        data: [],
        borderColor: "#38bdf8",
        backgroundColor: "rgba(56, 189, 248, 0.14)",
        yAxisID: "yTemp",
        tension: 0.32,
        fill: true
      },
      {
        label: "pH",
        data: [],
        borderColor: "#4ade80",
        backgroundColor: "rgba(74, 222, 128, 0.1)",
        yAxisID: "yPh",
        tension: 0.32,
        fill: false
      }
    ]
  },
  options: {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: "index", intersect: false },
    plugins: {
      legend: { labels: { color: "#f8fafc" } }
    },
    scales: {
      x: {
        ticks: { color: "#94a3b8" },
        grid: { color: "rgba(148, 163, 184, 0.1)" }
      },
      yTemp: {
        type: "linear",
        position: "left",
        min: 20,
        max: 40,
        ticks: { color: "#38bdf8" },
        grid: { color: "rgba(148, 163, 184, 0.1)" }
      },
      yPh: {
        type: "linear",
        position: "right",
        min: 0,
        max: 14,
        ticks: { color: "#4ade80" },
        grid: { drawOnChartArea: false }
      }
    }
  }
});

function tambahDataGrafik(labelWaktu, suhu, ph) {
  telemetryChart.data.labels.push(labelWaktu);
  telemetryChart.data.datasets[0].data.push(suhu);
  telemetryChart.data.datasets[1].data.push(ph);

  if (telemetryChart.data.labels.length > CONFIG.maxChartPoints) {
    telemetryChart.data.labels.shift();
    telemetryChart.data.datasets[0].data.shift();
    telemetryChart.data.datasets[1].data.shift();
  }
  telemetryChart.update("none");
}

// ============================================================================
// PEMBARUAN TAMPILAN SENSOR, INDIKATOR BAR & RELAY
// ============================================================================
function clampPercent(val, min, max) {
  return Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
}

function setRelayUI(elId, isOn, isHeatStyle) {
  const el = document.getElementById(elId);
  el.textContent = isOn ? "ON" : "OFF";
  el.className = "relay-state" + (isOn ? (isHeatStyle ? " active-heat" : " active") : "");
}

function updatePhUI(phVal, mvVal) {
  if (typeof phVal === "number" && !isNaN(phVal)) {
    document.getElementById("phVal").textContent = phVal.toFixed(2);
    document.getElementById("phMarker").style.left = `${clampPercent(phVal, 0, 14)}%`;

    const phBadge = document.getElementById("phBadge");
    if (phVal < 6.5) {
      phBadge.textContent = "Kondisi Asam (< 6,5)";
      phBadge.className = "pill pill-warn";
    } else if (phVal <= 7.5) {
      phBadge.textContent = "Kondisi Netral (6,5 – 7,5)";
      phBadge.className = "pill pill-ok";
    } else {
      phBadge.textContent = "Kondisi Basa (> 7,5)";
      phBadge.className = "pill pill-cold";
    }
  }

  if (typeof mvVal === "number" && !isNaN(mvVal)) {
    document.getElementById("phVoltage").textContent = `ADC: ${mvVal.toFixed(0)} mV`;
  }
}

function updateTelemetryUI(data) {
  const suhu = typeof data.t === "number" ? data.t : data.temperature;
  const ph   = typeof data.p === "number" ? data.p : data.ph;
  const htr  = data.h !== undefined ? Boolean(data.h) : Boolean(data.heater);
  const fan  = data.f !== undefined ? Boolean(data.f) : Boolean(data.fan_heater);
  const exh  = data.e !== undefined ? Boolean(data.e) : Boolean(data.exhaust);

  if (typeof suhu === "number") {
    document.getElementById("tempVal").textContent = suhu.toFixed(1);
    document.getElementById("tempMarker").style.left = `${clampPercent(suhu, 20, 40)}%`;

    const tBadge = document.getElementById("tempBadge");
    if (suhu < 25.0) {
      tBadge.textContent = "Suhu Rendah (< 25°C) — Pemanasan";
      tBadge.className = "pill pill-cold";
    } else if (suhu > 30.0) {
      tBadge.textContent = "Suhu Tinggi (> 30°C) — Sirkulasi";
      tBadge.className = "pill pill-hot";
    } else {
      tBadge.textContent = "Suhu Optimal (25°C – 30°C)";
      tBadge.className = "pill pill-ok";
    }
  }

  if (typeof ph === "number") {
    updatePhUI(ph, null);
  }

  setRelayUI("relayHeater", htr, true);
  setRelayUI("relayFan", fan, true);
  setRelayUI("relayExhaust", exh, false);

  const nowStr = new Date().toLocaleTimeString("id-ID", { hour12: false });
  document.getElementById("lastUpdate").textContent = `Update EMQX terakhir: ${nowStr}`;

  if (typeof suhu === "number" && typeof ph === "number") {
    tambahDataGrafik(nowStr, suhu, ph);
  }
}

// ============================================================================
// MEMUAT RIWAYAT LOG DARI GOOGLE SPREADSHEET
// ============================================================================
function renderStatusBadge(val) {
  const isOn = String(val).toUpperCase() === "ON" || val === 1 || val === "1";
  return `<span class="pill ${isOn ? "pill-ok" : "pill-off"}">${isOn ? "ON" : "OFF"}</span>`;
}

async function muatLogSheet() {
  const tbody = document.getElementById("sheetLogBody");
  const statusEl = document.getElementById("sheetSyncInfo");
  statusEl.textContent = "Menyinkronkan...";

  try {
    const res = await fetch(`${CONFIG.googleScriptUrl}?action=read&_=${Date.now()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();

    const syncTime = new Date().toLocaleTimeString("id-ID", { hour12: false });
    statusEl.textContent = `Sinkron: ${syncTime}`;

    if (!Array.isArray(rows) || rows.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="table-empty">Terhubung ke Google Sheet, tetapi belum ada data pengukuran.</td></tr>`;
      return;
    }

    tbody.innerHTML = rows.map(r => `
      <tr>
        <td>${r.waktu}</td>
        <td><strong>${Number(r.suhu).toFixed(2)}</strong></td>
        <td><strong>${Number(r.ph).toFixed(2)}</strong></td>
        <td>${renderStatusBadge(r.heater)}</td>
        <td>${renderStatusBadge(r.fan)}</td>
        <td>${renderStatusBadge(r.exhaust)}</td>
      </tr>
    `).join("");

    if (telemetryChart.data.labels.length === 0) {
      [...rows].reverse().forEach(r => {
        const jam = String(r.waktu).split(" ").pop() || r.waktu;
        tambahDataGrafik(jam, Number(r.suhu), Number(r.ph));
      });
    }
  } catch (err) {
    statusEl.textContent = "Gagal sinkron";
    tbody.innerHTML = `<tr><td colspan="6" class="table-empty" style="color:#fca5a5;">Gagal memuat log Sheet. Pastikan Apps Script sudah di-deploy sebagai New Version (akses Anyone).</td></tr>`;
  }
}

// ============================================================================
// KONEKSI REAL-TIME EMQX CLOUD (MQTT OVER WSS)
// ============================================================================
const client = mqtt.connect(CONFIG.mqttUrl, {
  username: CONFIG.mqttUser,
  password: CONFIG.mqttPass,
  clientId: "WEB-FF-" + Math.random().toString(16).substring(2, 8),
  clean: true,
  reconnectPeriod: 5000
});

client.on("connect", () => {
  document.getElementById("connDot").className = "dot online";
  document.getElementById("connText").textContent = "EMQX Cloud LIVE";
  client.subscribe([CONFIG.topicMain, CONFIG.topicPh]);
});

client.on("reconnect", () => {
  document.getElementById("connDot").className = "dot";
  document.getElementById("connText").textContent = "Menghubungkan ulang...";
});

client.on("close", () => {
  document.getElementById("connDot").className = "dot offline";
  document.getElementById("connText").textContent = "EMQX Terputus";
});

client.on("message", (topic, message) => {
  try {
    const payload = JSON.parse(message.toString());
    if (topic === CONFIG.topicMain) {
      updateTelemetryUI(payload);
    } else if (topic === CONFIG.topicPh) {
      const phVal = typeof payload.p === "number" ? payload.p : payload.ph;
      const mvVal = typeof payload.v === "number" ? payload.v : payload.mv;
      updatePhUI(phVal, mvVal);
    }
  } catch (err) {
    console.error("Format JSON tidak valid:", err);
  }
});

// Jalankan sinkronisasi awal & interval rutin di latar belakang saat loading screen berjalan
muatLogSheet();
setInterval(muatLogSheet, CONFIG.sheetRefreshMs);
