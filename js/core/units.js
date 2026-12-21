/* CONSTRUCT GRID — units & measurement formatting
 * Internal storage is always metres. Display converts per project settings.
 */
(function () {
  'use strict';
  var CG = (window.CG = window.CG || {});
  var utils = CG.utils;

  var UNITS = {
    m:   { label: 'Metres (m)',     factor: 1,            decimals: 2, symbol: 'm' },
    cm:  { label: 'Centimetres (cm)', factor: 100,        decimals: 0, symbol: 'cm' },
    mm:  { label: 'Millimetres (mm)', factor: 1000,       decimals: 0, symbol: 'mm' },
    in:  { label: 'Inches (in)',   factor: 39.3700787,   decimals: 1, symbol: 'in' },
    ft:  { label: 'Feet & inches',  factor: 3.280839895,  decimals: 2, symbol: 'ft' }
  };

  function unitDef(unit) { return UNITS[unit] || UNITS.m; }

  // Format a length in metres for display.
  function formatLength(m, unit, precision) {
    var u = unitDef(unit);
    if (unit === 'ft') {
      var totalInches = m * 39.3700787;
      var feet = Math.floor(totalInches / 12);
      var inches = totalInches - feet * 12;
      var dec = precision == null ? 1 : precision;
      return feet + "'-" + inches.toFixed(dec) + '"';
    }
    var v = m * u.factor;
    var dec = precision == null ? u.decimals : precision;
    return v.toFixed(dec) + ' ' + u.symbol;
  }

  // Parse user input like "3.5", "350cm", "11'6\"", "11.5ft" back to metres.
  function parseLength(str, defaultUnit) {
    if (typeof str === 'number') return str;
    if (!str) return null;
    str = String(str).trim().toLowerCase();
    if (!str) return null;
    var m = str.match(/^(-?[\d.]+)\s*(mm|cm|m|ft|in|")?$/);
    if (m) {
      var v = parseFloat(m[1]);
      var u = m[2] || defaultUnit || 'm';
      if (u === 'mm') return v / 1000;
      if (u === 'cm') return v / 100;
      if (u === 'ft') return v / 3.280839895;
      if (u === 'in' || u === '"') return v / 39.3700787;
      return v;
    }
    var ftIn = str.match(/^(-?[\d.]+)'\s*-?\s*([\d.]+)?"?$/);
    if (ftIn) {
      var ft = parseFloat(ftIn[1]);
      var inch = parseFloat(ftIn[2] || '0');
      return (ft * 12 + inch) / 39.3700787;
    }
    return null;
  }

  function formatArea(sqm, unit, standard) {
    if (unit === 'ft' || unit === 'in') return (sqm * 10.7639).toFixed(1) + ' sq ft';
    if (unit === 'marla') return sqFtToMarla(sqm * 10.7639, standard).toFixed(2) + ' Marla';
    if (unit === 'kanal') return (sqFtToMarla(sqm * 10.7639, standard) / 20).toFixed(3) + ' Kanal';
    return sqm.toFixed(2) + ' sq m';
  }

  // Marla / Kanal conversions are region-dependent. These are the common
  // Punjab (LDA/DHA) values and are ALWAYS configurable in Settings.
  var MARLA_KANAL = {
    'punjab':  { label: 'Punjab (LDA/DHA standard)', marlaSqFt: 272.25, kanalMarlas: 20 },
    'karachi': { label: 'Karachi (KDA standard)',    marlaSqFt: 272.25, kanalMarlas: 20 },
    'islamabad': { label: 'Islamabad (CDA standard)', marlaSqFt: 272.25, kanalMarlas: 20 },
    'custom':  { label: 'Custom (user defined)',     marlaSqFt: 272.25, kanalMarlas: 20 }
  };

  function marlaToSqFt(marla, standard) {
    var s = MARLA_KANAL[standard] || MARLA_KANAL.punjab;
    return marla * s.marlaSqFt;
  }
  function sqFtToMarla(sqft, standard) {
    var s = MARLA_KANAL[standard] || MARLA_KANAL.punjab;
    return sqft / s.marlaSqFt;
  }
  function kanalToSqFt(kanal, standard) {
    var s = MARLA_KANAL[standard] || MARLA_KANAL.punjab;
    return kanal * s.kanalMarlas * s.marlaSqFt;
  }

  // Common plot presets (dimensions in metres, derived from sq ft area).
  // 5 Marla = 1361.25 sqft ≈ 126.45 sqm → 30ft x 45ft (9.14 x 13.72 m)
  // 7 Marla = 1905.75 sqft ≈ 177.03 sqm → 35ft x 54.4ft → use 10.67 x 16.59
  // 10 Marla = 2722.5 sqft ≈ 252.9 sqm → 40ft x 68ft (12.19 x 20.73)
  // 1 Kanal = 5445 sqft ≈ 505.8 sqm → 50ft x 108.9ft → use 15.24 x 33.2
  // 2 Kanal = 10890 sqft ≈ 1011.7 sqm → 60ft x 181.5ft → use 18.29 x 55.3
  var PLOT_PRESETS = [
    { id: '5marla',  name: '5 Marla',  widthFt: 30, lengthFt: 45,  areaSqFt: 1361.25 },
    { id: '7marla',  name: '7 Marla',  widthFt: 35, lengthFt: 54.5, areaSqFt: 1905.75 },
    { id: '10marla', name: '10 Marla', widthFt: 40, lengthFt: 68,  areaSqFt: 2722.5 },
    { id: '1kanal',  name: '1 Kanal',  widthFt: 50, lengthFt: 109, areaSqFt: 5445 },
    { id: '2kanal',  name: '2 Kanal',  widthFt: 60, lengthFt: 181.5, areaSqFt: 10890 },
    { id: 'custom',  name: 'Custom plot', widthFt: 40, lengthFt: 60, areaSqFt: 2400 }
  ];

  // ------------------------------------------------------------ preset / standard helpers
  var FT_TO_M = 0.3048;
  function plotPresets() {
    var out = {};
    PLOT_PRESETS.forEach(function (p) {
      out[p.name] = {
        width: p.widthFt * FT_TO_M, length: p.lengthFt * FT_TO_M,
        areaSqFt: p.areaSqFt
      };
    });
    return out;
  }
  function getMarlaSqFt(standard) {
    var s = MARLA_KANAL[standard] || MARLA_KANAL.punjab;
    return s.marlaSqFt;
  }
  function setCustomMarlaSqFt(sqft) {
    MARLA_KANAL.custom.marlaSqFt = sqft;
  }
  function describeMarlaStandard(standard) {
    var s = MARLA_KANAL[standard] || MARLA_KANAL.punjab;
    return s.label + ' (' + s.marlaSqFt + ' sqft/Marla, ' + s.kanalMarlas + ' Marla/Kanal)';
  }

  CG.units = {
    UNITS: UNITS, unitDef: unitDef, formatLength: formatLength, parseLength: parseLength,
    formatArea: formatArea, MARLA_KANAL: MARLA_KANAL,
    marlaToSqFt: marlaToSqFt, sqFtToMarla: sqFtToMarla, kanalToSqFt: kanalToSqFt,
    PLOT_PRESETS: PLOT_PRESETS,
    plotPresets: plotPresets, getMarlaSqFt: getMarlaSqFt,
    setCustomMarlaSqFt: setCustomMarlaSqFt, describeMarlaStandard: describeMarlaStandard,
    FT_TO_M: FT_TO_M
  };
})();
