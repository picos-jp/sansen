import { computeNatal } from '../src/engine/fortune.js';
import { pillarName } from '../src/engine/bazi.js';
import { solarTerms } from '../src/engine/astro.js';
import pkg from 'lunar-javascript';
const { Solar } = pkg;
const cases = [
  ['A', { y: 1985, m: 7, d: 15, h: 12, mi: 30, gender: 'm', lat: 35.6895, lon: 139.6917, tz: 'Asia/Tokyo' }],
  ['B', { y: 2000, m: 1, d: 1, h: 21, mi: 0, gender: 'f', lat: 43.0621, lon: 141.3544, tz: 'Asia/Tokyo' }],
  ['C', { y: 1970, m: 11, d: 25, h: 4, mi: 10, gender: 'm', lat: 40.7128, lon: -74.006, tz: 'America/New_York' }],
  ['D', { y: 2012, m: 2, d: 29, h: 23, mi: 45, gender: 'f', lat: -33.8688, lon: 151.2093, tz: 'Australia/Sydney' }],
  ['E', { y: 1879, m: 3, d: 14, h: 11, mi: 30, gender: 'm', lat: 48.4, lon: 10.0, tz: 40 }],
];
for (const [n, p] of cases) {
  const c = computeNatal({ ...p, trueSolar: false });
  // 参照：年柱・月柱は瞬間（北京時間に直す）、日柱・時柱は現地の壁時計
  const bj = new Date(c.utcMs + 8 * 3600000);
  const e1 = Solar.fromYmdHms(bj.getUTCFullYear(), bj.getUTCMonth() + 1, bj.getUTCDate(), bj.getUTCHours(), bj.getUTCMinutes(), 0).getLunar().getEightChar();
  const e2 = Solar.fromYmdHms(p.y, p.m, p.d, p.h, p.mi, 0).getLunar().getEightChar(); e2.setSect(2);
  const yun = e1.getYun(p.gender === 'm' ? 1 : 0, 2);
  console.log(n, new Date(c.utcMs).toISOString(), ['year', 'month', 'day', 'hour'].map((k) => pillarName(c.bazi.pillars[k])).join(' '), '| ref', e1.getYear(), e1.getMonth(), e2.getDay(), e2.getTime(),
    '| 起運', c.bazi.daiun.startYears, c.bazi.daiun.startMonths, c.bazi.daiun.startAge.toFixed(3), 'ref', yun.getStartYear(), yun.getStartMonth(), yun.getStartDay(), '| 九星', c.kyusei.honmei, c.kyusei.getsumei, c.kyusei.keisha.palace);
}
for (const y of [2024, 2025, 2026]) console.log(y, '立春', new Date(solarTerms(y)[2]).toISOString(), '啓蟄', new Date(solarTerms(y)[4]).toISOString());
