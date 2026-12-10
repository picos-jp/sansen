// 「今日」タブ（日・週・月・年）とカレンダー
import { dayFortune, rangeFortune, monthFortune, yearFortune, LEVEL_NAMES } from '../engine/fortune.js';
import { STEMS, BRANCHES, TSUHEN, JUNIUN, pillarName } from '../engine/bazi.js';
import { RASHI, NAKSHATRA, TARA, GRAHA_JA } from '../engine/jyotish.js';
import { STARS, STAR_SHORT, DIR_JA, PALACE } from '../engine/kyusei.js';
import { addDays, weekday, ymdKey, jdn } from '../engine/time.js';
import {
  TSUHEN_TEXT, tsuhenJuniunText, RELATION_TEXT, RELATION_POS_TEXT, TARA_TEXT, MOON_HOUSE_TEXT,
  GOCHARA_HOUSE_KEY, DASHA_TEXT, PALACE_TEXT, summaryText,
} from '../data/texts.js';
import { gauge, miniGauge, lineChart, kyuseiBoard, LEVEL_COLORS } from './charts.js';
import { term, card, WEEK, fmtDate, fmtMd, fmtMdHm } from './util.js';

const luckClass = { 吉: 'ok', 凶: 'ng', 大凶: 'ng', 注意: 'warn' };

function scoreCard(f, period) {
  return `<section class="card hero">
    <div class="hero-main">${gauge(f.total, 132, LEVEL_NAMES[f.level])}
      <div class="hero-side">
        ${miniGauge(f.scores.bazi, '四柱推命')}${miniGauge(f.scores.jyotish, 'ジョーティシュ')}${miniGauge(f.scores.kyusei, '九星気学')}
      </div>
    </div>
    <p class="lead">${summaryText(f.level, f.scores, period)}</p>
  </section>`;
}

function relationList(rel) {
  if (!rel.length) return '<p class="muted">命式との目立った冲・合・刑・害はありません。</p>';
  const seen = new Set();
  let s = '<ul class="rel">';
  for (const r of rel) {
    const k = r.posName + r.kind;
    if (seen.has(k)) continue;
    seen.add(k);
    const bad = ['冲', '刑', '害', '干冲'].includes(r.kind);
    s += `<li><span class="badge ${bad ? 'ng' : 'ok'}">${term(r.posName)}と${term(r.kind)}</span><span>${RELATION_TEXT[r.kind]}。<small>（${RELATION_POS_TEXT[r.pos]}）</small></span></li>`;
  }
  return `${s}</ul>`;
}

function baziBlock(b, label) {
  return `<div class="kv big"><span class="k">${label}</span><span class="v kanshi">${b.name}</span></div>
    <p class="chips"><span class="chip">通変星 ${term(TSUHEN[b.tsuhen])}</span><span class="chip">十二運 ${term(JUNIUN[b.juniun])}</span><span class="chip">テーマ：${TSUHEN_TEXT[b.tsuhen].key}</span></p>
    <p>${tsuhenJuniunText(b.tsuhen, b.juniun)}</p>
    <p class="note">気をつけたいこと：${TSUHEN_TEXT[b.tsuhen].care}。</p>`;
}

function directions(rb) {
  const good = rb.good.length
    ? rb.good.map((g) => `<li><span class="badge ok">${g.level}</span>${DIR_JA[g.dir]}（${STAR_SHORT[g.star]}）</li>`).join('')
    : '<li class="muted">吉方位はありません。</li>';
  const bad = rb.bad.map((b) => `<li><span class="badge ng">${DIR_JA[b.dir]}</span>${b.marks.map((m) => term(m)).join('・')}</li>`).join('');
  return `<div class="two"><div><h3>${term('吉方', '吉方')}位</h3><ul class="plain">${good}</ul></div><div><h3>凶方位</h3><ul class="plain">${bad}</ul></div></div>`;
}

const LAYER_BOARD = { 年: '年盤', 月: '月盤', 日: '日盤' };

/** 年盤・月盤・日盤を重ねた吉凶方位 */
function layeredDirections(c) {
  const main = c.layers[c.layers.length - 1];
  const use = (g) => {
    if (c.layers.length === 2) return g.full ? '引っ越しなど長く影響する移動にも向く' : '旅行や短期の用事向き';
    if (g.full) return '年・月・日すべて吉。いちばん良い';
    return g.tier === 2 ? '旅行や外出向き' : '日帰りのお出かけ・その日の用事向き';
  };
  const good = c.good.length
    ? c.good.map((g) => `<li><span class="badge ok">${DIR_JA[g.dir]}</span><b>${g.label}</b>${g.level === '最大吉方' ? `・${term('最大吉方')}` : ''}（${STAR_SHORT[g.star]}）<small class="blk">${use(g)}</small></li>`).join('')
    : `<li class="muted">${c.layers.map((l) => LAYER_BOARD[l]).join('・')}を重ねると、吉方位はありません。</li>`;
  const bad = c.bad.map((b) => `<li><span class="badge ng">${DIR_JA[b.dir]}</span>${b.marks.map((m) => `${m.own ? '' : `<span class="lay">${LAYER_BOARD[m.layer]}</span>`}${term(m.mark)}`).join('・')}</li>`).join('');
  const others = c.layers.slice(0, -1).map((l) => LAYER_BOARD[l]).join('と');
  return `<div class="two"><div><h3>${term('吉方', '吉方')}位</h3><ul class="plain">${good}</ul></div><div><h3>凶方位</h3><ul class="plain">${bad}</ul></div></div>
    <p class="note">方位は${others}も重ねて判定しています。${LAYER_BOARD[main]}で吉でも、${others}${c.layers.length > 2 ? 'のどちらか' : ''}に凶殺がかかる方位は凶方位に入れています。「${main}のみ吉」は${others}では吉でも凶でもない方位です。</p>`;
}

function kyuseiBlock(k, natal, boardName, centerLabel) {
  const rb = k.board;
  const p = PALACE_TEXT[rb.honmeiPos];
  let warn = '';
  if (rb.honmeiAnken) warn += `<p class="note ng">本命星に${term('暗剣殺')}がかかっています。思わぬ横やりに備え、無理な勝負は避けてください。</p>`;
  if (rb.honmeiHa) warn += '<p class="note ng">本命星に破がかかっています。まとまりかけた話が崩れやすいので、念押しの確認を。</p>';
  return `<p class="chips"><span class="chip">${term(boardName)}の中宮 ${term(STARS[k.star])}</span>${centerLabel || ''}
    <span class="chip">本命星 ${STAR_SHORT[natal.kyusei.honmei]} は ${PALACE[rb.honmeiPos]}（${DIR_JA[rb.honmeiPos]}）に${term('回座')}</span></p>
    ${kyuseiBoard(rb, natal.kyusei.honmei, k.combined)}
    <p class="cap">盤は気学の慣例どおり南が上です。金色の枠が吉方位、赤い枠が凶方位。${k.combined ? `星の並びは${boardName}。「年」「月」の印は、その盤でかかる凶殺です。` : ''}</p>
    <p><b>${p.key}</b>：${p.text}。</p>${warn}${k.combined ? layeredDirections(k.combined) : directions(rb)}`;
}

// ---------- 日 ----------
export function renderDay(ctx) {
  const { natal, target, opt, tz } = ctx;
  const f = dayFortune(natal, target, { ...opt, detail: true });
  const j = f.jyotish;
  const tara = TARA_TEXT[j.tara];
  let change = '';
  if (j.nakChange) change = `<p class="note">${fmtMdHm(j.nakChange.ms, tz).split(' ')[1]} ごろ、月が${NAKSHATRA[j.nakChange.from]}から${term(NAKSHATRA[j.nakChange.to])}へ移ります（判定は正午の位置）。</p>`;
  return scoreCard(f, '日')
    + card(`${term('四柱推命')}`, baziBlock(f.bazi, 'この日の干支') + relationList(f.bazi.relations))
    + card(`${term('ジョーティシュ')}`, `
      <div class="kv big"><span class="k">月の${term('ナクシャトラ')}</span><span class="v">${term(NAKSHATRA[j.nak])} <small>第${j.pada}${term('パダ')}</small></span></div>
      <p class="chips"><span class="chip">${term('ターラ・バラ')} ${term(TARA[j.tara])}</span><span class="badge ${luckClass[tara.luck]}">${tara.luck}</span>
      <span class="chip">月は${term(`${RASHI[j.moonSign]}座`)}・${term('月星座')}から${j.moonHouse}番目</span></p>
      <p>${tara.text}。</p>
      <p>月の位置は${MOON_HOUSE_TEXT[j.moonHouse]}。</p>${change}`)
    + card(`${term('九星気学')}`, kyuseiBlock(f.kyusei, natal, '日盤', `<span class="chip">${term(f.kyusei.yang ? '陽遁' : '陰遁')}</span>`));
}

// ---------- 週 ----------
export function renderWeek(ctx) {
  const { natal, target, opt } = ctx;
  const days = rangeFortune(natal, target, 7, opt);
  let best = 0;
  let worst = 0;
  days.forEach((d, i) => {
    if (d.total > days[best].total) best = i;
    if (d.total < days[worst].total) worst = i;
  });
  const chart = lineChart(days.map((d) => {
    const w = weekday(d.ymd);
    return { key: d.key, total: d.total, label: `${d.ymd.m}/${d.ymd.d}`, sub: WEEK[w], subClass: w === 0 ? 'sun' : w === 6 ? 'sat' : '' };
  }), best, worst);
  const rows = days.map((d, i) => {
    const tag = i === best ? '<span class="badge ok">ベスト</span>' : i === worst ? '<span class="badge ng">ワースト</span>' : '';
    return `<button type="button" class="row ${i === best ? 'best' : i === worst ? 'worst' : ''}" data-goto="${d.key}">
      <span class="row-date">${d.ymd.m}/${d.ymd.d}<small>（${WEEK[weekday(d.ymd)]}）</small></span>
      <span class="row-mid"><b>${d.bazi.name}</b> ${TSUHEN[d.bazi.tsuhen]}・${TARA[d.jyotish.tara]}・${STAR_SHORT[d.kyusei.star]}${tag}</span>
      <span class="row-score" style="color:${LEVEL_COLORS[d.level]}">${d.total}</span></button>`;
  }).join('');
  const b = days[best];
  const w = days[worst];
  return card(`${target.m}/${target.d} から7日間`, `${chart}
    <p class="lead">いちばん良いのは <b>${b.ymd.m}/${b.ymd.d}（${WEEK[weekday(b.ymd)]}）の${b.total}点</b>。大事な用事はこの日に。
    <b>${w.ymd.m}/${w.ymd.d}（${WEEK[weekday(w.ymd)]}）の${w.total}点</b>がいちばん低いので、無理のない予定にしておくと安心です。</p>`)
    + card('各日の内訳（タップで詳細）', `<div class="rows">${rows}</div>`);
}

// ---------- 月 ----------
function transitTable(list, tz) {
  const rows = list.map((t) => {
    const ing = t.ingresses.map((i) => `${fmtMd(i.ms, tz)} ${RASHI[i.to]}座へ`).join('、');
    return `<tr><th>${term(GRAHA_JA[t.graha])}</th><td>${term(`${RASHI[t.sign]}座`)}</td><td>${t.fromMoon}番目<small>・${GOCHARA_HOUSE_KEY[t.fromMoon]}</small></td>
      <td><span class="badge ${t.good ? 'ok' : 'warn'}">${t.good ? '吉' : '注意'}</span></td></tr>${ing ? `<tr class="sub"><td colspan="4">移動：${ing}</td></tr>` : ''}`;
  }).join('');
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>天体</th><th>今いる星座</th><th>${term('月星座')}から</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function dashaNow(d, tz) {
  if (!d) return '<p class="muted">ダシャーの範囲外です。</p>';
  return `<div class="kv"><span class="k">${term('マハーダシャー')}</span><span class="v">${GRAHA_JA[d.maha.lord]}期 <small>${fmtDate(d.maha.startMs, tz)}〜${fmtDate(d.maha.endMs, tz)}</small></span></div>
    <div class="kv"><span class="k">${term('アンタルダシャー')}</span><span class="v">${GRAHA_JA[d.antar.lord]}期 <small>${fmtDate(d.antar.startMs, tz)}〜${fmtDate(d.antar.endMs, tz)}</small></span></div>
    <p>大きな流れは${GRAHA_JA[d.maha.lord]}期：${DASHA_TEXT[d.maha.lord]}。その中の今は${GRAHA_JA[d.antar.lord]}期：${DASHA_TEXT[d.antar.lord]}。</p>`;
}

export function renderMonth(ctx) {
  const { natal, target, opt, tz } = ctx;
  const f = monthFortune(natal, target, opt);
  const b = f.bazi;
  return `<p class="range">${term('節入り')}で区切る月：${fmtMdHm(f.startMs, tz)} 〜 ${fmtMdHm(f.endMs, tz)}</p>`
    + scoreCard(f, '月')
    + card(term('四柱推命'), baziBlock(b, 'この月の干支') + relationList(b.relations))
    + card(term('ジョーティシュ'), `${dashaNow(f.jyotish.dasha, tz)}<h3>主な惑星の${term('トランジット')}</h3>${transitTable(f.jyotish.transits, tz)}`)
    + card(term('九星気学'), kyuseiBlock(f.kyusei, natal, '月盤'));
}

// ---------- 年 ----------
export function renderYear(ctx) {
  const { natal, target, opt, tz } = ctx;
  const f = yearFortune(natal, target, opt);
  const b = f.bazi;
  let daiun = '<p class="muted">大運の期間外です（起運前）。</p>';
  if (b.daiun) {
    const rel = b.daiunRel.length
      ? `今年の干支と大運の間に ${b.daiunRel.map((k) => term(k)).join('・')} があります。${b.daiunRel.map((k) => RELATION_TEXT[k]).join('。')}。`
      : '今年の干支と大運の間に目立った冲・合はなく、大運の流れがそのまま出やすい年です。';
    daiun = `<div class="kv"><span class="k">今の${term('大運')}</span><span class="v kanshi-s">${b.daiun.name} <small>${term(TSUHEN[b.daiun.tsuhen])}・${term(JUNIUN[b.daiun.juniun])}／${fmtDate(b.daiun.fromMs, tz)}〜${fmtDate(b.daiun.toMs, tz)}</small></span></div>
      <p>10年の流れは「${TSUHEN_TEXT[b.daiun.tsuhen].key}」。${rel}</p>`;
  }
  if (b.daiunChange) daiun += `<p class="note">${fmtDate(b.daiunChange.fromMs, tz)} ごろ、大運が <b>${b.daiunChange.name}</b>（${TSUHEN[b.daiunChange.tsuhen]}）に切り替わります。10年単位の節目です。</p>`;

  const j = f.jyotish;
  const changes = j.changes.length
    ? `<ul class="plain">${j.changes.map((c) => `<li><span class="badge ${c.mahaChange ? 'ok' : ''}">${fmtDate(c.ms, tz)}</span>${c.mahaChange ? `マハーダシャーが${GRAHA_JA[c.maha]}期に交代。` : ''}${GRAHA_JA[c.maha]}期の中の${GRAHA_JA[c.antar]}期へ</li>`).join('')}</ul>`
    : '<p class="muted">この年のうちにダシャーの切替はありません。</p>';
  const sade = j.sade.active
    ? `<p class="note ng">${term('サディサティ')}に該当：${j.sade.phase}。責任や負荷が増えやすい時期ですが、地道に取り組んだことは後で財産になります。</p>`
    : `<p class="note">${term('サディサティ')}には該当しません。</p>`;

  return `<p class="range">${f.solarYear}年（${term('立春')}区切り）：${fmtMdHm(f.startMs, tz)} 〜 ${fmtMdHm(f.endMs, tz)}</p>`
    + scoreCard(f, '年')
    + card(term('四柱推命'), baziBlock(b, `${term('流年')}（この年の干支）`) + relationList(b.relations) + daiun)
    + card(term('ジョーティシュ'), `${dashaNow(j.dasha, tz)}<h3>${term('ダシャー')}の切替時期</h3>${changes}
        <h3>木星・土星・ラーフ／ケートゥの${term('トランジット')}</h3>${transitTable(j.transits, tz)}${sade}`)
    + card(term('九星気学'), kyuseiBlock(f.kyusei, natal, '年盤'));
}

// ---------- カレンダー ----------
export function renderCalendar(ctx, cal, todayKey) {
  const { natal, opt } = ctx;
  const first = { y: cal.y, m: cal.m, d: 1 };
  const startW = weekday(first);
  const next = cal.m === 12 ? { y: cal.y + 1, m: 1, d: 1 } : { y: cal.y, m: cal.m + 1, d: 1 };
  const n = jdn(next.y, next.m, 1) - jdn(cal.y, cal.m, 1);
  const days = rangeFortune(natal, first, n, opt);
  let cells = '';
  for (let i = 0; i < startW; i++) cells += '<span class="cal-cell empty"></span>';
  for (const d of days) {
    cells += `<button type="button" class="cal-cell lv${d.level} ${d.key === todayKey ? 'today' : ''}" data-goto="${d.key}" aria-label="${d.ymd.m}月${d.ymd.d}日 ${d.total}点 ${LEVEL_NAMES[d.level]}">
      <span class="cal-d">${d.ymd.d}</span><span class="cal-k">${d.bazi.name}</span><span class="cal-s">${d.total}</span></button>`;
  }
  const best = [...days].sort((a, b) => b.total - a.total).slice(0, 3);
  const worst = [...days].sort((a, b) => a.total - b.total).slice(0, 3);
  const li = (d) => `<button type="button" class="pill" data-goto="${d.key}">${d.ymd.m}/${d.ymd.d}（${WEEK[weekday(d.ymd)]}）<b>${d.total}</b></button>`;
  const legend = LEVEL_NAMES.map((nm, i) => `<span class="lg"><i class="lv${i}"></i>${nm}</span>`).join('');
  return `<div class="cal-nav"><button type="button" class="nav-btn" data-cal="-1" aria-label="前の月">‹</button>
      <h2 class="cal-title">${cal.y}年 ${cal.m}月</h2><button type="button" class="nav-btn" data-cal="1" aria-label="次の月">›</button>
      <button type="button" class="ghost" data-cal="0">今月</button></div>
    <section class="card cal-card"><div class="cal-head">${WEEK.map((x, i) => `<span class="${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${x}</span>`).join('')}</div>
      <div class="cal-grid">${cells}</div><div class="legend">${legend}</div></section>`
    + card('この月の良い日・慎重な日', `<h3>良い日</h3><div class="pills">${best.map(li).join('')}</div><h3>慎重に過ごしたい日</h3><div class="pills">${worst.map(li).join('')}</div>
      <p class="cap">数字は総合スコア。日付をタップするとその日の詳細を開きます。</p>`);
}

export { ymdKey, addDays, STEMS, BRANCHES, pillarName };
