Result: DONE

The patch is in: version 0.6.0, its changelog, and a list that the old `take.py` refuses. I changed two lines of `ui/product/CHANGELOG.md`: line 5 has the date 31 December, not 29 December; line 9 takes the repo name from `name.json`.

Tested here:
- 126 components taken from the built folder in 15 themes.
- The old `take.py` stops and writes nothing.
- `test_product`, `test_take`, `test_take_tag`, `test_docs`: passed.
- Chromium, install, guides, docs: 667 passed, 1 failed, 107 skipped. The failure and those in five suites of `ui/`, need `docs/plans/`, not here.

`ui/product/README.md` still says "armory" (lines 5, 14, 19).

No release text is written.

Not tested: an update from the real 0.5.0, the counts 88 and 25, WebKit.
