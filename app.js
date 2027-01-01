/* Odomet PWA: data lokal (localStorage), offline-first */
(() => {
'use strict';

const KEY = 'bb_data_v1';
const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const rp = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const pad = n => String(n).padStart(2, '0');
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; };
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

/* ---------- state ---------- */
let state = load();
let activeVehicleId = state.activeVehicleId || null;
let editingVehicleId = null;

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return seed();
    const d = JSON.parse(raw);
    if (!d || !Array.isArray(d.vehicles)) return seed();
    return d;
  } catch { return seed(); }
}
function save() {
  state.activeVehicleId = activeVehicleId;
  localStorage.setItem(KEY, JSON.stringify(state));
}
function seed() {
  const vid = uid();
  return {
    vehicles: [{ id: vid, name: 'Hatchback', type: 'mobil', color: '#3b82f6',
      unit: 'km/L', odoStart: 78700, createdAt: Date.now() }],
    fills: [
      { id: uid(), vehicleId: vid, date: '2026-05-01', odo: 78700, qty: 30, priceTotal: 390000, full: true, note: 'Isi pertama' },
      { id: uid(), vehicleId: vid, date: '2026-05-15', odo: 79020, qty: 28.5, priceTotal: 370500, full: true, note: '' },
      { id: uid(), vehicleId: vid, date: '2026-05-29', odo: 79340, qty: 28.5, priceTotal: 370500, full: true, note: '' }
    ],
    activeVehicleId: vid
  };
}

/* ---------- helpers ---------- */
const vehicleById = id => state.vehicles.find(v => v.id === id) || null;
const fillsOf = id => state.fills.filter(f => f.vehicleId === id).sort((a, b) => a.odo - b.odo || a.date.localeCompare(b.date));

/* Efisiensi full-to-full: jarak sejak pengisian penuh sebelumnya / qty pengisian ini */
function efficiencyList(vid) {
  const list = fillsOf(vid);
  const out = [];
  let lastFull = null;
  for (const f of list) {
    if (f.full && lastFull) {
      const dist = +f.odo - +lastFull.odo;
      const q = +f.qty;
      if (dist > 0 && q > 0) out.push({ id: f.id, date: f.date, odo: +f.odo, eff: dist / q, dist, qty: q, cost: +f.priceTotal || 0 });
    }
    if (f.full) lastFull = f;
  }
  return out;
}
function latestEff(vid) { const e = efficiencyList(vid); return e.length ? e[e.length - 1].eff : null; }
function avgEff(vid) {
  const e = efficiencyList(vid);
  if (!e.length) return null;
  const d = e.reduce((s, x) => s + x.dist, 0), q = e.reduce((s, x) => s + x.qty, 0);
  return q ? d / q : null;
}
function costPerKm(vid) {
  const list = fillsOf(vid);
  if (list.length < 2) return null;
  const a = list[0], b = list[list.length - 1];
  const dist = +b.odo - +a.odo;
  if (dist <= 0) return null;
  const spend = list.slice(1).reduce((s, f) => s + (+f.priceTotal || 0), 0);
  return spend / dist;
}
function qtyUnitLabel(v) { return v && v.unit === 'km/kWh' ? 'kWh' : 'L'; }

/* ---------- render: garage ---------- */
function renderGarage() {
  const box = $('#vehicle-list');
  box.innerHTML = '';
  $('#garage-empty').hidden = state.vehicles.length > 0;
  for (const v of state.vehicles) {
    const eff = latestEff(v.id), cpk = costPerKm(v.id);
    const el = document.createElement('div');
    el.className = 'card veh';
    el.innerHTML = `
      <div class="swatch" style="background:${v.color || '#3b82f6'}"></div>
      <div class="info">
        <b>${esc(v.name)}</b>
        <small>${esc(v.type)} · ${state.fills.filter(f => f.vehicleId === v.id).length} catatan · ${v.unit || 'km/L'}</small>
        ${cpk != null ? `<small>Rp${nf2.format(cpk).replace(/\./g, '.')}/km</small>` : ''}
      </div>
      <div class="metric">
        <b>${eff != null ? nf2.format(eff) : '–'}</b>
        <small>${eff != null ? (v.unit || 'km/L') : 'belum ada data'}</small>
      </div>
      <button class="icon-btn edit-veh" title="Edit" aria-label="Edit">✎</button>
      <button class="icon-btn del-veh" title="Hapus" aria-label="Hapus">🗑</button>`;
    el.querySelector('.info').addEventListener('click', () => { activeVehicleId = v.id; save(); goto('dash'); });
    el.querySelector('.edit-veh').addEventListener('click', e => { e.stopPropagation(); openEditVehicle(v.id); });
    el.querySelector('.del-veh').addEventListener('click', e => { e.stopPropagation(); deleteVehicle(v.id); });
    box.appendChild(el);
  }
}

/* ---------- render: dash ---------- */
function renderDash() {
  const v = vehicleById(activeVehicleId);
  if (!v) { goto('garage'); return; }
  $('#dash-title').textContent = v.name;
  const list = fillsOf(v.id);
  const odoNow = list.length ? +list[list.length - 1].odo : (+v.odoStart || 0);
  const eff = latestEff(v.id), avg = avgEff(v.id), cpk = costPerKm(v.id);
  const effs = efficiencyList(v.id);
  const best = effs.length ? Math.max(...effs.map(e => e.eff)) : null;
  $('#dash-sub').textContent = `${odoNow.toLocaleString('id-ID')} km · ${list.length} catatan`;

  const stats = [
    ['Odometer', `${nf.format(odoNow)} km`, ''],
    ['Tangki terakhir', eff != null ? `${nf2.format(eff)} ${v.unit || 'km/L'}` : '–', eff != null ? 'good' : ''],
    ['Rata-rata', avg != null ? `${nf2.format(avg)} ${v.unit || 'km/L'}` : '–', ''],
    ['Biaya per km', cpk != null ? `${rp.format(cpk)}/km` : '–', cpk != null ? 'good' : ''],
    ['Terbaik', best != null ? `${nf2.format(best)} ${v.unit || 'km/L'}` : '–', ''],
    ['Total biaya', rp.format(list.reduce((s, f) => s + (+f.priceTotal || 0), 0)), '']
  ];
  $('#stats').innerHTML = stats.map(([k, val, cls]) =>
    `<div class="stat"><span>${k}</span><b class="${cls}">${esc(val)}</b></div>`).join('');

  $('#chart-unit').textContent = v.unit || 'km/L';
  drawChart(effs);
  $('#chart-note').textContent = effs.length ? 'Setiap batang = satu tangki penuh (full-to-full).' : 'Isi penuh minimal 2x untuk melihat efisiensi.';

  /* tabel */
  const tbody = $('#fill-table tbody');
  tbody.innerHTML = '';
  $('#fill-empty').hidden = list.length > 0;
  $('#fill-count').textContent = list.length ? `${list.length} entri` : '';
  const byId = new Map(effs.map(e => [e.id, e.eff]));
  [...list].reverse().forEach(f => {
    const e = byId.get(f.id);
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${f.date}</td>
      <td>${nf.format(+f.odo)}</td>
      <td>${nf2.format(+f.qty)} ${qtyUnitLabel(v)}</td>
      <td>${f.priceTotal ? rp.format(+f.priceTotal) : '–'}</td>
      <td class="${e ? 'eff' : ''}">${e ? nf2.format(e) : '–'}</td>
      <td><button class="del" aria-label="Hapus">🗑</button></td>`;
    tr.querySelector('.del').addEventListener('click', () => {
      if (!confirm(`Hapus catatan ${f.date}?`)) return;
      state.fills = state.fills.filter(x => x.id !== f.id);
      save(); renderDash(); renderGarage();
      toast('Catatan dihapus');
    });
    tbody.appendChild(tr);
  });
}

/* ---------- chart (canvas 2D, tanpa library) ---------- */
function drawChart(data) {
  const cv = $('#chart');
  const dpr = window.devicePixelRatio || 1;
  const w = cv.clientWidth || 340, h = 220;
  cv.width = w * dpr; cv.height = h * dpr;
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const css = getComputedStyle(document.documentElement);
  const grid = css.getPropertyValue('--line').trim() || '#26313d';
  const muted = css.getPropertyValue('--muted').trim() || '#8b98a8';
  const accent = '#3b82f6', accent2 = '#22d3ee';

  if (!data.length) {
    ctx.fillStyle = muted; ctx.font = '13px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Belum ada data efisiensi', w / 2, h / 2);
    return;
  }
  const padL = 34, padR = 10, padT = 16, padB = 26;
  const plotW = w - padL - padR, plotH = h - padT - padB;
  const vals = data.map(d => d.eff);
  let min = Math.min(...vals), max = Math.max(...vals);
  if (max - min < 1) { min = Math.max(0, min - 1); max = max + 1; }
  const pad = (max - min) * 0.15; min = Math.max(0, min - pad); max += pad;
  const step = (max - min) / 4;

  /* grid + label y */
  ctx.font = '10px sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  for (let i = 0; i <= 4; i++) {
    const y = padT + plotH - (plotH * i / 4);
    ctx.strokeStyle = grid; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
    ctx.fillStyle = muted;
    ctx.fillText(nf.format(min + step * i), padL - 6, y);
  }

  /* bars */
  const gap = Math.max(3, plotW / data.length * 0.18);
  const bw = Math.max(4, plotW / data.length - gap);
  data.forEach((d, i) => {
    const x = padL + i * (bw + gap) + gap / 2;
    const bh = Math.max(2, ((d.eff - min) / (max - min)) * plotH);
    const y = padT + plotH - bh;
    const g = ctx.createLinearGradient(0, y, 0, padT + plotH);
    g.addColorStop(0, accent2); g.addColorStop(1, accent);
    ctx.fillStyle = g;
    const r = Math.min(5, bw / 2);
    ctx.beginPath();
    ctx.moveTo(x, padT + plotH);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.lineTo(x + bw - r, y);
    ctx.quadraticCurveTo(x + bw, y, x + bw, y + r);
    ctx.lineTo(x + bw, padT + plotH);
    ctx.closePath(); ctx.fill();
  });

  /* x labels (maks 6) */
  ctx.fillStyle = muted; ctx.font = '9px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  const every = Math.ceil(data.length / 6);
  data.forEach((d, i) => {
    if (i % every !== 0 && i !== data.length - 1) return;
    const x = padL + i * (bw + gap) + gap / 2 + bw / 2;
    ctx.fillText((d.date || '').slice(5), x, padT + plotH + 6);
  });
}

/* ---------- pengaturan ---------- */
function renderSettings() {
  const box = $('#settings-vehicles');
  box.innerHTML = '';
  for (const v of state.vehicles) {
    const el = document.createElement('div');
    el.className = 'card veh';
    el.innerHTML = `
      <div class="swatch" style="background:${v.color || '#3b82f6'}"></div>
      <div class="info"><b>${esc(v.name)}</b><small>${esc(v.type)} · ${v.unit || 'km/L'}</small></div>
      <div class="metric"><b>${vehicleById(activeVehicleId)?.id === v.id ? '✓' : ''}</b><small>aktif</small></div>`;
    el.addEventListener('click', () => { activeVehicleId = v.id; save(); renderSettings(); renderGarage(); toast(`Aktif: ${v.name}`); });
    box.appendChild(el);
  }
}

/* ---------- navigation ---------- */
function goto(page) {
  $$('.page').forEach(p => p.hidden = p.id !== `page-${page}`);
  $$('.tabbar .tab').forEach(t => t.classList.toggle('active', t.dataset.page === page));
  if (page === 'garage') renderGarage();
  if (page === 'dash') renderDash();
  if (page === 'settings') renderSettings();
  window.scrollTo(0, 0);
}
$$('.tabbar .tab').forEach(t => t.addEventListener('click', () => goto(t.dataset.page)));
$('#btn-settings').addEventListener('click', () => goto('settings'));

/* ---------- sheets ---------- */
function openSheet(id) { $(id).hidden = false; }
function closeSheet(id) { $(id).hidden = true; }
$$('.sheet-backdrop').forEach(b => {
  b.addEventListener('click', e => { if (e.target === b) b.hidden = true; });
  b.querySelectorAll('.close').forEach(x => x.addEventListener('click', () => b.hidden = true));
});

/* kendaraan */
$('#btn-add-vehicle').addEventListener('click', () => {
  editingVehicleId = null;
  $('#veh-sheet-title').textContent = 'Tambah kendaraan';
  $('#form-vehicle').reset();
  openSheet('#sheet-vehicle');
});

function openEditVehicle(vid) {
  const v = vehicleById(vid);
  if (!v) return;
  editingVehicleId = vid;
  $('#veh-sheet-title').textContent = 'Edit kendaraan';
  const f = $('#form-vehicle');
  f.reset();
  f.name.value = v.name || '';
  f.type.value = v.type || 'mobil';
  f.color.value = v.color || '#3b82f6';
  f.unit.value = v.unit || 'km/L';
  f.odoStart.value = v.odoStart || '';
  openSheet('#sheet-vehicle');
}

function deleteVehicle(vid) {
  const v = vehicleById(vid);
  if (!v) return;
  const fillCount = state.fills.filter(f => f.vehicleId === vid).length;
  const msg = `Hapus kendaraan "${v.name}"?\n\n${fillCount > 0 ? `${fillCount} catatan pengisian juga akan dihapus.` : 'Semua catatan pengisian untuk kendaraan ini akan dihapus.'}`;
  if (!confirm(msg)) return;
  state.vehicles = state.vehicles.filter(x => x.id !== vid);
  state.fills = state.fills.filter(f => f.vehicleId !== vid);
  if (activeVehicleId === vid) activeVehicleId = state.vehicles[0]?.id || null;
  save();
  goto(activeVehicleId ? 'dash' : 'garage');
  toast('Kendaraan dihapus');
}

$('#form-vehicle').addEventListener('submit', e => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const v = {
    id: editingVehicleId || uid(),
    name: String(fd.get('name') || '').trim() || 'Kendaraan',
    type: String(fd.get('type') || 'mobil'),
    color: String(fd.get('color') || '#3b82f6'),
    unit: String(fd.get('unit') || 'km/L'),
    odoStart: Number(fd.get('odoStart')) || 0,
    createdAt: Date.now()
  };
  if (editingVehicleId) {
    state.vehicles = state.vehicles.map(x => x.id === v.id ? v : x);
  } else {
    state.vehicles.push(v);
    activeVehicleId = v.id;
  }
  const wasEdit = !!editingVehicleId;
  save(); closeSheet('#sheet-vehicle'); editingVehicleId = null; goto('garage');
  toast(wasEdit ? 'Kendaraan diperbarui' : 'Kendaraan ditambahkan');
});

/* pengisian */
$('#btn-add-fill').addEventListener('click', () => {
  const v = vehicleById(activeVehicleId);
  if (!v) return;
  const f = $('#form-fill');
  f.reset();
  f.date.value = todayISO();
  const list = fillsOf(v.id);
  f.odo.value = list.length ? +list[list.length - 1].odo : (+v.odoStart || '');
  $('#qty-unit-label').textContent = `(${qtyUnitLabel(v)})`;
  openSheet('#sheet-fill');
});
$('#form-fill').addEventListener('submit', e => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const rec = {
    id: uid(), vehicleId: activeVehicleId,
    date: String(fd.get('date') || todayISO()),
    odo: Number(fd.get('odo')) || 0,
    qty: Number(fd.get('qty')) || 0,
    priceTotal: Number(fd.get('priceTotal')) || 0,
    full: fd.get('full') === 'on',
    note: String(fd.get('note') || '').trim()
  };
  if (rec.qty <= 0) { toast('Jumlah harus > 0'); return; }
  if (rec.odo <= 0) { toast('Odometer harus > 0'); return; }
  state.fills.push(rec);
  save(); closeSheet('#sheet-fill'); renderDash();
  toast('Pengisian dicatat');
});

/* ---------- export / import / reset ---------- */
$('#btn-export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `odomet-${todayISO()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  toast('Data diekspor');
});
$('#btn-import').addEventListener('click', () => $('#file-import').click());
$('#file-import').addEventListener('change', async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const d = JSON.parse(await file.text());
    if (!d || !Array.isArray(d.vehicles) || !Array.isArray(d.fills)) throw new Error('format');
    state = d;
    activeVehicleId = d.activeVehicleId || d.vehicles[0]?.id || null;
    save(); goto('garage'); toast('Data diimpor');
  } catch { toast('File tidak valid'); }
  e.target.value = '';
});
$('#btn-reset').addEventListener('click', () => {
  if (!confirm('Hapus SEMUA kendaraan dan catatan? Tindakan ini tidak bisa dibatalkan.')) return;
  localStorage.removeItem(KEY);
  state = seed(); activeVehicleId = state.activeVehicleId;
  save(); goto('garage'); toast('Data direset');
});

/* ---------- util ---------- */
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.hidden = true, 2200);
}

/* ---------- boot ---------- */
if (!activeVehicleId || !vehicleById(activeVehicleId)) activeVehicleId = state.vehicles[0]?.id || null;
save();
goto(activeVehicleId ? 'dash' : 'garage');
window.addEventListener('resize', () => { if (!$('#page-dash').hidden) drawChart(efficiencyList(activeVehicleId)); });

/* service worker */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
})();
