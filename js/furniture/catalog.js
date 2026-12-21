/* CONSTRUCT GRID — furniture & object catalog
 * Every item has real-world dimensions (metres) and a top-view SVG drawing
 * defined in a unit square (0..1 x 0..1) that is scaled to w/h at render time.
 * The same definitions are exported to data/furniture-catalog/*.svg by
 * scripts/build-asset-library.js (single source of truth).
 */
(function () {
  'use strict';
  var CG = (window.CG = window.CG || {});

  // svg: array of path/rect/circle descriptors in unit space.
  // kinds: 'outline' (main outline), 'detail' (inner lines), 'fill' (filled shape)
  var CATALOG = [
    // ------------------------------------------------------------ bedroom
    { id: 'single-bed', name: 'Single Bed', cat: 'Bedroom', w: 0.99, h: 2.03, svg: [
      { k: 'rect', x: 0.02, y: 0.02, w: 0.96, h: 0.96, t: 'outline' },
      { k: 'rect', x: 0.08, y: 0.04, w: 0.84, h: 0.16, t: 'detail' },
      { k: 'rect', x: 0.08, y: 0.24, w: 0.84, h: 0.70, t: 'detail' } ] },
    { id: 'double-bed', name: 'Double Bed', cat: 'Bedroom', w: 1.52, h: 2.03, svg: [
      { k: 'rect', x: 0.02, y: 0.02, w: 0.96, h: 0.96, t: 'outline' },
      { k: 'rect', x: 0.08, y: 0.04, w: 0.84, h: 0.16, t: 'detail' },
      { k: 'rect', x: 0.08, y: 0.24, w: 0.84, h: 0.70, t: 'detail' } ] },
    { id: 'queen-bed', name: 'Queen Bed', cat: 'Bedroom', w: 1.62, h: 2.13, svg: [
      { k: 'rect', x: 0.02, y: 0.02, w: 0.96, h: 0.96, t: 'outline' },
      { k: 'rect', x: 0.08, y: 0.04, w: 0.84, h: 0.16, t: 'detail' },
      { k: 'rect', x: 0.08, y: 0.24, w: 0.84, h: 0.70, t: 'detail' } ] },
    { id: 'king-bed', name: 'King Bed', cat: 'Bedroom', w: 1.93, h: 2.13, svg: [
      { k: 'rect', x: 0.02, y: 0.02, w: 0.96, h: 0.96, t: 'outline' },
      { k: 'rect', x: 0.08, y: 0.04, w: 0.84, h: 0.16, t: 'detail' },
      { k: 'rect', x: 0.08, y: 0.24, w: 0.84, h: 0.70, t: 'detail' } ] },
    { id: 'bedside-table', name: 'Bedside Table', cat: 'Bedroom', w: 0.45, h: 0.4, svg: [
      { k: 'rect', x: 0.05, y: 0.05, w: 0.9, h: 0.9, t: 'outline' },
      { k: 'circle', cx: 0.5, cy: 0.5, r: 0.16, t: 'detail' } ] },
    { id: 'wardrobe', name: 'Wardrobe', cat: 'Bedroom', w: 1.8, h: 0.6, svg: [
      { k: 'rect', x: 0.02, y: 0.02, w: 0.96, h: 0.96, t: 'outline' },
      { k: 'line', x1: 0.5, y1: 0.02, x2: 0.5, y2: 0.98, t: 'detail' },
      { k: 'line', x1: 0.25, y1: 0.02, x2: 0.25, y2: 0.98, t: 'detail' },
      { k: 'line', x1: 0.75, y1: 0.02, x2: 0.75, y2: 0.98, t: 'detail' } ] },
    { id: 'dressing-table', name: 'Dressing Table', cat: 'Bedroom', w: 1.2, h: 0.45, svg: [
      { k: 'rect', x: 0.02, y: 0.02, w: 0.96, h: 0.96, t: 'outline' },
      { k: 'circle', cx: 0.5, cy: 0.42, r: 0.2, t: 'detail' } ] },
    { id: 'study-table', name: 'Study Table', cat: 'Bedroom', w: 1.2, h: 0.6, svg: [
      { k: 'rect', x: 0.02, y: 0.02, w: 0.96, h: 0.96, t: 'outline' },
      { k: 'rect', x: 0.6, y: 0.1, w: 0.3, h: 0.8, t: 'detail' } ] },
    { id: 'chair', name: 'Chair', cat: 'Bedroom', w: 0.45, h: 0.45, svg: [
      { k: 'rect', x: 0.05, y: 0.05, w: 0.9, h: 0.9, t: 'outline' },
      { k: 'rect', x: 0.12, y: 0.12, w: 0.76, h: 0.3, t: 'detail' } ] },
    { id: 'shelving', name: 'Shelving Unit', cat: 'Bedroom', w: 0.9, h: 0.35, svg: [
      { k: 'rect', x: 0.02, y: 0.02, w: 0.96, h: 0.96, t: 'outline' },
      { k: 'line', x1: 0.02, y1: 0.34, x2: 0.98, y2: 0.34, t: 'detail' },
      { k: 'line', x1: 0.02, y1: 0.67, x2: 0.98, y2: 0.67, t: 'detail' } ] },
    { id: 'tv-unit', name: 'TV Unit', cat: 'Living', w: 1.8, h: 0.45, svg: [
      { k: 'rect', x: 0.02, y: 0.02, w: 0.96, h: 0.96, t: 'outline' },
      { k: 'rect', x: 0.15, y: 0.2, w: 0.7, h: 0.6, t: 'detail' } ] },
    // ------------------------------------------------------------ living
    { id: 'single-sofa', name: 'Single Sofa', cat: 'Living', w: 0.9, h: 0.9, svg: [
      { k: 'rect', x: 0.03, y: 0.03, w: 0.94, h: 0.94, t: 'outline' },
      { k: 'rect', x: 0.12, y: 0.1, w: 0.76, h: 0.35, t: 'detail' },
      { k: 'rect', x: 0.12, y: 0.52, w: 0.76, h: 0.36, t: 'detail' } ] },
    { id: 'two-seater-sofa', name: 'Two-Seater Sofa', cat: 'Living', w: 1.6, h: 0.9, svg: [
      { k: 'rect', x: 0.03, y: 0.03, w: 0.94, h: 0.94, t: 'outline' },
      { k: 'rect', x: 0.08, y: 0.1, w: 0.84, h: 0.35, t: 'detail' },
      { k: 'rect', x: 0.08, y: 0.52, w: 0.84, h: 0.36, t: 'detail' },
      { k: 'line', x1: 0.5, y1: 0.1, x2: 0.5, y2: 0.88, t: 'detail' } ] },
    { id: 'three-seater-sofa', name: 'Three-Seater Sofa', cat: 'Living', w: 2.2, h: 0.95, svg: [
      { k: 'rect', x: 0.03, y: 0.03, w: 0.94, h: 0.94, t: 'outline' },
      { k: 'rect', x: 0.06, y: 0.1, w: 0.88, h: 0.35, t: 'detail' },
      { k: 'rect', x: 0.06, y: 0.52, w: 0.88, h: 0.36, t: 'detail' },
      { k: 'line', x1: 0.36, y1: 0.1, x2: 0.36, y2: 0.88, t: 'detail' },
      { k: 'line', x1: 0.66, y1: 0.1, x2: 0.66, y2: 0.88, t: 'detail' } ] },
    { id: 'l-sofa', name: 'L-Shaped Sofa', cat: 'Living', w: 2.4, h: 2.0, svg: [
      { k: 'rect', x: 0.03, y: 0.03, w: 0.94, h: 0.4, t: 'outline' },
      { k: 'rect', x: 0.03, y: 0.03, w: 0.4, h: 0.94, t: 'outline' },
      { k: 'rect', x: 0.1, y: 0.1, w: 0.8, h: 0.26, t: 'detail' },
      { k: 'rect', x: 0.1, y: 0.1, w: 0.26, h: 0.8, t: 'detail' } ] },
    { id: 'coffee-table', name: 'Coffee Table', cat: 'Living', w: 1.2, h: 0.6, svg: [
      { k: 'rect', x: 0.05, y: 0.05, w: 0.9, h: 0.9, t: 'outline' },
      { k: 'rect', x: 0.15, y: 0.15, w: 0.7, h: 0.7, t: 'detail' } ] },
    { id: 'side-table', name: 'Side Table', cat: 'Living', w: 0.5, h: 0.5, svg: [
      { k: 'circle', cx: 0.5, cy: 0.5, r: 0.45, t: 'outline' } ] },
    { id: 'bookshelf', name: 'Bookshelf', cat: 'Living', w: 0.9, h: 0.35, svg: [
      { k: 'rect', x: 0.02, y: 0.02, w: 0.96, h: 0.96, t: 'outline' },
      { k: 'line', x1: 0.02, y1: 0.34, x2: 0.98, y2: 0.34, t: 'detail' },
      { k: 'line', x1: 0.02, y1: 0.67, x2: 0.98, y2: 0.67, t: 'detail' },
      { k: 'line', x1: 0.34, y1: 0.02, x2: 0.34, y2: 0.34, t: 'detail' },
      { k: 'line', x1: 0.67, y1: 0.34, x2: 0.67, y2: 0.67, t: 'detail' } ] },
    { id: 'console-table', name: 'Console Table', cat: 'Living', w: 1.2, h: 0.35, svg: [
      { k: 'rect', x: 0.02, y: 0.1, w: 0.96, h: 0.8, t: 'outline' } ] },
    // ------------------------------------------------------------ dining
    { id: 'dining-table-4', name: 'Dining Table (4)', cat: 'Dining', w: 1.4, h: 0.9, svg: [
      { k: 'rect', x: 0.05, y: 0.05, w: 0.9, h: 0.9, t: 'outline' },
      { k: 'circle', cx: 0.5, cy: 0.5, r: 0.22, t: 'detail' } ] },
    { id: 'dining-table-6', name: 'Dining Table (6)', cat: 'Dining', w: 1.8, h: 1.0, svg: [
      { k: 'rect', x: 0.05, y: 0.05, w: 0.9, h: 0.9, t: 'outline' },
      { k: 'circle', cx: 0.5, cy: 0.5, r: 0.2, t: 'detail' } ] },
    { id: 'dining-table-8', name: 'Dining Table (8)', cat: 'Dining', w: 2.4, h: 1.1, svg: [
      { k: 'rect', x: 0.05, y: 0.05, w: 0.9, h: 0.9, t: 'outline' },
      { k: 'circle', cx: 0.5, cy: 0.5, r: 0.18, t: 'detail' } ] },
    { id: 'round-table', name: 'Round Table', cat: 'Dining', w: 1.1, h: 1.1, svg: [
      { k: 'circle', cx: 0.5, cy: 0.5, r: 0.46, t: 'outline' } ] },
    { id: 'dining-chair', name: 'Dining Chair', cat: 'Dining', w: 0.45, h: 0.45, svg: [
      { k: 'rect', x: 0.05, y: 0.05, w: 0.9, h: 0.9, t: 'outline' },
      { k: 'rect', x: 0.12, y: 0.12, w: 0.76, h: 0.28, t: 'detail' } ] },
    // ------------------------------------------------------------ kitchen
    { id: 'kitchen-counter', name: 'Kitchen Counter', cat: 'Kitchen', w: 2.4, h: 0.6, svg: [
      { k: 'rect', x: 0.02, y: 0.02, w: 0.96, h: 0.96, t: 'outline' },
      { k: 'line', x1: 0.02, y1: 0.5, x2: 0.98, y2: 0.5, t: 'detail' } ] },
    { id: 'sink', name: 'Kitchen Sink', cat: 'Kitchen', w: 0.6, h: 0.45, svg: [
      { k: 'rect', x: 0.05, y: 0.05, w: 0.9, h: 0.9, t: 'outline' },
      { k: 'rect', x: 0.18, y: 0.18, w: 0.64, h: 0.64, t: 'detail' } ] },
    { id: 'stove', name: 'Stove / Cooker', cat: 'Kitchen', w: 0.6, h: 0.6, svg: [
      { k: 'rect', x: 0.05, y: 0.05, w: 0.9, h: 0.9, t: 'outline' },
      { k: 'circle', cx: 0.32, cy: 0.32, r: 0.13, t: 'detail' },
      { k: 'circle', cx: 0.68, cy: 0.32, r: 0.13, t: 'detail' },
      { k: 'circle', cx: 0.32, cy: 0.68, r: 0.13, t: 'detail' },
      { k: 'circle', cx: 0.68, cy: 0.68, r: 0.13, t: 'detail' } ] },
    { id: 'fridge', name: 'Refrigerator', cat: 'Kitchen', w: 0.7, h: 0.7, svg: [
      { k: 'rect', x: 0.05, y: 0.05, w: 0.9, h: 0.9, t: 'outline' },
      { k: 'line', x1: 0.05, y1: 0.35, x2: 0.95, y2: 0.35, t: 'detail' } ] },
    { id: 'oven', name: 'Oven', cat: 'Kitchen', w: 0.6, h: 0.6, svg: [
      { k: 'rect', x: 0.05, y: 0.05, w: 0.9, h: 0.9, t: 'outline' },
      { k: 'rect', x: 0.15, y: 0.15, w: 0.7, h: 0.7, t: 'detail' } ] },
    { id: 'dishwasher', name: 'Dishwasher', cat: 'Kitchen', w: 0.6, h: 0.6, svg: [
      { k: 'rect', x: 0.05, y: 0.05, w: 0.9, h: 0.9, t: 'outline' },
      { k: 'circle', cx: 0.5, cy: 0.3, r: 0.1, t: 'detail' } ] },
    { id: 'pantry-shelves', name: 'Pantry Shelves', cat: 'Kitchen', w: 1.2, h: 0.4, svg: [
      { k: 'rect', x: 0.02, y: 0.02, w: 0.96, h: 0.96, t: 'outline' },
      { k: 'line', x1: 0.02, y1: 0.34, x2: 0.98, y2: 0.34, t: 'detail' },
      { k: 'line', x1: 0.02, y1: 0.67, x2: 0.98, y2: 0.67, t: 'detail' } ] },
    // ------------------------------------------------------------ bathroom
    { id: 'wc', name: 'WC (Toilet)', cat: 'Bathroom', w: 0.45, h: 0.65, svg: [
      { k: 'rect', x: 0.1, y: 0.02, w: 0.8, h: 0.22, t: 'outline' },
      { k: 'path', d: 'M0.15,0.3 L0.85,0.3 L0.8,0.95 Q0.5,1.02 0.2,0.95 Z', t: 'outline' } ] },
    { id: 'washbasin', name: 'Washbasin', cat: 'Bathroom', w: 0.55, h: 0.45, svg: [
      { k: 'rect', x: 0.05, y: 0.05, w: 0.9, h: 0.9, t: 'outline' },
      { k: 'circle', cx: 0.5, cy: 0.5, r: 0.26, t: 'detail' } ] },
    { id: 'shower', name: 'Shower', cat: 'Bathroom', w: 0.9, h: 0.9, svg: [
      { k: 'rect', x: 0.02, y: 0.02, w: 0.96, h: 0.96, t: 'outline' },
      { k: 'line', x1: 0.02, y1: 0.3, x2: 0.3, y2: 0.02, t: 'detail' },
      { k: 'circle', cx: 0.62, cy: 0.62, r: 0.18, t: 'detail' } ] },
    { id: 'bathtub', name: 'Bathtub', cat: 'Bathroom', w: 1.7, h: 0.75, svg: [
      { k: 'rect', x: 0.02, y: 0.02, w: 0.96, h: 0.96, t: 'outline' },
      { k: 'rect', x: 0.1, y: 0.1, w: 0.8, h: 0.8, t: 'detail' } ] },
    { id: 'vanity', name: 'Vanity Unit', cat: 'Bathroom', w: 0.9, h: 0.5, svg: [
      { k: 'rect', x: 0.02, y: 0.02, w: 0.96, h: 0.96, t: 'outline' },
      { k: 'circle', cx: 0.5, cy: 0.5, r: 0.24, t: 'detail' } ] },
    { id: 'washing-machine', name: 'Washing Machine', cat: 'Bathroom', w: 0.6, h: 0.6, svg: [
      { k: 'rect', x: 0.05, y: 0.05, w: 0.9, h: 0.9, t: 'outline' },
      { k: 'circle', cx: 0.5, cy: 0.55, r: 0.28, t: 'detail' } ] },
    { id: 'utility-sink', name: 'Utility Sink', cat: 'Bathroom', w: 0.6, h: 0.5, svg: [
      { k: 'rect', x: 0.05, y: 0.05, w: 0.9, h: 0.9, t: 'outline' },
      { k: 'rect', x: 0.2, y: 0.2, w: 0.6, h: 0.6, t: 'detail' } ] },
    // ------------------------------------------------------------ office / storage
    { id: 'office-desk', name: 'Office Desk', cat: 'Office', w: 1.4, h: 0.7, svg: [
      { k: 'rect', x: 0.02, y: 0.02, w: 0.96, h: 0.96, t: 'outline' },
      { k: 'rect', x: 0.05, y: 0.08, w: 0.4, h: 0.84, t: 'detail' },
      { k: 'rect', x: 0.55, y: 0.25, w: 0.35, h: 0.5, t: 'detail' } ] },
    { id: 'office-chair', name: 'Office Chair', cat: 'Office', w: 0.55, h: 0.55, svg: [
      { k: 'circle', cx: 0.5, cy: 0.5, r: 0.42, t: 'outline' },
      { k: 'rect', x: 0.3, y: 0.3, w: 0.4, h: 0.4, t: 'detail' } ] },
    { id: 'storage-cabinet', name: 'Storage Cabinet', cat: 'Office', w: 1.0, h: 0.45, svg: [
      { k: 'rect', x: 0.02, y: 0.02, w: 0.96, h: 0.96, t: 'outline' },
      { k: 'line', x1: 0.5, y1: 0.02, x2: 0.5, y2: 0.98, t: 'detail' } ] },
    { id: 'display-shelf', name: 'Display Shelf', cat: 'Commercial', w: 1.8, h: 0.5, svg: [
      { k: 'rect', x: 0.02, y: 0.02, w: 0.96, h: 0.96, t: 'outline' },
      { k: 'line', x1: 0.02, y1: 0.34, x2: 0.98, y2: 0.34, t: 'detail' },
      { k: 'line', x1: 0.02, y1: 0.67, x2: 0.98, y2: 0.67, t: 'detail' } ] },
    { id: 'class-desk', name: 'Class Desk', cat: 'Commercial', w: 0.6, h: 0.45, svg: [
      { k: 'rect', x: 0.05, y: 0.05, w: 0.9, h: 0.9, t: 'outline' },
      { k: 'rect', x: 0.12, y: 0.12, w: 0.76, h: 0.3, t: 'detail' } ] },
    { id: 'hospital-bed', name: 'Hospital Bed', cat: 'Commercial', w: 0.95, h: 2.1, svg: [
      { k: 'rect', x: 0.02, y: 0.02, w: 0.96, h: 0.96, t: 'outline' },
      { k: 'rect', x: 0.08, y: 0.04, w: 0.84, h: 0.14, t: 'detail' },
      { k: 'line', x1: 0.08, y1: 0.45, x2: 0.92, y2: 0.45, t: 'detail' } ] },
    { id: 'pallet-rack', name: 'Pallet Rack', cat: 'Industrial', w: 2.7, h: 1.1, svg: [
      { k: 'rect', x: 0.02, y: 0.02, w: 0.96, h: 0.96, t: 'outline' },
      { k: 'line', x1: 0.02, y1: 0.34, x2: 0.98, y2: 0.34, t: 'detail' },
      { k: 'line', x1: 0.02, y1: 0.67, x2: 0.98, y2: 0.67, t: 'detail' },
      { k: 'line', x1: 0.34, y1: 0.02, x2: 0.34, y2: 0.98, t: 'detail' },
      { k: 'line', x1: 0.67, y1: 0.02, x2: 0.67, y2: 0.98, t: 'detail' } ] },
    { id: 'workbench', name: 'Workbench', cat: 'Industrial', w: 1.8, h: 0.8, svg: [
      { k: 'rect', x: 0.02, y: 0.02, w: 0.96, h: 0.96, t: 'outline' },
      { k: 'rect', x: 0.1, y: 0.1, w: 0.8, h: 0.8, t: 'detail' } ] },
    // ------------------------------------------------------------ vehicles / outdoor
    { id: 'car', name: 'Car', cat: 'Vehicles', w: 1.8, h: 4.4, svg: [
      { k: 'rect', x: 0.08, y: 0.02, w: 0.84, h: 0.96, t: 'outline' },
      { k: 'rect', x: 0.16, y: 0.3, w: 0.68, h: 0.4, t: 'detail' },
      { k: 'rect', x: 0.16, y: 0.72, w: 0.68, h: 0.18, t: 'detail' } ] },
    { id: 'motorcycle', name: 'Motorcycle', cat: 'Vehicles', w: 0.7, h: 2.1, svg: [
      { k: 'rect', x: 0.2, y: 0.02, w: 0.6, h: 0.96, t: 'outline' },
      { k: 'circle', cx: 0.5, cy: 0.2, r: 0.12, t: 'detail' },
      { k: 'circle', cx: 0.5, cy: 0.8, r: 0.12, t: 'detail' } ] },
    { id: 'outdoor-chair', name: 'Outdoor Chair', cat: 'Outdoor', w: 0.55, h: 0.55, svg: [
      { k: 'rect', x: 0.05, y: 0.05, w: 0.9, h: 0.9, t: 'outline' },
      { k: 'line', x1: 0.05, y1: 0.3, x2: 0.95, y2: 0.3, t: 'detail' } ] },
    { id: 'outdoor-table', name: 'Outdoor Table', cat: 'Outdoor', w: 0.9, h: 0.9, svg: [
      { k: 'circle', cx: 0.5, cy: 0.5, r: 0.44, t: 'outline' } ] },
    { id: 'garden-bench', name: 'Garden Bench', cat: 'Outdoor', w: 1.8, h: 0.6, svg: [
      { k: 'rect', x: 0.02, y: 0.02, w: 0.96, h: 0.96, t: 'outline' },
      { k: 'line', x1: 0.02, y1: 0.3, x2: 0.98, y2: 0.3, t: 'detail' },
      { k: 'line', x1: 0.02, y1: 0.6, x2: 0.98, y2: 0.6, t: 'detail' } ] },
    { id: 'tree', name: 'Tree', cat: 'Outdoor', w: 1.5, h: 1.5, svg: [
      { k: 'circle', cx: 0.5, cy: 0.5, r: 0.42, t: 'outline' },
      { k: 'circle', cx: 0.5, cy: 0.5, r: 0.2, t: 'detail' } ] },
    { id: 'custom-object', name: 'Custom Object', cat: 'Other', w: 1.0, h: 1.0, svg: [
      { k: 'rect', x: 0.05, y: 0.05, w: 0.9, h: 0.9, t: 'outline' },
      { k: 'line', x1: 0.05, y1: 0.05, x2: 0.95, y2: 0.95, t: 'detail' },
      { k: 'line', x1: 0.95, y1: 0.05, x2: 0.05, y2: 0.95, t: 'detail' } ] }
  ];

  function byId(id) {
    for (var i = 0; i < CATALOG.length; i++) if (CATALOG[i].id === id) return CATALOG[i];
    return null;
  }
  function categories() {
    var seen = {}, out = [];
    CATALOG.forEach(function (c) { if (!seen[c.cat]) { seen[c.cat] = 1; out.push(c.cat); } });
    return out;
  }

  // Build a standalone SVG string for one catalog item (used for previews + asset export).
  function toSVG(item, size) {
    size = size || 100;
    var parts = [];
    item.svg.forEach(function (s) {
      var stroke = s.t === 'outline' ? '#1a1a1a' : '#666';
      var sw = s.t === 'outline' ? 2 : 1;
      if (s.k === 'rect') parts.push('<rect x="' + (s.x * size) + '" y="' + (s.y * size) + '" width="' + (s.w * size) + '" height="' + (s.h * size) + '" fill="none" stroke="' + stroke + '" stroke-width="' + sw + '"/>');
      else if (s.k === 'circle') parts.push('<circle cx="' + (s.cx * size) + '" cy="' + (s.cy * size) + '" r="' + (s.r * size) + '" fill="none" stroke="' + stroke + '" stroke-width="' + sw + '"/>');
      else if (s.k === 'line') parts.push('<line x1="' + (s.x1 * size) + '" y1="' + (s.y1 * size) + '" x2="' + (s.x2 * size) + '" y2="' + (s.y2 * size) + '" stroke="' + stroke + '" stroke-width="' + sw + '"/>');
      else if (s.k === 'path') parts.push('<path d="' + s.d.replace(/([\d.]+)/g, function (m) { return (parseFloat(m) * size).toFixed(1); }) + '" fill="none" stroke="' + stroke + '" stroke-width="' + sw + '"/>');
    });
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '">' + parts.join('') + '</svg>';
  }

  CG.furnitureCatalog = { CATALOG: CATALOG, byId: byId, categories: categories, toSVG: toSVG };
})();
