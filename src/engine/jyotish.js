// インド占星術（ジョーティシュ）の計算。ラヒリ・アヤナムシャ、ホールサイン。
import { siderealLon, ascendantSidereal, isRetrograde, norm360 } from './astro.js';

export const RASHI = ['牡羊', '牡牛', '双子', '蟹', '獅子', '乙女', '天秤', '蠍', '射手', '山羊', '水瓶', '魚'];
export const RASHI_SKT = ['メーシャ', 'ヴリシャバ', 'ミトゥナ', 'カルカ', 'シンハ', 'カニヤー', 'トゥラー', 'ヴリシュチカ', 'ダヌ', 'マカラ', 'クンバ', 'ミーナ'];
export const NAKSHATRA = [
  'アシュヴィニー', 'バラニー', 'クリッティカー', 'ローヒニー', 'ムリガシラー', 'アールドラー', 'プナルヴァス',
  'プシュヤ', 'アーシュレーシャー', 'マガー', 'プールヴァ・パールグニー', 'ウッタラ・パールグニー', 'ハスタ',
  'チトラー', 'スヴァーティー', 'ヴィシャーカー', 'アヌラーダー', 'ジェーシュター', 'ムーラ',
  'プールヴァ・アーシャーダー', 'ウッタラ・アーシャーダー', 'シュラヴァナ', 'ダニシュター', 'シャタビシャー',
  'プールヴァ・バードラパダー', 'ウッタラ・バードラパダー', 'レーヴァティー',
];
export const GRAHAS = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu'];
export const GRAHA_JA = { sun: '太陽', moon: '月', mars: '火星', mercury: '水星', jupiter: '木星', venus: '金星', saturn: '土星', rahu: 'ラーフ', ketu: 'ケートゥ' };
export const GRAHA_ABBR = { sun: '日', moon: '月', mars: '火', mercury: '水', jupiter: '木', venus: '金', saturn: '土', rahu: 'ラ', ketu: 'ケ' };
export const TARA = ['ジャンマ', 'サンパット', 'ヴィパット', 'クシェーマ', 'プラティヤック', 'サーダナ', 'ナイダナ', 'ミトラ', 'パラマ・ミトラ'];

// ヴィムショッタリ・ダシャー（アシュヴィニーから順）
export const DASHA_ORDER = ['ketu', 'venus', 'sun', 'moon', 'mars', 'rahu', 'jupiter', 'saturn', 'mercury'];
export const DASHA_YEARS = { ketu: 7, venus: 20, sun: 6, moon: 10, mars: 7, rahu: 18, jupiter: 16, saturn: 19, mercury: 17 };
const DASHA_YEAR_MS = 365.25 * 86400000;
const NAK = 360 / 27;

export const signOf = (lon) => Math.floor(norm360(lon) / 30);
export const nakshatraOf = (lon) => Math.floor(norm360(lon) / NAK);
export const padaOf = (lon) => Math.floor((norm360(lon) % NAK) / (NAK / 4)) + 1;
/** from から数えて to が何番目か（1〜12） */
export const houseFrom = (fromSign, toSign) => ((toSign - fromSign + 12) % 12) + 1;

/** その瞬間の9惑星のサイデリアル位置 */
export function positionsAt(utcMs) {
  const out = {};
  for (const g of GRAHAS) {
    const lon = siderealLon(g, utcMs);
    out[g] = { lon, sign: signOf(lon), deg: lon % 30, nak: nakshatraOf(lon), pada: padaOf(lon), retro: isRetrograde(g, utcMs) };
  }
  return out;
}

/** ヴィムショッタリ・ダシャー（マハーダシャーとアンタルダシャー） */
export function vimshottari(moonLon, birthMs) {
  const nak = nakshatraOf(moonLon);
  const frac = (norm360(moonLon) % NAK) / NAK;
  const first = nak % 9;
  let start = birthMs - frac * DASHA_YEARS[DASHA_ORDER[first]] * DASHA_YEAR_MS;
  const list = [];
  for (let i = 0; i < 12; i++) {
    const lord = DASHA_ORDER[(first + i) % 9];
    const years = DASHA_YEARS[lord];
    const end = start + years * DASHA_YEAR_MS;
    const antar = [];
    let s = start;
    for (let j = 0; j < 9; j++) {
      const sub = DASHA_ORDER[(DASHA_ORDER.indexOf(lord) + j) % 9];
      const e = s + (years * DASHA_YEARS[sub] / 120) * DASHA_YEAR_MS;
      antar.push({ lord: sub, startMs: s, endMs: e });
      s = e;
    }
    list.push({ lord, startMs: start, endMs: end, antar });
    start = end;
    if (start > birthMs + 125 * DASHA_YEAR_MS) break;
  }
  return { balanceYears: (1 - frac) * DASHA_YEARS[DASHA_ORDER[first]], list };
}

export function dashaAt(dasha, utcMs) {
  const maha = dasha.list.find((m) => utcMs >= m.startMs && utcMs < m.endMs);
  if (!maha) return null;
  const antar = maha.antar.find((a) => utcMs >= a.startMs && utcMs < a.endMs);
  return { maha, antar };
}

/** 出生図 */
export function computeJyotish({ utcMs, lat, lon }) {
  const planets = positionsAt(utcMs);
  const ascLon = ascendantSidereal(utcMs, lat, lon);
  const lagna = { lon: ascLon, sign: signOf(ascLon), deg: ascLon % 30, nak: nakshatraOf(ascLon), pada: padaOf(ascLon) };
  for (const g of GRAHAS) planets[g].house = houseFrom(lagna.sign, planets[g].sign);
  const moon = planets.moon;
  return {
    utcMs, lagna, planets,
    moonSign: moon.sign, nakshatra: moon.nak, pada: moon.pada,
    dasha: vimshottari(moon.lon, utcMs),
  };
}

/** ターラ・バラ：出生ナクシャトラから当日のナクシャトラまで数えて9で割る（0=ジャンマ … 8=パラマ・ミトラ） */
export function taraBala(birthNak, dayNak) {
  return ((dayNak - birthNak + 27) % 27) % 9;
}

/** 区間 [fromMs, toMs] で fn(ms) の値が変わる瞬間を二分法で求める（1回だけ変わる前提） */
export function findChange(fn, fromMs, toMs) {
  const a = fn(fromMs);
  if (fn(toMs) === a) return null;
  let lo = fromMs;
  let hi = toMs;
  while (hi - lo > 30000) {
    const mid = (lo + hi) / 2;
    if (fn(mid) === a) lo = mid; else hi = mid;
  }
  return Math.round(hi / 60000) * 60000;
}

/** 区間内で惑星が星座を移る日時を列挙する */
export function ingresses(name, fromMs, toMs, stepDays = 1) {
  const out = [];
  const f = (ms) => signOf(siderealLon(name, ms));
  const step = stepDays * 86400000;
  let prev = f(fromMs);
  for (let t = fromMs; t < toMs; t += step) {
    const end = Math.min(t + step, toMs);
    const cur = f(end);
    if (cur !== prev) {
      out.push({ ms: findChange(f, t, end), from: prev, to: cur });
      prev = cur;
    }
  }
  return out;
}

/** サディサティ：土星が出生の月星座から 12・1・2 番目にいる */
export function sadeSati(moonSign, saturnSign) {
  const h = houseFrom(moonSign, saturnSign);
  if (h === 12) return { active: true, phase: '前期（月の12室目）' };
  if (h === 1) return { active: true, phase: '中期（月と同じ星座）' };
  if (h === 2) return { active: true, phase: '後期（月の2室目）' };
  return { active: false, phase: null };
}
