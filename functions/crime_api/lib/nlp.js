"use strict";

const A = require("./analytics");
const { DISTRICTS, CRIME_TYPES } = require("./data");

/**
 * Lightweight, fully explainable NL understanding layer.
 *
 * It is intentionally rule + lexicon based (no external LLM required) so the
 * demo works offline on Catalyst and every answer ships with a transparent
 * audit trail ("Explainable AI"). If an LLM key is configured the function
 * layer can additionally route free-form questions to it, but the structured
 * path below always produces a grounded, cite-able answer.
 */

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
  Vijayapura: ["vijayapura", "bijapur", " ವಿಜಯಪುರ"]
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

function extractYear(text) {
  const m = text.match(/\b(20\d{2})\b/);
  return m ? m[1] : null;
}

function matchLexicon(text, lexicon) {
  const lower = text.toLowerCase();
  for (const [canonical, synonyms] of Object.entries(lexicon)) {
    for (const syn of synonyms) {
      if (lower.includes(syn.toLowerCase())) return canonical;
    }
  }
  return null;
}

function detectIntent(text) {
  const lower = text.toLowerCase();
  const scores = {};
  for (const [intent, kws] of Object.entries(INTENT_KEYWORDS)) {
    scores[intent] = kws.reduce((n, k) => n + (lower.includes(k.toLowerCase()) ? 1 : 0), 0);
  }
  let best = null, bestScore = 0;
  for (const [intent, score] of Object.entries(scores)) {
    if (score > bestScore) { best = intent; bestScore = score; }
  }
  return best || "count";
}

// Fold a follow-up into remembered context ("and in Mysuru?", "what about 2024?").
function mergeContext(filters, context) {
  if (!context) return filters;
  return {
    crime_type: filters.crime_type || context.crime_type,
    district: filters.district || context.district,
    year: filters.year || context.year,
    status: filters.status
  };
}

function inr(n) {
  return "₹" + Number(n).toLocaleString("en-IN");
}

function answer(text, opts = {}) {
  const context = opts.context || {};
  const explain = [];
  const rawIntent = detectIntent(text);
  explain.push(`Detected intent: **${rawIntent}** (keyword match on the query).`);

  let filters = {
    crime_type: matchLexicon(text, CRIME_SYNONYMS),
    district: matchLexicon(text, DISTRICT_SYNONYMS),
    year: extractYear(text)
  };
  const extracted = [];
  if (filters.crime_type) extracted.push(`crime type = ${filters.crime_type}`);
  if (filters.district) extracted.push(`district = ${filters.district}`);
  if (filters.year) extracted.push(`year = ${filters.year}`);
  explain.push(extracted.length ? `Extracted entities: ${extracted.join(", ")}.` : "No specific entity found; using conversation context if available.");

  const usedContext = !filters.crime_type && !filters.district && !filters.year && (context.crime_type || context.district || context.year);
  filters = mergeContext(filters, context);
  if (usedContext) explain.push(`Applied remembered context: ${JSON.stringify(context)}.`);

  const scopeLabel = [filters.crime_type, filters.district, filters.year].filter(Boolean).join(" · ") || "all crimes";
  let payload = { intent: rawIntent, filters, explain, viz: null };

  switch (rawIntent) {
    case "help": {
      payload.text =
        "I can analyse the SCRB crime repository in English or Kannada. Try:\n" +
        "• \"How many cybercrimes in Bengaluru in 2025?\"\n" +
        "• \"Show the theft trend over time\"\n" +
        "• \"Which districts are robbery hotspots?\"\n" +
        "• \"Predict chain snatching for next month\"\n" +
        "• \"Show the network around the Silent Rider Gang\"";
      explain.push("Served capability guide.");
      break;
    }
    case "overview": {
      const s = A.stats();
      payload.text = `SCRB repository snapshot: **${s.total_crimes.toLocaleString("en-IN")} FIRs** across **${s.districts} districts**, **${s.total_persons} tracked persons of interest**. ${s.open} under investigation, ${s.solved} solved.`;
      payload.viz = { type: "breakdown", title: "Crimes by type", data: A.breakdown("crime_type") };
      explain.push("Aggregated repository-level statistics from the data store.");
      break;
    }
    case "trend": {
      const t = A.trend(filters);
      const totals = t.values.reduce((a, b) => a + b, 0);
      payload.text = `The trend for **${scopeLabel}** is **${t.direction.toUpperCase()}** (slope ${t.slope.toFixed(2)}/month, ${totals} incidents over ${t.labels.length} months).`;
      payload.viz = { type: "line", title: `Monthly trend — ${scopeLabel}`, labels: t.labels, values: t.values };
      explain.push(`Bucketed matching FIRs by month and fit a linear regression to classify direction.`);
      break;
    }
    case "hotspot": {
      const h = A.hotspots(filters, "district");
      const top = h.slice(0, 5);
      payload.text = top.length
        ? `Top hotspots for **${scopeLabel}**: ` + top.map((x, i) => `${i + 1}. ${x.name} (${x.count})`).join(", ") + "."
        : "No matching records found.";
      payload.viz = { type: "hotspot", title: `Hotspots — ${scopeLabel}`, data: h };
      explain.push("Grouped FIRs by district, ranked by incident count, attached geo-coordinates for the map.");
      break;
    }
    case "network": {
      let gang = null;
      const lower = text.toLowerCase();
      const gangList = ["Silent Rider Gang", "KR Market Ring", "Northside Crew", "Cyber Cell-7", "Highway Hawks"];
      for (const g of gangList) if (lower.includes(g.toLowerCase())) gang = g;
      const net = A.network(gang ? { gang } : filters.district ? { district: filters.district } : { gang: "Silent Rider Gang" });
      const kp = net.key_player;
      payload.text = kp
        ? `Network of **${gang || filters.district || "Silent Rider Gang"}**: ${net.nodes.length} persons, ${net.edges.length} links. Likely key player: **${kp.label}** (${kp.degree} direct associates, ${kp.cases} linked cases).`
        : "No network found for that query.";
      payload.viz = { type: "network", title: `Criminal network — ${gang || filters.district || "Silent Rider Gang"}`, nodes: net.nodes, edges: net.edges };
      explain.push("Traversed the accused-association graph from the seed, computed degree centrality to flag the key player.");
      break;
    }
    case "breakdown": {
      let field = "crime_type";
      const lower = text.toLowerCase();
      if (lower.includes("weapon")) field = "weapon";
      else if (lower.includes("victim") || lower.includes("age") || lower.includes("demograph")) field = "victim_age_group";
      else if (lower.includes("status")) field = "status";
      const b = A.breakdown(field, filters);
      payload.text = `Breakdown by **${field.replace("_", " ")}** for ${scopeLabel}: ` + b.slice(0, 6).map((x) => `${x.name} (${x.count})`).join(", ") + ".";
      payload.viz = { type: "breakdown", title: `Breakdown by ${field}`, data: b };
      explain.push(`Grouped matching FIRs by ${field}.`);
      break;
    }
    case "predict": {
      const p = A.predict(filters);
      if (!p.forecast && p.forecast !== 0) {
        payload.text = p.reason;
      } else {
        payload.text = `Early-warning forecast for **${scopeLabel}**: ~**${p.forecast} incidents** next month. Risk level: **${p.risk}** (trend ${p.direction}). Basis: ${p.basis}`;
        const t = A.trend(filters);
        payload.viz = { type: "line", title: `Forecast — ${scopeLabel}`, labels: [...t.labels, "Next"], values: [...t.values, p.forecast], forecast: true };
      }
      explain.push("Computed a 3-month moving average and projected forward using the regression slope; mapped to a risk band.");
      break;
    }
    case "count":
    default: {
      const rows = A.filterCrimes(filters);
      const valueTotal = rows.reduce((a, c) => a + (c.value_inr || 0), 0);
      payload.text = `Found **${rows.length}** FIRs for ${scopeLabel}.` + (valueTotal ? ` Estimated property value involved: ${inr(valueTotal)}.` : "");
      payload.sample = rows.slice(0, 8).map((c) => ({ fir: c.fir_no, type: c.crime_type, district: c.district, station: c.station, date: c.date, status: c.status }));
      payload.viz = { type: "breakdown", title: `Matching FIRs by district`, data: A.hotspots(filters, "district") };
      explain.push(`Filtered ${A.filterCrimes({}).length} total FIRs down to ${rows.length} using the extracted filters.`);
      break;
    }
  }

  payload.newContext = { crime_type: filters.crime_type || null, district: filters.district || null, year: filters.year || null };
  return payload;
}

module.exports = { answer, detectIntent, matchLexicon, CRIME_SYNONYMS, DISTRICT_SYNONYMS };
