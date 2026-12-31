// What the tests say about a page that stands still (stands-still.ts). The state is the one of a real hang: rlx, the press on the sheet, 31 December, Chromium 1243.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type Page } from '@playwright/test';
import { heldBy, standsStill } from './stands-still';

const event = (pid: number, main: string, pending: boolean, ready: boolean) => ({ pid, name: 'SchedulerStateMachine', args: { cc_scheduler_state: { state_machine: { major_state: { begin_main_frame_state: main }, minor_state: { has_pending_tree: pending, pending_tree_is_ready_for_activation: ready } } } } });

test('a script that waits for a picture that is never ready is named, and the last state counts', () => {
  const stuck = event(7, 'BEGIN_MAIN_FRAME_READY_TO_COMMIT', true, false), idle = event(7, 'BEGIN_MAIN_FRAME_IDLE', false, false);
  expect(heldBy([idle, stuck, event(8, 'BEGIN_MAIN_FRAME_IDLE', false, false)])).toContain('yes, in process 7:');
  expect(heldBy([stuck, idle])).toBe('no (1 pages asked for a frame)');
  expect(heldBy([event(7, 'BEGIN_MAIN_FRAME_READY_TO_COMMIT', true, true)])).toContain('no (');
  expect(heldBy([])).toContain('not known');
});

test('a page that spins is told apart from it', async ({ page, browserName }) => {
  const says = browserName === 'chromium' ? 'no \\([1-9]\\d* pages' : 'not known';
  await page.setContent('<style>@keyframes a { to { translate: 9px } } p { animation: a 1s infinite }</style><p>it moves</p>');
  expect(await standsStill(page)).toMatch(new RegExp(`The script of the page answers: yes .*never ready: ${says}`));
  void page.evaluate(() => { for (;;); }).catch(() => {});
  expect(await standsStill(page)).toMatch(new RegExp(`The script of the page answers: no answer .*never ready: ${says}`));
});

// Is it a script that spins, or a thread that waits for another one? Each page here is made to hang in one way.
test.describe('the threads of the page', () => {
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
});
