import { dayStar, daySwitches, yearStar, monthStar } from '../src/engine/kyusei.js';
import { jdnToYmd } from '../src/engine/time.js';
for (let y = 1990; y <= 2030; y++) for (const s of daySwitches(y)) if (s.leap) { const d = jdnToYmd(s.jdn); console.log('leap', d.y, d.m, d.d, s.yang ? '陽遁(七赤)' : '陰遁(三碧)'); }
for (const [y, m, d] of [[2024, 1, 1], [2025, 1, 1], [2026, 1, 1], [2026, 12, 10], [2020, 6, 21], [2000, 1, 1]]) console.log(y, m, d, JSON.stringify(dayStar(y, m, d)));
import pkg from 'lunar-javascript';
const { Solar } = pkg;
let diff = 0, n = 0, first = [];
for (let j = 0; j < 365 * 60; j++) {
  const t = new Date(Date.UTC(1970, 0, 1) + j * 86400000);
  const [y, m, d] = [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()];
  const ref = "零一二三四五六七八九".indexOf(Solar.fromYmd(y, m, d).getLunar().getDayNineStar().getNumber());
  const mine = dayStar(y, m, d).star;
  n++;
  if (+ref !== mine) { diff++; if (first.length < 12) first.push(`${y}-${m}-${d} mine${mine} ref${ref}`); }
}
console.log('days', n, 'diff vs lunar-javascript', diff, first);
