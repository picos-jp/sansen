// 単一 HTML（dist/index.html）を作る。JS・CSS・天文計算ライブラリ・解釈文をすべて同梱する。
import { build } from 'esbuild';
import fs from 'node:fs';

const js = await build({
  entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: ['es2020'],
  write: false, legalComments: 'none', charset: 'utf8',
});
const css = await build({ entryPoints: ['src/style.css'], bundle: true, minify: true, write: false, charset: 'utf8' });

const code = js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const style = css.outputFiles[0].text;
let html = fs.readFileSync('src/index.html', 'utf8');
html = html.replace('/*__CSS__*/', () => style).replace('/*__JS__*/', () => code);

// 外部への通信・読み込みが紛れ込んでいないことを確かめる
const banned = [/\bfetch\s*\(/, /XMLHttpRequest/, /WebSocket/, /sendBeacon/, /\bimport\s*\(/, /<script[^>]+src=/i, /<link[^>]+href=/i, /@import/, /url\(\s*['"]?https?:/i];
for (const re of banned) if (re.test(html)) throw new Error(`外部通信の疑い: ${re}`);

fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/index.html', html);
console.log(`dist/index.html ${(html.length / 1024).toFixed(0)} KB`);
