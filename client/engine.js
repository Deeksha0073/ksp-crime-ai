/* Browser NL + analytics engine. Mirrors functions/crime_api/lib/{analytics,nlp}.js
   so the demo answers instantly offline, and matches the Catalyst function output shape. */
(function () {
  const DATA = window.KSP_DATA;
  const META = window.KSP_META;

  function filterCrimes(f) {
    f = f || {};
    return DATA.crimes.filter((c) => {
      if (f.crime_type && c.crime_type.toLowerCase() !== f.crime_type.toLowerCase()) return false;
      if (f.district && c.district.toLowerCase() !== f.district.toLowerCase()) return false;
      if (f.status && c.status.toLowerCase() !== f.status.toLowerCase()) return false;
      if (f.year && String(c.year) !== String(f.year)) return false;
      if (f.weapon && c.weapon.toLowerCase() !== f.weapon.toLowerCase()) return false;
      return true;
    });
  }

  function trend(f) {
    const rows = filterCrimes(f);
    const buckets = {};
    rows.forEach((c) => { const k = c.year + "-" + String(c.month).padStart(2, "0"); buckets[k] = (buckets[k] || 0) + 1; });
    const labels = Object.keys(buckets).sort();
    const values = labels.map((k) => buckets[k]);
    const n = values.length; let slope = 0;
    if (n > 1) {
      const xs = values.map((_, i) => i);
      const mx = xs.reduce((a, b) => a + b, 0) / n;
      const my = values.reduce((a, b) => a + b, 0) / n;
      let num = 0, den = 0;
      for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (values[i] - my); den += (xs[i] - mx) ** 2; }
      slope = den ? num / den : 0;
    }
    return { labels, values, slope, direction: slope > 0.15 ? "rising" : slope < -0.15 ? "falling" : "stable" };
  }

  function hotspots(f, by) {
    by = by || "district";
    const rows = filterCrimes(f); const buckets = {}; const geo = {};
    rows.forEach((c) => { buckets[c[by]] = (buckets[c[by]] || 0) + 1; if (!geo[c[by]]) geo[c[by]] = { lat: c.lat, lng: c.lng }; });
    return Object.entries(buckets).map(([k, v]) => ({ name: k, count: v, lat: geo[k].lat, lng: geo[k].lng })).sort((a, b) => b.count - a.count);
  }

  function breakdown(field, f) {
    const rows = filterCrimes(f); const buckets = {};
    rows.forEach((c) => { buckets[c[field]] = (buckets[c[field]] || 0) + 1; });
    return Object.entries(buckets).map(([k, v]) => ({ name: k, count: v })).sort((a, b) => b.count - a.count);
  }

  function predict(f) {
    const t = trend(f); const v = t.values;
    if (v.length < 3) return { forecast: null, reason: "Insufficient history for a reliable forecast." };
    const window = v.slice(-3); const avg = window.reduce((a, b) => a + b, 0) / window.length;
    const next = Math.max(0, Math.round(avg + t.slope));
    const risk = t.direction === "rising" ? "HIGH" : t.direction === "stable" ? "MEDIUM" : "LOW";
    return { forecast: next, risk, direction: t.direction, basis: "3-month moving average (" + avg.toFixed(1) + ") adjusted by trend slope (" + t.slope.toFixed(2) + "/mo)." };
  }

  function network(opts) {
    opts = opts || {};
    let seeds = DATA.persons;
    if (opts.personId) seeds = DATA.persons.filter((p) => p.id === opts.personId);
    else if (opts.gang) seeds = DATA.persons.filter((p) => p.gang === opts.gang);
    else if (opts.district) seeds = DATA.persons.filter((p) => p.district === opts.district);
    const nodeIds = new Set(); const edges = [];
    seeds.forEach((s) => {
      nodeIds.add(s.id);
      s.associates.forEach((a) => {
        nodeIds.add(a);
        const key = [s.id, a].sort().join("-");
        if (!edges.find((e) => e.key === key)) edges.push({ key, from: s.id, to: a });
      });
    });
    const nodes = [...nodeIds].map((id) => {
      const p = DATA.persons.find((x) => x.id === id);
      return { id: p.id, label: p.alias ? p.name + ' "' + p.alias + '"' : p.name, gang: p.gang, district: p.district, cases: p.cases.length, degree: p.associates.length };
    });
    nodes.sort((a, b) => b.degree - a.degree || b.cases - a.cases);
    return { nodes, edges: edges.map((e) => ({ from: e.from, to: e.to })), key_player: nodes[0] || null };
  }

  function stats() {
    return {
      total_crimes: DATA.crimes.length,
      total_persons: DATA.persons.length,
      districts: new Set(DATA.crimes.map((c) => c.district)).size,
      solved: DATA.crimes.filter((c) => c.status === "Solved").length,
      open: DATA.crimes.filter((c) => c.status === "Under Investigation").length
    };
  }

  // ---- NL layer ----
  const CRIME_SYNONYMS = {
    Theft: ["theft", "steal", "stolen", "ಕಳ್ಳತನ", "ಕಳವು"],
    Burglary: ["burglary", "break-in", "break in", "ಮನೆಗಳ್ಳತನ"],
    Robbery: ["robbery", "loot", "dacoit", "ದರೋಡೆ"],
    Assault: ["assault", "attack", "hurt", "ಹಲ್ಲೆ"],
    Cybercrime: ["cyber", "cybercrime", "online fraud", "otp", "scam", "ಸೈಬರ್", "ಸೈಬರ್ ಅಪರಾಧ"],
    Narcotics: ["narcotic", "drug", "drugs", "ndps", "ಮಾದಕ", "ಡ್ರಗ್ಸ್"],
    Murder: ["murder", "homicide", "kill", "ಕೊಲೆ"],
    "Chain Snatching": ["chain snatch", "snatching", "chain snatching", "ಸರಗಳ್ಳತನ"],
    "Vehicle Theft": ["vehicle theft", "bike theft", "car theft", "vehicle stolen", "ವಾಹನ ಕಳ್ಳತನ"],
    Extortion: ["extortion", "protection money", "ಸುಲಿಗೆ"]
  };
  const DISTRICT_SYNONYMS = {
    "Bengaluru City": ["bengaluru", "bangalore", "blr", "ಬೆಂಗಳೂರು"],
    Mysuru: ["mysuru", "mysore", "ಮೈಸೂರು"],
    Mangaluru: ["mangaluru", "mangalore", "ಮಂಗಳೂರು"],
    "Hubballi-Dharwad": ["hubballi", "hubli", "dharwad", "ಹುಬ್ಬಳ್ಳಿ", "ಧಾರವಾಡ"],
    Belagavi: ["belagavi", "belgaum", "ಬೆಳಗಾವಿ"],
    Kalaburagi: ["kalaburagi", "gulbarga", "ಕಲಬುರಗಿ"],
    Ballari: ["ballari", "bellary", "ಬಳ್ಳಾರಿ"],
    Tumakuru: ["tumakuru", "tumkur", "ತುಮಕೂರು"],
    Shivamogga: ["shivamogga", "shimoga", "ಶಿವಮೊಗ್ಗ"],
    Vijayapura: ["vijayapura", "bijapur", "ವಿಜಯಪುರ"]
  };
  const INTENT_KEYWORDS = {
    predict: ["predict", "forecast", "next month", "future", "early warning", "expect", "ಮುನ್ಸೂಚನೆ", "ಭವಿಷ್ಯ"],
    trend: ["trend", "over time", "increasing", "decreasing", "rise", "pattern", "monthly", "ಪ್ರವೃತ್ತಿ", "ಹೆಚ್ಚಳ"],
    hotspot: ["hotspot", "hot spot", "most crime", "highest", "top district", "which area", "where", "ಹಾಟ್‌ಸ್ಪಾಟ್", "ಎಲ್ಲಿ"],
    network: ["network", "gang", "associate", "connection", "linked", "accomplice", "ಜಾಲ", "ಗ್ಯಾಂಗ್"],
    breakdown: ["breakdown", "by weapon", "by type", "demographic", "profile", "distribution", "ವಿಭಜನೆ"],
    count: ["how many", "count", "number of", "total", "list", "show me", "ಎಷ್ಟು", "ಸಂಖ್ಯೆ"],
    overview: ["overview", "summary", "dashboard", "status", "ಸಾರಾಂಶ"],
    help: ["help", "what can you do", "capabilities", "ಸಹಾಯ"]
  };

  function matchLexicon(text, lex) {
    const lower = text.toLowerCase();
    for (const canonical in lex) for (const syn of lex[canonical]) if (lower.includes(syn.toLowerCase())) return canonical;
    return null;
  }
  function extractYear(text) { const m = text.match(/\b(20\d{2})\b/); return m ? m[1] : null; }
  function detectIntent(text) {
    const lower = text.toLowerCase(); let best = null, bestScore = 0;
    for (const intent in INTENT_KEYWORDS) {
      const score = INTENT_KEYWORDS[intent].reduce((n, k) => n + (lower.includes(k.toLowerCase()) ? 1 : 0), 0);
      if (score > bestScore) { best = intent; bestScore = score; }
    }
    return best || "count";
  }
  function inr(n) { return "₹" + Number(n).toLocaleString("en-IN"); }

  function answer(text, opts) {
    opts = opts || {}; const context = opts.context || {}; const explain = [];
    const rawIntent = detectIntent(text);
    explain.push("Detected intent: **" + rawIntent + "** (keyword match on the query).");
    let filters = { crime_type: matchLexicon(text, CRIME_SYNONYMS), district: matchLexicon(text, DISTRICT_SYNONYMS), year: extractYear(text) };
    const extracted = [];
    if (filters.crime_type) extracted.push("crime type = " + filters.crime_type);
    if (filters.district) extracted.push("district = " + filters.district);
    if (filters.year) extracted.push("year = " + filters.year);
    explain.push(extracted.length ? "Extracted entities: " + extracted.join(", ") + "." : "No specific entity found; using conversation context if available.");
    const usedContext = !filters.crime_type && !filters.district && !filters.year && (context.crime_type || context.district || context.year);
    filters = { crime_type: filters.crime_type || context.crime_type, district: filters.district || context.district, year: filters.year || context.year };
    if (usedContext) explain.push("Applied remembered context: " + JSON.stringify(context) + ".");
    const scopeLabel = [filters.crime_type, filters.district, filters.year].filter(Boolean).join(" · ") || "all crimes";
    const payload = { intent: rawIntent, filters, explain, viz: null };

    switch (rawIntent) {
      case "help":
        payload.text = "I can analyse the SCRB crime repository in English or Kannada. Try:\n• \"How many cybercrimes in Bengaluru in 2025?\"\n• \"Show the theft trend over time\"\n• \"Which districts are robbery hotspots?\"\n• \"Predict chain snatching for next month\"\n• \"Show the network around the Silent Rider Gang\"";
        break;
      case "overview": {
        const s = stats();
        payload.text = "SCRB repository snapshot: **" + s.total_crimes.toLocaleString("en-IN") + " FIRs** across **" + s.districts + " districts**, **" + s.total_persons + " tracked persons of interest**. " + s.open + " under investigation, " + s.solved + " solved.";
        payload.viz = { type: "breakdown", title: "Crimes by type", data: breakdown("crime_type") };
        break;
      }
      case "trend": {
        const t = trend(filters); const totals = t.values.reduce((a, b) => a + b, 0);
        payload.text = "The trend for **" + scopeLabel + "** is **" + t.direction.toUpperCase() + "** (slope " + t.slope.toFixed(2) + "/month, " + totals + " incidents over " + t.labels.length + " months).";
        payload.viz = { type: "line", title: "Monthly trend — " + scopeLabel, labels: t.labels, values: t.values };
        explain.push("Bucketed matching FIRs by month and fit a linear regression to classify direction.");
        break;
      }
      case "hotspot": {
        const h = hotspots(filters, "district"); const top = h.slice(0, 5);
        payload.text = top.length ? "Top hotspots for **" + scopeLabel + "**: " + top.map((x, i) => (i + 1) + ". " + x.name + " (" + x.count + ")").join(", ") + "." : "No matching records found.";
        payload.viz = { type: "hotspot", title: "Hotspots — " + scopeLabel, data: h };
        explain.push("Grouped FIRs by district, ranked by incident count, attached geo-coordinates for the map.");
        break;
      }
      case "network": {
        let gang = null; const lower = text.toLowerCase();
        ["Silent Rider Gang", "KR Market Ring", "Northside Crew", "Cyber Cell-7", "Highway Hawks"].forEach((g) => { if (lower.includes(g.toLowerCase())) gang = g; });
        const net = network(gang ? { gang } : filters.district ? { district: filters.district } : { gang: "Silent Rider Gang" });
        const kp = net.key_player;
        payload.text = kp ? "Network of **" + (gang || filters.district || "Silent Rider Gang") + "**: " + net.nodes.length + " persons, " + net.edges.length + " links. Likely key player: **" + kp.label + "** (" + kp.degree + " direct associates, " + kp.cases + " linked cases)." : "No network found.";
        payload.viz = { type: "network", title: "Criminal network — " + (gang || filters.district || "Silent Rider Gang"), nodes: net.nodes, edges: net.edges };
        explain.push("Traversed the accused-association graph from the seed, computed degree centrality to flag the key player.");
        break;
      }
      case "breakdown": {
        let field = "crime_type"; const lower = text.toLowerCase();
        if (lower.includes("weapon")) field = "weapon";
        else if (lower.includes("victim") || lower.includes("age") || lower.includes("demograph")) field = "victim_age_group";
        else if (lower.includes("status")) field = "status";
        const b = breakdown(field, filters);
        payload.text = "Breakdown by **" + field.replace("_", " ") + "** for " + scopeLabel + ": " + b.slice(0, 6).map((x) => x.name + " (" + x.count + ")").join(", ") + ".";
        payload.viz = { type: "breakdown", title: "Breakdown by " + field, data: b };
        break;
      }
      case "predict": {
        const p = predict(filters);
        if (p.forecast === null) { payload.text = p.reason; }
        else {
          payload.text = "Early-warning forecast for **" + scopeLabel + "**: ~**" + p.forecast + " incidents** next month. Risk level: **" + p.risk + "** (trend " + p.direction + "). Basis: " + p.basis;
          const t = trend(filters);
          payload.viz = { type: "line", title: "Forecast — " + scopeLabel, labels: t.labels.concat(["Next"]), values: t.values.concat([p.forecast]), forecast: true };
        }
        explain.push("Computed a 3-month moving average and projected forward using the regression slope; mapped to a risk band.");
        break;
      }
      default: {
        const rows = filterCrimes(filters); const valueTotal = rows.reduce((a, c) => a + (c.value_inr || 0), 0);
        payload.text = "Found **" + rows.length + "** FIRs for " + scopeLabel + "." + (valueTotal ? " Estimated property value involved: " + inr(valueTotal) + "." : "");
        payload.sample = rows.slice(0, 8).map((c) => ({ fir: c.fir_no, type: c.crime_type, district: c.district, station: c.station, date: c.date, status: c.status }));
        payload.viz = { type: "breakdown", title: "Matching FIRs by district", data: hotspots(filters, "district") };
        explain.push("Filtered " + DATA.crimes.length + " total FIRs down to " + rows.length + " using the extracted filters.");
      }
    }
    payload.newContext = { crime_type: filters.crime_type || null, district: filters.district || null, year: filters.year || null };
    return payload;
  }

  window.KSP_ENGINE = { answer, stats, trend, hotspots, breakdown, predict, network, filterCrimes };
})();
