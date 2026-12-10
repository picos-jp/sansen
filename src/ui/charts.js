// SVG の図（ゲージ・折れ線・レーダー・ラーシチャート・九星盤）
import { RASHI, GRAHAS, GRAHA_ABBR } from '../engine/jyotish.js';
import { STAR_SHORT, DIR_JA } from '../engine/kyusei.js';
import { ELEMENTS } from '../engine/bazi.js';
import { LEVEL_NAMES, levelOf } from '../engine/fortune.js';

export const LEVEL_COLORS = ['#c2566b', '#b98a5e', '#7f8fc9', '#c9b46a', '#f0d48a'];

/** 円形ゲージ */
export function gauge(score, size = 132, label = '') {
  const r = size / 2 - 9;
  const c = 2 * Math.PI * r;
  const lv = levelOf(score);
  const col = LEVEL_COLORS[lv];
  return `<svg class="gauge" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="スコア ${score}点 ${LEVEL_NAMES[lv]}">
  <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#273056" stroke-width="7"/>
  <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${col}" stroke-width="7" stroke-linecap="round"
    stroke-dasharray="${(c * score / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
  <text x="50%" y="${size / 2 + (label ? 2 : 10)}" text-anchor="middle" class="gauge-num" style="font-size:${size * 0.3}px">${score}</text>
  ${label ? `<text x="50%" y="${size / 2 + size * 0.2}" text-anchor="middle" class="gauge-label" fill="${col}">${label}</text>` : ''}
</svg>`;
}

export function miniGauge(score, name) {
  const lv = levelOf(score);
  return `<div class="mini"><div class="mini-bar"><span style="width:${score}%;background:${LEVEL_COLORS[lv]}"></span></div><div class="mini-row"><span>${name}</span><b>${score}</b></div></div>`;
}

/** 7日分の折れ線。days: [{label, sub, total, key}] */
export function lineChart(days, bestIdx, worstIdx) {
  const W = 340, H = 190, L = 30, R = 14, T = 22, B = 40;
  const x = (i) => L + 20 + (W - L - R - 40) * i / (days.length - 1);
  const y = (v) => T + (H - T - B) * (1 - v / 100);
  let grid = '';
  for (const v of [0, 25, 50, 75, 100]) {
    grid += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#273056" stroke-width="1"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="ax">${v}</text>`;
  }
  const pts = days.map((d, i) => `${x(i).toFixed(1)},${y(d.total).toFixed(1)}`).join(' ');
  let dots = '';
  days.forEach((d, i) => {
    const hi = i === bestIdx ? 'best' : i === worstIdx ? 'worst' : '';
    dots += `<g class="pt ${hi}" data-goto="${d.key}" tabindex="0" role="button" aria-label="${d.label} ${d.total}点">
      <rect x="${x(i) - 22}" y="${T - 14}" width="44" height="${H - T + 12}" fill="transparent"/>
      <circle cx="${x(i)}" cy="${y(d.total)}" r="${hi ? 6.5 : 4.5}"/>
      <text x="${x(i)}" y="${y(d.total) - 11}" text-anchor="middle" class="val">${d.total}</text>
      <text x="${x(i)}" y="${H - 20}" text-anchor="middle" class="ax day">${d.label}</text>
      <text x="${x(i)}" y="${H - 5}" text-anchor="middle" class="ax ${d.subClass || ''}">${d.sub}</text></g>`;
  });
  return `<svg class="line" viewBox="0 0 ${W} ${H}" role="img" aria-label="7日間の総合スコア">${grid}<polyline points="${pts}" fill="none" stroke="#d9b56a" stroke-width="2"/>${dots}</svg>`;
}

/** 五行のレーダーチャート */
export function radar(values) {
  const S = 220, cx = S / 2, cy = S / 2 + 6, R = 78;
  const max = Math.max(...values, 1);
  const pt = (i, r) => {
    const a = (-90 + i * 72) * Math.PI / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  };
  let g = '';
  for (const k of [0.25, 0.5, 0.75, 1]) g += `<polygon points="${[0, 1, 2, 3, 4].map((i) => pt(i, R * k).map((v) => v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="#273056"/>`;
  const colors = ['#7fc48a', '#e0796a', '#d9b56a', '#d5d8e6', '#7fa8e0'];
  let lab = '';
  values.forEach((v, i) => {
    const [ax, ay] = pt(i, R);
    g += `<line x1="${cx}" y1="${cy}" x2="${ax.toFixed(1)}" y2="${ay.toFixed(1)}" stroke="#273056"/>`;
    const [lx, ly] = pt(i, R + 20);
    lab += `<text x="${lx.toFixed(1)}" y="${(ly + 5).toFixed(1)}" text-anchor="middle" fill="${colors[i]}" class="rad-l">${ELEMENTS[i]} ${v.toFixed(1)}</text>`;
  });
  const poly = values.map((v, i) => pt(i, R * v / max).map((n) => n.toFixed(1)).join(',')).join(' ');
  return `<svg class="radar" viewBox="0 0 ${S} ${S + 10}" role="img" aria-label="五行バランス">${g}<polygon points="${poly}" fill="rgba(217,181,106,.28)" stroke="#d9b56a" stroke-width="2"/>${lab}</svg>`;
}

function planetsBySign(j) {
  const by = Array.from({ length: 12 }, () => []);
  for (const g of GRAHAS) by[j.planets[g].sign].push(GRAHA_ABBR[g] + (j.planets[g].retro && g !== 'rahu' && g !== 'ketu' ? 'ᴿ' : ''));
  return by;
}

/** 南インド式（星座が固定。魚座が左上、時計回り） */
export function southChart(j) {
  const C = 80, S = C * 4;
  const pos = [[1, 0], [2, 0], [3, 0], [3, 1], [3, 2], [3, 3], [2, 3], [1, 3], [0, 3], [0, 2], [0, 1], [0, 0]];
  const by = planetsBySign(j);
  let s = '';
  pos.forEach(([cx, cy], sign) => {
    const x = cx * C, y = cy * C;
    const lag = sign === j.lagna.sign;
    s += `<rect x="${x}" y="${y}" width="${C}" height="${C}" fill="${lag ? 'rgba(217,181,106,.13)' : 'none'}" stroke="#4a5382"/>`;
    if (lag) s += `<line x1="${x}" y1="${y + 18}" x2="${x + 18}" y2="${y}" stroke="#d9b56a" stroke-width="1.5"/>`;
    s += `<text x="${x + C - 5}" y="${y + 14}" text-anchor="end" class="ch-sign">${RASHI[sign]}</text>`;
    if (lag) s += `<text x="${x + 6}" y="${y + 30}" class="ch-lag">ラグナ</text>`;
    const items = by[sign];
    const rows = [items.slice(0, 3).join(' '), items.slice(3, 6).join(' '), items.slice(6).join(' ')].filter(Boolean);
    rows.forEach((row, i) => { s += `<text x="${x + C / 2}" y="${y + 48 + i * 17}" text-anchor="middle" class="ch-pl">${row}</text>`; });
  });
  s += `<text x="${S / 2}" y="${S / 2 - 4}" text-anchor="middle" class="ch-title">ラーシチャート</text><text x="${S / 2}" y="${S / 2 + 16}" text-anchor="middle" class="ch-sub">南インド式</text>`;
  return `<svg class="rashi" viewBox="-1 -1 ${S + 2} ${S + 2}" role="img" aria-label="ラーシチャート（南インド式）">${s}</svg>`;
}

/** 北インド式（室が固定。上の菱形が第1室、反時計回り） */
export function northChart(j) {
  const S = 320, h = S / 2, q = S / 4, e = S / 8;
  const centers = [[h, q], [q, e], [e, q], [q, h], [e, 3 * q], [q, 7 * e], [h, 3 * q], [3 * q, 7 * e], [7 * e, 3 * q], [3 * q, h], [7 * e, q], [3 * q, e]];
  const by = planetsBySign(j);
  let s = `<rect x="0" y="0" width="${S}" height="${S}" fill="none" stroke="#4a5382"/>
  <line x1="0" y1="0" x2="${S}" y2="${S}" stroke="#4a5382"/><line x1="${S}" y1="0" x2="0" y2="${S}" stroke="#4a5382"/>
  <polygon points="${h},0 ${S},${h} ${h},${S} 0,${h}" fill="none" stroke="#4a5382"/>
  <polygon points="${h},0 ${3 * q},${q} ${h},${h} ${q},${q}" fill="rgba(217,181,106,.13)" stroke="none"/>`;
  centers.forEach(([x, y], i) => {
    const sign = (j.lagna.sign + i) % 12;
    const items = by[sign];
    const big = [0, 3, 6, 9].includes(i);
    const per = big ? 3 : 2;
    const rows = [];
    for (let k = 0; k < items.length; k += per) rows.push(items.slice(k, k + per).join(' '));
    s += `<text x="${x}" y="${y - (rows.length ? 8 + (rows.length - 1) * 7 : -4)}" text-anchor="middle" class="ch-sign">${RASHI[sign]}${i === 0 ? '・ラグナ' : ''}</text>`;
    rows.forEach((row, k) => { s += `<text x="${x}" y="${y + 10 - (rows.length - 1) * 7 + k * 15}" text-anchor="middle" class="ch-pl sm">${row}</text>`; });
  });
  return `<svg class="rashi" viewBox="-1 -1 ${S + 2} ${S + 2}" role="img" aria-label="ラーシチャート（北インド式）">${s}</svg>`;
}

/** 九星盤（気学の慣例で南が上） */
export function kyuseiBoard(rb, honmei, combined) {
  if (combined) return layeredBoard(rb, honmei, combined);
  const layout = [['SE', 'S', 'SW'], ['E', 'C', 'W'], ['NE', 'N', 'NW']];
  const goodBy = {};
  for (const g of rb.good) goodBy[g.dir] = g.level;
  let s = '<div class="board" role="img" aria-label="九星盤（南が上）">';
  for (const row of layout) {
    for (const d of row) {
      const star = rb.cells[d];
      const marks = d === 'C' ? [] : rb.marks[d];
      const cls = ['cell'];
      if (d !== 'C' && marks.length) cls.push('bad');
      if (goodBy[d]) cls.push(goodBy[d] === '最大吉方' ? 'best' : 'good');
      if (star === honmei) cls.push('me');
      s += `<div class="${cls.join(' ')}"><span class="dir">${DIR_JA[d]}</span><span class="star">${STAR_SHORT[star]}</span>`;
      if (star === honmei) s += '<span class="tag me-tag">本命星</span>';
      if (goodBy[d]) s += `<span class="tag ok">${goodBy[d]}</span>`;
      for (const m of marks) s += `<span class="tag ng">${m}</span>`;
      s += '</div>';
    }
  }
  return `${s}</div>`;
}

/** 上位の盤（年盤・月盤）の凶殺を重ねた九星盤。星の並びは主の盤のもの */
function layeredBoard(rb, honmei, combined) {
  const layout = [['SE', 'S', 'SW'], ['E', 'C', 'W'], ['NE', 'N', 'NW']];
  let s = `<div class="board layered" role="img" aria-label="九星盤（南が上。${combined.layers.join('・')}の盤を重ねて判定）">`;
  for (const row of layout) {
    for (const d of row) {
      const star = rb.cells[d];
      const info = d === 'C' ? { marks: [], tier: 0 } : combined.dirs[d];
      const cls = ['cell'];
      if (info.marks.length) cls.push('bad');
      if (info.tier) cls.push(info.full ? 'best' : 'good');
      if (star === honmei) cls.push('me');
      s += `<div class="${cls.join(' ')}"><span class="dir">${DIR_JA[d]}</span><span class="star">${STAR_SHORT[star]}</span>`;
      if (star === honmei) s += '<span class="tag me-tag">本命星</span>';
      if (info.tier) s += `<span class="tag ok">${info.label}</span>${info.level === '最大吉方' ? '<span class="tag ok2">最大吉方</span>' : ''}`;
      for (const m of info.marks) s += `<span class="tag ng ${m.own ? '' : 'upper'}">${m.own ? '' : `<i>${m.layer}</i>`}${m.mark}</span>`;
      s += '</div>';
    }
  }
  return `${s}</div>`;
}
