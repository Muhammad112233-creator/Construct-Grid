/* CONSTRUCT GRID — project data model, room library, building types, layers
 * Project format version: 1.0 (documented in documentation/project-format.md)
 */
(function () {
  'use strict';
  var CG = (window.CG = window.CG || {});
  var utils = CG.utils;
  var uid = utils.uid;

  var FORMAT_VERSION = '1.0';

  // ---------------------------------------------------------------- building types
  var BUILDING_TYPES = [
    { id: 'house',       category: 'Residential',  name: 'House',            floors: 1 },
    { id: 'villa',       category: 'Residential',  name: 'Villa',            floors: 2 },
    { id: 'apartment',   category: 'Residential',  name: 'Apartment',        floors: 1 },
    { id: 'duplex',      category: 'Residential',  name: 'Duplex',           floors: 2 },
    { id: 'farmhouse',   category: 'Residential',  name: 'Farmhouse',        floors: 1 },
    { id: 'guesthouse',  category: 'Residential',  name: 'Guest House',      floors: 1 },
    { id: 'shop',        category: 'Commercial',   name: 'Shop',             floors: 1 },
    { id: 'office',      category: 'Commercial',   name: 'Office',           floors: 2 },
    { id: 'restaurant',  category: 'Commercial',   name: 'Restaurant',       floors: 1 },
    { id: 'clinic',      category: 'Commercial',   name: 'Clinic',           floors: 1 },
    { id: 'hotel',       category: 'Commercial',   name: 'Hotel',            floors: 3 },
    { id: 'plaza',       category: 'Commercial',   name: 'Commercial Plaza', floors: 3 },
    { id: 'showroom',    category: 'Commercial',   name: 'Showroom',         floors: 1 },
    { id: 'school',      category: 'Institutional', name: 'School',          floors: 2 },
    { id: 'college',     category: 'Institutional', name: 'College',         floors: 3 },
    { id: 'hospital',    category: 'Institutional', name: 'Hospital',       floors: 3 },
    { id: 'warehouse',   category: 'Industrial',   name: 'Warehouse',        floors: 1 },
    { id: 'workshop',    category: 'Industrial',   name: 'Workshop',         floors: 1 },
    { id: 'factory',     category: 'Industrial',   name: 'Factory',          floors: 2 },
    { id: 'custom',      category: 'Custom',       name: 'Custom Building',  floors: 1 }
  ];

  // ---------------------------------------------------------------- room library
  // minW/minH/minArea in metres. category drives furniture + generation priority.
  var ROOM_LIBRARY = [
    { id: 'master-bedroom',  name: 'Master Bedroom',   cat: 'bedroom',  minW: 3.0, minH: 3.3, minArea: 9.9,  priority: 90,  furniture: ['king-bed','wardrobe','bedside-table','dressing-table'] },
    { id: 'bedroom',         name: 'Bedroom',          cat: 'bedroom',  minW: 2.7, minH: 3.0, minArea: 8.1,  priority: 80,  furniture: ['double-bed','wardrobe','bedside-table'] },
    { id: 'guest-bedroom',   name: 'Guest Bedroom',    cat: 'bedroom',  minW: 2.7, minH: 3.0, minArea: 8.1,  priority: 70,  furniture: ['double-bed','wardrobe'] },
    { id: 'child-bedroom',   name: 'Children Bedroom', cat: 'bedroom',  minW: 2.5, minH: 2.8, minArea: 7.0,  priority: 65,  furniture: ['single-bed','study-table','wardrobe'] },
    { id: 'servant-room',    name: 'Servant Room',     cat: 'bedroom',  minW: 2.2, minH: 2.5, minArea: 5.5,  priority: 40,  furniture: ['single-bed'] },
    { id: 'bathroom',        name: 'Bathroom',         cat: 'bath',     minW: 1.5, minH: 2.0, minArea: 3.0,  priority: 75,  furniture: ['wc','washbasin','shower'] },
    { id: 'powder-room',     name: 'Powder Room',      cat: 'bath',     minW: 1.0, minH: 1.2, minArea: 1.2,  priority: 45,  furniture: ['wc','washbasin'] },
    { id: 'drawing-room',    name: 'Drawing Room',     cat: 'living',   minW: 3.3, minH: 3.6, minArea: 11.9, priority: 85,  furniture: ['three-seater-sofa','coffee-table','tv-unit'] },
    { id: 'living-room',     name: 'Living Room',      cat: 'living',   minW: 3.3, minH: 3.6, minArea: 11.9, priority: 85,  furniture: ['three-seater-sofa','coffee-table','tv-unit','bookshelf'] },
    { id: 'tv-lounge',       name: 'TV Lounge',        cat: 'living',   minW: 3.0, minH: 3.3, minArea: 9.9,  priority: 80,  furniture: ['l-sofa','tv-unit','coffee-table'] },
    { id: 'dining-room',     name: 'Dining Room',      cat: 'living',   minW: 3.0, minH: 3.0, minArea: 9.0,  priority: 75,  furniture: ['dining-table-6','dining-chair'] },
    { id: 'kitchen',         name: 'Kitchen',          cat: 'kitchen',  minW: 2.4, minH: 2.7, minArea: 6.5,  priority: 88,  furniture: ['kitchen-counter','sink','stove','fridge'] },
    { id: 'dirty-kitchen',   name: 'Dirty Kitchen',    cat: 'kitchen',  minW: 1.8, minH: 2.1, minArea: 3.8,  priority: 50,  furniture: ['kitchen-counter','stove'] },
    { id: 'pantry',          name: 'Pantry',           cat: 'utility',  minW: 1.2, minH: 1.5, minArea: 1.8,  priority: 35,  furniture: ['pantry-shelves'] },
    { id: 'store',           name: 'Store',            cat: 'utility',  minW: 1.5, minH: 1.8, minArea: 2.7,  priority: 35,  furniture: ['storage-cabinet'] },
    { id: 'laundry',         name: 'Laundry Room',     cat: 'utility',  minW: 1.5, minH: 1.8, minArea: 2.7,  priority: 40,  furniture: ['washing-machine','utility-sink'] },
    { id: 'utility',         name: 'Utility Room',     cat: 'utility',  minW: 1.5, minH: 1.8, minArea: 2.7,  priority: 35,  furniture: ['storage-cabinet'] },
    { id: 'study',           name: 'Study Room',       cat: 'living',   minW: 2.4, minH: 2.7, minArea: 6.5,  priority: 60,  furniture: ['study-table','office-chair','bookshelf'] },
    { id: 'home-office',     name: 'Home Office',      cat: 'living',   minW: 2.4, minH: 2.7, minArea: 6.5,  priority: 60,  furniture: ['office-desk','office-chair','bookshelf'] },
    { id: 'prayer-room',     name: 'Prayer Room',      cat: 'living',   minW: 2.1, minH: 2.4, minArea: 5.0,  priority: 55,  furniture: [] },
    { id: 'dressing-room',   name: 'Dressing Room',    cat: 'bedroom',  minW: 1.8, minH: 2.1, minArea: 3.8,  priority: 50,  furniture: ['wardrobe','dressing-table'] },
    { id: 'garage',          name: 'Garage',           cat: 'parking',  minW: 2.7, minH: 5.4, minArea: 14.6, priority: 55,  furniture: ['car'] },
    { id: 'car-porch',       name: 'Car Porch',        cat: 'parking',  minW: 3.0, minH: 5.4, minArea: 16.2, priority: 55,  furniture: ['car'] },
    { id: 'staircase',       name: 'Staircase',        cat: 'circulation', minW: 1.8, minH: 3.6, minArea: 6.5, priority: 95, furniture: [] },
    { id: 'lobby',           name: 'Lobby',            cat: 'circulation', minW: 1.8, minH: 2.4, minArea: 4.3, priority: 70, furniture: ['console-table'] },
    { id: 'foyer',           name: 'Foyer',            cat: 'circulation', minW: 1.8, minH: 2.4, minArea: 4.3, priority: 70, furniture: ['console-table'] },
    { id: 'corridor',        name: 'Corridor',         cat: 'circulation', minW: 1.1, minH: 1.1, minArea: 1.2, priority: 60, furniture: [] },
    { id: 'balcony',         name: 'Balcony',          cat: 'outdoor',  minW: 1.2, minH: 2.4, minArea: 2.9,  priority: 30,  furniture: ['outdoor-chair'] },
    { id: 'terrace',         name: 'Terrace',          cat: 'outdoor',  minW: 2.4, minH: 2.4, minArea: 5.8,  priority: 30,  furniture: ['outdoor-table'] },
    { id: 'courtyard',       name: 'Courtyard',        cat: 'outdoor',  minW: 2.4, minH: 2.4, minArea: 5.8,  priority: 35,  furniture: [] },
    { id: 'garden',          name: 'Garden',           cat: 'outdoor',  minW: 3.0, minH: 3.0, minArea: 9.0,  priority: 25,  furniture: ['garden-bench'] },
    { id: 'pool',            name: 'Swimming Pool',    cat: 'outdoor',  minW: 3.0, minH: 6.0, minArea: 18.0, priority: 20,  furniture: [] },
    { id: 'shop-floor',      name: 'Shop Floor',       cat: 'commercial', minW: 3.0, minH: 3.0, minArea: 9.0, priority: 85, furniture: ['display-shelf'] },
    { id: 'office-room',     name: 'Office Room',      cat: 'commercial', minW: 2.7, minH: 3.0, minArea: 8.1, priority: 75, furniture: ['office-desk','office-chair'] },
    { id: 'classroom',       name: 'Classroom',        cat: 'commercial', minW: 4.5, minH: 6.0, minArea: 27.0, priority: 80, furniture: ['class-desk'] },
    { id: 'ward',            name: 'Ward',             cat: 'commercial', minW: 3.6, minH: 4.5, minArea: 16.2, priority: 80, furniture: ['hospital-bed'] },
    { id: 'storage-hall',    name: 'Storage Hall',     cat: 'industrial', minW: 6.0, minH: 9.0, minArea: 54.0, priority: 80, furniture: ['pallet-rack'] },
    { id: 'workshop-floor',  name: 'Workshop Floor',   cat: 'industrial', minW: 4.5, minH: 6.0, minArea: 27.0, priority: 80, furniture: ['workbench'] },
    { id: 'custom-room',     name: 'Custom Room',      cat: 'living',   minW: 2.4, minH: 2.7, minArea: 6.5,  priority: 50,  furniture: [] }
  ];

  function roomById(id) {
    for (var i = 0; i < ROOM_LIBRARY.length; i++) if (ROOM_LIBRARY[i].id === id) return ROOM_LIBRARY[i];
    return null;
  }

  // ---------------------------------------------------------------- layers
  var DEFAULT_LAYERS = [
    { id: 'plot',        name: 'Plot Boundary',       color: '#8a6d3b', lineweight: 0.5,  linetype: 'continuous', visible: true, locked: false },
    { id: 'setbacks',    name: 'Setbacks',            color: '#c0392b', lineweight: 0.25, linetype: 'dashed',     visible: true, locked: false },
    { id: 'ext-walls',   name: 'Exterior Walls',      color: '#1a1a1a', lineweight: 0.5,  linetype: 'continuous', visible: true, locked: false },
    { id: 'int-walls',   name: 'Interior Walls',      color: '#333333', lineweight: 0.35, linetype: 'continuous', visible: true, locked: false },
    { id: 'doors',       name: 'Doors',               color: '#7d5a2e', lineweight: 0.25, linetype: 'continuous', visible: true, locked: false },
    { id: 'windows',     name: 'Windows',             color: '#2e6da4', lineweight: 0.25, linetype: 'continuous', visible: true, locked: false },
    { id: 'columns',     name: 'Columns',             color: '#555555', lineweight: 0.35, linetype: 'continuous', visible: true, locked: false },
    { id: 'stairs',      name: 'Stairs',              color: '#6c3483', lineweight: 0.25, linetype: 'continuous', visible: true, locked: false },
    { id: 'furniture',   name: 'Furniture',           color: '#2874a6', lineweight: 0.25, linetype: 'continuous', visible: true, locked: false },
    { id: 'dimensions',  name: 'Dimensions',          color: '#b7950b', lineweight: 0.18, linetype: 'continuous', visible: true, locked: false },
    { id: 'room-labels', name: 'Room Labels',         color: '#117a65', lineweight: 0.18, linetype: 'continuous', visible: true, locked: false },
    { id: 'electrical',  name: 'Electrical',          color: '#ca6f1e', lineweight: 0.18, linetype: 'continuous', visible: true, locked: false },
    { id: 'plumbing',    name: 'Plumbing',            color: '#1a5276', lineweight: 0.18, linetype: 'continuous', visible: true, locked: false },
    { id: 'site',        name: 'Site Plan',           color: '#229954', lineweight: 0.25, linetype: 'continuous', visible: true, locked: false },
    { id: 'landscape',   name: 'Landscape',           color: '#27ae60', lineweight: 0.25, linetype: 'continuous', visible: true, locked: false },
    { id: 'structural',  name: 'Structural Reference',color: '#616a6b', lineweight: 0.18, linetype: 'dashdot',    visible: true, locked: false },
    { id: 'annotations', name: 'Annotations',         color: '#922b21', lineweight: 0.18, linetype: 'continuous', visible: true, locked: false },
    { id: 'construction',name: 'Construction',        color: '#aeb6bf', lineweight: 0.12, linetype: 'dashdot',    visible: true, locked: false }
  ];

  function defaultLayers() { return utils.deepClone(DEFAULT_LAYERS); }

  // ---------------------------------------------------------------- objects
  function makeObject(type, props) {
    var o = { id: uid('obj'), type: type, layerId: 'annotations', name: '', rot: 0, locked: false, hidden: false };
    var defaults = {
      wall:      { layerId: 'int-walls', x1: 0, y1: 0, x2: 1, y2: 0, thickness: 0.15, height: 3.0, material: 'Brick', exterior: false },
      door:      { layerId: 'doors', x: 0, y: 0, width: 0.9, height: 2.1, swing: 'L', doorType: 'single' },
      window:    { layerId: 'windows', x: 0, y: 0, width: 1.2, height: 1.2, sill: 0.9, winType: 'standard' },
      room:      { layerId: 'room-labels', x: 0, y: 0, w: 3, h: 3, roomType: 'bedroom', label: '', number: '' },
      furniture: { layerId: 'furniture', x: 0, y: 0, w: 1, h: 1, catalogId: '', qty: 1 },
      line:      { layerId: 'annotations', x1: 0, y1: 0, x2: 1, y2: 0 },
      polyline:  { layerId: 'annotations', points: [] },
      rect:      { layerId: 'annotations', x: 0, y: 0, w: 1, h: 1 },
      polygon:   { layerId: 'annotations', points: [] },
      circle:    { layerId: 'annotations', x: 0, y: 0, r: 0.5 },
      arc:       { layerId: 'annotations', x: 0, y: 0, r: 0.5, a1: 0, a2: 180 },
      column:    { layerId: 'columns', x: 0, y: 0, size: 0.3 },
      stair:     { layerId: 'stairs', x: 0, y: 0, w: 1.8, h: 3.6, direction: 'up', steps: 10 },
      text:      { layerId: 'annotations', x: 0, y: 0, text: 'Text', size: 0.25 },
      dimension: { layerId: 'dimensions', x1: 0, y1: 0, x2: 1, y2: 0, offset: 0.3, text: '' },
      plot:      { layerId: 'plot', points: [] },
      setback:   { layerId: 'setbacks', points: [] },
      zone:      { layerId: 'site', points: [], kind: 'easement' },
      road:      { layerId: 'site', x1: 0, y1: 0, x2: 1, y2: 0, width: 6 },
      north:     { layerId: 'annotations', x: 0, y: 0, angle: 0 },
      image:     { layerId: 'site', x: 0, y: 0, w: 10, h: 10, src: '', opacity: 0.6, rot: 0 },
      opening:   { layerId: 'int-walls', x: 0, y: 0, width: 1.0, height: 2.1 },
      hatch:     { layerId: 'annotations', points: [], pattern: 'concrete' }
    };
    var d = defaults[type] || {};
    for (var k in d) o[k] = d[k];
    if (props) for (var k2 in props) o[k2] = props[k2];
    return o;
  }

  function makeFloor(name, level) {
    return { id: uid('floor'), name: name || 'Ground Floor', level: level == null ? 0 : level, elevation: (level || 0) * 3.0, objects: [] };
  }

  function rectPlotPoints(width, length) {
    var g = CG.geometry;
    return [g.pt(0, 0), g.pt(width, 0), g.pt(width, length), g.pt(0, length)];
  }

  function makeProject(props) {
    var p = {
      formatVersion: FORMAT_VERSION,
      id: uid('proj'),
      name: 'Untitled Project',
      description: '',
      category: 'Residential',
      buildingType: 'house',
      units: 'm',
      marlaStandard: 'punjab',
      plot: {
        points: rectPlotPoints(9.14, 13.72),
        roadSide: 'front', roadWidth: 6, northAngle: 0,
        setbacks: { front: 1.5, rear: 1.5, left: 1.5, right: 1.5 },
        adjacent: '', existing: '', easements: '', obstructions: ''
      },
      floors: [makeFloor('Ground Floor', 0)],
      activeFloorId: null,
      layers: defaultLayers(),
      activeLayerId: 'int-walls',
      regulationProfileId: 'dha-lahore',
      settings: {
        gridSize: 0.5, snapGrid: true, snapObjects: true, ortho: false,
        showGrid: true, theme: 'light', precision: 2,
        wallHeight: 3.0, extWallThickness: 0.23, intWallThickness: 0.115,
        doorWidth: 0.9, windowWidth: 1.2
      },
      requirements: null,
      createdAt: Date.now(), modifiedAt: Date.now(),
      folder: '', archived: false, template: false
    };
    p.activeFloorId = p.floors[0].id;
    if (props) for (var k in props) p[k] = props[k];
    // Size the plot from width/length when no explicit plot polygon is given.
    if (props && !props.plotPoints && typeof props.width === 'number' && typeof props.length === 'number' && props.width > 0 && props.length > 0) {
      p.plot.points = rectPlotPoints(props.width, props.length);
    }
    return p;
  }

  function activeFloor(project) {
    for (var i = 0; i < project.floors.length; i++) if (project.floors[i].id === project.activeFloorId) return project.floors[i];
    return project.floors[0];
  }

  function findObject(project, floorId, objId) {
    var f = null;
    for (var i = 0; i < project.floors.length; i++) if (project.floors[i].id === floorId) f = project.floors[i];
    if (!f) return null;
    for (var j = 0; j < f.objects.length; j++) if (f.objects[j].id === objId) return f.objects[j];
    return null;
  }

  function layerById(project, id) {
    for (var i = 0; i < project.layers.length; i++) if (project.layers[i].id === id) return project.layers[i];
    return null;
  }

  // Object bounding box in world coords (axis-aligned approx for rotated items).
  function objectBBox(o) {
    var g = CG.geometry;
    switch (o.type) {
      case 'wall': case 'line': case 'road': case 'dimension': {
        var pad = o.type === 'wall' ? (o.thickness || 0.15) / 2 : 0.05;
        return { x: Math.min(o.x1, o.x2) - pad, y: Math.min(o.y1, o.y2) - pad, w: Math.abs(o.x2 - o.x1) + pad * 2, h: Math.abs(o.y2 - o.y1) + pad * 2 };
      }
      case 'polyline': case 'polygon': case 'plot': case 'setback': case 'zone': case 'hatch': {
        if (!o.points || !o.points.length) return { x: 0, y: 0, w: 0, h: 0 };
        return g.polyBBox(o.points);
      }
      case 'circle': return { x: o.x - o.r, y: o.y - o.r, w: o.r * 2, h: o.r * 2 };
      case 'arc': return { x: o.x - o.r, y: o.y - o.r, w: o.r * 2, h: o.r * 2 };
      case 'column': return { x: o.x - o.size / 2, y: o.y - o.size / 2, w: o.size, h: o.size };
      case 'text': return { x: o.x, y: o.y - (o.size || 0.25), w: (o.text || '').length * (o.size || 0.25) * 0.6, h: o.size || 0.25 };
      case 'north': return { x: o.x - 0.5, y: o.y - 0.5, w: 1, h: 1 };
      default: {
        // rect-like: room, furniture, rect, stair, image, door, window, opening
        var w = o.w != null ? o.w : (o.width || 1);
        var h = o.h != null ? o.h : (o.height || 1);
        if (o.rot) {
          var cx = o.x + w / 2, cy = o.y + h / 2;
          var corners = [
            g.rotate(g.pt(o.x, o.y), { x: cx, y: cy }, o.rot),
            g.rotate(g.pt(o.x + w, o.y), { x: cx, y: cy }, o.rot),
            g.rotate(g.pt(o.x + w, o.y + h), { x: cx, y: cy }, o.rot),
            g.rotate(g.pt(o.x, o.y + h), { x: cx, y: cy }, o.rot)
          ];
          return g.polyBBox(corners);
        }
        return { x: o.x, y: o.y, w: w, h: h };
      }
    }
  }

  // Move an object by delta (mutates in place).
  function moveObject(o, dx, dy) {
    if (o.x1 != null) { o.x1 += dx; o.y1 += dy; o.x2 += dx; o.y2 += dy; }
    if (o.x != null) { o.x += dx; o.y += dy; }
    if (o.points) o.points = o.points.map(function (p) { return { x: p.x + dx, y: p.y + dy }; });
  }

  // Rotate an object about its own centre by deg.
  function rotateObject(o, deg) {
    var g = CG.geometry;
    var bb = objectBBox(o);
    var c = { x: bb.x + bb.w / 2, y: bb.y + bb.h / 2 };
    if (o.type === 'wall' || o.type === 'line' || o.type === 'road' || o.type === 'dimension') {
      var a = g.rotate({ x: o.x1, y: o.y1 }, c, deg), b = g.rotate({ x: o.x2, y: o.y2 }, c, deg);
      o.x1 = a.x; o.y1 = a.y; o.x2 = b.x; o.y2 = b.y;
    } else if (o.points) {
      o.points = o.points.map(function (p) { return g.rotate(p, c, deg); });
    } else if (o.x != null) {
      var np = g.rotate({ x: o.x, y: o.y }, c, deg);
      o.x = np.x; o.y = np.y;
      o.rot = ((o.rot || 0) + deg) % 360;
    }
  }

  CG.model = {
    FORMAT_VERSION: FORMAT_VERSION,
    BUILDING_TYPES: BUILDING_TYPES, ROOM_LIBRARY: ROOM_LIBRARY, roomById: roomById,
    DEFAULT_LAYERS: DEFAULT_LAYERS, defaultLayers: defaultLayers,
    makeObject: makeObject, makeFloor: makeFloor, makeProject: makeProject,
    activeFloor: activeFloor, findObject: findObject, layerById: layerById,
    objectBBox: objectBBox, moveObject: moveObject, rotateObject: rotateObject,
    rectPlotPoints: rectPlotPoints
  };
})();
