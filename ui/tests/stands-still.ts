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
/** A test is red, perhaps for a page that stood still: what stood still? No script and no frame here: a script of the page spins. The script and no frame here: the browser draws no more for this page, or, when a second page has none either, for all. All of them: it was slow, or the test waited for something else. In an afterEach, for a red test alone; it changes no result. */
export async function standsStill(page: Page) {
  const other = async () => { const second = await page.context().newPage(); try { return await second.evaluate(frame); } finally { void second.close().catch(() => {}); } };
  const [script, drawn, beside] = await Promise.all([within(page.evaluate(() => document.visibilityState)), within(page.evaluate(frame)), within(other(), 8000)]);
  // after the three questions: a second page has its own frames, and they are over by then
  const waits = (await within(held(page), 8000)).replace(/^yes \("(.*)"\)$/, '$1');
  return `what stands still? The script of the page answers: ${script}. The page gets a frame: ${drawn}. A second page of this browser gets one: ${beside}. The script waits for a picture that is never ready: ${waits}.`;
}
