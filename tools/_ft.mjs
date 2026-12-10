import { computeNatal, dayFortune, rangeFortune, monthFortune, yearFortune } from '../src/engine/fortune.js';
const natal = computeNatal({ y: 1985, m: 7, d: 15, h: 12, mi: 30, gender: 'm', lat: 35.6895, lon: 139.6917, tz: 'Asia/Tokyo', trueSolar: true });
console.log(JSON.stringify(natal.bazi.detail), natal.bazi.strength, natal.bazi.solar, natal.kyusei);
const opt = { tz: 'Asia/Tokyo', detail: true };
const d = dayFortune(natal, { y: 2026, m: 12, d: 10 }, opt);
console.log(JSON.stringify(d).slice(0, 900));
console.time('year');
const r = rangeFortune(natal, { y: 2026, m: 1, d: 1 }, 365, opt);
console.timeEnd('year');
const hist = [0, 0, 0, 0, 0];
for (const x of r) hist[x.level]++;
console.log('levels', hist, 'min', Math.min(...r.map((x) => x.total)), 'max', Math.max(...r.map((x) => x.total)));
for (const k of ['bazi', 'jyotish', 'kyusei']) { const v = r.map((x) => x.scores[k]); console.log(k, Math.min(...v), Math.max(...v), (v.reduce((a, b) => a + b) / v.length).toFixed(1)); }
console.time('m'); const m = monthFortune(natal, { y: 2026, m: 12, d: 10 }, opt); console.timeEnd('m');
console.log(m.scores, m.bazi.name, new Date(m.startMs).toISOString(), new Date(m.endMs).toISOString(), JSON.stringify(m.jyotish.transits));
console.time('y'); const y = yearFortune(natal, { y: 2026, m: 12, d: 10 }, opt); console.timeEnd('y');
console.log(y.scores, y.bazi.name, y.bazi.daiun?.name, JSON.stringify(y.jyotish.transits), y.jyotish.sade, y.jyotish.changes.length);
