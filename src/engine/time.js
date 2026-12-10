// 時刻・タイムゾーンの共通処理。tz は IANA 名（"Asia/Tokyo"）か、UTC からの分（数値）。
const fmtCache = new Map();

function fmt(tz) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23',
      year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric',
    });
    fmtCache.set(tz, f);
  }
  return f;
}

/** その瞬間の UTC オフセット（分）。夏時間を含む。 */
export function tzOffsetMin(tz, utcMs) {
  if (typeof tz === 'number') return tz;
  const p = {};
  for (const part of fmt(tz).formatToParts(new Date(utcMs))) p[part.type] = part.value;
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
  return Math.round((asUtc - Math.floor(utcMs / 1000) * 1000) / 60000);
}

/** 現地の年月日時分 → UTC ミリ秒 */
export function localToUtc(y, mo, d, h, mi, tz) {
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  let utc = wall - tzOffsetMin(tz, wall) * 60000;
  utc = wall - tzOffsetMin(tz, utc) * 60000;
  return utc;
}

/** UTC ミリ秒 → 現地の年月日時分 */
export function utcToLocal(utcMs, tz) {
  const off = tzOffsetMin(tz, utcMs);
  const t = new Date(utcMs + off * 60000);
  return {
    y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(),
    h: t.getUTCHours(), mi: t.getUTCMinutes(), s: t.getUTCSeconds(),
    offsetMin: off,
  };
}

/** 暦日のユリウス通日（正午の JDN） */
export function jdn(y, m, d) {
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000) + 2440588;
}

export function jdnToYmd(n) {
  const t = new Date((n - 2440588) * 86400000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

export function addDays(ymd, n) {
  return jdnToYmd(jdn(ymd.y, ymd.m, ymd.d) + n);
}

/** 曜日 0=日 */
export function weekday(ymd) {
  return (jdn(ymd.y, ymd.m, ymd.d) + 1) % 7;
}

export const pad2 = (n) => String(n).padStart(2, '0');
export const ymdKey = (o) => `${o.y}-${pad2(o.m)}-${pad2(o.d)}`;
export function parseYmd(s) {
  const [y, m, d] = s.split('-').map(Number);
  return { y, m, d };
}
