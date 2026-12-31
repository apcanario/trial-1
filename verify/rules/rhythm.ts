// rhythm: no two text blocks touch. Inside each box named by `@rhythm` (the body when none is named), two lines of
// text of two different blocks, one above the other, are at least `rhythm` px apart, or a rule between them (a
// border-top or -bottom of an element not framed on its sides) has at least that much on either side.
import type { Check } from '../config.ts';
import { inPage } from './common.ts';

export const check: Check = (page, o) => inPage(page, String.raw`
const out = [], min = arg.min; let n = 0;
const clear = c => { const m = (c || '').match(/rgba?\(([^)]+)\)/); if (!m) return true;
  const p = m[1].split(/[ ,\/]+/).filter(Boolean); return p.length > 3 && parseFloat(p[3]) === 0; };
const ruled = (cs, s) => parseFloat(cs['border' + s + 'Width']) > 0 && cs['border' + s + 'Style'] !== 'none' && !clear(cs['border' + s + 'Color']);
const framed = cs => ['Left', 'Right', 'Top', 'Bottom'].every(s => ruled(cs, s)) || !clear(cs.backgroundColor);
let boxes = [];
for (const s of (arg.boxes.length ? arg.boxes : ['body'])) { try { boxes.push(...document.querySelectorAll(s)); } catch (e) {} }
boxes = [...new Set(boxes)].filter(b => !boxes.some(o => o !== b && o.contains(b)) && !hiddenish(b));
for (const box of boxes) {
  const blocks = new Map();
  for (const t of textNodes(box)) {
    const el = t.parentElement;
    if (!el || el.closest('svg') || hiddenish(el) || ['SCRIPT', 'STYLE'].includes(el.tagName)) continue;
    let blk = el, frame = null;
    while (blk !== box && getComputedStyle(blk).display.startsWith('inline')) {
      if (getComputedStyle(blk).display === 'inline-block' && framed(getComputedStyle(blk))) frame = blk;
      blk = blk.parentElement;
    }
    if (blk !== box && getComputedStyle(blk).float !== 'none' && blk.nextElementSibling) blk = blk.nextElementSibling;
    let rects;
    if (frame) rects = [frame.getBoundingClientRect()];
    else if (blk !== box && el === blk && framed(getComputedStyle(blk)) && blk.getBoundingClientRect().width < box.getBoundingClientRect().width / 2)
      rects = [blk.getBoundingClientRect()];
    else rects = rangeRects(t, 0, t.nodeValue.length);
    rects = rects.filter(r => r.width > 0.5 && r.height > 0.5);
    if (!rects.length) continue;
    if (!blocks.has(blk)) blocks.set(blk, []);
    blocks.get(blk).push(...rects);
  }
  n += blocks.size;
  const rules = [];
  for (const e of [box, ...box.querySelectorAll('*')]) {
    if (e.closest('svg') || hiddenish(e)) continue;
    const cs = getComputedStyle(e), r = e.getBoundingClientRect();
    if ((ruled(cs, 'Left') && ruled(cs, 'Right')) || !r.width) continue;
    if (ruled(cs, 'Top')) rules.push({ t: r.top, b: r.top + parseFloat(cs.borderTopWidth), l: r.left, r: r.right });
    if (ruled(cs, 'Bottom')) rules.push({ t: r.bottom - parseFloat(cs.borderBottomWidth), b: r.bottom, l: r.left, r: r.right });
  }
  // only lines near each other can be too close: the lines sorted by their top and the rules by theirs, and for each
  // line only the part of the list that begins between its top and min px under its foot (1 px wider; then the exact test)
  const list = [...blocks.entries()], seen = new Set(), lines = [];
  list.forEach(([, rs], i) => { for (const r of rs) lines.push({ r, i, at: lines.length }); });
  lines.sort((p, q) => p.r.top - q.r.top);
  rules.sort((p, q) => p.t - q.t);
  const tops = lines.map(x => x.r.top), ruleTops = rules.map(x => x.t);
  const from = (tops, y) => { let lo = 0, hi = tops.length; while (lo < hi) { const m = (lo + hi) >> 1; if (tops[m] < y) lo = m + 1; else hi = m; } return lo; };
  for (const [i, [A, ra]] of list.entries()) {
    const worsts = new Map(), skip = new Map(), before = new Map();
    const once = (map, j, f) => { if (!map.has(j)) map.set(j, f()); return map.get(j); };
    for (const a of ra) {
      const near = [];
      for (let k = from(tops, a.top - 1); k < lines.length && tops[k] < a.bottom + min + 1; k++) {
        const x = lines[k], b = x.r;
        if (x.i !== i && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && b.top >= a.top - 0.5 && b.top - a.bottom < min - 0.5) near.push(x);
      }
      near.sort((p, q) => p.at - q.at);   // the order of the page: of two equal gaps the first one is reported
      for (const { r: b, i: j } of near) {
        const B = list[j][0];
        if (once(skip, j, () => A.contains(B) || B.contains(A))) continue;
        if (b.top < a.top + 0.5 && once(before, j, () => A.compareDocumentPosition(B) & Node.DOCUMENT_POSITION_PRECEDING)) continue;
        const l = Math.max(a.left, b.left), r = Math.min(a.right, b.right), gap = b.top - a.bottom, between = [];
        for (let k = from(ruleTops, a.bottom - 0.5); k < rules.length && ruleTops[k] <= b.top + 0.5; k++) {
          const x = rules[k];
          if (x.r - Math.max(x.l, l) > 1 && Math.min(x.r, r) - x.l > 1 && x.b <= b.top + 0.5) between.push(x);
        }
        let at = a.bottom, least = Infinity;
        for (const x of between) { least = Math.min(least, x.t - at); at = Math.max(at, x.b); }
        least = Math.min(least, b.top - at);
        if (between.length && least >= min - 0.5) continue;
        const v = between.length ? least : gap, worst = worsts.get(j);
        if (!worst || v < worst.v) worsts.set(j, { v, why: between.length ? 'a rule ' + Math.max(0, least).toFixed(1) + ' px from a line of text' : gap.toFixed(1) + ' px apart' });
      }
    }
    for (const [j, worst] of [...worsts].sort((p, q) => p[0] - q[0])) {
      const B = list[j][0], key = sel(A) + ' / ' + sel(B);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(sel(A) + ' "' + cut(A.textContent, 24) + '" and ' + sel(B) + ' "' + cut(B.textContent, 24) + '": ' + worst.why + ', under ' + min + ' px');
    }
  }
}
return { findings: out, examined: n };`, { boxes: o.rhythm, min: o.t.rhythm });
