# CONSTRUCT GRID — Tests

## Node suite (headless logic: geometry, generation, furniture, constraints, exports, samples)

Requires Node.js 18+. From the project root:

```
node tests/run-tests.js
```

Covers: geometry kernel, units/conversions, room-library invariants, procedural generation
(feasibility, zero overlaps, irregular plots, strategy diversity), furniture collision and
auto-arrangement, constraint checks, architecture cleanup/doors, DXF/SVG/PDF/ZIP/JSON exports,
validation, regulation-profile notices, all 10 sample projects, and app-shell wiring
(service-worker cache list, dialog entry points, no unfinished markers).

## Browser suite (canvas exports + IndexedDB)

Open `tests/browser/index.html` in any modern browser (double-click the file, or serve the
project root with `python -m http.server` and browse to `/tests/browser/`). It exercises what
Node cannot: PNG/JPEG canvas exports, IndexedDB project/settings round-trips, and the
Blob download paths. The page prints a PASS/FAIL summary.

## DOM suites (jsdom)

Install once (`npm i jsdom`), then:

```
node tests/boot-test.js      # boots the real index.html — API surface + menu render (23 checks)
node tests/ui-flow-test.js   # drives real dialogs: New Project → Generate → pick alternative
                             # → edit commands → exports (19 checks)
```

`ui-flow-test.js` is the deep end-to-end check: it fills the actual forms, runs the async
generation with its alternatives picker, applies a layout, then exercises copy/paste/delete and
every export format on the live project.

## Sample projects

Each `data/sample-projects/*.json` is a complete, editable project (plot, floors, rooms, walls,
openings, furniture, dimensions). They double as integration fixtures: the Node suite loads
every one, verifies zero room overlaps and re-runs validation on them.
