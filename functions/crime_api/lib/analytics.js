"use strict";

const { getData } = require("./data");

function filterCrimes(filters = {}) {
  const { crimes } = getData();
  return crimes.filter((c) => {
    if (filters.crime_type && c.crime_type.toLowerCase() !== filters.crime_type.toLowerCase()) return false;
    if (filters.district && c.district.toLowerCase() !== filters.district.toLowerCase()) return false;
    if (filters.station && c.station.toLowerCase() !== filters.station.toLowerCase()) return false;
    if (filters.status && c.status.toLowerCase() !== filters.status.toLowerCase()) return false;
    if (filters.year && String(c.year) !== String(filters.year)) return false;
    if (filters.weapon && c.weapon.toLowerCase() !== filters.weapon.toLowerCase()) return false;
    return true;
  });
}

// Monthly time series for trend detection.
function trend(filters = {}) {
  const rows = filterCrimes(filters);
  const buckets = {};
  for (const c of rows) {
    const key = `${c.year}-${String(c.month).padStart(2, "0")}`;
    buckets[key] = (buckets[key] || 0) + 1;
  }
  const labels = Object.keys(buckets).sort();
  const values = labels.map((k) => buckets[k]);
  // Simple linear regression slope for direction.
  const n = values.length;
  let slope = 0;
  if (n > 1) {
    const xs = values.map((_, i) => i);
    const mx = xs.reduce((a, b) => a + b, 0) / n;
    const my = values.reduce((a, b) => a + b, 0) / n;
    let num = 0, den = 0;
    for (let i = 0; i < n; i++) {
      num += (xs[i] - mx) * (values[i] - my);
      den += (xs[i] - mx) ** 2;
    }
    slope = den ? num / den : 0;
  }
  return { labels, values, slope, direction: slope > 0.15 ? "rising" : slope < -0.15 ? "falling" : "stable" };
}

// Hotspot ranking by district (or station).
function hotspots(filters = {}, by = "district") {
  const rows = filterCrimes(filters);
  const buckets = {};
  const geo = {};
  for (const c of rows) {
    const key = c[by];
    buckets[key] = (buckets[key] || 0) + 1;
    if (!geo[key]) geo[key] = { lat: c.lat, lng: c.lng };
  }
  return Object.entries(buckets)
    .map(([k, v]) => ({ name: k, count: v, lat: geo[k].lat, lng: geo[k].lng }))
    .sort((a, b) => b.count - a.count);
}

function breakdown(field, filters = {}) {
  const rows = filterCrimes(filters);
  const buckets = {};
  for (const c of rows) buckets[c[field]] = (buckets[c[field]] || 0) + 1;
  return Object.entries(buckets)
    .map(([k, v]) => ({ name: k, count: v }))
    .sort((a, b) => b.count - a.count);
}

// Naive but explainable forecast: moving-average + trend slope projection.
function predict(filters = {}) {
  const t = trend(filters);
  const v = t.values;
  if (v.length < 3) return { forecast: null, reason: "Insufficient history for a reliable forecast." };
  const window = v.slice(-3);
  const avg = window.reduce((a, b) => a + b, 0) / window.length;
  const next = Math.max(0, Math.round(avg + t.slope));
  const risk = t.direction === "rising" ? "HIGH" : t.direction === "stable" ? "MEDIUM" : "LOW";
  return {
    forecast: next,
    risk,
    direction: t.direction,
    basis: `3-month moving average (${avg.toFixed(1)}) adjusted by trend slope (${t.slope.toFixed(2)}/mo).`
  };
}

// Criminal network graph around a person or gang.
function network(opts = {}) {
  const { persons } = getData();
  let seeds = persons;
  if (opts.personId) seeds = persons.filter((p) => p.id === opts.personId);
  else if (opts.gang) seeds = persons.filter((p) => p.gang === opts.gang);
  else if (opts.district) seeds = persons.filter((p) => p.district === opts.district);

  const nodeIds = new Set();
  const edges = [];
  for (const s of seeds) {
    nodeIds.add(s.id);
    for (const a of s.associates) {
      nodeIds.add(a);
      const key = [s.id, a].sort().join("-");
      if (!edges.find((e) => e.key === key)) edges.push({ key, from: s.id, to: a });
    }
  }
  const nodes = [...nodeIds].map((id) => {
    const p = persons.find((x) => x.id === id);
    return {
      id: p.id,
      label: p.alias ? `${p.name} "${p.alias}"` : p.name,
      gang: p.gang,
      district: p.district,
      cases: p.cases.length,
      degree: p.associates.length
    };
  });
  // Centrality = degree; flag the kingpin.
  nodes.sort((a, b) => b.degree - a.degree || b.cases - a.cases);
  return { nodes, edges: edges.map((e) => ({ from: e.from, to: e.to })), key_player: nodes[0] || null };
}

function stats() {
  const { crimes, persons } = getData();
  return {
    total_crimes: crimes.length,
    total_persons: persons.length,
    districts: new Set(crimes.map((c) => c.district)).size,
    solved: crimes.filter((c) => c.status === "Solved").length,
    open: crimes.filter((c) => c.status === "Under Investigation").length
  };
}

module.exports = { filterCrimes, trend, hotspots, breakdown, predict, network, stats };
