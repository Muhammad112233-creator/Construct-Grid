# CONSTRUCT GRID

**Professional architectural planning CAD — runs entirely in your browser, fully offline.**

CONSTRUCT GRID is a complete desktop-style architectural design application: plot planning,
constraint-based procedural floor-plan generation, full 2D CAD editing, furniture layout with
collision checking, multi-floor buildings, a real-time 3D workspace, validation against
regulation profiles, and exports to PNG / JPEG / SVG / PDF / DXF / JSON / ZIP.

No backend. No accounts. No paid APIs. Your projects are stored in your browser.

---

## Highlights

- **Constraint-based plan generation** — a real packing search (not random rectangles): rooms keep
  true dimensions, cannot overlap, must fit within setbacks, follow placement logic (bedrooms away
  from the road, wet rooms grouped, living near the entrance) and come in **8 strategies**
  (family, compact, central corridor, side corridor, courtyard, privacy, light, mixed) producing
  genuinely different alternatives with honest feasibility (it says "does not fit" when it doesn't).
- **Full CAD toolset** — walls with intersection cleanup, doors/windows that snap to walls, rooms,
  dimensions, text, plot boundaries, furniture; select/move/rotate/copy/paste/undo/redo.
- **Furniture library** — 53 parametric items with SVG symbols and 3D models; SAT-based collision
  and clearance checking; per-room auto-arrangement.
- **Multi-floor buildings** — add storeys, switch floors, see them stacked in 3D.
- **3D workspace** — Three.js (bundled locally) with PBR-mapped materials from a 91-material
  procedural texture library, orbit controls, day/night lighting.
- **Validation & regulations** — 10 built-in profiles (DHA Lahore/Karachi/Islamabad/Multan, LDA,
  CDA, Bahria Town, generic residential/commercial). All values that could not be verified against
  official current documents are labelled **UNVERIFIED**; the software repeatedly states that
  final approval must be confirmed with the relevant authority or a qualified professional.
- **Real exports** — DXF with genuine CAD entities and layer tables (opens in AutoCAD, LibreCAD,
  FreeCAD…), multi-size PDF sheets, SVG, PNG/JPEG, JSON project files, ZIP backups (all built
  locally; the ZIP/PDF writers are hand-written and dependency-free).
- **Robust storage** — IndexedDB autosave, named versions, project manager, ZIP backup/restore.
- **Offline PWA** — service-worker cached; installable; works with no network after first load.
- **10 sample projects** — 5/7/10 Marla & 1/2 Kanal houses, corner trapezoid plot, irregular
  pentagon plot, two-storey house, commercial shop, office — all genuinely editable.

## Quick start

double-click `index.html`.

## Verify the build

## Documentation

| Guide                           | File                                       |
| ------------------------------- | ------------------------------------------ |
| User guide                      | `documentation/user-guide.md`              |
| Installation                    | `documentation/installation.md`            |
| Windows + VS Code for beginners | `documentation/vscode-windows-beginner.md` |
| GitHub Pages deployment         | `documentation/github-pages-guide.md`      |
| Project file format             | `documentation/project-format.md`          |
| Keyboard shortcuts              | `documentation/shortcuts.md`               |
| Export guide                    | `documentation/export-guide.md`            |
| Troubleshooting                 | `documentation/troubleshooting.md`         |
| Developer guide                 | `documentation/developer-guide.md`         |
| Tests                           | `tests/README.md`                          |

## Project structure

```
index.html            app shell            js/       19 application modules
css/                  10 stylesheets       data/     samples, furniture catalog, regulation profiles
assets/               textures, models, symbols, icons, illustrations
libraries/            bundled Three.js r128 + OrbitControls
scripts/              asset/sample/manifest builders   tests/   Node + browser suites
documentation/        all guides above
```

## Requirements

Any modern browser (Chrome/Edge 90+, Firefox 88+, Safari 15+). Node.js 18+ and Python 3 only for
rebuilding assets and running tests — not for using the app.

## Important disclaimer

CONSTRUCT GRID performs **architectural feasibility checks only**. It is not certified structural,
MEP or engineering analysis. Regulation profiles contain values marked UNVERIFIED where they could
not be confirmed against official current documents. **Final approval must always be confirmed
with the relevant authority and a qualified professional before any construction.**

## License

MIT — see `LICENSE`.
