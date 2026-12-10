// 命式ページ（生まれ持ったもの）
import { STEMS, BRANCHES, ELEMENTS, TSUHEN, JUNIUN, stemElement, branchElement } from '../engine/bazi.js';
import { RASHI, NAKSHATRA, GRAHAS, GRAHA_JA, DASHA_YEARS } from '../engine/jyotish.js';
import { STARS, luckyStars } from '../engine/kyusei.js';
import { pad2 } from '../engine/time.js';
import {
  DAYMASTER_TEXT, STRENGTH_TEXT, ELEMENT_TEXT, TSUHEN_TEXT, RASHI_TEXT, NAKSHATRA_TEXT, GRAHA_TEXT,
  DASHA_TEXT, STAR_TEXT, KEISHA_TEXT,
} from '../data/texts.js';
import { radar, southChart, northChart } from './charts.js';
import { term, card, fmtDate, fmtDeg } from './util.js';

const EL_CLASS = ['el-wood', 'el-fire', 'el-earth', 'el-metal', 'el-water'];

function baziSection(natal, nowMs, tz) {
  const b = natal.bazi;
  const keys = ['hour', 'day', 'month', 'year'];
  const names = { hour: '時柱', day: '日柱', month: '月柱', year: '年柱' };
  const row = (label, f) => `<tr><th>${label}</th>${keys.map((k) => `<td>${f(k)}</td>`).join('')}</tr>`;
  const table = `<div class="tbl-wrap"><table class="tbl meishiki">
    <thead><tr><th></th>${keys.map((k) => `<th>${term(names[k])}</th>`).join('')}</tr></thead><tbody>
    ${row(term('通変星'), (k) => (k === 'day' ? term('日主') : term(TSUHEN[b.detail[k].stemTsuhen])))}
    ${row(term('天干'), (k) => `<span class="gz ${EL_CLASS[stemElement(b.pillars[k].stem)]}">${STEMS[b.pillars[k].stem]}</span>`)}
    ${row(term('地支'), (k) => `<span class="gz ${EL_CLASS[branchElement(b.pillars[k].branch)]}">${BRANCHES[b.pillars[k].branch]}</span>`)}
    ${row(term('蔵干'), (k) => b.detail[k].hidden.map((s, i) => (s === null ? '' : `<span class="hid ${i === 2 ? 'main' : ''} ${EL_CLASS[stemElement(s)]}">${STEMS[s]}<small>${TSUHEN[b.detail[k].hiddenTsuhen[i]]}</small></span>`)).join(''))}
    ${row(term('十二運'), (k) => term(JUNIUN[b.detail[k].juniun]))}
    </tbody></table></div>
    <p class="cap">蔵干は左から余気・中気・本気。太字が本気です。色は五行（<span class="el-wood">木</span>・<span class="el-fire">火</span>・<span class="el-earth">土</span>・<span class="el-metal">金</span>・<span class="el-water">水</span>）。</p>`;

  let solar = '<p class="note">真太陽時補正：OFF（標準時のまま時柱を出しています）</p>';
  if (b.solar) {
    const w = b.solar.wall;
    const sg = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}分`;
    solar = `<p class="note">${term('真太陽時')}補正：ON。${w.m}/${w.d} ${pad2(w.h)}:${pad2(w.mi)} として日柱・時柱を出しています（経度 ${sg(b.solar.lonMin)}、${term('均時差')} ${sg(b.solar.eotMin)}、合計 ${sg(b.solar.totalMin)}）。</p>`;
  }

  const el = b.strength.elements;
  const maxI = el.indexOf(Math.max(...el));
  const minI = el.indexOf(Math.min(...el));
  const d = b.daiun;
  const cur = d.cycles.find((c) => nowMs >= c.fromMs && nowMs < c.toMs);
  const daiunRows = d.cycles.map((c) => `<tr class="${c === cur ? 'now' : ''}"><td>${Math.floor(c.age)}歳${Math.floor((c.age % 1) * 12)}か月〜</td><td>${fmtDate(c.fromMs, tz)}〜</td>
    <td class="kanshi-s">${c.name}</td><td>${term(TSUHEN[c.tsuhen])}</td><td>${term(JUNIUN[c.juniun])}</td></tr>`).join('');

  return card(term('四柱推命'), `${table}${solar}
    <h3>${term('日主')}：${STEMS[b.dayMaster]}（${ELEMENTS[stemElement(b.dayMaster)]}の${b.dayMaster % 2 === 0 ? '陽' : '陰'}）</h3>
    <p>${DAYMASTER_TEXT[b.dayMaster]}。</p>
    <p>${term(b.strength.type)}：${STRENGTH_TEXT[b.strength.type]}。</p>
    <h3>${term('五行')}バランス</h3>
    <div class="center">${radar(el)}</div>
    <p>いちばん強いのは<b class="${EL_CLASS[maxI]}">${ELEMENTS[maxI]}</b>（${ELEMENT_TEXT[ELEMENTS[maxI]]}）、いちばん少ないのは<b class="${EL_CLASS[minI]}">${ELEMENTS[minI]}</b>（${ELEMENT_TEXT[ELEMENTS[minI]]}）。少ない五行は、意識して補うと全体が整いやすくなります。</p>
    <p class="cap">数え方：天干1、蔵干は本気1・中気0.5・余気0.3、月支は2倍。</p>
    <h3>${term('大運')}表</h3>
    <p>${d.forward ? '順行' : '逆行'}・${term('起運')} <b>${d.startYears}歳${d.startMonths}か月</b></p>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>年齢</th><th>開始</th><th>干支</th><th>通変星</th><th>十二運</th></tr></thead><tbody>${daiunRows}</tbody></table></div>`);
}

function jyotishSection(natal, nowMs, tz, chartStyle) {
  const j = natal.jyotish;
  const rows = GRAHAS.map((g) => {
    const p = j.planets[g];
    return `<tr><th>${term(GRAHA_JA[g])}${p.retro && g !== 'rahu' && g !== 'ketu' ? `<small> ${term('逆行')}</small>` : ''}</th><td>${term(`${RASHI[p.sign]}座`)} ${fmtDeg(p.deg)}</td><td>第${p.house}室</td><td>${term(NAKSHATRA[p.nak])}<small> ${p.pada}</small></td></tr>`;
  }).join('');
  const dasha = j.dasha.list.map((m) => {
    const now = nowMs >= m.startMs && nowMs < m.endMs;
    const antar = m.antar.map((a) => `<tr class="${nowMs >= a.startMs && nowMs < a.endMs ? 'now' : ''}"><td>${GRAHA_JA[m.lord]}–${GRAHA_JA[a.lord]}</td><td>${fmtDate(a.startMs, tz)}</td><td>${fmtDate(a.endMs, tz)}</td></tr>`).join('');
    return `<details class="dasha ${now ? 'now' : ''}" ${now ? 'open' : ''}><summary><b>${GRAHA_JA[m.lord]}期</b><span>${fmtDate(m.startMs, tz)}〜${fmtDate(m.endMs, tz)}（${DASHA_YEARS[m.lord]}年）</span>${now ? '<span class="badge ok">今</span>' : ''}</summary>
      <p>${DASHA_TEXT[m.lord]}。</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>${term('アンタルダシャー')}</th><th>開始</th><th>終了</th></tr></thead><tbody>${antar}</tbody></table></div></details>`;
  }).join('');
  return card(term('ジョーティシュ'), `
    <div class="seg small" role="tablist"><button type="button" data-chart="south" class="${chartStyle === 'south' ? 'on' : ''}">南インド式</button><button type="button" data-chart="north" class="${chartStyle === 'north' ? 'on' : ''}">北インド式</button></div>
    <div class="center">${chartStyle === 'north' ? northChart(j) : southChart(j)}</div>
    <p class="cap">${term('ラーシチャート')}。日=太陽 月=月 火=火星 水=水星 木=木星 金=金星 土=土星 ラ=ラーフ ケ=ケートゥ。ᴿ は逆行。${term('アヤナムシャ')}はラヒリ。</p>
    <div class="kv"><span class="k">${term('ラグナ')}</span><span class="v">${term(`${RASHI[j.lagna.sign]}座`)} ${fmtDeg(j.lagna.deg)}</span></div>
    <p>${RASHI_TEXT[j.lagna.sign]}。これが体質と人生の土台になります。</p>
    <div class="kv"><span class="k">${term('月星座')}</span><span class="v">${term(`${RASHI[j.moonSign]}座`)}</span></div>
    <p>${RASHI_TEXT[j.moonSign]}。心の動き方と日々の運の基準です。</p>
    <div class="kv"><span class="k">${term('ナクシャトラ')}</span><span class="v">${term(NAKSHATRA[j.nakshatra])} 第${j.pada}${term('パダ')}</span></div>
    <p>${NAKSHATRA_TEXT[j.nakshatra]}。</p>
    <h3>9惑星の位置</h3>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>天体</th><th>星座</th><th>室</th><th>ナクシャトラ</th></tr></thead><tbody>${rows}</tbody></table></div>
    <h3>ヴィムショッタリ・${term('ダシャー')}</h3>
    <p class="cap">${term('マハーダシャー')}をタップすると${term('アンタルダシャー')}が開きます。1年＝365.25日で計算。</p>
    ${dasha}`);
}

function kyuseiSection(natal) {
  const k = natal.kyusei;
  const lucky = luckyStars(k.honmei).map((s) => STARS[s]).join('、');
  return card(term('九星気学'), `
    <div class="kv big"><span class="k">${term('本命星')}</span><span class="v">${STARS[k.honmei]}</span></div>
    <p>${STAR_TEXT[k.honmei].split('：')[1]}。</p>
    <div class="kv big"><span class="k">${term('月命星')}</span><span class="v">${STARS[k.getsumei]}</span></div>
    <p>内面には${STAR_TEXT[k.getsumei].split('：')[1]}。</p>
    <div class="kv big"><span class="k">${term('傾斜')}</span><span class="v">${k.keisha.palace}傾斜</span></div>
    <p>${KEISHA_TEXT[k.keisha.dir]}。${k.keisha.special ? '<small>（本命星と月命星が同じ場合の特例による）</small>' : ''}</p>
    <h3>相性のよい星</h3><p>${lucky}。これらの星が巡る方位が${term('吉方')}の候補になります。</p>`);
}

export function renderNatal(natal, nowMs, tz, chartStyle, profileLine) {
  return `<p class="range">${profileLine}</p>`
    + baziSection(natal, nowMs, tz)
    + jyotishSection(natal, nowMs, tz, chartStyle)
    + kyuseiSection(natal);
}

export { TSUHEN_TEXT, GRAHA_TEXT };
