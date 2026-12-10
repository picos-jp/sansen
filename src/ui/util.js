// 画面まわりの小さな道具
import { GLOSSARY } from '../data/glossary.js';
import { utcToLocal, pad2 } from '../engine/time.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** 用語。タップで説明が開く */
export function term(label, key) {
  const k = key || label;
  if (!GLOSSARY[k]) return esc(label);
  return `<button type="button" class="term" data-term="${esc(k)}">${esc(label)}</button>`;
}

export const WEEK = ['日', '月', '火', '水', '木', '金', '土'];

export function fmtDateTime(ms, tz) {
  const l = utcToLocal(ms, tz);
  return `${l.y}/${l.m}/${l.d} ${pad2(l.h)}:${pad2(l.mi)}`;
}
export function fmtDate(ms, tz) {
  const l = utcToLocal(ms, tz);
  return `${l.y}/${l.m}/${l.d}`;
}
export function fmtMd(ms, tz) {
  const l = utcToLocal(ms, tz);
  return `${l.m}/${l.d}`;
}
export function fmtMdHm(ms, tz) {
  const l = utcToLocal(ms, tz);
  return `${l.m}/${l.d} ${pad2(l.h)}:${pad2(l.mi)}`;
}
export const fmtDeg = (deg) => {
  const d = Math.floor(deg);
  const m = Math.floor((deg - d) * 60);
  return `${d}°${pad2(m)}′`;
};

export function card(title, body, extra = '') {
  return `<section class="card ${extra}">${title ? `<h2>${title}</h2>` : ''}${body}</section>`;
}
