/* CONSTRUCT GRID — 2D geometry engine (pure math, no DOM)
 * Points are {x, y} in metres. Y axis points DOWN in screen space but the
 * engine is axis-agnostic; all operations are standard Euclidean.
 */
(function () {
  'use strict';
  var CG = (window.CG = window.CG || {});
  var utils = CG.utils;
  var clamp = utils.clamp, num = utils.num;

  function pt(x, y) { return { x: num(x), y: num(y) }; }
  function add(a, b) { return pt(a.x + b.x, a.y + b.y); }
  function sub(a, b) { return pt(a.x - b.x, a.y - b.y); }
  function scale(a, s) { return pt(a.x * s, a.y * s); }
  function dist(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }
  function distSq(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return dx * dx + dy * dy; }
  function midpoint(a, b) { return pt((a.x + b.x) / 2, (a.y + b.y) / 2); }
  function angleOf(a, b) { return Math.atan2(b.y - a.y, b.x - a.x); }
  function angleDeg(a, b) { return utils.rad2deg(angleOf(a, b)); }
  function rotate(p, center, deg) {
    var r = utils.deg2rad(deg), c = Math.cos(r), s = Math.sin(r);
    var dx = p.x - center.x, dy = p.y - center.y;
    return pt(center.x + dx * c - dy * s, center.y + dx * s + dy * c);
  }
  function rotateAboutOrigin(p, deg) { return rotate(p, { x: 0, y: 0 }, deg); }

  // Distance from point p to segment ab, plus the closest point.
  function pointSeg(p, a, b) {
    var dx = b.x - a.x, dy = b.y - a.y;
    var len2 = dx * dx + dy * dy;
    var t = len2 === 0 ? 0 : clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2, 0, 1);
    var q = pt(a.x + dx * t, a.y + dy * t);
    return { d: dist(p, q), q: q, t: t };
  }

  // Segment-segment intersection. Returns point or null (parallel / no cross).
  function segIntersect(p1, p2, p3, p4) {
    var d1 = sub(p2, p1), d2 = sub(p4, p3);
    var denom = d1.x * d2.y - d1.y * d2.x;
    if (Math.abs(denom) < 1e-12) return null;
    var t = ((p3.x - p1.x) * d2.y - (p3.y - p1.y) * d2.x) / denom;
    var u = ((p3.x - p1.x) * d1.y - (p3.y - p1.y) * d1.x) / denom;
    if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) return null;
    return pt(p1.x + d1.x * clamp(t, 0, 1), p1.y + d1.y * clamp(t, 0, 1));
  }

  function segmentsOverlap(a, b, c, d) {
    // True if collinear and overlapping with positive length.
    var ab = sub(b, a), cd = sub(d, c);
    var cross = ab.x * cd.y - ab.y * cd.x;
    if (Math.abs(cross) > 1e-9) return false;
    var cross2 = (c.x - a.x) * ab.y - (c.y - a.y) * ab.x;
    if (Math.abs(cross2) > 1e-9) return false;
    var dot = (c.x - a.x) * ab.x + (c.y - a.y) * ab.y;
    var len2 = ab.x * ab.x + ab.y * ab.y;
    if (len2 === 0) return false;
    var t0 = dot / len2, t1 = (dot + cd.x * ab.x + cd.y * ab.y) / len2;
    return Math.max(t0, t1) > 0.001 && Math.min(t0, t1) < 0.999;
  }

  function polyArea(points) {
    var a = 0;
    for (var i = 0, j = points.length - 1; i < points.length; j = i++) {
      a += (points[j].x + points[i].x) * (points[j].y - points[i].y);
    }
    return Math.abs(a / 2);
  }
  function polyPerimeter(points) {
    var p = 0;
    for (var i = 0; i < points.length; i++) p += dist(points[i], points[(i + 1) % points.length]);
    return p;
  }
  function polyBBox(points) {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    points.forEach(function (p) {
      if (p.x < minX) minX = p.x; if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x; if (p.y > maxY) maxY = p.y;
    });
    return { minX: minX, minY: minY, maxX: maxX, maxY: maxY, w: maxX - minX, h: maxY - minY };
  }
  function pointInPoly(p, points) {
    var inside = false;
    for (var i = 0, j = points.length - 1; i < points.length; j = i++) {
      var xi = points[i].x, yi = points[i].y, xj = points[j].x, yj = points[j].y;
      if (((yi > p.y) !== (yj > p.y)) && (p.x < (xj - xi) * (p.y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  function rectInPoly(rect, points) {
    // All four corners inside (sufficient for convex-ish plots).
    var corners = [pt(rect.x, rect.y), pt(rect.x + rect.w, rect.y), pt(rect.x + rect.w, rect.y + rect.h), pt(rect.x, rect.y + rect.h)];
    return corners.every(function (c) { return pointInPoly(c, points); });
  }
  function rectsOverlap(a, b, pad) {
    pad = pad || 0;
    return a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;
  }
  function rectContains(outer, inner, tol) {
    tol = tol || 0;
    return inner.x >= outer.x - tol && inner.y >= outer.y - tol &&
      inner.x + inner.w <= outer.x + outer.w + tol && inner.y + inner.h <= outer.y + outer.h + tol;
  }

  // Sutherland–Hodgman clip of polygon against an axis-aligned rect.
  function clipPolyToRect(points, rect) {
    var edges = [
      { inside: function (p) { return p.x >= rect.x; }, intersect: function (a, b) { var t = (rect.x - a.x) / (b.x - a.x); return pt(rect.x, a.y + (b.y - a.y) * t); } },
      { inside: function (p) { return p.x <= rect.x + rect.w; }, intersect: function (a, b) { var t = (rect.x + rect.w - a.x) / (b.x - a.x); return pt(rect.x + rect.w, a.y + (b.y - a.y) * t); } },
      { inside: function (p) { return p.y >= rect.y; }, intersect: function (a, b) { var t = (rect.y - a.y) / (b.y - a.y); return pt(a.x + (b.x - a.x) * t, rect.y); } },
      { inside: function (p) { return p.y <= rect.y + rect.h; }, intersect: function (a, b) { var t = (rect.y + rect.h - a.y) / (b.y - a.y); return pt(a.x + (b.x - a.x) * t, rect.y + rect.h); } }
    ];
    var out = points.slice();
    edges.forEach(function (e) {
      var input = out; out = [];
      if (!input.length) return;
      for (var i = 0; i < input.length; i++) {
        var cur = input[i], prev = input[(i + input.length - 1) % input.length];
        var curIn = e.inside(cur), prevIn = e.inside(prev);
        if (curIn) { if (!prevIn) out.push(e.intersect(prev, cur)); out.push(cur); }
        else if (prevIn) out.push(e.intersect(prev, cur));
      }
    });
    return out;
  }

  // Inset a (convex-ish) polygon inward by distance d using edge offset lines.
  function insetPolygon(points, d) {
    if (!points || points.length < 3 || d <= 0) return points ? points.slice() : [];
    var n = points.length;
    // Ensure consistent winding (signed area > 0 means CCW in standard math coords;
    // in screen coords (y down) the sign flips — we detect and adapt).
    var signed = 0;
    for (var i = 0, j = n - 1; i < n; j = i++) signed += (points[j].x + points[i].x) * (points[j].y - points[i].y);
    var ccw = signed > 0;
    var lines = [];
    for (var k = 0; k < n; k++) {
      var a = points[k], b = points[(k + 1) % n];
      var dx = b.x - a.x, dy = b.y - a.y;
      var len = Math.sqrt(dx * dx + dy * dy) || 1;
      // inward normal: for CCW polygon interior is left of edge direction (math coords).
      var nx = ccw ? -dy / len : dy / len;
      var ny = ccw ? dx / len : -dx / len;
      lines.push({ a: pt(a.x + nx * d, a.y + ny * d), b: pt(b.x + nx * d, b.y + ny * d) });
    }
    var out = [];
    for (var m = 0; m < n; m++) {
      var prev = lines[(m + n - 1) % n], cur = lines[m];
      var ip = segIntersect(prev.a, prev.b, cur.a, cur.b);
      if (ip) out.push(ip);
    }
    return out.length >= 3 ? out : points.slice();
  }

  // Largest axis-aligned rect inset from a rect plot by per-side setbacks.
  function insetRect(plot, setbacks) {
    var bb = polyBBox(plot);
    var s = setbacks || { front: 0, rear: 0, left: 0, right: 0 };
    return {
      x: bb.minX + num(s.left), y: bb.minY + num(s.front),
      w: Math.max(0, bb.w - num(s.left) - num(s.right)),
      h: Math.max(0, bb.h - num(s.front) - num(s.rear))
    };
  }

  function rectToPoints(r) {
    return [pt(r.x, r.y), pt(r.x + r.w, r.y), pt(r.x + r.w, r.y + r.h), pt(r.x, r.y + r.h)];
  }

  // Offset a segment by distance d (returns new segment).
  function offsetSegment(a, b, d) {
    var dx = b.x - a.x, dy = b.y - a.y;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var nx = -dy / len, ny = dx / len;
    return [pt(a.x + nx * d, a.y + ny * d), pt(b.x + nx * d, b.y + ny * d)];
  }

  // Fillet a polyline vertex: returns new points array with corner replaced by arc points.
  function filletPoints(points, index, radius) {
    if (index <= 0 || index >= points.length - 1) return points;
    var p = points[index], a = points[index - 1], b = points[index + 1];
    var d1 = dist(a, p), d2 = dist(b, p);
    if (d1 < 1e-6 || d2 < 1e-6) return points;
    var r = Math.min(radius, d1 * 0.45, d2 * 0.45);
    var u1 = scale(sub(a, p), 1 / d1), u2 = scale(sub(b, p), 1 / d2);
    var t1 = pt(p.x + u1.x * r, p.y + u1.y * r);
    var t2 = pt(p.x + u2.x * r, p.y + u2.y * r);
    var arcPts = [];
    var steps = 8;
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      // quadratic bezier approximation of the fillet arc
      var x = (1 - t) * (1 - t) * t1.x + 2 * (1 - t) * t * p.x + t * t * t2.x;
      var y = (1 - t) * (1 - t) * t1.y + 2 * (1 - t) * t * p.y + t * t * t2.y;
      arcPts.push(pt(x, y));
    }
    var out = points.slice(0, index);
    out = out.concat(arcPts);
    out = out.concat(points.slice(index + 1));
    return out;
  }

  // Project point p onto segment a-b: {t, point}
  function projectOnSegment(p, a, b) {
    var dx = b.x - a.x, dy = b.y - a.y;
    var len2 = dx * dx + dy * dy;
    if (len2 < 1e-12) return { t: 0, point: { x: a.x, y: a.y } };
    var t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    return { t: t, point: { x: a.x + dx * t, y: a.y + dy * t } };
  }

  // Mirror point p across the line through a-b.
  function mirror(p, a, b) {
    var proj = projectOnSegment(p, a, b);
    return { x: 2 * proj.point.x - p.x, y: 2 * proj.point.y - p.y };
  }

  // Orthogonal (axis-aligned) projection of p relative to origin a.
  function orthoPoint(a, p) {
    var dx = Math.abs(p.x - a.x), dy = Math.abs(p.y - a.y);
    return dx >= dy ? { x: p.x, y: a.y } : { x: a.x, y: p.y };
  }

  // Linear interpolation between two points.
  function lerp2(a, b, t) {
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }

  CG.geometry = {
    pt: pt, add: add, sub: sub, scale: scale, dist: dist, distSq: distSq,
    midpoint: midpoint, angleOf: angleOf, angleDeg: angleDeg,
    rotate: rotate, rotateAboutOrigin: rotateAboutOrigin,
    pointSeg: pointSeg, segIntersect: segIntersect, segmentsOverlap: segmentsOverlap,
    polyArea: polyArea, polyPerimeter: polyPerimeter, polyBBox: polyBBox,
    pointInPoly: pointInPoly, rectInPoly: rectInPoly, rectsOverlap: rectsOverlap,
    rectContains: rectContains, clipPolyToRect: clipPolyToRect,
    insetPolygon: insetPolygon, insetRect: insetRect, rectToPoints: rectToPoints,
    offsetSegment: offsetSegment, filletPoints: filletPoints, fillet: filletPoints,
    projectOnSegment: projectOnSegment, mirror: mirror, orthoPoint: orthoPoint, lerp2: lerp2
  };
})();
