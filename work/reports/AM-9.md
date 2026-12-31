Result: DONE

The patch is in: version 0.6.0, its changelog, and a list that the `take.py` of 0.5.0 refuses. Two changes of mine in `ui/product/CHANGELOG.md`: line 5 has the date 31 December, not 29 December; line 9 takes the name of the repo from `name.json`.

Tested here:
- Folder built; all 126 components taken from it in 15 themes.
- The old `take.py` stops and writes nothing.
- Still running when this was written: `lib-install`, `lib-guides`, `lib-docs` in Chromium, and one test of `test_docs`. The other suites that I ran passed.
- Red as on main, for `docs/plans/` is not here: `test_guides`, `test_learn`, `test_beside`, `test_rcl`, `test_states`.

`ui/product/README.md` still says "armory" (lines 5, 14, 19); not changed.

Not tested: an update from the real 0.5.0, the counts 88 and 25, WebKit, the release text (its plan is not here).
