Swap time, chart in view, limit 200 ms. On branch `keep/swap-time` only.

Cause of the thin margin, tested: in the frame of a change, the board wore the layout CSS of all parts, not only of those in view.

Correction: `ui/gallery/board.js`, `board_build.py`. Medians 156 to 172 ms, before 181 to 199.

Over the limit, 10 runs each in turns:
- Round 1: old 2, new 2.
- Round 2: old 3, new 0.

All 117 parts look the same in that frame. The planted slow chart is found, 3 of 3.

Not known: why some swaps take 1.5 to 3 times as long. Ruled out: the CPU brake (as many without it), more work in the frame (traces).

Not in the test: after 300 ms of rest a swap takes twice as long.

Not tested: WebKit, GitHub's runners.
