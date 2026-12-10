// 三占：画面の組み立てと状態管理。保存は localStorage のみ。通信は一切しない。
import { computeNatal } from './engine/fortune.js';
import { addDays, parseYmd, ymdKey, weekday } from './engine/time.js';
import { CITIES, cityByName } from './data/cities.js';
import { GLOSSARY } from './data/glossary.js';
import { renderDay, renderWeek, renderMonth, renderYear, renderCalendar } from './ui/fortuneView.js';
import { renderNatal } from './ui/natalView.js';
import { esc, WEEK, card } from './ui/util.js';

const KEY_PROFILE = 'uranai.profile.v1';
const KEY_SETTINGS = 'uranai.settings.v1';
const DEFAULT_SETTINGS = { weights: { bazi: 1, jyotish: 1, kyusei: 1 }, chart: 'south', nowCity: '' };

function load(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

/**
 * 保存済みの出生データを読む。v1.0 は真太陽時補正の初期値が ON だったので、
 * そのとき保存したデータ（v がない）は一度だけ OFF に直す。以後は本人が選んだ値をそのまま使う。
 */
function loadProfile() {
  const p = load(KEY_PROFILE);
  if (p && p.v !== 2) {
    p.trueSolar = false;
    p.v = 2;
    save(KEY_PROFILE, p);
  }
  return p;
}

function today() {
  const n = new Date();
  return { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() };
}

const state = {
  profile: loadProfile(),
  settings: { ...DEFAULT_SETTINGS, ...(load(KEY_SETTINGS) || {}) },
  tab: 'today',
  seg: 'day',
  target: today(),
  cal: null,
  natal: null,
  natalKey: '',
  message: '',
};
state.cal = { y: state.target.y, m: state.target.m };
if (!state.profile) state.tab = 'settings';

/** 出生地の緯度・経度・タイムゾーン */
function birthPlace(p) {
  if (p.placeMode === 'manual') return { lat: +p.lat, lon: +p.lon, tz: Math.round(+p.tzHours * 60), name: `緯度${p.lat} 経度${p.lon}` };
  const c = cityByName(p.city) || cityByName('東京');
  return { lat: c.lat, lon: c.lon, tz: c.tz, name: c.name };
}

/** 今いる場所のタイムゾーン（日の区切りと月の位置の判定に使う） */
function nowTz() {
  const c = cityByName(state.settings.nowCity);
  return c ? c.tz : birthPlace(state.profile).tz;
}

function natal() {
  const p = state.profile;
  const key = JSON.stringify(p);
  if (state.natalKey !== key) {
    const d = parseYmd(p.date);
    const [h, mi] = p.time.split(':').map(Number);
    const place = birthPlace(p);
    state.natal = computeNatal({ ...d, h, mi, gender: p.gender, lat: place.lat, lon: place.lon, tz: place.tz, trueSolar: !!p.trueSolar });
    state.natalKey = key;
  }
  return state.natal;
}

// ---------- 画面 ----------
const $app = document.getElementById('app');

function targetLabel() {
  const t = state.target;
  return `${t.y}年${t.m}月${t.d}日（${WEEK[weekday(t)]}）`;
}

function todayView() {
  const ctx = { natal: natal(), target: state.target, tz: nowTz(), opt: { tz: nowTz(), weights: state.settings.weights } };
  const segs = [['day', '日'], ['week', '週'], ['month', '月'], ['year', '年']];
  const body = { day: renderDay, week: renderWeek, month: renderMonth, year: renderYear }[state.seg](ctx);
  return `<div class="datebar">
      <button type="button" class="nav-btn" data-shift="-1" aria-label="前へ">‹</button>
      <label class="date-label">${targetLabel()}<input type="date" id="pick" value="${ymdKey(state.target)}" aria-label="日付を選ぶ"></label>
      <button type="button" class="nav-btn" data-shift="1" aria-label="次へ">›</button>
      <button type="button" class="ghost ${ymdKey(state.target) === ymdKey(today()) ? 'is-today' : ''}" data-today>今日</button>
    </div>
    <div class="seg" role="tablist">${segs.map(([k, n]) => `<button type="button" role="tab" aria-selected="${state.seg === k}" data-seg="${k}" class="${state.seg === k ? 'on' : ''}">${n}</button>`).join('')}</div>
    ${body}`;
}

function calendarView() {
  const ctx = { natal: natal(), opt: { tz: nowTz(), weights: state.settings.weights } };
  return renderCalendar(ctx, state.cal, ymdKey(today()));
}

function natalView() {
  const p = state.profile;
  const place = birthPlace(p);
  const line = `${p.date.replaceAll('-', '/')} ${p.time} 生まれ・${p.gender === 'm' ? '男性' : '女性'}・${esc(place.name)}`;
  return renderNatal(natal(), Date.now(), place.tz, state.settings.chart, line);
}

function citySelect(id, value, withSame) {
  const groups = [...new Set(CITIES.map((c) => c.group))];
  let s = `<select id="${id}" name="${id}">`;
  if (withSame) s += `<option value="" ${value ? '' : 'selected'}>出生地と同じ</option>`;
  for (const g of groups) {
    s += `<optgroup label="${g}">${CITIES.filter((c) => c.group === g).map((c) => `<option ${c.name === value ? 'selected' : ''}>${c.name}</option>`).join('')}</optgroup>`;
  }
  return `${s}</select>`;
}

function settingsView() {
  const first = !state.profile;
  const p = state.profile || { date: '', time: '', gender: '', placeMode: 'city', city: '東京', lat: '', lon: '', tzHours: 9, trueSolar: false };
  const w = state.settings.weights;
  const sum = w.bazi + w.jyotish + w.kyusei || 1;
  const pct = (v) => Math.round(v / sum * 100);
  const manual = p.placeMode === 'manual';
  return `${first ? `<section class="card welcome"><h1>三占</h1><p class="yomi">さんせん</p><p>四柱推命・ジョーティシュ・九星気学の3つで、日・週・月・年の運勢を出します。</p>
      <p>はじめに出生データを入れてください。データはこの端末のブラウザにだけ保存され、どこにも送信されません。</p></section>` : ''}
    ${state.message ? `<p class="msg" role="status">${state.message}</p>` : ''}
    <form id="profile" class="card" novalidate>
      <h2>出生データ</h2>
      <label class="fld"><span>生年月日</span><input type="date" name="date" value="${esc(p.date)}" min="1800-01-01" max="2200-12-31" required></label>
      <label class="fld"><span>出生時刻（分まで）</span><input type="time" name="time" value="${esc(p.time)}" required></label>
      <fieldset class="fld"><legend>性別（大運の順行・逆行に使います）</legend>
        <label class="radio"><input type="radio" name="gender" value="m" ${p.gender === 'm' ? 'checked' : ''}> 男性</label>
        <label class="radio"><input type="radio" name="gender" value="f" ${p.gender === 'f' ? 'checked' : ''}> 女性</label></fieldset>
      <fieldset class="fld"><legend>出生地</legend>
        <label class="radio"><input type="radio" name="placeMode" value="city" ${manual ? '' : 'checked'}> 都市から選ぶ</label>
        <label class="radio"><input type="radio" name="placeMode" value="manual" ${manual ? 'checked' : ''}> 緯度・経度を入力</label></fieldset>
      <div id="place-city" ${manual ? 'hidden' : ''}><label class="fld"><span>都市</span>${citySelect('city', p.city, false)}</label></div>
      <div id="place-manual" ${manual ? '' : 'hidden'}>
        <label class="fld"><span>緯度（北緯が＋、南緯が−）</span><input type="number" name="lat" step="0.0001" min="-66" max="66" value="${esc(p.lat)}" inputmode="decimal"></label>
        <label class="fld"><span>経度（東経が＋、西経が−）</span><input type="number" name="lon" step="0.0001" min="-180" max="180" value="${esc(p.lon)}" inputmode="decimal"></label>
        <label class="fld"><span>タイムゾーン（UTC からの時間。日本は 9）</span><input type="number" name="tzHours" step="0.25" min="-12" max="14" value="${esc(p.tzHours)}" inputmode="decimal"></label>
        <p class="cap">手入力の場合、夏時間は自動で判定しません。夏時間中の出生なら、その分を足した値を入れてください。</p>
      </div>
      <label class="switch"><input type="checkbox" name="trueSolar" ${p.trueSolar ? 'checked' : ''}><span>四柱推命の真太陽時補正（出生地の経度と均時差で時刻を補正）<small class="blk">既定は OFF。一般的な占いサイトと同じく標準時のまま時柱を出します。ON にすると時柱（まれに日柱）が変わることがあります。</small></span></label>
      <button type="submit" class="primary">${first ? '保存して占う' : '出生データを保存'}</button>
    </form>
    <form id="prefs" class="card">
      <h2>表示と計算の設定</h2>
      <label class="fld"><span>今いる場所（日の区切りに使うタイムゾーン）</span>${citySelect('nowCity', state.settings.nowCity, true)}</label>
      <h3>総合スコアの重み</h3>
      ${[['bazi', '四柱推命'], ['jyotish', 'ジョーティシュ'], ['kyusei', '九星気学']].map(([k, n]) => `<label class="fld range-f"><span>${n} <b id="w-${k}">${pct(w[k])}%</b></span><input type="range" name="${k}" min="0" max="10" step="1" value="${Math.round(w[k] / Math.max(w.bazi, w.jyotish, w.kyusei, 0.0001) * 10)}"></label>`).join('')}
      <p class="cap">既定は3つとも同じ重み（各 1/3）。つまみを動かすとすぐ反映されます。</p>
      <button type="button" class="ghost wide" data-reset-weights>重みを既定に戻す</button>
    </form>
    <section class="card"><h2>データ</h2>
      <p>保存しているのは出生データと設定だけです。保存先はこのブラウザの localStorage で、外部には一切送信しません。</p>
      <button type="button" class="danger" data-erase>データをすべて消去</button></section>
    <p class="about">三占 v1.0 ／ 天文計算：astronomy-engine（MIT）／ 完全オフライン動作</p>`;
}

function render() {
  if (!state.profile) state.tab = 'settings';
  let html = '';
  try {
    html = { today: todayView, calendar: calendarView, natal: natalView, settings: settingsView }[state.tab]();
  } catch (e) {
    html = card('計算できませんでした', `<p>出生データを確認してください。</p><p class="cap">${esc(e && e.message)}</p>`);
  }
  $app.innerHTML = html;
  document.querySelectorAll('#tabbar button').forEach((b) => {
    const on = b.dataset.tab === state.tab;
    b.classList.toggle('on', on);
    b.setAttribute('aria-current', on ? 'page' : 'false');
    b.disabled = !state.profile && b.dataset.tab !== 'settings';
  });
  state.message = '';
}

function go(tab) {
  state.tab = tab;
  render();
  window.scrollTo(0, 0);
}

function shift(n) {
  const t = state.target;
  if (state.seg === 'day') state.target = addDays(t, n);
  else if (state.seg === 'week') state.target = addDays(t, 7 * n);
  else if (state.seg === 'month') {
    const m0 = t.m - 1 + n;
    const y = t.y + Math.floor(m0 / 12);
    const m = ((m0 % 12) + 12) % 12 + 1;
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    state.target = { y, m, d: Math.min(t.d, last) };
  } else {
    const last = new Date(Date.UTC(t.y + n, t.m, 0)).getUTCDate();
    state.target = { y: t.y + n, m: t.m, d: Math.min(t.d, last) };
  }
  render();
}

// ---------- 用語の説明 ----------
const $tip = document.getElementById('tip');
function showTip(btn) {
  const key = btn.dataset.term;
  $tip.innerHTML = `<b>${esc(key)}</b><p>${esc(GLOSSARY[key] || '')}</p>`;
  $tip.hidden = false;
  const r = btn.getBoundingClientRect();
  const w = Math.min(320, window.innerWidth - 24);
  $tip.style.width = `${w}px`;
  let left = r.left + r.width / 2 - w / 2;
  left = Math.max(12, Math.min(left, window.innerWidth - w - 12));
  $tip.style.left = `${left}px`;
  const h = $tip.offsetHeight;
  const top = r.top - h - 8 > 8 ? r.top - h - 8 : r.bottom + 8;
  $tip.style.top = `${top + window.scrollY}px`;
}
function hideTip() { $tip.hidden = true; }

// ---------- 操作 ----------
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-term],[data-tab],[data-seg],[data-shift],[data-today],[data-goto],[data-cal],[data-chart],[data-erase],[data-reset-weights]');
  if (!t) { hideTip(); return; }
  const d = t.dataset;
  if (d.term !== undefined) { e.preventDefault(); showTip(t); return; }
  hideTip();
  if (d.tab) go(d.tab);
  else if (d.seg) { state.seg = d.seg; render(); }
  else if (d.shift) shift(+d.shift);
  else if (d.today !== undefined) { state.target = today(); render(); }
  else if (d.goto) { state.target = parseYmd(d.goto); state.seg = 'day'; go('today'); }
  else if (d.cal !== undefined) {
    if (d.cal === '0') { const n = today(); state.cal = { y: n.y, m: n.m }; } else {
      const m0 = state.cal.m - 1 + +d.cal;
      state.cal = { y: state.cal.y + Math.floor(m0 / 12), m: ((m0 % 12) + 12) % 12 + 1 };
    }
    render();
  } else if (d.chart) { state.settings.chart = d.chart; save(KEY_SETTINGS, state.settings); render(); }
  else if (d.resetWeights !== undefined) {
    state.settings.weights = { bazi: 1, jyotish: 1, kyusei: 1 };
    save(KEY_SETTINGS, state.settings);
    state.message = '重みを既定（各 1/3）に戻しました。';
    render();
  } else if (d.erase !== undefined) {
    if (window.confirm('出生データと設定をすべて消去します。よろしいですか？')) {
      try { localStorage.removeItem(KEY_PROFILE); localStorage.removeItem(KEY_SETTINGS); } catch { /* 何もしない */ }
      state.profile = null;
      state.settings = { ...DEFAULT_SETTINGS, weights: { ...DEFAULT_SETTINGS.weights } };
      state.natalKey = '';
      state.message = 'データを消去しました。';
      go('settings');
    }
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') hideTip();
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('g[data-goto]')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
});
window.addEventListener('scroll', hideTip, { passive: true });

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'pick' && t.value) { state.target = parseYmd(t.value); render(); return; }
  if (t.name === 'placeMode') {
    document.getElementById('place-city').hidden = t.value !== 'city';
    document.getElementById('place-manual').hidden = t.value !== 'manual';
    return;
  }
  if (t.name === 'nowCity') { state.settings.nowCity = t.value; save(KEY_SETTINGS, state.settings); }
});

document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.type !== 'range' || !t.form || t.form.id !== 'prefs') return;
  const f = t.form;
  const w = { bazi: +f.bazi.value, jyotish: +f.jyotish.value, kyusei: +f.kyusei.value };
  const sum = w.bazi + w.jyotish + w.kyusei;
  state.settings.weights = sum > 0 ? w : { bazi: 1, jyotish: 1, kyusei: 1 };
  save(KEY_SETTINGS, state.settings);
  for (const k of ['bazi', 'jyotish', 'kyusei']) {
    document.getElementById(`w-${k}`).textContent = `${sum > 0 ? Math.round(w[k] / sum * 100) : 33}%`;
  }
});

document.addEventListener('submit', (e) => {
  if (e.target.id !== 'profile') return;
  e.preventDefault();
  const f = e.target;
  const p = {
    v: 2, date: f.date.value, time: f.time.value, gender: f.gender.value, placeMode: f.placeMode.value,
    city: f.city.value, lat: f.lat.value, lon: f.lon.value, tzHours: f.tzHours.value, trueSolar: f.trueSolar.checked,
  };
  const errors = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date)) errors.push('生年月日を入れてください');
  if (!/^\d{2}:\d{2}/.test(p.time)) errors.push('出生時刻を入れてください');
  if (!p.gender) errors.push('性別を選んでください');
  if (p.placeMode === 'manual') {
    const lat = parseFloat(p.lat);
    const lon = parseFloat(p.lon);
    const tz = parseFloat(p.tzHours);
    if (!(lat >= -66 && lat <= 66)) errors.push('緯度は −66〜66 の数で入れてください');
    if (!(lon >= -180 && lon <= 180)) errors.push('経度は −180〜180 の数で入れてください');
    if (!(tz >= -12 && tz <= 14)) errors.push('タイムゾーンは −12〜14 の数で入れてください');
  }
  if (errors.length) {
    state.message = `${errors.join('。')}。`;
    const keep = state.profile;
    state.profile = keep;
    document.querySelector('.msg')?.remove();
    f.insertAdjacentHTML('beforebegin', `<p class="msg err" role="alert">${esc(state.message)}</p>`);
    state.message = '';
    window.scrollTo(0, 0);
    return;
  }
  p.time = p.time.slice(0, 5);
  state.profile = p;
  state.natalKey = '';
  if (!save(KEY_PROFILE, p)) state.message = 'このブラウザでは保存できませんでした（次に開くと入力し直しになります）。';
  state.target = today();
  state.seg = 'day';
  go('today');
});

render();

