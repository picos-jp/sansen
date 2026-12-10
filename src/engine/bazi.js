// 四柱推命の計算
import { sunLon, searchSunLon, trueSolarTime, norm360 } from './astro.js';
import { localToUtc, utcToLocal, jdn } from './time.js';

export const STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
export const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
export const ELEMENTS = ['木', '火', '土', '金', '水'];
export const TSUHEN = ['比肩', '劫財', '食神', '傷官', '偏財', '正財', '偏官', '正官', '偏印', '印綬'];
export const JUNIUN = ['長生', '沐浴', '冠帯', '建禄', '帝旺', '衰', '病', '死', '墓', '絶', '胎', '養'];
export const ZODIAC_ANIMALS = ['ね', 'うし', 'とら', 'う', 'たつ', 'み', 'うま', 'ひつじ', 'さる', 'とり', 'いぬ', 'い'];

export const stemElement = (s) => Math.floor(s / 2);
export const stemYang = (s) => s % 2 === 0;
const BRANCH_ELEMENT = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4];
export const branchElement = (b) => BRANCH_ELEMENT[b];

// 蔵干 [余気, 中気, 本気]（null はなし）
const H = (...a) => a.map((c) => (c ? STEMS.indexOf(c) : null));
export const HIDDEN = [
  H('壬', null, '癸'), H('癸', '辛', '己'), H('戊', '丙', '甲'), H('甲', null, '乙'),
  H('乙', '癸', '戊'), H('戊', '庚', '丙'), H('丙', '己', '丁'), H('丁', '乙', '己'),
  H('戊', '壬', '庚'), H('庚', null, '辛'), H('辛', '丁', '戊'), H('戊', '甲', '壬'),
];
export const mainHidden = (b) => HIDDEN[b][2];

/** 通変星：日主 dm から見た干 s */
export function tsuhen(dm, s) {
  const diff = (stemElement(s) - stemElement(dm) + 5) % 5;
  const same = stemYang(s) === stemYang(dm);
  return diff * 2 + (same ? 0 : 1);
}

// 十二運：長生の支（陽干は順、陰干は逆）
const CHOSEI = [11, 6, 2, 9, 2, 9, 5, 0, 8, 3];
export function juniun(stem, branch) {
  return stemYang(stem) ? (branch - CHOSEI[stem] + 12) % 12 : (CHOSEI[stem] - branch + 12) % 12;
}

/** 六十干支の添字（0=甲子）から干・支 */
export const pillarFromIndex = (i) => ({ stem: i % 10, branch: i % 12, index: i });
export function pillarIndex(stem, branch) {
  for (let i = 0; i < 60; i++) if (i % 10 === stem && i % 12 === branch) return i;
  return -1;
}
export const pillarName = (p) => STEMS[p.stem] + BRANCHES[p.branch];

/** 暦日の日柱 */
export function dayPillar(y, m, d) {
  return pillarFromIndex((jdn(y, m, d) + 49) % 60);
}

/** その瞬間の節月（0=寅月 … 11=丑月） */
export function monthIndexAt(utcMs) {
  return Math.floor(norm360(sunLon(utcMs) - 315) / 30);
}

/** その瞬間の「立春で切り替わる年」。localYear / localMonth は現地の暦 */
export function solarYearAt(utcMs, tz) {
  const l = utcToLocal(utcMs, tz);
  const lon = sunLon(utcMs);
  return l.m <= 2 && lon >= 255 && lon < 315 ? l.y - 1 : l.y;
}

export function yearPillarOf(solarYear) {
  return pillarFromIndex((((solarYear - 4) % 60) + 60) % 60);
}

export function monthPillarOf(yearStem, monthIdx) {
  const branch = (monthIdx + 2) % 12;
  const stem = (((yearStem % 5) * 2 + 2) + monthIdx) % 10;
  return { stem, branch, index: pillarIndex(stem, branch) };
}

/** 年柱・月柱（瞬間で決まる） */
export function yearMonthPillars(utcMs, tz) {
  const sy = solarYearAt(utcMs, tz);
  const year = yearPillarOf(sy);
  const mi = monthIndexAt(utcMs);
  return { solarYear: sy, monthIdx: mi, year, month: monthPillarOf(year.stem, mi) };
}

/** 時柱。hour は 0〜23。23時台は翌日の干で子の刻を立てる（日柱は変えない） */
export function hourPillar(dayStem, hour) {
  const branch = Math.floor((hour + 1) / 2) % 12;
  const ds = hour >= 23 ? (dayStem + 1) % 10 : dayStem;
  const stem = ((ds % 5) * 2 + branch) % 10;
  return { stem, branch, index: pillarIndex(stem, branch) };
}

// ---- 干支の関係 ----
const RIKUGO = [[0, 1], [2, 11], [3, 10], [4, 9], [5, 8], [6, 7]];
const GAI = [[0, 7], [1, 6], [2, 5], [3, 4], [8, 11], [9, 10]];
const KEI = [[2, 5], [5, 8], [2, 8], [1, 10], [10, 7], [1, 7], [0, 3]];
const JIKEI = [4, 6, 9, 11];
const SANGO = [[8, 0, 4], [11, 3, 7], [2, 6, 10], [5, 9, 1]];
const pairIn = (list, a, b) => list.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

/** 支 a と支 b の関係（冲・合・半会・刑・害） */
export function branchRelations(a, b) {
  const r = [];
  if ((a + 6) % 12 === b) r.push('冲');
  if (pairIn(RIKUGO, a, b)) r.push('合');
  if (a !== b && SANGO.some((g) => g.includes(a) && g.includes(b))) r.push('半会');
  if (pairIn(KEI, a, b)) r.push('刑');
  if (a === b && JIKEI.includes(a)) r.push('刑');
  if (pairIn(GAI, a, b)) r.push('害');
  return r;
}
/** 干 a と干 b の関係（干合・冲） */
export function stemRelations(a, b) {
  const r = [];
  if (a !== b && a % 5 === b % 5) r.push('干合');
  if (a < 8 && b < 8 && Math.abs(a - b) === 6) r.push('冲');
  return r;
}

const POS_NAMES = { year: '年柱', month: '月柱', day: '日柱', hour: '時柱' };

/** ある干支（流日・流月・流年・大運）と命式の関係 */
export function relationsWithChart(chart, pillar) {
  const out = [];
  for (const key of ['year', 'month', 'day', 'hour']) {
    const p = chart.pillars[key];
    for (const kind of branchRelations(pillar.branch, p.branch)) out.push({ pos: key, posName: POS_NAMES[key], kind, target: 'branch' });
    for (const kind of stemRelations(pillar.stem, p.stem)) out.push({ pos: key, posName: POS_NAMES[key], kind: kind === '冲' ? '干冲' : kind, target: 'stem' });
  }
  return out;
}

/** 五行の強さと身強・身弱 */
function analyseStrength(pillars) {
  const el = [0, 0, 0, 0, 0];
  const dm = pillars.day.stem;
  const dmEl = stemElement(dm);
  let support = 0;
  let total = 0;
  const add = (stem, w, countForStrength = true) => {
    const e = stemElement(stem);
    el[e] += w;
    if (!countForStrength) return;
    total += w;
    if (e === dmEl || (e + 1) % 5 === dmEl) support += w;
  };
  for (const key of ['year', 'month', 'day', 'hour']) {
    const p = pillars[key];
    add(p.stem, 1, key !== 'day');
    const mult = key === 'month' ? 2 : 1;
    const [yo, chu, hon] = HIDDEN[p.branch];
    if (yo !== null) add(yo, 0.3 * mult);
    if (chu !== null) add(chu, 0.5 * mult);
    add(hon, 1 * mult);
  }
  const ratio = support / total;
  const type = ratio >= 0.55 ? '身強' : ratio <= 0.42 ? '身弱' : '中和';
  return { elements: el, ratio, type };
}

/**
 * 命式を作る。
 * birth: {y,m,d,h,mi}（現地の壁時計）, tz, lon（東経を正）, gender 'm'|'f', trueSolar（真太陽時補正）
 */
export function computeBazi({ y, m, d, h, mi, tz, lon, gender, trueSolar }) {
  const utcMs = localToUtc(y, m, d, h, mi, tz);
  const ym = yearMonthPillars(utcMs, tz);

  // 日柱・時柱に使う壁時計
  let wall = { y, m, d, h, mi };
  let solar = null;
  if (trueSolar) {
    const t = trueSolarTime(utcMs, lon);
    const w = new Date(Math.round(t.wallMs / 1000) * 1000);
    wall = { y: w.getUTCFullYear(), m: w.getUTCMonth() + 1, d: w.getUTCDate(), h: w.getUTCHours(), mi: w.getUTCMinutes() };
    const off = utcToLocal(utcMs, tz).offsetMin;
    solar = { wall, eotMin: t.eotMin, lonMin: t.lonMin - off, totalMin: t.lonMin - off + t.eotMin };
  }
  const day = dayPillar(wall.y, wall.m, wall.d);
  const hour = hourPillar(day.stem, wall.h);
  const pillars = { year: ym.year, month: ym.month, day, hour };
  const dm = day.stem;

  const detail = {};
  for (const key of ['year', 'month', 'day', 'hour']) {
    const p = pillars[key];
    detail[key] = {
      name: pillarName(p),
      stemTsuhen: key === 'day' ? null : tsuhen(dm, p.stem),
      hidden: HIDDEN[p.branch],
      hiddenTsuhen: HIDDEN[p.branch].map((s) => (s === null ? null : tsuhen(dm, s))),
      juniun: juniun(dm, p.branch),
    };
  }

  // 大運
  const forward = stemYang(ym.year.stem) === (gender === 'm');
  const mIdx = ym.monthIdx;
  const prevSetsu = searchSunLon(315 + 30 * mIdx, utcMs - 33 * 86400000, 40);
  const nextSetsu = searchSunLon(315 + 30 * (mIdx + 1), utcMs, 40);
  const diffDays = (forward ? nextSetsu - utcMs : utcMs - prevSetsu) / 86400000;
  const startAge = diffDays / 3; // 3日＝1年
  const startYears = Math.floor(startAge);
  const startMonths = Math.floor((startAge - startYears) * 12);
  const YEAR_MS = 365.2422 * 86400000;
  const cycles = [];
  for (let i = 0; i < 10; i++) {
    const idx = (((ym.month.index + (forward ? i + 1 : -(i + 1))) % 60) + 60) % 60;
    const p = pillarFromIndex(idx);
    const fromMs = utcMs + (startAge + i * 10) * YEAR_MS;
    cycles.push({
      pillar: p, name: pillarName(p), age: startAge + i * 10,
      fromMs, toMs: fromMs + 10 * YEAR_MS,
      tsuhen: tsuhen(dm, p.stem), juniun: juniun(dm, p.branch),
    });
  }

  return {
    utcMs, solarYear: ym.solarYear, monthIdx: mIdx, pillars, detail, dayMaster: dm, solar,
    strength: analyseStrength(pillars),
    daiun: { forward, startAge, startYears, startMonths, prevSetsu, nextSetsu, cycles },
  };
}

/** その時点の大運 */
export function currentDaiun(chart, utcMs) {
  return chart.daiun.cycles.find((c) => utcMs >= c.fromMs && utcMs < c.toMs) || null;
}
