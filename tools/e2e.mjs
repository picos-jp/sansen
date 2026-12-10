// 受け入れ確認：dist/index.html を file:// で開き、全画面が動くこと・外部通信がゼロであること・
// 幅375pxで横にはみ出さないこと・localStorage に保存されることを、ヘッドレス Chrome で確かめる。
//   node tools/e2e.mjs [chrome.exe のパス]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const candidates = [process.argv[2], process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean);
const exe = candidates.find((p) => fs.existsSync(p));
if (!exe) { console.error('Chrome が見つかりません。パスを引数で渡してください。'); process.exit(2); }

const url = pathToFileURL(path.resolve('dist/index.html')).href;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uranai-e2e-'));
const port = 9300 + (process.pid % 500);
const chrome = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--no-first-run', '--disable-extensions', '--window-size=375,812', 'about:blank'], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 50 && !target; i++) {
  await sleep(200);
  try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch { /* 起動待ち */ }
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => { ws.onopen = r; });
let id = 0;
const pending = new Map();
const requests = [];
const errors = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  if (m.method === 'Network.requestWillBeSent') requests.push(m.params.request.url);
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text);
};
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evalJs = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'evaluate failed');
  return r.result.result.value;
};

const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? '✔' : '✖'} ${name}${info ? ` — ${info}` : ''}`); };

try {
  for (const d of ['Network', 'Runtime', 'Log', 'Page']) await send(`${d}.enable`);
  await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url });
  await sleep(800);

  check('file:// で開ける（初回は設定画面）', await evalJs(`location.protocol === 'file:' && !!document.getElementById('profile')`));
  check('真太陽時補正の初期値は OFF', await evalJs(`document.getElementById('profile').trueSolar.checked === false`));
  check('未設定のうちは他のタブに入れない', await evalJs(`document.querySelector('[data-tab="today"]').disabled`));

  // テスト用の出生データを入れる（個人情報ではない任意の値）
  await evalJs(`(() => { const f = document.getElementById('profile'); f.date.value = '1985-07-15'; f.time.value = '12:30'; f.gender.value = 'm'; f.requestSubmit(); })()`);
  await sleep(300);
  check('保存すると今日の運勢が出る', await evalJs(`document.querySelector('#tabbar .on').dataset.tab === 'today' && !!document.querySelector('.gauge')`));
  check('localStorage に保存される', await evalJs(`JSON.parse(localStorage.getItem('uranai.profile.v1')).date === '1985-07-15'`));

  const walk = `(async () => {
    const out = [];
    const wait = () => new Promise((r) => setTimeout(r, 50));
    const snap = (name) => {
      const main = document.querySelector('main');
      const over = [...main.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > 375.5 && !e.closest('.tbl-wrap')).length;
      out.push({ name, sw: document.documentElement.scrollWidth, over, bad: /undefined|NaN|計算できませんでした/.test(main.textContent), len: main.textContent.length });
    };
    for (const seg of ['day', 'week', 'month', 'year']) { document.querySelector('[data-seg="' + seg + '"]').click(); await wait(); snap('今日/' + seg); }
    document.querySelector('[data-shift="1"]').click(); await wait(); snap('年を1つ進める');
    document.querySelector('[data-today]').click(); await wait();
    document.querySelector('[data-tab="calendar"]').click(); await wait(); snap('カレンダー');
    document.querySelector('[data-cal="1"]').click(); await wait(); snap('カレンダー翌月');
    document.querySelector('.cal-cell[data-goto]').click(); await wait(); snap('日付タップ→詳細');
    document.querySelector('[data-tab="natal"]').click(); await wait(); snap('命式（南インド式）');
    document.querySelector('[data-chart="north"]').click(); await wait(); snap('命式（北インド式）');
    document.querySelector('.term').click(); await wait();
    out.push({ name: '用語の説明が開く', sw: 375, over: 0, bad: document.getElementById('tip').hidden, len: document.getElementById('tip').textContent.length });
    document.querySelector('[data-tab="settings"]').click(); await wait(); snap('設定');
    return out;
  })()`;
  for (const r of await evalJs(walk)) check(r.name, r.sw <= 375 && r.over === 0 && !r.bad && r.len > 20, `幅${r.sw}px`);

  // 重みを変えると総合スコアが変わる
  const before = await evalJs(`(() => { document.querySelector('[data-tab="today"]').click(); document.querySelector('[data-seg="day"]').click(); return document.querySelector('.gauge-num').textContent; })()`);
  await evalJs(`(() => { document.querySelector('[data-tab="settings"]').click(); const f = document.getElementById('prefs'); f.jyotish.value = 0; f.kyusei.value = 0; f.bazi.value = 10; f.bazi.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('[data-tab="today"]').click(); })()`);
  const after = await evalJs(`[document.querySelector('.gauge-num').textContent, document.querySelector('.mini-row b').textContent]`);
  check('重みの設定が総合スコアに効く', after[0] === after[1], `${before} → ${after[0]}（四柱推命のみ）`);

  // 再読み込みしてもデータが残り、同じ結果になる（決定性）
  const text1 = await evalJs(`(() => { document.querySelector('[data-today]').click(); return document.querySelector('main').textContent; })()`);
  await send('Page.reload');
  await sleep(800);
  const text2 = await evalJs(`document.querySelector('main').textContent`);
  check('再読み込み後も保存データで同じ結果', text1 === text2 && text1.length > 200);

  // v1.0 で保存したデータ（初期値 ON のまま）は、一度だけ OFF に直る。自分で ON にした値は残る
  await evalJs(`localStorage.setItem('uranai.profile.v1', JSON.stringify({ date: '1985-07-15', time: '12:30', gender: 'm', placeMode: 'city', city: '東京', trueSolar: true }))`);
  await send('Page.reload');
  await sleep(800);
  check('v1.0 の保存データは補正 OFF に移行', await evalJs(`(() => { const p = JSON.parse(localStorage.getItem('uranai.profile.v1')); return p.trueSolar === false && p.v === 2; })()`));
  await evalJs(`(() => { document.querySelector('[data-tab="settings"]').click(); const f = document.getElementById('profile'); f.trueSolar.checked = true; f.requestSubmit(); })()`);
  await send('Page.reload');
  await sleep(800);
  check('自分で ON にした補正は再読み込み後も ON', await evalJs(`(() => { document.querySelector('[data-tab="natal"]').click(); return JSON.parse(localStorage.getItem('uranai.profile.v1')).trueSolar === true && document.querySelector('main').textContent.includes('補正：ON'); })()`));

  // 消去
  await evalJs(`(() => { window.confirm = () => true; document.querySelector('[data-tab="settings"]').click(); document.querySelector('[data-erase]').click(); })()`);
  check('データ消去で初期状態に戻る', await evalJs(`localStorage.getItem('uranai.profile.v1') === null && document.querySelector('[data-tab="today"]').disabled`));

  const external = requests.filter((u) => !u.startsWith('file:') && !u.startsWith('data:') && !u.startsWith('about:'));
  check('外部通信ゼロ', external.length === 0, `リクエスト ${requests.length} 件（すべて file://）${external.join(' ')}`);
  check('コンソールエラーなし', errors.length === 0, errors.join(' | '));

  if (process.argv.includes('--shots')) {
    fs.mkdirSync('docs', { recursive: true });
    await evalJs(`(() => { const f = document.getElementById('profile'); f.date.value = '1985-07-15'; f.time.value = '12:30'; f.gender.value = 'm'; f.requestSubmit(); })()`);
    await sleep(300);
    const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(`docs/${name}.png`, Buffer.from(r.result.data, 'base64')); };
    await shot('today');
    await evalJs(`document.querySelector('[data-tab="calendar"]').click()`); await sleep(150); await shot('calendar');
    await evalJs(`document.querySelector('[data-tab="natal"]').click()`); await sleep(150); await shot('natal');
  }
} finally {
  ws.close();
  chrome.kill();
  await sleep(300);
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* 残っても害はない */ }
}
const failed = results.filter((r) => !r).length;
console.log(failed ? `\n${failed} 件が不合格` : '\nすべて合格');
process.exit(failed ? 1 : 0);
