// 九星気学の計算
import { solarTerms } from './astro.js';
import { jdn, utcToLocal } from './time.js';

export const STARS = ['', '一白水星', '二黒土星', '三碧木星', '四緑木星', '五黄土星', '六白金星', '七赤金星', '八白土星', '九紫火星'];
export const STAR_SHORT = ['', '一白', '二黒', '三碧', '四緑', '五黄', '六白', '七赤', '八白', '九紫'];
// 五行 0木 1火 2土 3金 4水
export const STAR_ELEMENT = [null, 4, 2, 0, 0, 2, 3, 3, 2, 1];

export const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const DIR_JA = { N: '北', NE: '北東', E: '東', SE: '南東', S: '南', SW: '南西', W: '西', NW: '北西', C: '中央' };
export const PALACE = { N: '坎宮', NE: '艮宮', E: '震宮', SE: '巽宮', S: '離宮', SW: '坤宮', W: '兌宮', NW: '乾宮', C: '中宮' };
const OPPOSITE = { N: 'S', NE: 'SW', E: 'W', SE: 'NW', S: 'N', SW: 'NE', W: 'E', NW: 'SE' };
// 中宮の星に足す数（飛泊の順：中→乾→兌→艮→離→坎→坤→震→巽）
const OFFSET = { NW: 1, W: 2, NE: 3, S: 4, N: 5, SW: 6, E: 7, SE: 8 };
// 十二支の方位
const BRANCH_DIR = ['N', 'NE', 'NE', 'E', 'SE', 'SE', 'S', 'SW', 'SW', 'W', 'NW', 'NW'];
// 各宮の定位の星（傾斜の表示用）
const HOME_STAR = { N: 1, SW: 2, E: 3, SE: 4, C: 5, NW: 6, W: 7, NE: 8, S: 9 };

const wrap9 = (n) => ((((n - 1) % 9) + 9) % 9) + 1;

/** 年家九星（立春で切り替わる年） */
export function yearStar(solarYear) {
  return wrap9(11 - (((solarYear % 9) + 9) % 9));
}

/** 月家九星。monthIdx は 0=寅月 … 11=丑月 */
export function monthStar(yStar, monthIdx) {
  const first = [1, 4, 7].includes(yStar) ? 8 : [3, 6, 9].includes(yStar) ? 5 : 2;
  return wrap9(first - monthIdx);
}

/** 盤：中宮の星から各方位の星を出す */
export function board(center) {
  const cells = { C: center };
  for (const d of DIRS) cells[d] = wrap9(center + OFFSET[d]);
  return cells;
}

export function dirOfStar(cells, star) {
  for (const k of Object.keys(cells)) if (cells[k] === star) return k;
  return null;
}

// ---- 日家九星（陽遁・陰遁） ----
const JST = 540;
const solsticeCache = new Map();

/** 至（冬至・夏至）に最も近い甲子の日の JDN */
function nearestKoshi(solsticeMs) {
  const l = utcToLocal(solsticeMs, JST);
  const s = jdn(l.y, l.m, l.d);
  const r = (s + 49) % 60;
  return r < 30 ? s - r : s + (60 - r); // ちょうど甲午が至の日なら後ろの甲子（＝その甲午で閏）
}

/** year 年の切替点。[{jdn, yang, star}] 前年の冬至から翌年の夏至まで */
function switches(year) {
  let r = solsticeCache.get(year);
  if (r) return r;
  const anchors = [];
  for (let y = year - 2; y <= year + 1; y++) {
    const t = solarTerms(y);
    anchors.push({ a: nearestKoshi(t[11]), yang: false }); // 夏至 → 陰遁
    anchors.push({ a: nearestKoshi(t[23]), yang: true }); // 冬至 → 陽遁
  }
  r = [];
  for (let i = 1; i < anchors.length; i++) {
    const gap = anchors[i].a - anchors[i - 1].a;
    if (gap >= 240) {
      // 九星の閏：30日前の甲午の日から切り替える（陰遁は三碧、陽遁は七赤から）
      r.push({ jdn: anchors[i].a - 30, yang: anchors[i].yang, star: anchors[i].yang ? 7 : 3, leap: true });
    } else {
      r.push({ jdn: anchors[i].a, yang: anchors[i].yang, star: anchors[i].yang ? 1 : 9, leap: false });
    }
  }
  solsticeCache.set(year, r);
  return r;
}

/** 暦日の日家九星と陽遁・陰遁 */
export function dayStar(y, m, d) {
  const j = jdn(y, m, d);
  const sw = switches(y);
  let cur = sw[0];
  for (const s of sw) if (s.jdn <= j) cur = s;
  const n = j - cur.jdn;
  return { star: wrap9(cur.yang ? cur.star + n : cur.star - n), yang: cur.yang, switchJdn: cur.jdn, leap: cur.leap };
}

export function daySwitches(year) {
  return switches(year);
}

// ---- 吉凶方位 ----
/** 相性のよい星（相生・比和。自分と五黄は除く） */
export function luckyStars(star) {
  const e = STAR_ELEMENT[star];
  const out = [];
  for (let s = 1; s <= 9; s++) {
    if (s === star || s === 5) continue;
    const se = STAR_ELEMENT[s];
    if (se === e || (se + 1) % 5 === e || (e + 1) % 5 === se) out.push(s);
  }
  return out;
}

/** 星同士の関係：'比和' | '生気'（相手が自分を生む）| '退気'（自分が相手を生む）| '死気'（自分が剋す）| '殺気'（相手が剋す） */
export function starRelation(self, other) {
  const a = STAR_ELEMENT[self];
  const b = STAR_ELEMENT[other];
  if (a === b) return '比和';
  if ((b + 1) % 5 === a) return '生気';
  if ((a + 1) % 5 === b) return '退気';
  if ((a + 2) % 5 === b) return '死気';
  return '殺気';
}

/**
 * 盤を読む。center=中宮の星, honmei=本命星, getsumei=月命星, branch=その年・月・日の十二支, haName=破の名前
 */
export function readBoard(center, honmei, getsumei, branch, haName) {
  const cells = board(center);
  const marks = {};
  for (const d of DIRS) marks[d] = [];
  const goou = dirOfStar(cells, 5);
  if (goou !== 'C') {
    marks[goou].push('五黄殺');
    marks[OPPOSITE[goou]].push('暗剣殺');
  }
  const ha = OPPOSITE[BRANCH_DIR[branch]];
  marks[ha].push(haName);
  const hPos = dirOfStar(cells, honmei);
  if (hPos !== 'C') {
    marks[hPos].push('本命殺');
    marks[OPPOSITE[hPos]].push('本命的殺');
  }
  const mine = luckyStars(honmei);
  const both = mine.filter((s) => luckyStars(getsumei).includes(s) && s !== getsumei);
  const good = [];
  for (const d of DIRS) {
    if (marks[d].length) continue;
    const s = cells[d];
    if (both.includes(s)) good.push({ dir: d, star: s, level: '最大吉方' });
    else if (mine.includes(s)) good.push({ dir: d, star: s, level: '吉方' });
  }
  const bad = DIRS.filter((d) => marks[d].length).map((d) => ({ dir: d, star: cells[d], marks: marks[d] }));
  return {
    center, cells, marks, good, bad,
    honmeiPos: hPos,
    honmeiAnken: hPos !== 'C' && marks[hPos].includes('暗剣殺'),
    honmeiGoou: hPos !== 'C' && marks[hPos].includes('五黄殺'),
    honmeiHa: hPos !== 'C' && marks[hPos].includes(haName),
  };
}

/** 傾斜：月命星を中宮に置いた盤で本命星がいる宮 */
export function keisha(honmei, getsumei, gender) {
  if (honmei === getsumei) {
    const same = { 1: 'S', 2: 'NW', 3: 'SE', 4: 'E', 5: gender === 'm' ? 'W' : 'NW', 6: 'SW', 7: 'NE', 8: 'W', 9: 'N' };
    const dir = same[honmei];
    return { dir, palace: PALACE[dir], star: HOME_STAR[dir], special: true };
  }
  const dir = dirOfStar(board(getsumei), honmei);
  return { dir, palace: PALACE[dir], star: HOME_STAR[dir], special: false };
}

/** 本命星・月命星・傾斜 */
export function computeKyusei({ solarYear, monthIdx, gender }) {
  const honmei = yearStar(solarYear);
  const getsumei = monthStar(honmei, monthIdx);
  return { honmei, getsumei, keisha: keisha(honmei, getsumei, gender), lucky: luckyStars(honmei) };
}

/**
 * 盤を重ねて方位を判定する。layers は上位から順（例：年盤→月盤→日盤）で、最後が主の盤。
 *  - どれか1つの盤でも凶殺がかかる方位は凶（どの盤の凶殺かを持つ）
 *  - 吉は主の盤で吉、かつ他の盤に凶殺がない方位。tier は主の盤から上位へ連続して吉の盤の数
 *    （tier が盤の数と同じなら、すべての盤で吉）
 * layers: [{ name: '年' | '月' | '日', rb: readBoard の結果 }]
 */
export function combineBoards(layers) {
  const main = layers[layers.length - 1];
  const dirs = {};
  const good = [];
  const bad = [];
  for (const d of DIRS) {
    const marks = [];
    for (const l of layers) for (const m of l.rb.marks[d]) marks.push({ layer: l.name, mark: m, own: l === main });
    const goodIn = layers.map((l) => l.rb.good.find((g) => g.dir === d) || null);
    const info = { marks, tier: 0, level: null, label: null };
    if (marks.length) {
      bad.push({ dir: d, star: main.rb.cells[d], marks });
    } else if (goodIn[goodIn.length - 1]) {
      let n = 0;
      for (let i = layers.length - 1; i >= 0 && goodIn[i]; i--) n++;
      const names = layers.slice(layers.length - n).map((l) => l.name).join('');
      info.tier = n;
      info.full = n === layers.length;
      info.level = goodIn[goodIn.length - 1].level;
      info.label = n === 1 ? `${names}のみ吉` : `${names}とも吉`;
      good.push({ dir: d, star: main.rb.cells[d], level: info.level, tier: n, full: info.full, label: info.label });
    }
    dirs[d] = info;
  }
  good.sort((a, b) => b.tier - a.tier || (a.level === '最大吉方' ? -1 : 1) - (b.level === '最大吉方' ? -1 : 1));
  return { layers: layers.map((l) => l.name), dirs, good, bad };
}
