import { readFileSync, readdirSync } from 'node:fs';
import type { Page } from '@playwright/test';

type Said = string;
const within = (work: Promise<unknown>, ms = 4000): Promise<Said> => { let t: ReturnType<typeof setTimeout>; return Promise.race([work.then(v => `yes (${JSON.stringify(v)})`, e => `no: ${String(e).split('\n')[0]}`), new Promise<Said>(r => { t = setTimeout(() => r(`no answer in ${ms} ms`), ms); })]).finally(() => clearTimeout(t)); };
const frame = () => new Promise<string>(done => { const from = performance.now(); requestAnimationFrame(() => done(`${Math.round(performance.now() - from)} ms`)); });
type Event = { pid: number; name: string; args?: any };
/** From a trace of the browser: which page has its script waiting for a picture that is never ready? The script has handed over a change and waits, with no limit, until the picture before it is shown; that one waits for drawing tasks. No code of a page is in that wait (step TK-62). */
export function heldBy(events: Event[]): string {
  const last = new Map<number, any>();
  for (const e of events) { const state = e.name === 'SchedulerStateMachine' && e.args?.cc_scheduler_state?.state_machine; if (state) last.set(e.pid, state); }
  if (!last.size) return 'not known, no page asked for a frame';
  const held = [...last].filter(([, s]) => s.major_state?.begin_main_frame_state === 'BEGIN_MAIN_FRAME_READY_TO_COMMIT' && s.minor_state?.has_pending_tree && !s.minor_state.pending_tree_is_ready_for_activation);
  return held.length ? `yes, in process ${held.map(([pid]) => pid).join(', ')}: the drawing in the browser stopped, not a script` : `no (${last.size} pages asked for a frame)`;
}
/** One second of the browser's own trace. */
async function held(page: Page) {
  if (page.context().browser()?.browserType().name() !== 'chromium') return 'not known, for only Chromium tells it';
  const cdp = await page.context().browser()!.newBrowserCDPSession(), events: Event[] = [];
  cdp.on('Tracing.dataCollected', d => { events.push(...d.value as unknown as Event[]); });
  const all = new Promise<void>(done => { cdp.on('Tracing.tracingComplete', () => done()); });
  await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['cc', 'disabled-by-default-cc.debug.scheduler'] } });
  await new Promise(done => setTimeout(done, 1000));
  await cdp.send('Tracing.end');
  await all;
  await cdp.detach();
  return heldBy(events);
}
const LOOK = 1000;
/** One thread, from Linux: its name, the processor time it had, and what it waits in. */
const thread = (pid: number, tid: string) => {
  const file = (name: string) => { try { return readFileSync(`/proc/${pid}/task/${tid}/${name}`, 'utf8').trim(); } catch { return ''; } };
  const stat = file('stat').replace(/^.*\) /s, '').split(' '), call = file('syscall').split(' ');
  // futex (202 on x64, 98 on arm64): its fourth argument is the time limit. The queue of an idle thread has one; a wait for another thread has none. A thread of messages has its queue in epoll
  const arm = process.arch === 'arm64', futex = call[0] === (arm ? '98' : '202'), poll = (arm ? ['22', '441'] : ['232', '281', '441']).includes(call[0]);
  return { name: file('comm'), ms: (+stat[11] + +stat[12]) * 10, waits: !call[0] ? 'what it waits for cannot be read' : call[0] === 'running' ? 'it runs' : futex ? +call[4] ? 'it waits for work in its queue' : 'it waits for another thread, with no time limit' : poll ? 'it waits for work in its queue' : `it waits in the system call ${call[0]}` };
};
/** Which thread of the page hangs, and in what: of each process that draws pages, the main thread and the one that puts the picture together. Linux and Chromium alone. */
export async function threads(page: Page): Promise<Said> {
  const cdp = await page.context().browser()!.newBrowserCDPSession();
  try {
    const pids = (await cdp.send('SystemInfo.getProcessInfo')).processInfo.filter(p => p.type === 'renderer').map(p => p.id);
    const read = () => pids.flatMap(pid => { try { return readdirSync(`/proc/${pid}/task`).map(tid => ({ pid, tid, ...thread(pid, tid) })).filter(t => +t.tid === pid || t.name === 'Compositor'); } catch { return []; } });
    const before = read();
    await new Promise(r => setTimeout(r, LOOK));
    return read().map(t => {
      const main = +t.tid === t.pid, ms = t.ms - (before.find(b => b.tid === t.tid)?.ms ?? 0);
      return `process ${t.pid}, ${main ? 'main thread' : 'compositor'}: ${ms} ms of work in ${LOOK} ms, ${ms > LOOK / 2 ? main ? 'it spins, in a script or a layout' : 'it spins' : t.waits}`;
    }).join('; ') || 'no thread can be read here';
  } finally { void cdp.detach().catch(() => {}); }
}
/** A test is red, perhaps for a page that stood still: what stood still? No script and no frame here: the main thread of the page is held, and `threads` says how. It spins: look for a loop in a script. It waits for another thread with no time limit: no loop. That was the hang of TK-61: Chromium waited, before it asked what lies under the mouse, for its compositor, and that for drawing that never came (work/reports/TK-61.md and TK-62.md). The script and no frame here: the browser draws no more for this page, or, when a second page has none either, for all. All of them: it was slow, or the test waited for something else. In an afterEach, for a red test alone; it changes no result. */
export async function standsStill(page: Page) {
  const kept = await within(threads(page), 4000); // first: the second page has a process too
  const other = async () => { const second = await page.context().newPage(); try { return await second.evaluate(frame); } finally { void second.close().catch(() => {}); } };
  const [script, drawn, beside] = await Promise.all([within(page.evaluate(() => document.visibilityState)), within(page.evaluate(frame)), within(other(), 8000)]);
  // after the three questions: a second page has its own frames, and they are over by then
  const waits = (await within(held(page), 8000)).replace(/^yes \("(.*)"\)$/, '$1');
  return `what stands still? The script of the page answers: ${script}. The page gets a frame: ${drawn}. A second page of this browser gets one: ${beside}. The script waits for a picture that is never ready: ${waits}. The threads of the page: ${kept}.`;
}
