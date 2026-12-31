// The rhythm rule on long pages: it looks only at lines near each other, and what it reports keeps its words and its order.
import { test, expect, type Page } from '@playwright/test';
import { check } from '../rules/rhythm.ts';
import type { Opts } from '../config.ts';

const opts = { rhythm: [], t: { rhythm: 6 } } as unknown as Opts;
const show = (page: Page, body: string) => page.setContent(`<!doctype html><html lang="en"><title>t</title>
<style>body { margin: 0; font: 16px/20px sans-serif } p { margin: 0 }
b { display: inline-block; height: 20px; vertical-align: top; background: #eee }</style><body>${body}`);

test('a page of 3,000 lines takes less than 0.3 s', async ({ page }) => {
  await show(page, '<p style="margin:8px 0">Permission is granted, free of charge</p>'.repeat(3000));
  const times: number[] = [];
  for (let i = 0; i < 3; i++) {   // the best of three: another test on the same machine does not count
    const t = performance.now(), r = await check(page, opts);
    times.push(performance.now() - t);
    expect(r).toEqual({ findings: [], examined: 3000 });
  }
  expect(Math.min(...times), `ms: ${times.map(Math.round).join(', ')}`).toBeLessThan(300);
});

test('the findings: the smallest gap of two blocks, a rule between them, in the order of the page', async ({ page }) => {
  // framed boxes of 20 px, so that no font changes a gap; #low stands first in the page and last on the screen
  await show(page, `<p id="low" style="position:absolute;top:200px"><b>Low</b></p>
<p id="a"><b>A</b></p><p id="b" style="margin-top:3px"><b>B</b></p><p id="c" style="margin-top:2px;border-top:1px solid #000;padding-top:1px"><b>C</b></p>
<p id="far" style="margin-top:40px"><b>Far</b></p><p id="over" style="position:absolute;top:184px"><b>Over</b></p>`);
  const r = await check(page, opts);
  expect(r.examined).toBe(6);
  expect(r.findings).toEqual([
    'p#a "A" and p#b "B": 3.0 px apart, under 6 px',
    'p#b "B" and p#c "C": a rule 1.0 px from a line of text, under 6 px',
    'p#over "Over" and p#low "Low": -4.0 px apart, under 6 px',
  ]);
});
