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

// Repeat offenders: persons linked to 2+ FIRs.
function repeatOffenders(minCases = 2) {
  const { persons } = getData();
  return persons
    .filter((p) => p.cases.length >= minCases)
    .map((p) => ({
      id: p.id,
      name: p.name,
      alias: p.alias,
      district: p.district,
      gang: p.gang,
      cases: p.cases.length,
      associates: p.associates.length,
      risk: p.cases.length >= 4 ? "HIGH" : p.cases.length >= 3 ? "MEDIUM" : "LOW"
    }))
    .sort((a, b) => b.cases - a.cases);
}

// Socio-economic correlation: victim demographics vs crime type & property loss.
function socioEconomic(filters = {}) {
  const rows = filterCrimes(filters);
  const byAge = breakdown("victim_age_group", filters);
  const byGender = breakdown("victim_gender", filters);
  const byType = breakdown("crime_type", filters);
  const propertyCrimes = rows.filter((c) => c.value_inr > 0);
  const avgLoss = propertyCrimes.length
    ? Math.round(propertyCrimes.reduce((a, c) => a + c.value_inr, 0) / propertyCrimes.length)
    : 0;
  const cyberShare = rows.filter((c) => c.crime_type === "Cybercrime").length / Math.max(rows.length, 1);
  const youthVictims = rows.filter((c) => c.victim_age_group === "18-30" || c.victim_age_group === "<18").length;
  return {
    by_age: byAge,
    by_gender: byGender,
    by_type: byType,
    avg_property_loss_inr: avgLoss,
    cybercrime_share: +(cyberShare * 100).toFixed(1),
    youth_victim_share: +((youthVictims / Math.max(rows.length, 1)) * 100).toFixed(1),
    insight: youthVictims > rows.length * 0.4
      ? "Youth age groups (under 30) are disproportionately affected in this scope."
      : "Property and cyber offences drive measurable economic impact in this scope."
  };
}

// Predictive risk scoring per district.
function riskScores() {
  const { crimes } = getData();
  const districts = [...new Set(crimes.map((c) => c.district))];
  return districts.map((d) => {
    const f = { district: d };
    const rows = filterCrimes(f);
    const t = trend(f);
    const openRate = rows.filter((c) => c.status === "Under Investigation").length / Math.max(rows.length, 1);
    const volume = rows.length;
    const score = Math.min(100, Math.round(volume * 0.15 + (t.slope > 0 ? t.slope * 8 : 0) + openRate * 35 + (t.direction === "rising" ? 15 : 0)));
    return {
      district: d,
      score,
      level: score >= 70 ? "CRITICAL" : score >= 50 ? "HIGH" : score >= 30 ? "MEDIUM" : "LOW",
      incidents: volume,
      trend: t.direction,
      open_rate: +(openRate * 100).toFixed(1)
    };
  }).sort((a, b) => b.score - a.score);
}

// Anomaly detection: flag months with z-score > 1.5 on incident counts.
function anomalies(filters = {}) {
  const t = trend(filters);
  const values = t.values;
  if (values.length < 4) return [];
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const std = Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length) || 1;
  const alerts = [];
  values.forEach((v, i) => {
    const z = (v - mean) / std;
    if (Math.abs(z) >= 1.5) {
      alerts.push({
        period: t.labels[i],
        count: v,
        z_score: +z.toFixed(2),
        type: z > 0 ? "SPIKE" : "DROP",
        severity: Math.abs(z) >= 2.5 ? "HIGH" : "MEDIUM",
        message: z > 0
          ? `Unusual spike: ${v} incidents (${z.toFixed(1)}σ above mean)`
          : `Unusual drop: ${v} incidents (${Math.abs(z).toFixed(1)}σ below mean)`
      });
    }
  });
  return alerts.sort((a, b) => Math.abs(b.z_score) - Math.abs(a.z_score));
}

// District drilldown: stations, types, recent FIRs.
function districtDrilldown(district) {
  const rows = filterCrimes({ district });
  const stations = hotspots({ district }, "station");
  const types = breakdown("crime_type", { district });
  const hourly = {};
  rows.forEach((c) => { hourly[c.hour] = (hourly[c.hour] || 0) + 1; });
  const peakHour = Object.entries(hourly).sort((a, b) => b[1] - a[1])[0];
  return {
    district,
    total: rows.length,
    stations,
    crime_types: types,
    peak_hour: peakHour ? { hour: +peakHour[0], count: peakHour[1] } : null,
    recent: rows.slice(-10).reverse().map((c) => ({
      fir: c.fir_no, type: c.crime_type, station: c.station, date: c.date, status: c.status
    }))
  };
}

// ML-style pattern detection: modus operandi, weapon, time-of-day clusters.
function patterns(filters = {}) {
  const rows = filterCrimes(filters);
  const mo = breakdown("modus_operandi", filters).slice(0, 5);
  const weapons = breakdown("weapon", filters).slice(0, 5);
  const nightCrimes = rows.filter((c) => c.hour >= 20 || c.hour < 5).length;
  const nightShare = +((nightCrimes / Math.max(rows.length, 1)) * 100).toFixed(1);
  const gangLinked = rows.filter((c) => c.accused.length >= 2).length;
  return {
    top_modus_operandi: mo,
    top_weapons: weapons,
    night_crime_share: nightShare,
    multi_accused_share: +((gangLinked / Math.max(rows.length, 1)) * 100).toFixed(1),
    detected_patterns: [
      nightShare > 35 ? "Elevated night-time criminal activity detected" : null,
      mo[0] && mo[0].count > rows.length * 0.15 ? `Dominant MO: ${mo[0].name} (${mo[0].count} cases)` : null,
      gangLinked > rows.length * 0.2 ? "Organised/group-linked offences above baseline" : null
    ].filter(Boolean)
  };
}

function dashboard(filters = {}) {
  return {
    stats: stats(),
    hotspots: hotspots(filters),
    trend: trend(filters),
    anomalies: anomalies(filters),
    risk_scores: riskScores(),
    repeat_offenders: repeatOffenders().slice(0, 15),
    socio_economic: socioEconomic(filters),
    patterns: patterns(filters)
  };
}

module.exports = {
  filterCrimes, trend, hotspots, breakdown, predict, network, stats,
  repeatOffenders, socioEconomic, riskScores, anomalies, districtDrilldown, patterns, dashboard
};
