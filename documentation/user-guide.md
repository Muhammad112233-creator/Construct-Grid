# CONSTRUCT GRID — User Guide

CONSTRUCT GRID is a complete architectural planning CAD application that runs entirely in your
browser. It works offline after the first load, stores projects in your browser (IndexedDB), and
exports industry-standard files.

## 1. The workspace

- **Menu bar** — File, Edit, View, Draw, Architecture, Generation, Settings, Help. Every menu
  entry performs a real action.
- **Tool palette (left)** — select, wall, door, window, room, dimension, text, north arrow,
  furniture, and navigation tools. Keyboard shortcuts are listed in Help › Keyboard Shortcuts.
- **Canvas (center)** — 2D plan workspace with pan/zoom, snap-to-grid, snap-to-objects and
  ortho mode. Toggle grid with the status-bar buttons or `G`.
- **Right panel** — Layers list, Object Navigator (tree of every element), and Properties of the
  selection.
- **Status bar** — cursor coordinates, zoom level, drawing settings, validation badge.
- **3D tab** — switch between the 2D workspace and a real-time 3D view (Three.js) with orbit,
  pan, zoom, texture-mapped materials and day/night lighting.

## 2. Start a project

**File › New Project** asks for name, plot dimensions (metres, feet, Marla or Kanal), setbacks,
road side, building type and regulation profile. The plot appears with setback lines and a north
arrow.

Draw a **custom plot boundary** with the Plot tool for irregular (trapezoid, pentagon) sites —
generation works on any polygon.

## 3. Generate a floor plan

**Generation › Generate Plan** (or `Ctrl+G`) opens the planning dialog:

1. **Rooms** — add rooms (bedroom, kitchen, bathroom, lounge, …), set counts, and mark adjacency
   wishes ("near kitchen"). Minimum sizes come from the room library and cannot be violated.
2. **Mode** — _Automatic_ (procedural generator), _Manual_ (start empty and draw), or _Hybrid_
   (generate, then edit freely).
3. **Strategy** — family-oriented, compact, central corridor, side corridor, courtyard, privacy,
   light, or **mixed** (the engine tries them all and keeps the best-scoring feasible result).
4. **Generate** produces up to 8 genuinely different alternatives, ranked feasible-first with a
   score breakdown (fit, adjacency, setbacks, circulation, area efficiency). Preview each one and
   apply the best.

The generator performs a real constraint-satisfaction packing search: rooms keep their true
dimensions, cannot overlap, must sit inside the buildable area (plot minus setbacks), follow
placement style rules (bedrooms away from the road, kitchen/bath grouped for wet services,
living near the entrance), and the result is verified before it is shown as feasible. If the
program truly does not fit, the tool says so honestly instead of faking a layout.

## 4. Draw and edit (CAD tools)

- **Wall** — click-drag chains; type in exact lengths; wall intersections are cleaned
  automatically (Architecture › Clean Wall Intersections).
- **Door / Window** — placed on walls; they snap to wall centrelines; adjust width/height and
  swing direction in Properties.
- **Room** — draw a room rectangle; it is validated against minimum dimensions and area.
- **Dimension** — click two points for a live dimension line; unit display follows project units.
- **Text / Label** — annotations with size and rotation.
- **Furniture** — the library browser (Architecture › Furniture Library) shows categories
  (bedroom, living, kitchen, bath, office, outdoor). Placement checks collisions, door swings and
  clearance; misplaced items are flagged and can be auto-arranged per room.
- **Select / Move / Rotate / Copy / Paste / Delete / Undo / Redo** — standard editing on any
  object, with multi-select and marquee selection.

## 5. Floors

**Architecture › Add Floor** stacks additional storeys. The Ground Floor is created
automatically. Switch floors in the floor selector; each floor has its own rooms, walls and
furniture, and the 3D view stacks them with the defined floor height.

## 6. Validation & regulations

**Architecture › Validate** (or `Ctrl+Shift+V`) runs the rule engine: room overlaps, minimum
sizes/areas, containment within setbacks, missing doors/windows, accessibility clearances,
and profile-specific checks.

**Settings › Regulation Profiles** lists 10 profiles (DHA Lahore/Karachi/Islamabad/Multan, LDA,
CDA, Bahria Town, generic residential/commercial). ⚠ Every profile is clearly marked UNVERIFIED
where values could not be checked against an official current document — the application states
repeatedly that final approval must be confirmed with the relevant authority or a qualified
professional. Never treat generated rule values as certified.

## 7. Save, backup, autosave

- Projects persist in browser storage (IndexedDB) automatically — the status bar shows
  "Saved / Autosaved at …".
- **File › Projects** lists, opens, duplicates, renames, archives and deletes projects.
- **File › Export Project ZIP** produces a full backup (project.json + per-floor JSON + SVG + DXF).
  **File › Import Project** restores from such a ZIP or a project JSON.
- **File › Save Version** snapshots a named version; **File › Version History** restores any of them.

## 8. Export

See `documentation/export-guide.md`. Quick reference: PNG, JPEG (raster), SVG, PDF (multi-size
sheets), DXF (real CAD geometry with layers), JSON (project), ZIP (backup bundle).

## 9. Samples

**Help › Sample Projects** (or the start dialog) opens 10 fully editable examples: 5/7/10 Marla
and 1/2 Kanal houses, a corner trapezoid plot, an irregular pentagon plot, a two-storey house, a
commercial shop and an office layout. "Open copy" creates an independent project you can edit,
generate from, and export.

## 10. Offline use

After the first load the service worker caches the whole application (code, furniture catalog,
regulation profiles, texture library). It then works with no network: press `F5` while offline
and the app still opens.
