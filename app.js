const CONFIG = {
  brokerUrl: 'wss://m2ef59e1.ala.asia-southeast1.emqxsl.com:8084/mqtt',
  username: 'fermenfish',
  password: 'fermenfish123',
  topicPh: 'fermenfish/esp32-01/ph',
  topicTelemetry: 'fermenfish/esp32-02/telemetry',
  sheetUrl: 'https://script.google.com/macros/s/AKfycbzBRBhG7ExtdI1yQaf9wDe1_sqy9zrtCvBv7gVd9A7IisW00OsFbJS1w5ECca-lMrS5/exec'
};

let historyChart = null;

// ============================================================================
// 1. LOGIKA LOADING SCREEN + TOMBOL MASUK KE DASHBOARD
// ============================================================================
function initSplashScreen() {
  const splashScreen = document.getElementById('splashScreen');
  const loaderWrapper = document.getElementById('loaderWrapper');
  const loaderBarFill = document.getElementById('loaderBarFill');
  const loaderText = document.getElementById('loaderText');
  const enterBtn = document.getElementById('enterDashboardBtn');
  const mainDashboard = document.getElementById('mainDashboard');

  let progress = 0;
  const interval = setInterval(() => {
    progress += Math.floor(Math.random() * 18) + 12;
    if (progress >= 100) {
      progress = 100;
      clearInterval(interval);

      loaderBarFill.style.width = '100%';
      loaderText.textContent = 'Sistem siap — 100%';

      setTimeout(() => {
        loaderWrapper.classList.add('hidden');
        enterBtn.classList.remove('hidden');
      }, 300);
    } else {
      loaderBarFill.style.width = `${progress}%`;
      loaderText.textContent = `Memuat sistem monitoring... ${progress}%`;
    }
  }, 160);

  enterBtn.addEventListener('click', () => {
    splashScreen.classList.add('fade-out');
    mainDashboard.classList.remove('dashboard-locked');
  });
}

// ============================================================================
// 2. PEMBARUAN TAMPILAN SENSOR & RELAY
// ============================================================================
function updateTemperatureUI(temp) {
  if (typeof temp !== 'number' || Number.isNaN(temp)) return;

  document.getElementById('tempValue').textContent = temp.toFixed(1);

  const clamped = Math.max(20, Math.min(40, temp));
  const percent = ((clamped - 20) / 20) * 100;
  document.getElementById('tempThumb').style.left = `${percent}%`;

  const badge = document.getElementById('tempConditionBadge');
  badge.className = 'status-badge';

  if (temp > 30.0) {
    badge.classList.add('badge-hot');
    badge.textContent = 'Suhu Tinggi (> 30°C) — Sirkulasi';
  } else if (temp < 25.0) {
    badge.classList.add('badge-cold');
    badge.textContent = 'Suhu Rendah (< 25°C) — Pemanas Aktif';
  } else {
    badge.classList.add('badge-ideal');
    badge.textContent = 'Suhu Ideal (25°C – 30°C)';
  }
}

function updatePhUI(ph, adcMv) {
  if (typeof ph === 'number' && !Number.isNaN(ph)) {
    document.getElementById('phValue').textContent = ph.toFixed(2);

    const clamped = Math.max(0, Math.min(14, ph));
    const percent = (clamped / 14) * 100;
    document.getElementById('phThumb').style.left = `${percent}%`;

    const badge = document.getElementById('phConditionBadge');
    badge.className = 'status-badge';

    if (ph < 6.5) {
      badge.classList.add('badge-hot');
      badge.textContent = 'Kondisi Asam (< 6,5)';
    } else if (ph > 7.5) {
      badge.classList.add('badge-cold');
      badge.textContent = 'Kondisi Basa (> 7,5)';
    } else {
      badge.classList.add('badge-ideal');
      badge.textContent = 'Kondisi Netral (6,5 – 7,5)';
    }
  }

  if (typeof adcMv === 'number' && !Number.isNaN(adcMv) && adcMv > 0) {
    document.getElementById('adcChip').textContent = `ADC: ${Math.round(adcMv)} mV`;
  }
}

function setRelayBadge(elementId, isOn) {
  const el = document.getElementById(elementId);
  if (!el) return;
  el.textContent = isOn ? 'ON' : 'OFF';
  el.className = `relay-state ${isOn ? 'on' : 'off'}`;
}

function updateLastTime() {
  const now = new Date();
  const timeStr = now.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
  document.getElementById('lastUpdateText').textContent = `Update EMQX terakhir: ${timeStr}`;
}

// ============================================================================
// 3. KONEKSI REAL-TIME EMQX CLOUD
// ============================================================================
function connectMqtt() {
  const clientId = 'WEB-FERMENFISH-' + Math.random().toString(16).substring(2, 8);
  const client = mqtt.connect(CONFIG.brokerUrl, {
    clientId,
    username: CONFIG.username,
    password: CONFIG.password,
    clean: true,
    reconnectPeriod: 4000
  });

  const dot = document.getElementById('mqttDot');
  const statusText = document.getElementById('mqttStatusText');

  client.on('connect', () => {
    dot.classList.add('online');
    statusText.textContent = 'EMQX Cloud LIVE';
    client.subscribe([CONFIG.topicPh, CONFIG.topicTelemetry]);
  });

  client.on('reconnect', () => {
    dot.classList.remove('online');
    statusText.textContent = 'Menyambung ulang EMQX...';
  });

  client.on('message', (topic, message) => {
    try {
      const data = JSON.parse(message.toString());

      if (topic === CONFIG.topicPh) {
        updatePhUI(Number(data.p), Number(data.v));
        updateLastTime();
      } else if (topic === CONFIG.topicTelemetry) {
        if (data.t !== undefined) updateTemperatureUI(Number(data.t));
        if (data.p !== undefined && Number(data.p) > 0) updatePhUI(Number(data.p));
        setRelayBadge('stateHeater', Number(data.h) === 1);
        setRelayBadge('stateFanHeater', Number(data.f) === 1);
        setRelayBadge('stateExhaust', Number(data.e) === 1);
        updateLastTime();
      }
    } catch (err) {
      console.error('Gagal parsing JSON MQTT:', err);
    }
  });
}

// ============================================================================
// 4. GRAFIK HISTORIS GOOGLE SHEET
// ============================================================================
async function loadHistoryChart() {
  try {
    const res = await fetch(`${CONFIG.sheetUrl}?action=read&limit=20`);
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) return;

    const labels = rows.map(r => r.waktu || r.timestamp || '');
    const temps = rows.map(r => Number(r.suhu ?? r.t ?? 0));
    const phs = rows.map(r => Number(r.ph ?? r.p ?? 0));

    const ctx = document.getElementById('historyChart').getContext('2d');
    if (historyChart) historyChart.destroy();

    historyChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Suhu (°C)',
            data: temps,
            borderColor: '#38bdf8',
            backgroundColor: 'rgba(56, 189, 248, 0.14)',
            tension: 0.35,
            fill: true
          },
          {
            label: 'pH',
            data: phs,
            borderColor: '#22c55e',
            backgroundColor: 'rgba(34, 197, 94, 0.12)',
            tension: 0.35,
            fill: true
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: '#cbd5e1' } }
        },
        scales: {
          x: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(148,163,184,0.08)' } },
          y: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(148,163,184,0.08)' } }
        }
      }
    });
  } catch (err) {
    console.warn('Riwayat Google Sheet belum tersedia:', err);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initSplashScreen();
  connectMqtt();
  loadHistoryChart();

  const refreshBtn = document.getElementById('refreshHistoryBtn');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', loadHistoryChart);
  }
});
