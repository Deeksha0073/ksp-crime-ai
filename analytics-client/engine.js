/* Challenge 02 analytics engine — mirrors functions/crime_api/lib/analytics.js */
(function () {
  const DATA = window.KSP_DATA;

  function filterCrimes(f) {
    f = f || {};
    return DATA.crimes.filter((c) => {
      if (f.crime_type && c.crime_type.toLowerCase() !== f.crime_type.toLowerCase()) return false;
      if (f.district && c.district.toLowerCase() !== f.district.toLowerCase()) return false;
      if (f.year && String(c.year) !== String(f.year)) return false;
      return true;
    });
  }

  function breakdown(field, f) {
    const rows = filterCrimes(f), buckets = {};
    rows.forEach((c) => { buckets[c[field]] = (buckets[c[field]] || 0) + 1; });
    return Object.entries(buckets).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
  }

  function trend(f) {
    const rows = filterCrimes(f), buckets = {};
    rows.forEach((c) => { const k = c.year + "-" + String(c.month).padStart(2, "0"); buckets[k] = (buckets[k] || 0) + 1; });
    const labels = Object.keys(buckets).sort(), values = labels.map((k) => buckets[k]);
    const n = values.length; let slope = 0;
    if (n > 1) {
      const xs = values.map((_, i) => i), mx = xs.reduce((a, b) => a + b, 0) / n, my = values.reduce((a, b) => a + b, 0) / n;
      let num = 0, den = 0;
      for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (values[i] - my); den += (xs[i] - mx) ** 2; }
      slope = den ? num / den : 0;
    }
    return { labels, values, slope, direction: slope > 0.15 ? "rising" : slope < -0.15 ? "falling" : "stable" };
  }

  function hotspots(f, by) {
    by = by || "district";
    const rows = filterCrimes(f), buckets = {}, geo = {};
    rows.forEach((c) => { buckets[c[by]] = (buckets[c[by]] || 0) + 1; if (!geo[c[by]]) geo[c[by]] = { lat: c.lat, lng: c.lng }; });
    return Object.entries(buckets).map(([name, count]) => ({ name, count, lat: geo[name].lat, lng: geo[name].lng })).sort((a, b) => b.count - a.count);
  }

  function network(opts) {
    opts = opts || {};
    let seeds = DATA.persons;
    if (opts.gang) seeds = DATA.persons.filter((p) => p.gang === opts.gang);
    else if (opts.district) seeds = DATA.persons.filter((p) => p.district === opts.district);
    const nodeIds = new Set(), edges = [];
    seeds.forEach((s) => {
      nodeIds.add(s.id);
      s.associates.forEach((a) => { nodeIds.add(a); const key = [s.id, a].sort().join("-"); if (!edges.find((e) => e.key === key)) edges.push({ key, from: s.id, to: a }); });
    });
    const nodes = [...nodeIds].map((id) => {
      const p = DATA.persons.find((x) => x.id === id);
      return { id: p.id, label: p.alias ? p.name + ' "' + p.alias + '"' : p.name, gang: p.gang, district: p.district, cases: p.cases.length, degree: p.associates.length };
    }).sort((a, b) => b.degree - a.degree || b.cases - a.cases);
    return { nodes, edges: edges.map((e) => ({ from: e.from, to: e.to })), key_player: nodes[0] || null };
  }

  function stats() {
    return { total_crimes: DATA.crimes.length, total_persons: DATA.persons.length, districts: new Set(DATA.crimes.map((c) => c.district)).size, solved: DATA.crimes.filter((c) => c.status === "Solved").length, open: DATA.crimes.filter((c) => c.status === "Under Investigation").length };
  }

  function repeatOffenders(min) {
    min = min || 2;
    return DATA.persons.filter((p) => p.cases.length >= min).map((p) => ({
      id: p.id, name: p.name, alias: p.alias, district: p.district, gang: p.gang,
      cases: p.cases.length, associates: p.associates.length,
      risk: p.cases.length >= 4 ? "HIGH" : p.cases.length >= 3 ? "MEDIUM" : "LOW"
    })).sort((a, b) => b.cases - a.cases);
  }

  function socioEconomic(f) {
    const rows = filterCrimes(f);
    const propertyCrimes = rows.filter((c) => c.value_inr > 0);
    const youth = rows.filter((c) => c.victim_age_group === "18-30" || c.victim_age_group === "<18").length;
    return {
      by_age: breakdown("victim_age_group", f), by_gender: breakdown("victim_gender", f), by_type: breakdown("crime_type", f),
      avg_property_loss_inr: propertyCrimes.length ? Math.round(propertyCrimes.reduce((a, c) => a + c.value_inr, 0) / propertyCrimes.length) : 0,
      cybercrime_share: +((rows.filter((c) => c.crime_type === "Cybercrime").length / Math.max(rows.length, 1)) * 100).toFixed(1),
      youth_victim_share: +((youth / Math.max(rows.length, 1)) * 100).toFixed(1),
      insight: youth > rows.length * 0.4 ? "Youth age groups (under 30) are disproportionately affected." : "Property and cyber offences drive measurable economic impact."
    };
  }

  function riskScores() {
    const districts = [...new Set(DATA.crimes.map((c) => c.district))];
    return districts.map((d) => {
      const rows = filterCrimes({ district: d }), t = trend({ district: d });
      const openRate = rows.filter((c) => c.status === "Under Investigation").length / Math.max(rows.length, 1);
      const score = Math.min(100, Math.round(rows.length * 0.15 + (t.slope > 0 ? t.slope * 8 : 0) + openRate * 35 + (t.direction === "rising" ? 15 : 0)));
      return { district: d, score, level: score >= 70 ? "CRITICAL" : score >= 50 ? "HIGH" : score >= 30 ? "MEDIUM" : "LOW", incidents: rows.length, trend: t.direction, open_rate: +(openRate * 100).toFixed(1) };
    }).sort((a, b) => b.score - a.score);
  }

  function anomalies(f) {
    const t = trend(f), values = t.values;
    if (values.length < 4) return [];
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const std = Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length) || 1;
    const alerts = [];
    values.forEach((v, i) => {
      const z = (v - mean) / std;
      if (Math.abs(z) >= 1.5) alerts.push({ period: t.labels[i], count: v, z_score: +z.toFixed(2), type: z > 0 ? "SPIKE" : "DROP", severity: Math.abs(z) >= 2.5 ? "HIGH" : "MEDIUM", message: z > 0 ? "Unusual spike: " + v + " incidents (" + z.toFixed(1) + "σ above mean)" : "Unusual drop: " + v + " incidents (" + Math.abs(z).toFixed(1) + "σ below mean)" });
    });
    return alerts.sort((a, b) => Math.abs(b.z_score) - Math.abs(a.z_score));
  }

  function districtDrilldown(district) {
    const rows = filterCrimes({ district }), hourly = {};
    rows.forEach((c) => { hourly[c.hour] = (hourly[c.hour] || 0) + 1; });
    const peak = Object.entries(hourly).sort((a, b) => b[1] - a[1])[0];
    return { district, total: rows.length, stations: hotspots({ district }, "station"), crime_types: breakdown("crime_type", { district }), peak_hour: peak ? { hour: +peak[0], count: peak[1] } : null, recent: rows.slice(-10).reverse().map((c) => ({ fir: c.fir_no, type: c.crime_type, station: c.station, date: c.date, status: c.status })) };
  }

  function patterns(f) {
    const rows = filterCrimes(f), mo = breakdown("modus_operandi", f).slice(0, 5);
    const night = rows.filter((c) => c.hour >= 20 || c.hour < 5).length;
    const gang = rows.filter((c) => c.accused.length >= 2).length;
    return {
      top_modus_operandi: mo, top_weapons: breakdown("weapon", f).slice(0, 5),
      night_crime_share: +((night / Math.max(rows.length, 1)) * 100).toFixed(1),
      multi_accused_share: +((gang / Math.max(rows.length, 1)) * 100).toFixed(1),
      detected_patterns: [night > rows.length * 0.35 ? "Elevated night-time criminal activity" : null, mo[0] && mo[0].count > rows.length * 0.15 ? "Dominant MO: " + mo[0].name : null, gang > rows.length * 0.2 ? "Organised/group-linked offences above baseline" : null].filter(Boolean)
    };
  }

  function dashboard(f) {
    return { stats: stats(), hotspots: hotspots(f), trend: trend(f), anomalies: anomalies(f), risk_scores: riskScores(), repeat_offenders: repeatOffenders().slice(0, 15), socio_economic: socioEconomic(f), patterns: patterns(f) };
  }

  window.KSP_ANALYTICS = { filterCrimes, trend, hotspots, breakdown, network, stats, repeatOffenders, socioEconomic, riskScores, anomalies, districtDrilldown, patterns, dashboard };
})();
