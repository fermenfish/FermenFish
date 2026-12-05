const CONFIG = {
  brokerUrl: 'wss://m2ef59e1.ala.asia-southeast1.emqxsl.com:8084/mqtt',
  username: 'fermenfish',
  password: 'fermenfish123',
  topicPh: 'fermenfish/esp32-01/ph',
  topicTelemetry: 'fermenfish/esp32-02/telemetry',
  sheetUrl: 'https://script.google.com/macros/s/AKfycbzBRBhG7ExtdI1yQaf9wDe1_sqy9zrtCvBv7gVd9A7IisW00OsFbJS1w5ECca-lMrS5/exec'
};

let sensorChart = null;
let chartLabels = [];
let chartTemps = [];
let chartPhs = [];

// ============================================================================
// 1. LOADING SCREEN + TOMBOL MULAI
// ============================================================================
function setupLoadingScreen() {
  const loadingScreen = document.getElementById('loadingScreen');
  const progressArea = document.getElementById('loadingProgressArea');
  const progressFill = document.getElementById('progressFill');
  const loadingPercent = document.getElementById('loadingPercent');
  const startBtn = document.getElementById('startBtn');
  const monitoringScreen = document.getElementById('monitoringScreen');

  let pct = 0;
  const timer = setInterval(() => {
    pct += 20;
    if (pct >= 100) {
      pct = 100;
      clearInterval(timer);
      progressFill.style.width = '100%';
      loadingPercent.textContent = 'Memuat sistem... 100%';

      setTimeout(() => {
        progressArea.classList.add('hidden');
        startBtn.classList.remove('hidden');
      }, 250);
    } else {
      progressFill.style.width = `${pct}%`;
      loadingPercent.textContent = `Memuat sistem... ${pct}%`;
    }
  }, 180);

  startBtn.addEventListener('click', () => {
    loadingScreen.classList.add('hidden');
    monitoringScreen.classList.remove('hidden');
    if (sensorChart) sensorChart.resize();
  });
}

// ============================================================================
// 2. UPDATE KARTU SUHU, PH, & RELAY
// ============================================================================
function renderTemperature(temp) {
  if (typeof temp !== 'number' || Number.isNaN(temp)) return;

  document.getElementById('tempVal').textContent = temp.toFixed(1);
  const clamped = Math.max(20, Math.min(40, temp));
  document.getElementById('tempMarker').style.left = `${((clamped - 20) / 20) * 100}%`;

  const badge = document.getElementById('tempBadge');
  badge.className = 'pill-status';

  if (temp > 30.0) {
    badge.classList.add('hot');
    badge.textContent = 'Suhu Tinggi (> 30°C) — Sirkulasi';
  } else if (temp < 25.0) {
    badge.classList.add('cold');
    badge.textContent = 'Suhu Rendah (< 25°C) — Pemanas Aktif';
  } else {
    badge.classList.add('ideal');
    badge.textContent = 'Suhu Ideal (25°C – 30°C)';
  }
}

function renderPh(ph, adcMv) {
  if (typeof ph === 'number' && !Number.isNaN(ph)) {
    document.getElementById('phVal').textContent = ph.toFixed(2);
    const clamped = Math.max(0, Math.min(14, ph));
    document.getElementById('phMarker').style.left = `${(clamped / 14) * 100}%`;

    const badge = document.getElementById('phBadge');
    badge.className = 'pill-status';

    if (ph < 6.5) {
      badge.classList.add('hot');
      badge.textContent = 'Kondisi Asam (< 6,5)';
    } else if (ph > 7.5) {
      badge.classList.add('cold');
      badge.textContent = 'Kondisi Basa (> 7,5)';
    } else {
      badge.classList.add('ideal');
      badge.textContent = 'Kondisi Netral (6,5 – 7,5)';
    }
  }

  if (typeof adcMv === 'number' && !Number.isNaN(adcMv) && adcMv > 0) {
    document.getElementById('adcChip').textContent = `ADC: ${Math.round(adcMv)} mV`;
  }
}

function renderRelay(id, active) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = active ? 'ON' : 'OFF';
  el.className = `state-box ${active ? 'on' : 'off'}`;
}

function setLastUpdateNow() {
  const now = new Date();
  const formatted = now.toTimeString().slice(0, 8).replace(/:/g, '.');
  document.getElementById('lastUpdate').textContent = `Update EMQX terakhir: ${formatted}`;
}

// ============================================================================
// 3. GRAFIK SUHU & PH
// ============================================================================
function renderChart() {
  const ctx = document.getElementById('sensorChart').getContext('2d');
  if (sensorChart) sensorChart.destroy();

  sensorChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: chartLabels,
      datasets: [
        {
          label: 'Suhu (°C)',
          data: chartTemps,
          borderColor: '#38bdf8',
          backgroundColor: 'rgba(56, 189, 248, 0.12)',
          borderWidth: 2,
          tension: 0.3,
          yAxisID: 'yTemp'
        },
        {
          label: 'pH',
          data: chartPhs,
          borderColor: '#10b981',
          backgroundColor: 'rgba(16, 185, 129, 0.12)',
          borderWidth: 2,
          tension: 0.3,
          yAxisID: 'yPh'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: '#cbd5e1', font: { size: 12 } } }
      },
      scales: {
        x: {
          ticks: { color: '#94a3b8', maxRotation: 0, autoSkip: true, maxTicksLimit: 7 },
          grid: { color: 'rgba(148, 163, 184, 0.08)' }
        },
        yTemp: {
          type: 'linear',
          position: 'left',
          title: { display: true, text: 'Suhu (°C)', color: '#38bdf8' },
          ticks: { color: '#38bdf8' },
          grid: { color: 'rgba(148, 163, 184, 0.08)' }
        },
        yPh: {
          type: 'linear',
          position: 'right',
          min: 0,
          max: 14,
          title: { display: true, text: 'pH', color: '#10b981' },
          ticks: { color: '#10b981' },
          grid: { drawOnChartArea: false }
        }
      }
    }
  });
}

function appendChartPoint(temp, ph) {
  if (typeof temp !== 'number' || Number.isNaN(temp)) return;
  const label = new Date().toTimeString().slice(0, 5);
  chartLabels.push(label);
  chartTemps.push(temp);
  chartPhs.push(typeof ph === 'number' && ph > 0 ? ph : (chartPhs[chartPhs.length - 1] || null));

  if (chartLabels.length > 20) {
    chartLabels.shift();
    chartTemps.shift();
    chartPhs.shift();
  }
  if (sensorChart) sensorChart.update();
}

// ============================================================================
// 4. AMBIL LOG & RIWAYAT GRAFIK DARI GOOGLE SHEET
// ============================================================================
async function fetchGoogleSheetLogs() {
  const sheetStatus = document.getElementById('sheetStatus');
  const tbody = document.getElementById('logTableBody');
  sheetStatus.textContent = 'Menyinkronkan...';

  try {
    const res = await fetch(`${CONFIG.sheetUrl}?action=read&limit=20`);
    const data = await res.json();
    const rows = Array.isArray(data) ? data : (data.data || []);

    if (!rows.length) {
      sheetStatus.textContent = 'Belum ada log';
      tbody.innerHTML = '<tr><td colspan="6" class="empty-row">Belum ada data tersimpan di Google Sheet.</td></tr>';
      return;
    }

    sheetStatus.textContent = `${rows.length} Log Terbaru`;

    // Isi tabel log (terbaru di atas)
    const terbaru = [...rows].reverse();
    tbody.innerHTML = terbaru.map(r => {
      const waktu = r.waktu || r.timestamp || r.Waktu || '-';
      const suhu = Number(r.suhu ?? r.t ?? r.Suhu ?? 0).toFixed(1);
      const ph = Number(r.ph ?? r.p ?? r.pH ?? 0).toFixed(2);
      const h = Number(r.heater ?? r.h ?? r.Heater ?? 0) === 1 ? 'ON' : 'OFF';
      const f = Number(r.fan ?? r.f ?? r.Kipas ?? 0) === 1 ? 'ON' : 'OFF';
      const e = Number(r.exhaust ?? r.e ?? r.Exhaust ?? 0) === 1 ? 'ON' : 'OFF';

      return `
        <tr>
          <td>${waktu}</td>
          <td>${suhu} °C</td>
          <td>${ph}</td>
          <td>${h}</td>
          <td>${f}</td>
          <td>${e}</td>
        </tr>
      `;
    }).join('');

    // Isi grafik dari riwayat Google Sheet (kronologis lama -> baru)
    chartLabels = rows.map(r => String(r.waktu || r.timestamp || r.Waktu || '').slice(-8));
    chartTemps = rows.map(r => Number(r.suhu ?? r.t ?? r.Suhu ?? 0));
    chartPhs = rows.map(r => Number(r.ph ?? r.p ?? r.pH ?? 0));
    renderChart();
  } catch (err) {
    sheetStatus.textContent = 'Sheet Offline';
    tbody.innerHTML = '<tr><td colspan="6" class="empty-row">Gagal memuat log Google Sheet. Pastikan Apps Script mendukung action=read.</td></tr>';
  }
}

// ============================================================================
// 5. KONEKSI REAL-TIME EMQX CLOUD
// ============================================================================
function connectEmqx() {
  const client = mqtt.connect(CONFIG.brokerUrl, {
    clientId: 'WEB-FF-' + Math.random().toString(16).slice(2, 8),
    username: CONFIG.username,
    password: CONFIG.password,
    clean: true,
    reconnectPeriod: 4000
  });

  const dot = document.getElementById('mqttDot');
  const statusEl = document.getElementById('mqttStatus');

  client.on('connect', () => {
    dot.classList.add('online');
    statusEl.textContent = 'EMQX Cloud LIVE';
    client.subscribe([CONFIG.topicPh, CONFIG.topicTelemetry]);
  });

  client.on('reconnect', () => {
    dot.classList.remove('online');
    statusEl.textContent = 'Menyambung ulang EMQX...';
  });

  client.on('message', (topic, payload) => {
    try {
      const msg = JSON.parse(payload.toString());

      if (topic === CONFIG.topicPh) {
        renderPh(Number(msg.p), Number(msg.v));
        setLastUpdateNow();
      } else if (topic === CONFIG.topicTelemetry) {
        const t = Number(msg.t);
        const p = Number(msg.p);
        renderTemperature(t);
        if (p > 0) renderPh(p);
        renderRelay('badgeHeater', Number(msg.h) === 1);
        renderRelay('badgeFanHeater', Number(msg.f) === 1);
        renderRelay('badgeExhaust', Number(msg.e) === 1);
        setLastUpdateNow();
        appendChartPoint(t, p);
      }
    } catch (e) {
      console.error('Error parsing MQTT:', e);
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  setupLoadingScreen();
  renderChart();
  connectEmqx();
  fetchGoogleSheetLogs();

  document.getElementById('syncBtn').addEventListener('click', fetchGoogleSheetLogs);
  setInterval(fetchGoogleSheetLogs, 60000);
});
