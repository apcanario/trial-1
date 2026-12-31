On branch `keep/swap-time` only. Base: main with TK-50.

Tested by switching it off: in the frame of a change the board wore the layout CSS of all parts, not of those in view. Corrected in `ui/gallery/board.js`.

Chart in view, limit 200 ms, 10 runs each in turns:
- Over the limit: old 0, new 0.
- Second measure needed: old 3, new 1.
- Medians: old 176 to 195 ms, new 150 to 168.

The planted slow chart is found.

Bursts of slow swaps: reason not known, the machine not ruled out.

After 450 ms of rest, CPU brake 6x, uncorrected: new 389 ms, old 664; without rest 196 and 220. No test sees that.

Not tested: WebKit, GitHub's runners.
