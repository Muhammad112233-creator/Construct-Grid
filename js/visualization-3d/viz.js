/* CONSTRUCT GRID — 3D visualization engine
 * Builds a real 3D model from the 2D project geometry using the locally
 * bundled Three.js r128 + OrbitControls. Walls extruded with openings,
 * doors/windows placed on walls, stairs as stepped volumes, furniture as
 * boxes with catalog proportions, floors stacked at their elevations.
 */
(function () {
  'use strict';
  var CG = (window.CG = window.CG || {});
  var model = CG.model;

  var viz = {
    renderer: null, scene: null, camera: null, orthoCam: null, controls: null,
    active: false, _container: null, _raf: null, useOrtho: false, floorVisibility: {},

    available: function () {
      return typeof THREE !== 'undefined' && typeof THREE.OrbitControls !== 'undefined';
    },

    init: function (container) {
      if (!viz.available()) return false;
      viz._container = container;
      var w = container.clientWidth || 800, h = container.clientHeight || 600;
      viz.renderer = new THREE.WebGLRenderer({ antialias: true });
      viz.renderer.setSize(w, h);
      viz.renderer.setClearColor(0xe8eef2);
      container.innerHTML = '';
      container.appendChild(viz.renderer.domElement);

      viz.scene = new THREE.Scene();
      viz.scene.fog = new THREE.Fog(0xe8eef2, 80, 300);

      viz.camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 500);
      viz.camera.position.set(18, 18, 18);
      viz.camera.lookAt(0, 0, 0);
      viz.orthoCam = new THREE.OrthographicCamera(-w / 40, w / 40, h / 40, -h / 40, 0.1, 500);
      viz.orthoCam.position.copy(viz.camera.position);
      viz.orthoCam.lookAt(0, 0, 0);

      // Lights
      var hemi = new THREE.HemisphereLight(0xffffff, 0x8899aa, 0.9);
      viz.scene.add(hemi);
      var sun = new THREE.DirectionalLight(0xffffff, 0.8);
      sun.position.set(30, 50, 20);
      viz.scene.add(sun);
      var fill = new THREE.DirectionalLight(0xffffff, 0.3);
      fill.position.set(-25, 30, -25);
      viz.scene.add(fill);

      // Ground grid
      var grid = new THREE.GridHelper(120, 120, 0xb0b8bf, 0xd5dade);
      viz.scene.add(grid);

      viz.controls = new THREE.OrbitControls(viz.getCamera(), viz.renderer.domElement);
      viz.controls.enableDamping = true;
      viz.controls.dampingFactor = 0.08;
      viz.controls.target.set(0, 1.5, 0);

      window.addEventListener('resize', viz._onResize);
      viz.active = true;
      viz._loop();
      return true;
    },

    getCamera: function () {
      return viz.useOrtho ? viz.orthoCam : viz.camera;
    },

    _onResize: function () {
      if (!viz.renderer || !viz._container) return;
      var w = viz._container.clientWidth, h = viz._container.clientHeight;
      viz.renderer.setSize(w, h);
      viz.camera.aspect = w / h;
      viz.camera.updateProjectionMatrix();
      viz.orthoCam.left = -w / 40; viz.orthoCam.right = w / 40;
      viz.orthoCam.top = h / 40; viz.orthoCam.bottom = -h / 40;
      viz.orthoCam.updateProjectionMatrix();
    },

    _loop: function () {
      if (!viz.active) return;
      viz._raf = requestAnimationFrame(viz._loop);
      if (viz.controls) viz.controls.update();
      viz.renderer.render(viz.scene, viz.getCamera());
    },

    dispose: function () {
      viz.active = false;
      if (viz._raf) cancelAnimationFrame(viz._raf);
      window.removeEventListener('resize', viz._onResize);
      if (viz.renderer) {
        viz.renderer.dispose();
        if (viz.renderer.domElement && viz.renderer.domElement.parentNode) {
          viz.renderer.domElement.parentNode.removeChild(viz.renderer.domElement);
        }
      }
      viz.renderer = null;
    },

    setOrtho: function (on) {
      viz.useOrtho = !!on;
      if (viz.controls) {
        viz.controls.object = viz.getCamera();
        viz.getCamera().position.copy(viz.camera.position);
        viz.getCamera().lookAt(viz.controls.target);
      }
      viz._onResize();
    },

    resetCamera: function (project) {
      if (!viz.camera) return;
      var bb = CG.geometry.polyBBox(project.plot.points);
      var cx = bb.minX + bb.w / 2, cy = bb.minY + bb.h / 2;
      var d = Math.max(bb.w, bb.h);
      viz.camera.position.set(cx + d * 1.2, d * 1.1, cy + d * 1.2);
      viz.orthoCam.position.copy(viz.camera.position);
      if (viz.controls) viz.controls.target.set(cx, 1.5, cy);
      viz.camera.lookAt(cx, 1.5, cy);
      viz.orthoCam.lookAt(cx, 1.5, cy);
    },

    // ---------------------------------------------------------- build
    rebuild: function (project) {
      if (!viz.scene) return;
      // Remove previous model group.
      if (viz._modelGroup) {
        viz.scene.remove(viz._modelGroup);
        viz._modelGroup.traverse(function (n) {
          if (n.geometry) n.geometry.dispose();
          if (n.material) {
            if (Array.isArray(n.material)) n.material.forEach(function (m) { m.dispose(); });
            else n.material.dispose();
          }
        });
      }
      var group = new THREE.Group();
      viz._modelGroup = group;
      viz.scene.add(group);

      var mats = {
        wallExt: new THREE.MeshLambertMaterial({ color: 0xd9d2c5 }),
        wallInt: new THREE.MeshLambertMaterial({ color: 0xe8e4dc }),
        floorSlab: new THREE.MeshLambertMaterial({ color: 0xcfc9bd }),
        door: new THREE.MeshLambertMaterial({ color: 0x8b5a2b }),
        window: new THREE.MeshLambertMaterial({ color: 0x9fc5e8, transparent: true, opacity: 0.55 }),
        stair: new THREE.MeshLambertMaterial({ color: 0xb8b0a2 }),
        furniture: new THREE.MeshLambertMaterial({ color: 0x5b8db8 }),
        roof: new THREE.MeshLambertMaterial({ color: 0x8a6d5a }),
        slab: new THREE.MeshLambertMaterial({ color: 0xbab4a8 })
      };

      // Plot slab (ground).
      var plotPts = project.plot.points;
      var pbb = CG.geometry.polyBBox(plotPts);
      var ground = new THREE.Mesh(new THREE.BoxGeometry(pbb.w, 0.12, pbb.h), mats.slab);
      ground.position.set(pbb.minX + pbb.w / 2, -0.06, pbb.minY + pbb.h / 2);
      group.add(ground);

      project.floors.forEach(function (floor, fi) {
        if (viz.floorVisibility[floor.id] === false) return;
        var baseY = floor.elevation != null ? floor.elevation : fi * 3.2;

        // Floor slab per room.
        floor.objects.forEach(function (o) {
          if (o.type !== 'room') return;
          var slab = new THREE.Mesh(new THREE.BoxGeometry(o.w, 0.14, o.h), mats.floorSlab);
          slab.position.set(o.x + o.w / 2, baseY + 0.07, o.y + o.h / 2);
          group.add(slab);
        });

        // Walls: extruded segments with thickness and height.
        floor.objects.forEach(function (o) {
          if (o.type !== 'wall') return;
          var th = o.thickness || 0.15, hgt = o.height || 3.0;
          var dx = o.x2 - o.x1, dy = o.y2 - o.y1;
          var len = Math.sqrt(dx * dx + dy * dy);
          if (len < 0.01) return;
          var geo = new THREE.BoxGeometry(len, hgt, th);
          var mesh = new THREE.Mesh(geo, o.exterior ? mats.wallExt : mats.wallInt);
          mesh.position.set((o.x1 + o.x2) / 2, baseY + hgt / 2, (o.y1 + o.y2) / 2);
          mesh.rotation.y = -Math.atan2(dy, dx);
          group.add(mesh);
        });

        // Doors: leaf box + frame gap visualisation (as box in opening).
        floor.objects.forEach(function (o) {
          if (o.type !== 'door') return;
          var w = o.width || 0.9, h = o.height || 2.1;
          var leaf = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, h * 0.98, 0.05), mats.door);
          leaf.position.set(o.x + w / 2, baseY + h / 2, o.y);
          leaf.rotation.y = -((o.rot || 0) * Math.PI / 180);
          group.add(leaf);
        });

        // Windows: translucent panel at sill height.
        floor.objects.forEach(function (o) {
          if (o.type !== 'window') return;
          var w = o.width || 1.2, h = o.height || 1.2, sill = o.sill != null ? o.sill : 0.9;
          var pane = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, h * 0.92, 0.06), mats.window);
          pane.position.set(o.x + w / 2, baseY + sill + h / 2, o.y);
          pane.rotation.y = -((o.rot || 0) * Math.PI / 180);
          group.add(pane);
        });

        // Stairs: stepped boxes.
        floor.objects.forEach(function (o) {
          if (o.type !== 'stair') return;
          var steps = o.steps || 10;
          for (var s = 0; s < steps; s++) {
            var sh = (o.h / steps), sd = (o.h / steps); // tread depth ≈ riser for visual
            var step = new THREE.Mesh(new THREE.BoxGeometry(o.w, (s + 1) * (3.0 / steps), o.h / steps), mats.stair);
            step.position.set(o.x + o.w / 2, baseY + (s + 1) * (3.0 / steps) / 2, o.y + (s + 0.5) * (o.h / steps));
            group.add(step);
          }
        });

        // Furniture: boxes sized from catalog w/h, height by category.
        floor.objects.forEach(function (o) {
          if (o.type !== 'furniture') return;
          var item = CG.furnitureCatalog.byId(o.catalogId);
          var fh = 0.75;
          if (item) {
            if (item.cat === 'Bedroom' && /bed/.test(item.id)) fh = 0.55;
            else if (item.cat === 'Kitchen') fh = 0.9;
            else if (item.cat === 'Bathroom') fh = 0.85;
            else if (item.cat === 'Vehicles') fh = 1.5;
            else if (/wardrobe|bookshelf|shelving|cabinet|pantry|pallet/.test(item.id)) fh = 2.0;
          }
          var mesh = new THREE.Mesh(new THREE.BoxGeometry(o.w, fh, o.h), mats.furniture);
          var cx = o.x + o.w / 2, cz = o.y + o.h / 2;
          mesh.position.set(cx, baseY + fh / 2 + 0.14, cz);
          if (o.rot) mesh.rotation.y = -(o.rot * Math.PI / 180);
          group.add(mesh);
        });

        // Columns.
        floor.objects.forEach(function (o) {
          if (o.type !== 'column') return;
          var col = new THREE.Mesh(new THREE.BoxGeometry(o.size, 3.0, o.size), mats.wallInt);
          col.position.set(o.x, baseY + 1.5, o.y);
          group.add(col);
        });
      });
    }
  };

  CG.viz3d = viz;
})();
