"use strict";

const express = require("express");
const cors = require("cors");
const nlp = require("./lib/nlp");
const A = require("./lib/analytics");

const app = express();
app.use(cors());
app.use(express.json());

// Health / readiness probe.
app.get("/health", (req, res) => res.json({ ok: true, service: "crime_api", ts: Date.now() }));

// Repository-level stats for the dashboard.
app.get("/stats", (req, res) => res.json(A.stats()));

// Core conversational endpoint.
app.post("/query", (req, res) => {
  try {
    const text = (req.body && req.body.text ? String(req.body.text) : "").trim();
    if (!text) return res.status(400).json({ error: "Missing 'text'." });
    const context = (req.body && req.body.context) || {};
    const result = nlp.answer(text, { context });
    // Audit trail entry (in production: persist to Catalyst Data Store 'audit_log').
    result.audit = {
      query: text,
      user: (req.body && req.body.user) || "anonymous",
      role: (req.body && req.body.role) || "guest",
      at: new Date().toISOString()
    };
    res.json(result);
  } catch (e) {
    res.status(500).json({ error: String(e && e.message ? e.message : e) });
  }
});

app.get("/trend", (req, res) => res.json(A.trend(req.query)));
app.get("/hotspots", (req, res) => res.json(A.hotspots(req.query, req.query.by || "district")));
app.get("/network", (req, res) => res.json(A.network(req.query)));
app.get("/dashboard", (req, res) => res.json(A.dashboard(req.query)));
app.get("/anomalies", (req, res) => res.json(A.anomalies(req.query)));
app.get("/risk-scores", (req, res) => res.json(A.riskScores()));
app.get("/repeat-offenders", (req, res) => res.json(A.repeatOffenders(+(req.query.min || 2))));
app.get("/socio-economic", (req, res) => res.json(A.socioEconomic(req.query)));
app.get("/patterns", (req, res) => res.json(A.patterns(req.query)));
app.get("/district/:name", (req, res) => res.json(A.districtDrilldown(req.params.name)));

module.exports = app;
