import { computeBazi, pillarName } from '../src/engine/bazi.js';
import pkg from 'lunar-javascript';
const { Solar } = pkg;
let bad = 0, n = 0;
// 決まった刻みで多数の日時を比べる（中国標準時 UTC+8 の壁時計として）
for (let i = 0; i < 4000; i++) {
  const ms = Date.UTC(1930, 0, 1, 0, 7) + i * (8.37 * 86400000 + 3 * 3600000 + 11 * 60000);
  const t = new Date(ms);
  const [y, m, d, h, mi] = [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate(), t.getUTCHours(), t.getUTCMinutes()];
  for (const gender of ['m', 'f']) {
    const c = computeBazi({ y, m, d, h, mi, tz: 480, lon: 120, gender, trueSolar: false });
    const ec = Solar.fromYmdHms(y, m, d, h, mi, 0).getLunar().getEightChar();
    ec.setSect(2);
    const mine = ['year', 'month', 'day', 'hour'].map((k) => pillarName(c.pillars[k])).join(' ');
    const ref = [ec.getYear(), ec.getMonth(), ec.getDay(), ec.getTime()].join(' ');
    const yun = ec.getYun(gender === 'm' ? 1 : 0, 2);
    const refAge = yun.getStartYear() + yun.getStartMonth() / 12 + yun.getStartDay() / 360 + yun.getStartHour() / 8640;
    const refDa = yun.getDaYun()[1].getGanZhi();
    n++;
    if (mine !== ref || Math.abs(refAge - c.daiun.startAge) > 0.01 || refDa !== c.daiun.cycles[0].name) {
      bad++;
      if (bad < 15) console.log(y, m, d, h, mi, gender, mine, '|', ref, c.daiun.startAge.toFixed(3), refAge.toFixed(3), c.daiun.cycles[0].name, refDa);
    }
  }
}
console.log('compared', n, 'mismatch', bad);
