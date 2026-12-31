import { readFileSync, readdirSync } from 'node:fs';
import type { Page } from '@playwright/test';

type Said = string;
const within = (work: Promise<unknown>, ms = 4000): Promise<Said> => { let t: ReturnType<typeof setTimeout>; return Promise.race([work.then(v => `yes (${JSON.stringify(v)})`, e => `no: ${String(e).split('\n')[0]}`), new Promise<Said>(r => { t = setTimeout(() => r(`no answer in ${ms} ms`), ms); })]).finally(() => clearTimeout(t)); };
const frame = () => new Promise<string>(done => { const from = performance.now(); requestAnimationFrame(() => done(`${Math.round(performance.now() - from)} ms`)); });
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
/** A test is red, perhaps for a page that stood still: what stood still? No script and no frame here: the main thread of the page is held, and `threads` says how. It spins: look for a loop in a script. It waits for another thread with no time limit: no loop. That was the hang of TK-61: Chromium waited, before it asked what lies under the mouse, for a picture that its compositor never took over (work/reports/TK-61.md). The script and no frame here: the browser draws no more for this page, or, when a second page has none either, for all. All of them: it was slow, or the test waited for something else. In an afterEach, for a red test alone; it changes no result. */
export async function standsStill(page: Page) {
  const held = await within(threads(page)); // first: the second page has a process too
  const other = async () => { const second = await page.context().newPage(); try { return await second.evaluate(frame); } finally { void second.close().catch(() => {}); } };
  const [script, drawn, beside] = await Promise.all([within(page.evaluate(() => document.visibilityState)), within(page.evaluate(frame)), within(other(), 8000)]);
  return `what stands still? The script of the page answers: ${script}. The page gets a frame: ${drawn}. A second page of this browser gets one: ${beside}. The threads of the page: ${held}.`;
}
