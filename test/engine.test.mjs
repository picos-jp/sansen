// 計算エンジンの照合テスト。
//  四柱推命 … lunar-javascript（6tail）の結果と照合
//  ジョーティシュ … Swiss Ephemeris（pyswisseph, ラヒリ）で作った test/fixtures/swe.json と照合
//  九星気学 … 早見表の値と照合
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import lunar from 'lunar-javascript';
import { computeNatal, dayFortune, monthFortune, yearFortune } from '../src/engine/fortune.js';
import { computeBazi, pillarName, yearMonthPillars, dayPillar, hourPillar } from '../src/engine/bazi.js';
import { computeJyotish, taraBala, DASHA_ORDER } from '../src/engine/jyotish.js';
import { yearStar, monthStar, dayStar, readBoard, board, keisha, luckyStars, combineBoards, DIRS } from '../src/engine/kyusei.js';
import { solarTerms, siderealLon, ascendantSidereal } from '../src/engine/astro.js';
import { localToUtc, tzOffsetMin } from '../src/engine/time.js';

const { Solar } = lunar;
const four = (c) => ['year', 'month', 'day', 'hour'].map((k) => pillarName(c.pillars[k])).join(' ');

// 照合ケース（E は生年月日・時刻・場所が公開されている人物：アインシュタイン）
const CASES = [
  { id: 'A', p: { y: 1985, m: 7, d: 15, h: 12, mi: 30, gender: 'm', lat: 35.6895, lon: 139.6917, tz: 'Asia/Tokyo' },
    pillars: '乙丑 癸未 乙卯 壬午', start: [2, 7], honmei: 6, getsumei: 9, lagna: 6, moonSign: 1, nak: 4, dasha: ['mars', 1984, 'rahu', 1991] },
  { id: 'B', p: { y: 2000, m: 1, d: 1, h: 21, mi: 0, gender: 'f', lat: 43.0621, lon: 141.3544, tz: 'Asia/Tokyo' },
    pillars: '己卯 丙子 戊午 癸亥', start: [1, 6], honmei: 1, getsumei: 7, lagna: 4, moonSign: 6, nak: 14, dasha: ['rahu', 1982, 'jupiter', 2000] },
  { id: 'C', p: { y: 1970, m: 11, d: 25, h: 4, mi: 10, gender: 'm', lat: 40.7128, lon: -74.006, tz: 'America/New_York' },
    pillars: '庚戌 丁亥 己酉 丙寅', start: [4, 0], honmei: 3, getsumei: 5, lagna: 6, moonSign: 5, nak: 13, dasha: ['mars', 1968, 'rahu', 1975] },
  { id: 'D', p: { y: 2012, m: 2, d: 29, h: 23, mi: 45, gender: 'f', lat: -33.8688, lon: 151.2093, tz: 'Australia/Sydney' },
    pillars: '壬辰 壬寅 庚申 戊子', start: [8, 4], honmei: 6, getsumei: 5, lagna: 7, moonSign: 1, nak: 3, dasha: ['moon', 2011, 'mars', 2021] },
  { id: 'E', p: { y: 1879, m: 3, d: 14, h: 11, mi: 30, gender: 'm', lat: 48.4, lon: 10.0, tz: 40 },
    pillars: '己卯 丁卯 丙申 甲午', start: [2, 10], honmei: 4, getsumei: 7, lagna: 2, moonSign: 7, nak: 17, dasha: ['mercury', 1871, 'ketu', 1888] },
];

test('照合：四柱の干支と起運年齢（固定値）', () => {
  for (const c of CASES) {
    const n = computeNatal({ ...c.p, trueSolar: false });
    assert.equal(four(n.bazi), c.pillars, `ケース${c.id}`);
    assert.deepEqual([n.bazi.daiun.startYears, n.bazi.daiun.startMonths], c.start, `ケース${c.id} 起運`);
  }
});

test('照合：ラグナ・月星座・ナクシャトラ・ダシャー開始年（固定値）', () => {
  for (const c of CASES) {
    const j = computeNatal({ ...c.p, trueSolar: false }).jyotish;
    assert.equal(j.lagna.sign, c.lagna, `ケース${c.id} ラグナ`);
    assert.equal(j.moonSign, c.moonSign, `ケース${c.id} 月星座`);
    assert.equal(j.nakshatra, c.nak, `ケース${c.id} ナクシャトラ`);
    const got = j.dasha.list.slice(0, 2).flatMap((d) => [d.lord, new Date(d.startMs).getUTCFullYear()]);
    assert.deepEqual(got, c.dasha, `ケース${c.id} ダシャー`);
  }
});

test('照合：本命星・月命星（固定値）', () => {
  for (const c of CASES) {
    const k = computeNatal({ ...c.p, trueSolar: false }).kyusei;
    assert.deepEqual([k.honmei, k.getsumei], [c.honmei, c.getsumei], `ケース${c.id}`);
  }
});

test('照合：Swiss Ephemeris と惑星位置・ラグナが 0.01° 以内で一致', () => {
  const ref = JSON.parse(fs.readFileSync(new URL('./fixtures/swe.json', import.meta.url), 'utf8'));
  const diff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
  for (const r of ref) {
    for (const g of ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu']) {
      assert.ok(diff(siderealLon(g, r.utcMs), r[g]) < 0.01, `${r.name} ${g}`);
    }
    assert.ok(diff(ascendantSidereal(r.utcMs, r.lat, r.lon), r.asc) < 0.01, `${r.name} ラグナ`);
    const j = computeJyotish({ utcMs: r.utcMs, lat: r.lat, lon: r.lon });
    assert.equal(j.nakshatra, r.nakshatra);
    assert.equal(j.pada, r.pada);
    assert.equal(j.lagna.sign, r.lagnaSign);
    assert.equal(j.moonSign, r.moonSign);
    r.dasha.forEach((d, i) => {
      assert.equal(j.dasha.list[i].lord, d.lord);
      const t = new Date(j.dasha.list[i].startMs);
      assert.equal(t.getUTCFullYear(), d.startYear, `${r.name} ダシャー${i}`);
    });
  }
});

test('照合：四柱と起運年齢を lunar-javascript と 600 件比べる', () => {
  for (let i = 0; i < 300; i++) {
    const t = new Date(Date.UTC(1925, 0, 1, 0, 7) + i * (123.37 * 86400000 + 3 * 3600000 + 11 * 60000));
    const [y, m, d, h, mi] = [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate(), t.getUTCHours(), t.getUTCMinutes()];
    for (const gender of ['m', 'f']) {
      const c = computeBazi({ y, m, d, h, mi, tz: 480, lon: 120, gender, trueSolar: false });
      const ec = Solar.fromYmdHms(y, m, d, h, mi, 0).getLunar().getEightChar();
      ec.setSect(2);
      assert.equal(four(c), [ec.getYear(), ec.getMonth(), ec.getDay(), ec.getTime()].join(' '), `${y}-${m}-${d} ${h}:${mi}`);
      const yun = ec.getYun(gender === 'm' ? 1 : 0, 2);
      const refAge = yun.getStartYear() + yun.getStartMonth() / 12 + yun.getStartDay() / 360 + yun.getStartHour() / 8640;
      assert.ok(Math.abs(refAge - c.daiun.startAge) < 0.01, `起運 ${y}-${m}-${d}`);
      assert.equal(c.daiun.cycles[0].name, yun.getDaYun()[1].getGanZhi());
    }
  }
});

test('境界：立春の前後1分で年柱と本命星が切り替わる', () => {
  // 2024年の立春は 2/4 17:27 JST（国立天文台の暦要項）
  const risshun = solarTerms(2024)[2];
  const jst = new Date(risshun + 9 * 3600000);
  assert.equal(jst.getUTCMonth() + 1, 2);
  assert.equal(jst.getUTCDate(), 4);
  assert.equal(jst.getUTCHours() * 60 + Math.round(jst.getUTCMinutes() + jst.getUTCSeconds() / 60), 17 * 60 + 27);
  const before = yearMonthPillars(risshun - 60000, 'Asia/Tokyo');
  const after = yearMonthPillars(risshun + 60000, 'Asia/Tokyo');
  assert.equal(pillarName(before.year), '癸卯');
  assert.equal(pillarName(before.month), '乙丑');
  assert.equal(pillarName(after.year), '甲辰');
  assert.equal(pillarName(after.month), '丙寅');
  assert.equal(yearStar(before.solarYear), 4);
  assert.equal(yearStar(after.solarYear), 3);
  assert.equal(monthStar(yearStar(before.solarYear), before.monthIdx), 6);
  assert.equal(monthStar(yearStar(after.solarYear), after.monthIdx), 5);
});

test('境界：節入り（啓蟄）の前後1分で月柱だけが切り替わる', () => {
  const keichitsu = solarTerms(2025)[4];
  const before = yearMonthPillars(keichitsu - 60000, 'Asia/Tokyo');
  const after = yearMonthPillars(keichitsu + 60000, 'Asia/Tokyo');
  assert.equal(pillarName(before.year), '乙巳');
  assert.equal(pillarName(after.year), '乙巳');
  assert.equal(pillarName(before.month), '戊寅');
  assert.equal(pillarName(after.month), '己卯');
});

test('境界：12の節すべてで前後1分に月柱が変わる', () => {
  const t = solarTerms(1996);
  for (let k = 0; k < 24; k += 2) {
    const a = yearMonthPillars(t[k] - 60000, 'Asia/Tokyo');
    const b = yearMonthPillars(t[k] + 60000, 'Asia/Tokyo');
    assert.equal((a.monthIdx + 1) % 12, b.monthIdx, `節 ${k}`);
  }
});

test('境界：深夜0時で日柱が変わる。23時台は日柱そのまま・子の刻', () => {
  const base = { gender: 'm', lat: 35.6895, lon: 139.6917, tz: 'Asia/Tokyo', trueSolar: false };
  const a = computeBazi({ ...base, y: 2000, m: 1, d: 1, h: 23, mi: 59 });
  const b = computeBazi({ ...base, y: 2000, m: 1, d: 2, h: 0, mi: 0 });
  assert.equal(pillarName(a.pillars.day), '戊午'); // 2000-01-01 は戊午
  assert.equal(pillarName(b.pillars.day), '己未');
  assert.equal(pillarName(a.pillars.hour), '甲子');
  assert.equal(pillarName(b.pillars.hour), '甲子');
  assert.equal(pillarName(dayPillar(2024, 1, 1)), '甲子');
  assert.equal(pillarName(hourPillar(0, 13)), '辛未');
});

test('境界：真太陽時補正の ON/OFF で時柱が変わる', () => {
  // 福岡（東経130.40°）2月の 13:10。経度で約 -18分、均時差で約 -14分 → 12時台（午の刻）になる
  const p = { y: 1990, m: 2, d: 12, h: 13, mi: 10, gender: 'f', lat: 33.5902, lon: 130.4017, tz: 'Asia/Tokyo' };
  const off = computeBazi({ ...p, trueSolar: false });
  const on = computeBazi({ ...p, trueSolar: true });
  assert.equal(pillarName(off.pillars.hour).slice(1), '未');
  assert.equal(pillarName(on.pillars.hour).slice(1), '午');
  assert.ok(Math.abs(on.solar.lonMin - -18.39) < 0.1);
  assert.ok(Math.abs(on.solar.eotMin - -14.2) < 0.3);
  assert.equal(four(off).slice(0, 8), four(on).slice(0, 8)); // 年・月・日柱は同じ
});

test('タイムゾーン：日本の夏時間（1948〜1951年）を扱う', () => {
  assert.equal(tzOffsetMin('Asia/Tokyo', Date.UTC(1950, 6, 1)), 600);
  assert.equal(tzOffsetMin('Asia/Tokyo', Date.UTC(1950, 0, 1)), 540);
  assert.equal(localToUtc(1950, 7, 1, 12, 0, 'Asia/Tokyo'), Date.UTC(1950, 6, 1, 2, 0));
  assert.equal(localToUtc(2024, 7, 1, 12, 0, 'America/New_York'), Date.UTC(2024, 6, 1, 16, 0));
});

test('九星：盤・吉方・傾斜・日盤', () => {
  assert.deepEqual(board(5), { C: 5, N: 1, NE: 8, E: 3, SE: 4, S: 9, SW: 2, W: 7, NW: 6 });
  assert.deepEqual([2024, 2025, 2026, 2000, 1985].map(yearStar), [3, 2, 1, 9, 6]);
  assert.deepEqual(luckyStars(1), [3, 4, 6, 7]);
  assert.deepEqual(luckyStars(5), [2, 6, 7, 8, 9]);
  assert.deepEqual(luckyStars(9), [2, 3, 4, 8]);
  assert.equal(keisha(6, 9, 'm').palace, '坤宮');
  // 2024-01-01 は冬至にいちばん近い甲子の日 → 一白から陽遁
  assert.deepEqual(dayStar(2024, 1, 1), { star: 1, yang: true, switchJdn: 2460311, leap: false });
  assert.equal(dayStar(2024, 1, 2).star, 2);
  assert.equal(dayStar(2023, 12, 31).star, 1); // 陰遁の終わり（一白）→ 陽遁の始まり（一白）
  // 九星の閏：2020年夏至は甲午の日から三碧で陰遁
  assert.equal(dayStar(2020, 6, 19).star, 3);
  assert.deepEqual([dayStar(2020, 6, 20).star, dayStar(2020, 6, 20).yang], [3, false]);
  assert.equal(dayStar(2020, 7, 20).star, 9); // 30日後の甲子は九紫
  // 2026年（一白中宮・午年）：五黄殺は南、暗剣殺と歳破は北
  const rb = readBoard(1, 6, 9, 6, '歳破');
  assert.deepEqual(rb.marks.S, ['五黄殺', '本命的殺']);
  assert.deepEqual(rb.marks.N, ['暗剣殺', '歳破', '本命殺']);
  assert.ok(rb.honmeiAnken);
});

test('九星：年盤・月盤・日盤を重ねた方位判定', () => {
  // 本命星 六白・月命星 九紫。2026年（一白中宮・午年）× 月盤（七赤中宮・子月）
  const year = readBoard(1, 6, 9, 6, '歳破');
  const month = readBoard(7, 6, 9, 0, '月破');
  const c = combineBoards([{ name: '年', rb: year }, { name: '月', rb: month }]);
  for (const d of DIRS) {
    const marks = [...year.marks[d].map((m) => `年${m}`), ...month.marks[d].map((m) => `月${m}`)];
    assert.deepEqual(c.dirs[d].marks.map((m) => m.layer + m.mark), marks, d);
    // どちらかの盤に凶殺があれば、月盤で吉でも吉方位にしない
    if (marks.length) assert.equal(c.dirs[d].tier, 0, d);
    const gm = month.good.some((g) => g.dir === d);
    const gy = year.good.some((g) => g.dir === d);
    if (!marks.length && gm) {
      assert.equal(c.dirs[d].tier, gy ? 2 : 1, d);
      assert.equal(c.dirs[d].label, gy ? '年月とも吉' : '月のみ吉', d);
    }
    if (!gm) assert.equal(c.dirs[d].tier, 0, d);
  }
  // 年盤の五黄殺（南）は、月盤で凶殺がなくても凶方位に入る
  assert.ok(c.bad.some((b) => b.dir === 'S' && b.marks.some((m) => m.layer === '年' && m.mark === '五黄殺')));
  assert.equal(c.good.length + c.bad.length <= 8, true);
  // 日運（詳細）では3つの盤を重ねる
  const n = computeNatal({ ...CASES[0].p, trueSolar: false });
  const f = dayFortune(n, { y: 2026, m: 12, d: 10 }, { tz: 'Asia/Tokyo', detail: true });
  assert.deepEqual(f.kyusei.combined.layers, ['年', '月', '日']);
  for (const g of f.kyusei.combined.good) assert.equal(f.kyusei.combined.dirs[g.dir].marks.length, 0);
  const m = monthFortune(n, { y: 2026, m: 12, d: 10 }, { tz: 'Asia/Tokyo' });
  assert.deepEqual(m.kyusei.combined.layers, ['年', '月']);
  assert.ok(m.kyusei.combined.bad.some((b) => b.dir === 'S'));
});

test('ターラ・バラ', () => {
  assert.equal(taraBala(4, 4), 0);
  assert.equal(taraBala(4, 5), 1);
  assert.equal(taraBala(26, 0), 1);
  assert.equal(taraBala(4, 13), 0);
  assert.equal(taraBala(4, 3), 8);
  assert.equal(DASHA_ORDER.length, 9);
});

test('決定性：同じ入力・同じ対象日なら何度計算しても同じ結果', () => {
  const p = { ...CASES[0].p, trueSolar: true };
  const opt = { tz: 'Asia/Tokyo', detail: true, weights: { bazi: 1, jyotish: 1, kyusei: 1 } };
  const day = { y: 2026, m: 12, d: 10 };
  const run = () => {
    const n = computeNatal(p);
    return JSON.stringify([n, dayFortune(n, day, opt), monthFortune(n, day, opt), yearFortune(n, day, opt)]);
  };
  const first = run();
  for (let i = 0; i < 5; i++) assert.equal(run(), first);
  const src = fs.readdirSync(new URL('../src/engine/', import.meta.url)).map((f) => fs.readFileSync(new URL(`../src/engine/${f}`, import.meta.url), 'utf8')).join('\n');
  assert.ok(!/Math\.random|Date\.now|new Date\(\)/.test(src), '計算エンジンは乱数も現在時刻も使わない');
});

test('スコア：0〜100 に収まり、重みが効く', () => {
  const n = computeNatal({ ...CASES[1].p, trueSolar: true });
  for (let i = 0; i < 400; i++) {
    const t = new Date(Date.UTC(2020, 0, 1) + i * 86400000 * 7);
    const f = dayFortune(n, { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }, { tz: 'Asia/Tokyo' });
    for (const v of [f.total, f.scores.bazi, f.scores.jyotish, f.scores.kyusei]) assert.ok(v >= 0 && v <= 100);
  }
  const d = { y: 2026, m: 12, d: 10 };
  const only = dayFortune(n, d, { tz: 'Asia/Tokyo', weights: { bazi: 1, jyotish: 0, kyusei: 0 } });
  assert.equal(only.total, only.scores.bazi);
});
