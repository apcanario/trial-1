// What the tests say about a page that stands still (stands-still.ts). The state is the one of a real hang: rlx, the press on the sheet, 31 December, Chromium 1243.
import { expect, test } from '@playwright/test';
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
