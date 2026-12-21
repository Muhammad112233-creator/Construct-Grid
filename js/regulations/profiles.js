/* CONSTRUCT GRID — building regulation profiles
 * IMPORTANT: values below are configurable defaults. Rules that have not been
 * verified against an official published document are labelled UNVERIFIED.
 * Users must confirm final requirements with the relevant authority and a
 * qualified professional. See documentation/user-guide.md.
 */
(function () {
  'use strict';
  var CG = (window.CG = window.CG || {});

  function rule(name, value, unit, status, source, doc, effective, version, verified) {
    return {
      name: name, value: value, unit: unit,
      status: status || 'UNVERIFIED',           // VERIFIED | UNVERIFIED | USER-CONFIGURED
      source: source || '', document: doc || '',
      effectiveDate: effective || '', version: version || '1.0',
      lastVerified: verified || ''
    };
  }

  function baseProfile(id, authority, area, notes) {
    return {
      id: id, authority: authority, area: area, notes: notes || '',
      rules: {
        frontSetback:  rule('Front setback', 1.5, 'm', 'UNVERIFIED', '', 'Authority building by-laws (confirm current edition)', '', '1.0'),
        rearSetback:   rule('Rear setback', 1.5, 'm', 'UNVERIFIED', '', 'Authority building by-laws (confirm current edition)', '', '1.0'),
        sideSetback:   rule('Side setback (each)', 1.5, 'm', 'UNVERIFIED', '', 'Authority building by-laws (confirm current edition)', '', '1.0'),
        groundCoverage:rule('Maximum ground coverage', 70, '%', 'UNVERIFIED', '', 'Authority building by-laws (confirm current edition)', '', '1.0'),
        far:           rule('Floor area ratio (FAR)', 2.0, 'ratio', 'UNVERIFIED', '', 'Authority building by-laws (confirm current edition)', '', '1.0'),
        maxHeight:     rule('Maximum building height', 10.5, 'm', 'UNVERIFIED', '', 'Authority building by-laws (confirm current edition)', '', '1.0'),
        maxFloors:     rule('Maximum floors (G+2 typical)', 3, 'floors', 'UNVERIFIED', '', 'Authority building by-laws (confirm current edition)', '', '1.0'),
        minRoadWidth:  rule('Minimum road width for approval', 6, 'm', 'UNVERIFIED', '', 'Authority building by-laws (confirm current edition)', '', '1.0'),
        minRoomWidth:  rule('Minimum habitable room width', 2.4, 'm', 'UNVERIFIED', '', 'Authority building by-laws (confirm current edition)', '', '1.0'),
        minBathSize:   rule('Minimum bathroom size', 3.0, 'sqm', 'UNVERIFIED', '', 'Authority building by-laws (confirm current edition)', '', '1.0'),
        minVentilation:rule('Minimum ventilation opening', 10, '% of floor area', 'UNVERIFIED', '', 'Authority building by-laws (confirm current edition)', '', '1.0'),
        minCorridor:   rule('Minimum corridor width', 1.1, 'm', 'UNVERIFIED', '', 'Authority building by-laws (confirm current edition)', '', '1.0'),
        parkingPerUnit:rule('Parking spaces per dwelling unit', 1, 'spaces', 'UNVERIFIED', '', 'Authority building by-laws (confirm current edition)', '', '1.0'),
        basement:      rule('Basement permitted', 1, 'yes/no', 'UNVERIFIED', '', 'Authority building by-laws (confirm current edition)', '', '1.0')
      }
    };
  }

  var PROFILES = [
    baseProfile('dha-lahore', 'DHA Lahore', 'Lahore, Punjab',
      'Default profile for DHA Lahore housing schemes. Values are UNVERIFIED and must be confirmed against the current DHA building regulations before submission.'),
    baseProfile('dha-karachi', 'DHA Karachi', 'Karachi, Sindh',
      'Default profile for DHA Karachi. Values are UNVERIFIED and must be confirmed against the current DHA building regulations before submission.'),
    baseProfile('dha-islamabad', 'DHA Islamabad', 'Islamabad',
      'Default profile for DHA Islamabad. Values are UNVERIFIED and must be confirmed against the current DHA building regulations before submission.'),
    baseProfile('dha-multan', 'DHA Multan', 'Multan, Punjab',
      'Default profile for DHA Multan. Values are UNVERIFIED and must be confirmed against the current DHA building regulations before submission.'),
    baseProfile('dha-bahawalpur', 'DHA Bahawalpur', 'Bahawalpur, Punjab',
      'Default profile for DHA Bahawalpur. Values are UNVERIFIED and must be confirmed against the current DHA building regulations before submission.'),
    baseProfile('lda', 'LDA (Lahore Development Authority)', 'Lahore, Punjab',
      'Default profile for LDA-regulated areas. Values are UNVERIFIED and must be confirmed against the current LDA building regulations before submission.'),
    baseProfile('cda', 'CDA (Capital Development Authority)', 'Islamabad',
      'Default profile for CDA-regulated areas. Values are UNVERIFIED and must be confirmed against the current CDA building regulations before submission.'),
    baseProfile('cantonment', 'Cantonment Board', 'Cantonment areas (nationwide)',
      'Default profile for cantonment-regulated areas. Values are UNVERIFIED and must be confirmed against the relevant cantonment board regulations before submission.'),
    baseProfile('municipal', 'Municipal / TMA Authority', 'Municipal areas (nationwide)',
      'Generic municipal profile. Values are UNVERIFIED and must be confirmed against your local municipal building regulations before submission.'),
    baseProfile('custom', 'Custom Authority Profile', 'User defined',
      'Fully user-configured profile. Edit every rule to match your authority\'s published by-laws and record the source document for each rule.')
  ];

  function byId(id) {
    for (var i = 0; i < PROFILES.length; i++) if (PROFILES[i].id === id) return PROFILES[i];
    return PROFILES[0];
  }

  // Check a project's buildable footprint against a profile.
  // Returns issues: {level, message, rule}
  function checkAgainstProfile(project, profile) {
    var issues = [];
    var g = CG.geometry;
    var plotArea = g.polyArea(project.plot.points);
    var sb = project.plot.setbacks || { front: 0, rear: 0, left: 0, right: 0 };
    var bb = g.polyBBox(project.plot.points);
    var buildableW = Math.max(0, bb.w - sb.left - sb.right);
    var buildableH = Math.max(0, bb.h - sb.front - sb.rear);
    var buildableArea = buildableW * buildableH;
    var r = profile.rules;

    function check(ruleKey, actual, compare, label) {
      var ruleDef = r[ruleKey];
      if (!ruleDef) return;
      var limit = ruleDef.value;
      var ok = compare === 'max' ? actual <= limit + 1e-6 : actual >= limit - 1e-6;
      if (!ok) {
        issues.push({
          level: 'warning',
          message: label + ': ' + actual.toFixed(2) + ' ' + ruleDef.unit + ' exceeds/limits ' + ruleDef.name + ' (' + limit + ' ' + ruleDef.unit + ') [' + ruleDef.status + ']',
          rule: ruleKey
        });
      }
    }

    // Ground coverage: covered area of ground floor vs plot.
    var floor = CG.model.activeFloor(project);
    var covered = 0;
    floor.objects.forEach(function (o) {
      if (o.type === 'room') covered += o.w * o.h;
    });
    if (plotArea > 0) check('groundCoverage', (covered / plotArea) * 100, 'max', 'Ground coverage');
    // FAR: total floor area vs plot area.
    var total = 0;
    project.floors.forEach(function (f) {
      f.objects.forEach(function (o) { if (o.type === 'room') total += o.w * o.h; });
    });
    if (plotArea > 0) check('far', total / plotArea, 'max', 'Floor area ratio');
    check('maxFloors', project.floors.length, 'max', 'Number of floors');
    check('minRoadWidth', project.plot.roadWidth || 0, 'min', 'Road width');
    check('frontSetback', sb.front, 'min', 'Front setback');
    check('rearSetback', sb.rear, 'min', 'Rear setback');
    check('sideSetback', Math.min(sb.left, sb.right), 'min', 'Side setback');
    check('minCorridor', 1.1, 'min', 'Corridor width (assumed 1.1 m in generated layouts)');

    return { issues: issues, plotArea: plotArea, buildableArea: buildableArea, coveredArea: covered, totalFloorArea: total };
  }

  CG.regulations = { PROFILES: PROFILES, byId: byId, checkAgainstProfile: checkAgainstProfile };
})();
