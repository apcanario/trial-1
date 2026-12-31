// What the log says about a page that hangs (stands-still.ts): is it a script that spins, or a thread that waits for another one? Each page here is made to hang in one way.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type Page } from '@playwright/test';
import { standsStill } from './stands-still';

test.skip(({ browserName }) => browserName !== 'chromium' || process.platform !== 'linux', 'the threads are read from Linux, and their processes from Chromium');
// `/never` gets no answer: a page that asks for it in one piece waits below its script, as it waits in Chromium's own code in the hang of TK-61
const server = createServer((q, r) => { if (q.url !== '/never') r.writeHead(200, { 'content-type': 'text/html' }).end('<p>a page'); });
test.beforeAll(() => new Promise<void>(done => server.listen(0, '127.0.0.1', done)));
test.afterAll(() => { server.closeAllConnections(); server.close(); });
/** The main thread of the page's process, as the log has it. */
const said = async (page: Page, hang?: () => void) => {
  await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
  if (hang) await page.evaluate(`setTimeout(${hang}, 50)`);
  await page.waitForTimeout(500);
  return standsStill(page);
};

test('a page that spins: the log says that its main thread works all the time', async ({ page }) => {
  const log = await said(page, () => { for (;;); });
  expect(log).toContain('The script of the page answers: no answer');
  expect(log).toMatch(/main thread: \d+ ms of work in 1000 ms, it spins, in a script or a layout/);
});
test('a page whose thread is held: the log says that it waits for another thread, and does not spin', async ({ page }) => {
  const log = await said(page, () => { const ask = new XMLHttpRequest(); ask.open('GET', '/never', false); ask.send(); });
  expect(log).toContain('The script of the page answers: no answer');
  expect(log).toMatch(/main thread: \d+ ms of work in 1000 ms, it waits for another thread, with no time limit/);
  expect(log).not.toContain('it spins');
});
test('a page that is well: the log says that its main thread waits for work', async ({ page }) => {
  const log = await said(page);
  expect(log).toContain('The script of the page answers: yes');
  expect(log).toMatch(/main thread: \d+ ms of work in 1000 ms, it waits for work in its queue/);
});
