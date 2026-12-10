// 天文計算。惑星位置・太陽黄経はすべて astronomy-engine を使う。
import * as A from 'astronomy-engine';

export const DEG = Math.PI / 180;
export const norm360 = (x) => ((x % 360) + 360) % 360;

/** 太陽の視黄経（真の春分点・度） */
export function sunLon(utcMs) {
  return A.SunPosition(new Date(utcMs)).elon;
}

/** 太陽黄経が target 度になる瞬間を startMs 以降 limitDays 日以内で探す（UTC ミリ秒） */
export function searchSunLon(target, startMs, limitDays) {
  const t = A.SearchSunLongitude(norm360(target), new Date(startMs), limitDays);
  return t ? t.date.getTime() : null;
}

const termCache = new Map();
/**
 * 西暦 year に起きる二十四節気の瞬間（UTC ミリ秒）。
 * 添字 0=小寒(285°) 1=大寒 2=立春(315°) … 23=冬至(270°)。偶数が「節」、奇数が「中気」。
 */
export function solarTerms(year) {
  let r = termCache.get(year);
  if (r) return r;
  r = [];
  for (let k = 0; k < 24; k++) {
    const approx = Date.UTC(year, 0, 6) + k * 15.2184 * 86400000;
    r.push(searchSunLon(285 + 15 * k, approx - 12 * 86400000, 30));
  }
  termCache.set(year, r);
  return r;
}

/** 黄経の章動（度） */
function nutationDeg(time) {
  return A.e_tilt(time).dpsi / 3600;
}

/**
 * ラヒリ（チトラパクシャ）アヤナムシャの平均値（度）。
 * 1956-03-21 0h TT で 23°15'00.658"（真値）＝平均 23.245524743°、以後は IAU2006 の一般歳差で進める。
 */
export function lahiriMean(time) {
  const T = time.tt / 36525;
  const pA = (t) => 5028.796195 * t + 1.1054348 * t * t + 0.00007964 * t ** 3 - 0.000023857 * t ** 4;
  const T0 = (2435553.5 - 2451545.0) / 36525;
  return 23.245524743 + (pA(T) - pA(T0)) / 3600;
}

/** 真のアヤナムシャ（章動込み）。真の春分点の黄経から引くとサイデリアル黄経になる */
export function lahiri(utcMs) {
  const time = A.MakeTime(new Date(utcMs));
  return lahiriMean(time) + nutationDeg(time);
}

const BODY = {
  sun: A.Body.Sun, moon: A.Body.Moon, mars: A.Body.Mars, mercury: A.Body.Mercury,
  jupiter: A.Body.Jupiter, venus: A.Body.Venus, saturn: A.Body.Saturn,
};

/** 月の昇交点の平均黄経（平均春分点・度） */
function meanNode(time) {
  const T = time.tt / 36525;
  return norm360(125.0445479 - 1934.1362891 * T + 0.0020754 * T * T + T ** 3 / 467441 - T ** 4 / 60616000);
}

/** 天体の地心視黄経（真の春分点・度）。rahu / ketu は平均交点 */
export function tropicalLon(name, utcMs) {
  const time = A.MakeTime(new Date(utcMs));
  if (name === 'rahu') return norm360(meanNode(time) + nutationDeg(time));
  if (name === 'ketu') return norm360(meanNode(time) + nutationDeg(time) + 180);
  const v = A.GeoVector(BODY[name], time, true);
  return A.Ecliptic(v).elon;
}

/** サイデリアル黄経（ラヒリ・度） */
export function siderealLon(name, utcMs) {
  return norm360(tropicalLon(name, utcMs) - lahiri(utcMs));
}

/** 逆行しているか（1時間後と比べる） */
export function isRetrograde(name, utcMs) {
  if (name === 'sun' || name === 'moon') return false;
  if (name === 'rahu' || name === 'ketu') return true;
  const a = tropicalLon(name, utcMs);
  const b = tropicalLon(name, utcMs + 3600000);
  return norm360(b - a + 180) - 180 < 0;
}

/** アセンダント（東の地平線の黄経）。トロピカル・度 */
export function ascendantTropical(utcMs, latDeg, lonDeg) {
  const time = A.MakeTime(new Date(utcMs));
  const ramc = (A.SiderealTime(time) * 15 + lonDeg) * DEG;
  const eps = A.e_tilt(time).tobl * DEG;
  const y = Math.cos(ramc);
  const x = -(Math.sin(ramc) * Math.cos(eps) + Math.tan(latDeg * DEG) * Math.sin(eps));
  return norm360(Math.atan2(y, x) / DEG);
}

export function ascendantSidereal(utcMs, latDeg, lonDeg) {
  return norm360(ascendantTropical(utcMs, latDeg, lonDeg) - lahiri(utcMs));
}

/**
 * 真太陽時。経度補正（地方平均時）と均時差を合わせたもの。
 * 返り値は「真太陽時の壁時計」を UTC として持つミリ秒と、内訳（分）。
 */
export function trueSolarTime(utcMs, lonDeg) {
  const lmtMs = utcMs + lonDeg * 4 * 60000; // 地方平均時
  const obs = new A.Observer(0, lonDeg, 0);
  const ha = A.HourAngle(A.Body.Sun, new Date(utcMs), obs); // 時
  const tstHours = (ha + 12) % 24;
  const lmtHours = ((lmtMs % 86400000) + 86400000) % 86400000 / 3600000;
  let eot = tstHours - lmtHours;
  if (eot > 12) eot -= 24;
  if (eot < -12) eot += 24;
  return { wallMs: lmtMs + eot * 3600000, eotMin: eot * 60, lonMin: lonDeg * 4 };
}
