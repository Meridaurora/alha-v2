/* ════════════════════════════════════════════════════════════
   script.js — ALHA Frontend Logic
   Handles: auth, health analysis, calorie tracker, history,
   serial/BPM reading, theme toggle, toast notifications.
   ════════════════════════════════════════════════════════════ */

'use strict';

// ─── PRELOADER ──────────────────────────────────────────────────────────────
(function () {
  const loader  = document.getElementById('preloader');
  const counter = document.getElementById('preCounter');
  const barFill = document.getElementById('preBarFill');
  if (!loader) return;

  let count = 0;
  const duration = 2200; // ms total
  const steps    = 100;
  const interval = duration / steps;

  const tick = setInterval(() => {
    count++;
    if (counter) counter.textContent = count;
    if (barFill) barFill.style.width = count + '%';

    if (count >= 80) loader.classList.add('unblur');

    if (count >= 100) {
      clearInterval(tick);
      setTimeout(() => {
        loader.classList.add('hidden');
        // Trigger hero text animations after preloader hides
        setTimeout(() => {
          ['heroTitle','heroSubtitle','heroTagline'].forEach((id, i) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.classList.add(i < 2 ? 'text-reveal' : 'text-reveal-up');
            if (i > 0) el.classList.add('text-reveal-delay-' + i);
          });
        }, 200);
      }, 400);
    }
  }, interval);
})();

const API = 'http://localhost:8000';
let token = sessionStorage.getItem('alha_token') || '';
let currentUsername = sessionStorage.getItem('alha_user') || '';

// Daily food log (session memory; persisted in food_logs table on backend)
let dailyCalories = 0;
const sessionFoodLog = [];

// BPM mini-chart state
const bpmHistory = [];
const BPM_CHART_BARS = 24;
let serialPort = null;
let serialReader = null;
let bpmPollInterval = null;

// Temperature chart state
const tempHistory = [];
const TEMP_CHART_BARS = 24;

// ─── INIT ──────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  // Restore theme
  if (sessionStorage.getItem('alha_dark') === '1') {
    document.body.classList.add('dark');
  }
  const themeToggleBtn = document.getElementById('themeToggle');
  if (themeToggleBtn) themeToggleBtn.addEventListener('click', toggleTheme);
  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) logoutBtn.addEventListener('click', logout);

  // Enter key on auth inputs
  document.getElementById('loginPass').addEventListener('keydown', e => { if (e.key === 'Enter') login(); });
  document.getElementById('regPass').addEventListener('keydown', e => { if (e.key === 'Enter') register(); });

  // Photo upload — show preview when file is selected
  const photoInput = document.getElementById('foodPhotoInput');
  if (photoInput) photoInput.addEventListener('change', handlePhotoSelected);

  if (token) {
    showApp();
  }
});

// ─── THEME ─────────────────────────────────────────────────────────────────────

function toggleTheme() {
  document.body.classList.toggle('dark');
  sessionStorage.setItem('alha_dark', document.body.classList.contains('dark') ? '1' : '0');
}

// ─── AUTH ───────────────────────────────────────────────────────────────────────

function switchTab(tab) {
  document.getElementById('loginForm').style.display    = tab === 'login'    ? '' : 'none';
  document.getElementById('registerForm').style.display = tab === 'register' ? '' : 'none';
  document.getElementById('tabLogin').classList.toggle('active', tab === 'login');
  document.getElementById('tabRegister').classList.toggle('active', tab === 'register');
}

async function login() {
  const username = document.getElementById('loginUser').value.trim();
  const password = document.getElementById('loginPass').value;
  if (!username || !password) { showToast('Please enter both username and password.'); return; }

  try {
    const body = new URLSearchParams({ username, password });
    const res = await fetch(`${API}/login`, { method: 'POST', body });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || 'Login failed.');
    token = data.access_token;
    currentUsername = data.username || username;
    sessionStorage.setItem('alha_token', token);
    sessionStorage.setItem('alha_user', currentUsername);
    showApp();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function register() {
  const username = document.getElementById('regUser').value.trim();
  const password = document.getElementById('regPass').value;
  if (!username || !password) { showToast('Please fill in all fields.'); return; }
  if (password.length < 6) { showToast('Password must be at least 6 characters.'); return; }

  try {
    const res = await fetch(`${API}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || 'Registration failed.');
    showToast('Account created. You can now sign in.');
    switchTab('login');
    document.getElementById('loginUser').value = username;
  } catch (e) {
    showToast(e.message, 'error');
  }
}

function logout() {
  token = '';
  currentUsername = '';
  sessionStorage.removeItem('alha_token');
  sessionStorage.removeItem('alha_user');
  disconnectSerial();
  document.getElementById('appScreen').style.display  = 'none';
  document.getElementById('authScreen').style.display = '';
  document.getElementById('topbar').style.display     = 'none';
}

function showApp() {
  document.getElementById('authScreen').style.display = 'none';
  document.getElementById('appScreen').style.display  = '';
  document.getElementById('topbar').style.display     = 'flex';
  document.getElementById('userChip').textContent     = currentUsername;
  loadHistory();
  setTimeout(() => {
    initScrollSpy();
    initScrollReveal();
  }, 100);
}

// ─── PANEL NAVIGATION ──────────────────────────────────────────────────────────

const PANEL_IDS = ['panelAnalysis','panelBiometric','panelCalories','panelHistory'];

function showPanel(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const navH = document.querySelector('.nav-tabs')?.offsetHeight || 0;
  const topbarH = document.getElementById('topbar')?.offsetHeight || 0;
  const y = el.getBoundingClientRect().top + window.scrollY - topbarH - navH - 16;
  window.scrollTo({ top: y, behavior: 'smooth' });
}

// ─── Active nav tab via scroll ──────────────────────────────────────────────
function initScrollSpy() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const idx = PANEL_IDS.indexOf(entry.target.id);
        document.querySelectorAll('.nav-tab').forEach((b, i) => {
          b.classList.toggle('active', i === idx);
        });
      }
    });
  }, { rootMargin: '-30% 0px -60% 0px' });
  PANEL_IDS.forEach(id => {
    const el = document.getElementById(id);
    if (el) observer.observe(el);
  });
}

// ─── Scroll reveal ──────────────────────────────────────────────────────────
function initScrollReveal() {
  const items = Array.from(document.querySelectorAll('.reveal-item'));
  // Hide all first
  items.forEach(el => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(24px)';
    el.style.transition = 'none';
  });

  function revealEl(el, delay) {
    setTimeout(() => {
      el.style.transition = 'opacity 0.6s ease, transform 0.6s ease';
      el.style.opacity = '1';
      el.style.transform = 'translateY(0)';
    }, delay);
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const el = entry.target;
      // Stagger siblings in same parent
      const group = Array.from(el.parentElement.querySelectorAll('.reveal-item')).filter(e => e.style.opacity === '0');
      const idx = group.indexOf(el);
      revealEl(el, Math.max(0, idx) * 110);
      observer.unobserve(el);
    });
  }, { threshold: 0.05 });

  items.forEach(el => observer.observe(el));
}

// ─── SCROLL REVEAL ─────────────────────────────────────────────────────────────


// ─── DELETE ENTRIES ────────────────────────────────────────────────────────────
async function deleteFood(id) {
  await fetch(`${API}/food-history/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
  loadHistory();
}

async function deleteHealth(id) {
  await fetch(`${API}/history/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
  loadHistory();
}

// ─── HEALTH ANALYSIS ───────────────────────────────────────────────────────────

async function predict() {
  const payload = {
    age:        parseInt(document.getElementById('age').value)        || 0,
    weight:     parseFloat(document.getElementById('weight').value)   || 0,
    height:     parseFloat(document.getElementById('height').value)   || 0,
    water_ml:   parseInt(document.getElementById('water').value)      || 0,
    sleep_hrs:  parseFloat(document.getElementById('sleep').value)    || 0,
    steps:      parseInt(document.getElementById('steps').value)      || 0,
  };

  if (!payload.age || !payload.weight || !payload.height) {
    showToast('Please enter at least your age, weight, and height.'); return;
  }

  try {
    const res = await fetch(`${API}/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    if (res.status === 401) {
      showToast('Oturum süresi doldu. Lütfen tekrar giriş yapın.', 'error');
      logout();
      return;
    }
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || 'Analysis failed.');
    renderResult(data);
  } catch (e) {
    console.error('[ALHA] predict error:', e);
    if (e.message === 'Failed to fetch') {
      showToast('Sunucuya ulaşılamıyor. Backend çalışıyor mu? (http://localhost:8000)', 'error');
    } else {
      showToast(e.message, 'error');
    }
  }
}

function renderResult(data) {
  const card = document.getElementById('resultCard');
  card.style.display = '';

  // Wellness ring animation
  const score = data.wellness_score ?? 0;
  const arc = document.getElementById('wellnessArc');
  const circumference = 2 * Math.PI * 34; // r=34
  const offset = circumference - (score / 100) * circumference;
  arc.style.strokeDashoffset = offset;
  const arcColor = score >= 75 ? 'rgba(80,200,70,0.85)' : score >= 50 ? 'rgba(200,180,60,0.85)' : 'rgba(200,70,70,0.80)';
  arc.style.stroke = arcColor;
  document.getElementById('wellnessScore').textContent = score;

  // Risk badge
  const badge = document.getElementById('riskBadge');
  badge.textContent = (data.risk_level || 'Unknown') + ' Risk';
  badge.className = 'risk-badge ' + (data.risk_level || '').toLowerCase();

  document.getElementById('resultSummary').textContent = data.summary || '';
  document.getElementById('bmiValue').textContent = data.bmi ?? '—';
  document.getElementById('bmiCat').textContent   = data.bmi_category ?? '—';

  // Findings
  const fl = document.getElementById('findingsList');
  fl.innerHTML = '';
  (data.findings || []).forEach(f => {
    const el = document.createElement('div');
    el.className = 'finding-item';
    el.textContent = f;
    fl.appendChild(el);
  });

  // Advice
  const al = document.getElementById('adviceList');
  al.innerHTML = '';
  if ((data.advice || []).length) {
    const head = document.createElement('div');
    head.className = 'advice-head';
    head.textContent = 'Recommendations';
    al.appendChild(head);
    data.advice.forEach(a => {
      const el = document.createElement('div');
      el.className = 'advice-item';
      el.textContent = a;
      al.appendChild(el);
    });
  }

  // ML note
  const ml = document.getElementById('mlNote');
  if (data.ml_prediction) {
    ml.style.display = '';
    ml.textContent = data.ml_prediction;
  } else {
    ml.style.display = 'none';
  }

  card.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ─── CALORIE TRACKER ───────────────────────────────────────────────────────────

async function searchFood() {
  const q = document.getElementById('foodSearch').value.trim();
  const container = document.getElementById('foodResults');
  if (q.length < 2) { container.innerHTML = ''; return; }

  try {
    const res = await fetch(`${API}/search-food?q=${encodeURIComponent(q)}&limit=6`);
    const data = await res.json();
    renderFoodResults(data.results || []);
  } catch {
    container.innerHTML = '<p class="empty-state">Unable to reach server.</p>';
  }
}

function renderFoodResults(results) {
  const container = document.getElementById('foodResults');
  if (!results.length) {
    container.innerHTML = '<p class="empty-state">No foods found. Try a different search term.</p>';
    return;
  }

  container.innerHTML = '';
  results.forEach(r => {
    const item = document.createElement('div');
    item.className = 'food-result-item';
    item.innerHTML = `
      <div class="food-result-info">
        <div class="food-result-name">${r.name}</div>
        <div class="food-result-serving">${r.serving}</div>
      </div>
      <span class="food-result-cat">${r.category}</span>
      <div class="food-result-kcal">${r.calories} <em>kcal</em></div>
      <button class="food-result-btn">+ Log</button>
    `;
    item.querySelector('button').addEventListener('click', () => logFood(r.name, r.calories, r.serving));
    container.appendChild(item);
  });
}

async function logFood(name, calories, serving) {
  // Check token first
  if (!token) {
    showToast('Lütfen önce giriş yapın.', 'error');
    return;
  }

  // Optimistically update UI first
  dailyCalories += calories;
  sessionFoodLog.push({ name, calories, serving, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
  document.getElementById('calorieTotal').textContent = dailyCalories;
  renderFoodLog();
  showToast(`${name} — ${calories} kcal kaydedildi.`);

  // Then try to save to backend
  try {
    const res = await fetch(`${API}/log-food`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ food_name: name, calories, serving }),
    });
    if (res.status === 401) {
      showToast('Oturum süresi doldu. Lütfen tekrar giriş yapın.', 'error');
      logout();
      return;
    }
  } catch (e) {
    console.warn('[ALHA] log-food offline:', e.message);
  }
}

function renderFoodLog() {
  const list = document.getElementById('foodLogList');
  if (!sessionFoodLog.length) { list.innerHTML = '<p class="empty-state">No foods logged yet.</p>'; return; }
  list.innerHTML = [...sessionFoodLog].reverse().map(f => `
    <div class="food-log-item">
      <span class="food-log-name">${f.name}</span>
      <span class="food-log-time">${f.time}</span>
      <span class="food-log-kcal">${f.calories} kcal</span>
    </div>
  `).join('');
}

// ─── HISTORY ───────────────────────────────────────────────────────────────────

async function loadHistory() {
  if (!token) return;
  try {
    const [hRes, fRes] = await Promise.all([
      fetch(`${API}/history?limit=10`,      { headers: { Authorization: `Bearer ${token}` } }),
      fetch(`${API}/food-history?limit=12`, { headers: { Authorization: `Bearer ${token}` } }),
    ]);
    if (hRes.status === 401) { logout(); return; }
    const rows      = hRes.ok  ? await hRes.json() : [];
    const foodRows  = fRes.ok  ? await fRes.json() : [];
    renderHistory(rows, foodRows);
  } catch { /* silent */ }
}

function renderHistory(rows, foodRows) {
  foodRows = foodRows || [];
  const empty   = document.getElementById('historyEmpty');
  const content = document.getElementById('dashboardContent');

  if (!rows.length) {
    if (empty)   empty.style.display   = '';
    if (content) content.style.display = 'none';
    return;
  }
  if (empty)   empty.style.display   = 'none';
  if (content) content.style.display = '';


  drawTrendChart(rows);

  const L = rows[0]; // latest health record

  // ── Card A: Wellness ring  r=28 → C ≈ 175.9 ──────────────────
  const score = L.wellness_score ?? 0;
  const arc   = document.getElementById('dashWellnessArc');
  if (arc) {
    const C = 2 * Math.PI * 28;
    arc.style.strokeDashoffset = C - (score / 100) * C;
  }
  _setText('dashWellnessScore', score);
  _setText('dashWellnessSub',   L.summary ? L.summary.split('.')[0] + '.' : '');

  // Risk pill (inside score card)
  const riskEl = document.getElementById('dashRiskPill');
  if (riskEl) {
    riskEl.textContent = (L.risk_level || '—') + ' Risk';
  }
  _setText('dashRiskDate', L.logged_at ? formatDate(L.logged_at) : '');
  _setText('dashWellnessScoreBack', score || '—');
  _setText('dashRiskPillBack', (L.risk_level || '—') + ' Risk');

  // ── Card B: Metrics ───────────────────────────────────────────
  const bmi = L.bmi ?? 0;
  _setText('dashBmi',    bmi   || '—');
  _setText('dashBmiCat', L.bmi_category || '');
  _setText('dashBmiBack',    bmi || '—');
  _setText('dashBmiCatBack', L.bmi_category || '');
  _setText('dashHr',     L.heart_rate ? L.heart_rate + ' bpm' : '—');
  _setText('dashSleep',  L.sleep_hrs  ? L.sleep_hrs  + ' h'   : '—');
  _setText('dashWater',  L.water_ml   ? L.water_ml   + ' ml'  : '—');

  const dot = document.getElementById('dashBmiDot');
  if (dot && bmi) {
    const pct = Math.min(100, Math.max(0, ((bmi - 15) / 25) * 100));
    dot.style.left = pct + '%';
  }

  // ── Card C: Steps bar ─────────────────────────────────────────
  const steps = L.steps ?? 0;
  _setText('dashSteps', steps ? steps.toLocaleString() : '—');
  _setText('dashStepsBack', steps ? steps.toLocaleString() : '—');
  const bar = document.getElementById('dashStepsBar');
  if (bar) bar.style.width = Math.min(100, (steps / 10000) * 100) + '%';

  // ── Card D: Recommendations ───────────────────────────────────
  // Fetch from /predict is not stored; we re-derive from the summary field.
  // We show a helpful message if no advice stored.
  const advList = document.getElementById('dashAdviceList');
  if (advList) {
    // The /history endpoint doesn't return advice array, so we parse summary sentences
    // and show a generic "view full analysis" prompt alongside score info.
    const adviceItems = _buildAdviceFromRecord(L);
    if (adviceItems.length) {
      advList.innerHTML = adviceItems.map(a => `
        <div class="db-advice-item">
          <div class="db-advice-bullet"></div>
          <span>${a}</span>
        </div>`).join('');
    } else {
      advList.innerHTML = '<div class="db-hint">Run a new health analysis to get personalised recommendations.</div>';
    }
  }

  // ── Card E: Calorie log — grouped by day ─────────────────────
  const calList = document.getElementById('dashCalorieList');
  if (calList) {
    if (foodRows.length) {
      const todayStr = new Date().toLocaleDateString('en-CA');
      // Group by date
      const groups = {};
      foodRows.forEach(f => {
        const d = f.logged_at ? new Date(f.logged_at).toLocaleDateString('en-CA') : 'Unknown';
        if (!groups[d]) groups[d] = [];
        groups[d].push(f);
      });
      const todayTotal = (groups[todayStr] || []).reduce((s, f) => s + (f.calories || 0), 0);
      _setText('dashKcalTotal', todayTotal ? todayTotal + ' kcal today' : '');

      calList.innerHTML = Object.keys(groups).sort((a, b) => b.localeCompare(a)).map(date => {
        const label = date === todayStr ? 'Today'
          : date === new Date(Date.now() - 86400000).toLocaleDateString('en-CA') ? 'Yesterday'
          : new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
        const dayTotal = groups[date].reduce((s, f) => s + (f.calories || 0), 0);
        const items = groups[date].map(f => {
          const t = f.logged_at ? new Date(f.logged_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
          return `<div class="db-calorie-item">
            <div class="db-food-name">${f.food_name}</div>
            <div class="db-food-time">${t}</div>
            <div class="db-food-kcal">${f.calories} kcal</div>
            <button class="del-btn" onclick="deleteFood(${f.id})" title="Delete">✕</button>
          </div>`;
        }).join('');
        return `<div class="cal-day-group">
          <div class="cal-day-header"><span>${label}</span><span>${dayTotal} kcal</span></div>
          ${items}
        </div>`;
      }).join('');
    } else {
      calList.innerHTML = '<div class="db-hint">No food logs yet. Use the Calorie Tracker to log meals.</div>';
      _setText('dashKcalTotal', '');
    }
  }

  // ── Log count badge ───────────────────────────────────────────
  _setText('dashLogCount', rows.length + ' record' + (rows.length !== 1 ? 's' : ''));

  // ── Row 3: Log history cards ──────────────────────────────────
  const list = document.getElementById('historyList');
  if (!list) return;

  list.innerHTML = rows.map(r => {
    const d    = r.logged_at ? new Date(r.logged_at) : null;
    const day  = d ? d.getDate() : '—';
    const mon  = d ? d.toLocaleDateString('en-GB', { month: 'short' }) : '';
    const time = d ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '';

    const sc  = r.wellness_score ?? 0;
    const CR  = 2 * Math.PI * 16;
    const off = CR - (sc / 100) * CR;
    const col = sc >= 75 ? '#3a9a3a' : sc >= 50 ? '#b08010' : '#c0406a';

    const pills = [
      r.bmi        ? `<span class="db-log-pill">BMI <strong>${r.bmi}</strong></span>` : '',
      r.steps      ? `<span class="db-log-pill">Steps <strong>${r.steps.toLocaleString()}</strong></span>` : '',
      r.sleep_hrs  ? `<span class="db-log-pill">Sleep <strong>${r.sleep_hrs}h</strong></span>` : '',
      r.water_ml   ? `<span class="db-log-pill">Water <strong>${r.water_ml}ml</strong></span>` : '',
      r.heart_rate ? `<span class="db-log-pill">HR <strong>${r.heart_rate}bpm</strong></span>` : '',
    ].join('');

    return `
      <div class="db-log-card">
        <div class="db-log-date">
          <div class="db-log-day">${day}</div>
          <div class="db-log-mon">${mon}</div>
          <div class="db-log-time">${time}</div>
        </div>
        <div class="db-log-body">
          <div class="db-log-summary">${r.summary || ''}</div>
          <div class="db-log-pills">${pills}</div>
        </div>
        <div class="db-log-score-col">
          <div class="db-mini-ring">
            <svg width="44" height="44" viewBox="0 0 44 44">
              <circle cx="22" cy="22" r="16" fill="none" stroke="rgba(0,0,0,0.10)" stroke-width="5"/>
              <circle cx="22" cy="22" r="16" fill="none" stroke="${col}" stroke-width="5"
                      stroke-dasharray="${CR.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"
                      stroke-linecap="round" transform="rotate(-90 22 22)"/>
            </svg>
            <span>${sc}</span>
          </div>
          <div class="db-log-risk">${r.risk_level || ''}</div>
          <button class="del-btn" onclick="deleteHealth(${r.id})" title="Delete">✕</button>
        </div>
      </div>`;
  }).join('');
}

function _buildAdviceFromRecord(r) {
  // Generate simple readable advice bullets from stored health values
  const tips = [];
  if (r.bmi && r.bmi >= 25)   tips.push('Work towards a healthier BMI through balanced nutrition and regular movement.');
  if (r.bmi && r.bmi < 18.5)  tips.push('Consider increasing caloric intake with nutrient-dense foods to reach a healthy weight.');
  if (r.sleep_hrs && r.sleep_hrs < 7) tips.push('Aim for 7–9 hours of sleep per night for optimal recovery and metabolic health.');
  if (r.water_ml && r.water_ml < 1500) tips.push('Increase daily water intake — target at least 2 litres throughout the day.');
  if (r.steps && r.steps < 6000)  tips.push('Add a 20–30 minute walk to your daily routine to boost your step count.');
  if (r.heart_rate && r.heart_rate > 90) tips.push('Regular aerobic exercise (150 min/week) can help lower your resting heart rate.');
  if (!tips.length && r.wellness_score >= 75) tips.push('Great work — your indicators are in a healthy range. Keep up your current habits.');
  return tips;
}

function _setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) + ' ' +
         d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

// ─── TREND CHART ───────────────────────────────────────────────────────────────

function drawTrendChart(rows) {
  const canvas = document.getElementById('trendChart');
  const empty  = document.getElementById('trendEmpty');
  const badge  = document.getElementById('dashTrendBadge');

  if (!canvas) return;

  const scores = rows
    .filter(r => r.wellness_score != null)
    .slice(0, 20)
    .reverse();

  if (scores.length < 2) {
    canvas.style.display = 'none';
    if (empty) empty.style.display = '';
    return;
  }

  canvas.style.display = 'block';
  if (empty) empty.style.display = 'none';
  if (badge) badge.textContent = scores.length + ' entries';

  const dpr = window.devicePixelRatio || 1;
  const W   = canvas.offsetWidth  || 600;
  const H   = 180;
  canvas.width  = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width  = W + 'px';
  canvas.style.height = H + 'px';

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  const PAD = { top: 18, right: 20, bottom: 36, left: 36 };
  const cW  = W - PAD.left - PAD.right;
  const cH  = H - PAD.top  - PAD.bottom;

  const vals   = scores.map(r => r.wellness_score);
  const minV   = Math.max(0,   Math.min(...vals) - 10);
  const maxV   = Math.min(100, Math.max(...vals) + 10);
  const rangeV = maxV - minV || 1;

  const xPos = i => PAD.left + (i / (scores.length - 1)) * cW;
  const yPos = v => PAD.top  + cH - ((v - minV) / rangeV) * cH;

  // Grid lines
  ctx.strokeStyle = 'rgba(154,94,64,0.12)';
  ctx.lineWidth   = 1;
  [0, 25, 50, 75, 100].forEach(v => {
    if (v < minV || v > maxV) return;
    const y = yPos(v);
    ctx.beginPath(); ctx.moveTo(PAD.left, y); ctx.lineTo(PAD.left + cW, y);
    ctx.stroke();
    ctx.fillStyle = 'rgba(154,94,64,0.55)';
    ctx.font      = '10px Lato, sans-serif';
    ctx.fillText(v, PAD.left - 28, y + 4);
  });

  // Gradient fill under line
  const grad = ctx.createLinearGradient(0, PAD.top, 0, PAD.top + cH);
  grad.addColorStop(0,   'rgba(108,174,222,0.35)');
  grad.addColorStop(1,   'rgba(108,174,222,0.02)');

  ctx.beginPath();
  ctx.moveTo(xPos(0), yPos(vals[0]));
  for (let i = 1; i < vals.length; i++) {
    const x0 = xPos(i - 1), y0 = yPos(vals[i - 1]);
    const x1 = xPos(i),     y1 = yPos(vals[i]);
    const cpx = (x0 + x1) / 2;
    ctx.bezierCurveTo(cpx, y0, cpx, y1, x1, y1);
  }
  ctx.lineTo(xPos(vals.length - 1), PAD.top + cH);
  ctx.lineTo(xPos(0), PAD.top + cH);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Line
  ctx.beginPath();
  ctx.moveTo(xPos(0), yPos(vals[0]));
  for (let i = 1; i < vals.length; i++) {
    const x0 = xPos(i - 1), y0 = yPos(vals[i - 1]);
    const x1 = xPos(i),     y1 = yPos(vals[i]);
    const cpx = (x0 + x1) / 2;
    ctx.bezierCurveTo(cpx, y0, cpx, y1, x1, y1);
  }
  ctx.strokeStyle = '#6CAEDE';
  ctx.lineWidth   = 2.5;
  ctx.lineJoin    = 'round';
  ctx.stroke();

  // Dots + labels
  scores.forEach((r, i) => {
    const x = xPos(i), y = yPos(r.wellness_score);

    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fillStyle   = r.wellness_score >= 75 ? '#5a9a3a'
                    : r.wellness_score >= 50 ? '#e09030'
                    : '#c04040';
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth   = 1.5;
    ctx.stroke();

    ctx.fillStyle = 'rgba(76,48,32,0.75)';
    ctx.font      = 'bold 10px Lato, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(r.wellness_score, x, y - 10);

    // Date label every 3rd or first/last
    if (i === 0 || i === scores.length - 1 || i % 3 === 0) {
      const d = r.logged_at ? new Date(r.logged_at) : null;
      if (d) {
        const label = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
        ctx.fillStyle = 'rgba(154,94,64,0.65)';
        ctx.font      = '9px Lato, sans-serif';
        ctx.fillText(label, x, PAD.top + cH + 16);
      }
    }
  });
}

// ─── SERIAL / HEART RATE ───────────────────────────────────────────────────────
//
// Web Serial API (Chrome/Edge only).
// Readings are sent to /serial-bpm for server-side smoothing.
// The server applies rolling-median stabilization and returns:
//   { bpm, status, raw }
// Status values: "Stable reading" | "Waiting for stable signal" | "No valid sensor data"

async function connectSerial() {
  if (!('serial' in navigator)) {
    showToast('Web Serial API is not supported in this browser. Use Chrome or Edge.', 'error');
    return;
  }
  try {
    serialPort = await navigator.serial.requestPort();
    await serialPort.open({ baudRate: 9600 });
    // Small delay — Chrome sometimes needs a moment before readable stream is ready
    await new Promise(r => setTimeout(r, 500));
    if (!serialPort.readable) {
      showToast('Port açıldı ama veri akışı yok. Arduino\'yu yeniden tak.', 'error');
      return;
    }
    showToast('Serial port connected. Waiting for sensor signal…');
    readSerialLoop();
  } catch (e) {
    console.error('[SERIAL] Bağlantı hatası:', e);
    showToast('Sensör bağlanamadı: ' + e.message, 'error');
  }
}

// ── Simulation mode ───────────────────────────────────────────
// Generates realistic-looking BPM + temperature values when no
// Arduino is connected. Useful for demos and presentations.
let _simInterval = null;

function startSimulationMode() {
  if (_simInterval) return;
  showToast('Simülasyon modu başlatıldı (sensör bağlı değil)', 'info');

  let bpm  = 72;
  let temp = 36.4;

  _simInterval = setInterval(async () => {
    // Small random walk so values look like a real sensor
    bpm  = Math.min(100, Math.max(55, bpm  + (Math.random() * 4 - 2)));
    temp = Math.min(37.2, Math.max(35.8, temp + (Math.random() * 0.2 - 0.1)));

    await sendBPMToServer(Math.round(bpm));
    await sendTempToServer(parseFloat(temp.toFixed(1)));
  }, 2000);
}

function stopSimulationMode() {
  if (_simInterval) { clearInterval(_simInterval); _simInterval = null; }
}

function toggleDemoMode() {
  const btn = document.getElementById('demoModeBtn');
  if (_simInterval) {
    stopSimulationMode();
    setBPMStatus('Not connected');
    setTempStatus('Not connected');
    if (btn) { btn.textContent = 'Demo Mode'; btn.style.background = 'rgba(16,86,102,0.12)'; }
    showToast('Demo modu durduruldu.');
  } else {
    disconnectSerial();
    startSimulationMode();
    if (btn) { btn.textContent = 'Stop Demo'; btn.style.background = 'rgba(192,64,106,0.15)'; }
  }
}

async function readSerialLoop() {
  // Use getReader() directly — avoids pipeTo which leaves the stream locked
  // across reconnects.
  const textDecoder = new TextDecoder();
  serialReader = serialPort.readable.getReader();
  let buffer = '';

  try {
    while (true) {
      const { value, done } = await serialReader.read();
      if (done) break;
      buffer += textDecoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;

        // Format A: JSON {"temp":36.8,"bpm":72,"finger":1,"status":"OK",...}
        if (trimmed.startsWith('{')) {
          try {
            const obj = JSON.parse(trimmed);
            if (obj.finger === 0) {
              // No finger — show Arduino's status directly, don't hit backend with bpm=0
              setBPMStatus(obj.status || 'Finger not detected');
            } else if (obj.bpm != null && obj.bpm > 0) {
              // Finger on + valid BPM — send to backend for smoothing
              await sendBPMToServer(parseInt(obj.bpm));
            } else {
              // Finger on but no BPM yet
              setBPMStatus('Waiting for stable signal');
            }
            if (obj.temp != null && !isNaN(obj.temp)) await sendTempToServer(parseFloat(obj.temp));
          } catch (e) { /* malformed JSON, skip */ }

        // Format B: "BPM:72"
        } else if (trimmed.startsWith('BPM:')) {
          const raw = parseInt(trimmed.slice(4));
          if (!isNaN(raw)) await sendBPMToServer(raw);

        // Format C: "TEMP:36.8"
        } else if (trimmed.startsWith('TEMP:')) {
          const raw = parseFloat(trimmed.slice(5));
          if (!isNaN(raw)) await sendTempToServer(raw);

        // Format D: "SENSOR:72:36.8"
        } else if (trimmed.startsWith('SENSOR:')) {
          const parts = trimmed.slice(7).split(':');
          if (parts.length >= 2) {
            const rawBpm  = parseInt(parts[0]);
            const rawTemp = parseFloat(parts[1]);
            if (!isNaN(rawBpm) && !isNaN(rawTemp)) {
              await sendSensorToServer(rawBpm, rawTemp);
            }
          }

        // Format E: legacy plain integer (BPM only)
        } else {
          const raw = parseInt(trimmed);
          if (!isNaN(raw)) await sendBPMToServer(raw);
        }
      }
    }
  } catch (e) {
    setBPMStatus('No valid sensor data');
    setTempStatus('No valid sensor data');
  }
}

async function sendBPMToServer(rawBpm) {
  try {
    const res = await fetch(`${API}/serial-bpm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw_bpm: rawBpm }),
    });
    const data = await res.json();
    updateBPMDisplay(data.bpm, data.status);
  } catch {
    // If server is unreachable, apply simple client-side clamp
    if (rawBpm >= 30 && rawBpm <= 220) updateBPMDisplay(rawBpm, 'Waiting for stable signal');
  }
}

async function sendTempToServer(rawTemp) {
  try {
    const res = await fetch(`${API}/serial-temp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw_temp: rawTemp }),
    });
    const data = await res.json();
    updateTempDisplay(data.temp_c, data.temp_f, data.status);
  } catch {
    if (rawTemp >= 10 && rawTemp <= 50) updateTempDisplay(rawTemp, null, 'Waiting for stable signal');
  }
}

async function sendSensorToServer(rawBpm, rawTemp) {
  try {
    const res = await fetch(`${API}/serial-sensor`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw_bpm: rawBpm, raw_temp: rawTemp }),
    });
    const data = await res.json();
    if (data.bpm_result)  updateBPMDisplay(data.bpm_result.bpm, data.bpm_result.status);
    if (data.temp_result) updateTempDisplay(data.temp_result.temp_c, data.temp_result.temp_f, data.temp_result.status);
  } catch {
    if (rawBpm  >= 30  && rawBpm  <= 220) updateBPMDisplay(rawBpm, 'Waiting for stable signal');
    if (rawTemp >= 10  && rawTemp <= 50)  updateTempDisplay(rawTemp, null, 'Waiting for stable signal');
  }
}

function updateBPMDisplay(bpm, statusText) {
  // Update inline sensor display in Health Analysis panel
  const inlineVal    = document.getElementById('inlineBpm');
  const inlineSt     = document.getElementById('inlineBpmStatus');
  if (inlineVal) inlineVal.textContent = bpm != null ? bpm : '—';
  if (inlineSt)  inlineSt.textContent  = statusText || 'No valid sensor data';

  // BPM is shown in Biometric Monitor panel only

  // Update mini-chart (bpmChart may not exist in new layout — safe to skip)
  if (bpm != null) {
    bpmHistory.push(bpm);
    if (bpmHistory.length > BPM_CHART_BARS) bpmHistory.shift();
    renderBPMChart();
  }
}

function setBPMStatus(msg) {
  const el = document.getElementById('inlineBpmStatus');
  if (el) el.textContent = msg;
}

function renderBPMChart() {
  const chart = document.getElementById('bpmChart');
  if (!chart) return;
  const max   = Math.max(...bpmHistory, 100);
  const min   = Math.min(...bpmHistory, 40);
  const range = Math.max(max - min, 20);
  chart.innerHTML = bpmHistory.map(v => {
    const h = Math.round(((v - min) / range) * 56 + 8);
    return `<div class="bpm-bar" style="height:${h}px" title="${v} bpm"></div>`;
  }).join('');
}

function updateTempDisplay(tempC, tempF, statusText) {
  const inlineVal = document.getElementById('inlineTemp');
  const inlineSt  = document.getElementById('inlineTempStatus');
  if (inlineVal) inlineVal.textContent = tempC != null ? tempC.toFixed(1) : '—';
  if (inlineSt)  inlineSt.textContent  = statusText || 'No valid sensor data';

  // Auto-fill the bodyTemp input when stable
  if (statusText === 'Stable reading' && tempC != null) {
    const tempInput = document.getElementById('bodyTemp');
    if (tempInput) tempInput.value = tempC.toFixed(1);
  }

  if (tempC != null) {
    tempHistory.push(tempC);
    if (tempHistory.length > TEMP_CHART_BARS) tempHistory.shift();
    renderTempChart();
  }
}

function setTempStatus(msg) {
  const el = document.getElementById('inlineTempStatus');
  if (el) el.textContent = msg;
}

function renderTempChart() {
  const chart = document.getElementById('tempChart');
  if (!chart) return;
  const max   = Math.max(...tempHistory, 38);
  const min   = Math.min(...tempHistory, 35);
  const range = Math.max(max - min, 2);
  chart.innerHTML = tempHistory.map(v => {
    const h   = Math.round(((v - min) / range) * 56 + 8);
    const pct = (v - 35) / 5;
    const hue = Math.round(180 - pct * 150);
    return `<div class="bpm-bar temp-bar" style="height:${h}px;background:hsl(${hue},70%,52%)" title="${v.toFixed(1)} °C"></div>`;
  }).join('');
}

async function disconnectSerial() {
  stopSimulationMode();
  try {
    if (serialReader) {
      await serialReader.cancel();
      serialReader.releaseLock();
      serialReader = null;
    }
    if (serialPort) { await serialPort.close(); serialPort = null; }
  } catch { /* ignore */ }
  clearInterval(bpmPollInterval);
  await fetch(`${API}/serial-reset`, { method: 'POST' }).catch(() => {});
  setBPMStatus('Connect Arduino to auto-fill');
  setTempStatus('Connect Arduino to auto-fill');
  const iv = document.getElementById('inlineBpm');
  const it = document.getElementById('inlineTemp');
  if (iv) iv.textContent = '—';
  if (it) it.textContent = '—';
  showToast('Serial port disconnected.');
}

function openSerialConnect() {
  // Scroll to serial controls on the same page
  const sel = document.getElementById('portSelect');
  if (sel) sel.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// ─── FOOD PHOTO UPLOAD ─────────────────────────────────────────────────────────
//
// Prototype feature: uploads an image to /upload-food-photo, receives a random
// food suggestion from the server (no real CV model), then lets the user confirm
// or use the existing manual search instead.  Calories are never logged
// automatically — the user always presses a confirm button.

function handlePhotoSelected() {
  const input = document.getElementById('foodPhotoInput');
  const file  = input.files[0];
  if (!file) return;

  document.getElementById('photoFileName').textContent = file.name;

  const reader = new FileReader();
  reader.onload = e => {
    document.getElementById('photoPreview').src = e.target.result;
    document.getElementById('photoPreviewArea').style.display = '';
    document.getElementById('photoResult').style.display = 'none';
  };
  reader.readAsDataURL(file);
}

async function uploadFoodPhoto() {
  const input = document.getElementById('foodPhotoInput');
  const file  = input.files[0];
  if (!file) { showToast('Please select a photo first.'); return; }

  const btn = document.getElementById('uploadPhotoBtn');
  btn.textContent = 'Analysing…';
  btn.disabled = true;

  try {
    const formData = new FormData();
    formData.append('file', file);

    const res = await fetch(`${API}/upload-food-photo`, { method: 'POST', body: formData });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || 'Upload failed.');
    renderPhotoResult(data);
  } catch (e) {
    showToast(e.message, 'error');
  } finally {
    btn.textContent = 'Analyse Photo';
    btn.disabled = false;
  }
}

function renderPhotoResult(data) {
  const area = document.getElementById('photoResult');
  area.style.display = '';

  const hasCalories = data.prototype_calories != null;
  const badgeText   = data.is_prototype
    ? 'Prototype Suggestion <span style="font-weight:400;text-transform:none;letter-spacing:0;color:var(--c-text-muted)"> — random pick, no real AI</span>'
    : 'Claude Vision Result <span style="font-weight:400;text-transform:none;letter-spacing:0;color:var(--c-text-muted)"> — always confirm</span>';

  // Build confirm button only when we have calorie data
  let confirmBtn = '';
  if (hasCalories) {
    // Store data on a hidden element to avoid inline-onclick escaping issues
    area.dataset.label    = data.prototype_label;
    area.dataset.calories = data.prototype_calories;
    area.dataset.serving  = data.prototype_serving || '';

    confirmBtn = `
      <button class="primary" style="padding:8px 16px;font-size:0.84rem"
        onclick="_confirmFromPhotoResult()">
        Confirm &amp; Log This
      </button>
      <span style="font-size:0.82rem;color:var(--c-text-muted)">or search the correct food below</span>
    `;
  } else {
    confirmBtn = `<span style="font-size:0.86rem;color:var(--c-text-muted)">Not in food database — please search below.</span>`;
  }

  area.innerHTML = `
    <div style="padding:16px;background:rgba(120,137,44,0.07);border:1px solid var(--c-border);border-radius:var(--radius-sm)">
      <div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;letter-spacing:0.09em;color:var(--c-cinnamon);margin-bottom:8px">
        ${badgeText}
      </div>
      <div style="font-size:1.05rem;font-weight:700;color:var(--c-umber)">${data.prototype_label}</div>
      ${hasCalories ? `<div style="font-size:0.86rem;color:var(--c-text-muted);margin-bottom:14px">${data.prototype_calories} kcal &nbsp;·&nbsp; ${data.prototype_serving}</div>` : '<div style="margin-bottom:14px"></div>'}
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">${confirmBtn}</div>
      <div style="font-size:0.76rem;color:var(--c-text-muted);margin-top:10px;font-style:italic">${data.note}</div>
    </div>
  `;

  // Re-attach dataset after innerHTML wipe
  area.dataset.label    = data.prototype_label || '';
  area.dataset.calories = data.prototype_calories ?? '';
  area.dataset.serving  = data.prototype_serving || '';

  // Pre-fill the manual search so the user can pick the correct food
  const searchInput = document.getElementById('foodSearch');
  if (searchInput) {
    searchInput.value = data.prototype_label || (data.vision_raw || '');
    searchFood();
  }
}

function _confirmFromPhotoResult() {
  const area = document.getElementById('photoResult');
  const name = area.dataset.label;
  const cal  = parseInt(area.dataset.calories, 10);
  const serv = area.dataset.serving;
  if (!name || isNaN(cal)) return;
  confirmPhotoFood(name, cal, serv);
}

function confirmPhotoFood(name, calories, serving) {
  logFood(name, calories, serving);
  // Reset the upload card
  document.getElementById('photoResult').style.display       = 'none';
  document.getElementById('photoPreviewArea').style.display  = 'none';
  document.getElementById('photoFileName').textContent       = '';
  document.getElementById('foodPhotoInput').value            = '';
}

// ─── TOAST ─────────────────────────────────────────────────────────────────────

let toastTimer;
function showToast(msg, type = 'info') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.style.background = type === 'error' ? 'rgba(80,16,16,0.92)' : 'rgba(16,44,20,0.92)';
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3800);
}
