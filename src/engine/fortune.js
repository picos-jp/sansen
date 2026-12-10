// 運勢（日・週・月・年）の計算。乱数は使わない。同じ入力なら必ず同じ結果。
import { searchSunLon, siderealLon } from './astro.js';
import { localToUtc, utcToLocal, addDays, ymdKey } from './time.js';
import {
  computeBazi, dayPillar, yearMonthPillars, yearPillarOf, pillarName, tsuhen, juniun,
  relationsWithChart, currentDaiun, branchRelations, stemRelations,
} from './bazi.js';
import {
  computeJyotish, signOf, nakshatraOf, padaOf, houseFrom, taraBala, findChange, ingresses,
  dashaAt, sadeSati,
} from './jyotish.js';
import { computeKyusei, dayStar, yearStar, monthStar, readBoard, starRelation, combineBoards } from './kyusei.js';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/**
 * 出生データから3占術の命式を作る。
 * p: {y,m,d,h,mi, gender, lat, lon, tz, trueSolar}
 */
export function computeNatal(p) {
  const bazi = computeBazi(p);
  const jyotish = computeJyotish({ utcMs: bazi.utcMs, lat: p.lat, lon: p.lon });
  const kyusei = computeKyusei({ solarYear: bazi.solarYear, monthIdx: bazi.monthIdx, gender: p.gender });
  return { input: p, utcMs: bazi.utcMs, bazi, jyotish, kyusei };
}

// ---------- スコア ----------
const TSUHEN_BASE = [2, -3, 8, -2, 5, 6, -6, 5, -2, 6];
const TSUHEN_FAV = {
  身強: [-6, 8, 8, 5, -6],
  身弱: [8, -4, -3, -7, 9],
  中和: [0, 5, 5, 2, 3],
};
const JUNIUN_PTS = [6, -2, 6, 8, 7, -1, -4, -5, -3, -7, 1, 3];
const REL_PTS = { 冲: -10, 合: 7, 半会: 4, 刑: -5, 害: -4, 干合: 5, 干冲: -4 };
const POS_WEIGHT = { day: 1, month: 0.7, year: 0.4, hour: 0.4 };

export function baziScore(chart, pillar) {
  const dm = chart.dayMaster;
  const ts = tsuhen(dm, pillar.stem);
  const ju = juniun(dm, pillar.branch);
  const rel = relationsWithChart(chart, pillar);
  let pts = TSUHEN_BASE[ts] + TSUHEN_FAV[chart.strength.type][Math.floor(ts / 2)] + JUNIUN_PTS[ju];
  for (const r of rel) pts += REL_PTS[r.kind] * POS_WEIGHT[r.pos];
  return { tsuhen: ts, juniun: ju, relations: rel, score: Math.round(clamp(50 + pts * 1.5, 3, 98)) };
}

const TARA_PTS = [-6, 14, -14, 12, -10, 14, -18, 10, 12];
const MOON_HOUSE_PTS = [0, 6, -4, 8, -6, -2, 8, 8, -14, -2, 10, 12, -10];

// ゴーチャラ（月から数えた室）で吉とされる室
const GOCHARA_GOOD = {
  sun: [3, 6, 10, 11], mars: [3, 6, 11], mercury: [2, 4, 6, 8, 10, 11], venus: [1, 2, 3, 4, 5, 8, 9, 11, 12],
  jupiter: [2, 5, 7, 9, 11], saturn: [3, 6, 11], rahu: [3, 6, 10, 11], ketu: [3, 6, 10, 11],
};
const DASHA_NATURE = { jupiter: 6, venus: 6, mercury: 4, moon: 4, sun: 0, mars: -3, saturn: -4, rahu: -4, ketu: -4 };
const HOUSE_QUALITY = [0, 6, 2, 0, 5, 7, -6, 4, -8, 7, 6, 5, -7];

function dashaPts(natal, lord) {
  return DASHA_NATURE[lord] + HOUSE_QUALITY[natal.jyotish.planets[lord].house];
}

const PALACE_PTS = { N: -10, SW: -2, E: 10, SE: 12, C: 0, NW: 8, W: 8, NE: -4, S: 4 };
const STAR_REL_PTS = { 生気: 6, 比和: 4, 退気: -1, 死気: -2, 殺気: -6 };

function kyuseiScore(rb, honmei) {
  let pts = PALACE_PTS[rb.honmeiPos];
  if (rb.honmeiAnken) pts -= 14;
  if (rb.honmeiHa) pts -= 8;
  if (rb.center !== honmei) pts += STAR_REL_PTS[starRelation(honmei, rb.center)];
  return Math.round(clamp(50 + pts * 1.8, 3, 98));
}

export function totalScore(scores, weights) {
  const w = weights || { bazi: 1, jyotish: 1, kyusei: 1 };
  const sum = w.bazi + w.jyotish + w.kyusei;
  if (sum <= 0) return Math.round((scores.bazi + scores.jyotish + scores.kyusei) / 3);
  return Math.round((scores.bazi * w.bazi + scores.jyotish * w.jyotish + scores.kyusei * w.kyusei) / sum);
}

/** 5段階（4=絶好調 … 0=要注意） */
export function levelOf(score) {
  return score >= 76 ? 4 : score >= 62 ? 3 : score >= 45 ? 2 : score >= 31 ? 1 : 0;
}
export const LEVEL_NAMES = ['要注意', '慎重に', 'ふつう', '好調', '絶好調'];

/** その時点の年盤と月盤 */
function upperBoards(natal, ym) {
  const ys = yearStar(ym.solarYear);
  const { honmei, getsumei } = natal.kyusei;
  return {
    yearBoard: readBoard(ys, honmei, getsumei, ym.year.branch, '歳破'),
    monthBoard: readBoard(monthStar(ys, ym.monthIdx), honmei, getsumei, ym.month.branch, '月破'),
  };
}

// ---------- 日運 ----------
/**
 * natal: computeNatal の結果, ymd: {y,m,d}, opt: { tz（今いる場所のタイムゾーン）, weights, detail }
 */
export function dayFortune(natal, ymd, opt) {
  const tz = opt.tz;
  const noon = localToUtc(ymd.y, ymd.m, ymd.d, 12, 0, tz);

  // 四柱推命
  const pillar = dayPillar(ymd.y, ymd.m, ymd.d);
  const bz = baziScore(natal.bazi, pillar);

  // ジョーティシュ
  const moonLon = siderealLon('moon', noon);
  const nak = nakshatraOf(moonLon);
  const tara = taraBala(natal.jyotish.nakshatra, nak);
  const moonSign = signOf(moonLon);
  const moonHouse = houseFrom(natal.jyotish.moonSign, moonSign);
  const jyScore = Math.round(clamp(50 + (TARA_PTS[tara] + MOON_HOUSE_PTS[moonHouse]) * 1.6, 3, 98));
  let nakChange = null;
  if (opt.detail) {
    const d0 = localToUtc(ymd.y, ymd.m, ymd.d, 0, 0, tz);
    const f = (ms) => nakshatraOf(siderealLon('moon', ms));
    const ms = findChange(f, d0, d0 + 86400000);
    if (ms) nakChange = { ms, from: f(d0), to: f(d0 + 86400000) };
  }

  // 九星気学
  const ds = dayStar(ymd.y, ymd.m, ymd.d);
  const rb = readBoard(ds.star, natal.kyusei.honmei, natal.kyusei.getsumei, pillar.branch, '日破');
  const ksScore = kyuseiScore(rb, natal.kyusei.honmei);
  // 方位は年盤・月盤・日盤を重ねて判定する（詳細表示のときだけ）
  let combined = null;
  if (opt.detail) {
    const ym = yearMonthPillars(noon, tz);
    const { yearBoard, monthBoard } = upperBoards(natal, ym);
    combined = combineBoards([{ name: '年', rb: yearBoard }, { name: '月', rb: monthBoard }, { name: '日', rb }]);
  }

  const scores = { bazi: bz.score, jyotish: jyScore, kyusei: ksScore };
  const total = totalScore(scores, opt.weights);
  return {
    ymd, key: ymdKey(ymd), noonMs: noon, scores, total, level: levelOf(total),
    bazi: { pillar, name: pillarName(pillar), ...bz },
    jyotish: { moonLon, nak, pada: padaOf(moonLon), tara, moonSign, moonHouse, nakChange, score: jyScore },
    kyusei: { star: ds.star, yang: ds.yang, board: rb, combined, score: ksScore },
  };
}

/** start から n 日分 */
export function rangeFortune(natal, start, n, opt) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(dayFortune(natal, addDays(start, i), { ...opt, detail: false }));
  return out;
}

// ---------- 月運（節月） ----------
export function monthFortune(natal, ymd, opt) {
  const tz = opt.tz;
  const noon = localToUtc(ymd.y, ymd.m, ymd.d, 12, 0, tz);
  const ym = yearMonthPillars(noon, tz);
  const startMs = searchSunLon(315 + 30 * ym.monthIdx, noon - 33 * 86400000, 40);
  const endMs = searchSunLon(315 + 30 * (ym.monthIdx + 1), noon, 40);
  const bz = baziScore(natal.bazi, ym.month);

  const dasha = dashaAt(natal.jyotish.dasha, noon);
  const transits = ['sun', 'mars', 'venus', 'mercury'].map((g) => {
    const sign = signOf(siderealLon(g, noon));
    const fromMoon = houseFrom(natal.jyotish.moonSign, sign);
    return {
      graha: g, sign, fromMoon, fromLagna: houseFrom(natal.jyotish.lagna.sign, sign),
      good: GOCHARA_GOOD[g].includes(fromMoon),
      ingresses: ingresses(g, startMs, endMs, 1),
    };
  });
  let jp = 0;
  const W = { sun: 5, mars: 5, venus: 4, mercury: 4 };
  for (const t of transits) jp += t.good ? W[t.graha] : -W[t.graha];
  if (dasha) jp += dashaPts(natal, dasha.antar.lord) * 0.8 + dashaPts(natal, dasha.maha.lord) * 0.4;
  const jyScore = Math.round(clamp(50 + jp * 1.5, 3, 98));

  const ys = yearStar(ym.solarYear);
  const ms = monthStar(ys, ym.monthIdx);
  const rb = readBoard(ms, natal.kyusei.honmei, natal.kyusei.getsumei, ym.month.branch, '月破');
  const ksScore = kyuseiScore(rb, natal.kyusei.honmei);
  // 方位は年盤と月盤を重ねて判定する
  const yearBoard = readBoard(ys, natal.kyusei.honmei, natal.kyusei.getsumei, ym.year.branch, '歳破');
  const combined = combineBoards([{ name: '年', rb: yearBoard }, { name: '月', rb }]);

  const scores = { bazi: bz.score, jyotish: jyScore, kyusei: ksScore };
  const total = totalScore(scores, opt.weights);
  return {
    startMs, endMs, scores, total, level: levelOf(total),
    bazi: { pillar: ym.month, name: pillarName(ym.month), ...bz },
    jyotish: { dasha, transits, score: jyScore },
    kyusei: { star: ms, board: rb, combined, score: ksScore },
  };
}

// ---------- 年運（立春〜翌年の立春） ----------
export function yearFortune(natal, ymd, opt) {
  const tz = opt.tz;
  const noon = localToUtc(ymd.y, ymd.m, ymd.d, 12, 0, tz);
  const ym = yearMonthPillars(noon, tz);
  const sy = ym.solarYear;
  const startMs = searchSunLon(315, Date.UTC(sy, 0, 20), 30);
  const endMs = searchSunLon(315, Date.UTC(sy + 1, 0, 20), 30);
  const pillar = yearPillarOf(sy);
  const bz = baziScore(natal.bazi, pillar);

  const daiun = currentDaiun(natal.bazi, noon);
  let daiunRel = [];
  let bzScore = bz.score;
  if (daiun) {
    daiunRel = [
      ...branchRelations(pillar.branch, daiun.pillar.branch),
      ...stemRelations(pillar.stem, daiun.pillar.stem).map((k) => (k === '冲' ? '干冲' : k)),
    ];
    let extra = 0;
    for (const k of daiunRel) extra += REL_PTS[k] * 0.6;
    extra += (baziScore(natal.bazi, daiun.pillar).score - 50) * 0.25;
    bzScore = Math.round(clamp(bz.score + extra, 3, 98));
  }
  // 年のうちに大運が切り替わるか
  const daiunChange = natal.bazi.daiun.cycles.find((c) => c.fromMs > startMs && c.fromMs <= endMs) || null;

  // ダシャーの切替
  const dasha = dashaAt(natal.jyotish.dasha, noon);
  const changes = [];
  for (const m of natal.jyotish.dasha.list) {
    for (const a of m.antar) {
      if (a.startMs > startMs && a.startMs <= endMs) {
        changes.push({ ms: a.startMs, maha: m.lord, antar: a.lord, mahaChange: a.startMs === m.startMs });
      }
    }
  }

  const transits = ['jupiter', 'saturn', 'rahu', 'ketu'].map((g) => {
    const sign = signOf(siderealLon(g, noon));
    const fromMoon = houseFrom(natal.jyotish.moonSign, sign);
    return {
      graha: g, sign, fromMoon, fromLagna: houseFrom(natal.jyotish.lagna.sign, sign),
      good: GOCHARA_GOOD[g].includes(fromMoon),
      ingresses: ingresses(g, startMs, endMs, 2),
    };
  });
  const saturn = transits.find((t) => t.graha === 'saturn');
  const sade = sadeSati(natal.jyotish.moonSign, saturn.sign);
  let jp = 0;
  const W = { jupiter: 9, saturn: 9, rahu: 4, ketu: 3 };
  for (const t of transits) jp += t.good ? W[t.graha] : -W[t.graha];
  if (sade.active) jp -= 4;
  if (dasha) jp += dashaPts(natal, dasha.maha.lord) * 0.8 + dashaPts(natal, dasha.antar.lord) * 0.4;
  const jyScore = Math.round(clamp(50 + jp * 1.3, 3, 98));

  const ys = yearStar(sy);
  const rb = readBoard(ys, natal.kyusei.honmei, natal.kyusei.getsumei, pillar.branch, '歳破');
  const ksScore = kyuseiScore(rb, natal.kyusei.honmei);

  const scores = { bazi: bzScore, jyotish: jyScore, kyusei: ksScore };
  const total = totalScore(scores, opt.weights);
  return {
    solarYear: sy, startMs, endMs, scores, total, level: levelOf(total),
    bazi: { pillar, name: pillarName(pillar), ...bz, score: bzScore, daiun, daiunRel, daiunChange },
    jyotish: { dasha, changes, transits, sade, score: jyScore },
    kyusei: { star: ys, board: rb, score: ksScore },
  };
}

export { utcToLocal };
