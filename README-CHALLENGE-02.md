# Challenge 02 — AI-Driven Crime Analytics & Visualization

**Karnataka Police Datathon 2026** · Hosted on Zoho Catalyst

## Features delivered

| Capability | Status |
|------------|--------|
| Interactive dashboards & geospatial maps | ✅ Leaflet hotspot map |
| Crime hotspot detection | ✅ Size-scaled district markers |
| District-level drilldowns | ✅ Click map → stations, types, recent FIRs |
| Trend alerts & anomaly detection | ✅ Z-score spike/drop alerts |
| Network & link analysis | ✅ vis-network gang graphs |
| Repeat offender tracking | ✅ Sortable table with risk tags |
| Socio-economic crime correlation | ✅ Age/gender/loss analysis |
| Predictive risk scoring | ✅ Per-district risk bars |
| AI/ML-based pattern detection | ✅ MO, night-crime, gang patterns |

## Run locally (30 seconds)

Open in browser:

```
analytics-client\index.html
```

Or:

```powershell
npm run start:analytics
```

Then open `http://localhost:3001`

## Deploy to Catalyst

### Step 1 — Redeploy backend (new analytics endpoints)

```powershell
catalyst deploy --only functions
```

### Step 2 — Switch client to analytics dashboard

Edit `catalyst.json` and change client source:

```json
"client": {
  "source": "analytics-client"
}
```

Or run:

```powershell
copy catalyst.c2.json catalyst.json
```

### Step 3 — Deploy frontend

```powershell
catalyst deploy --only client
```

### Step 4 — Open your live URL

```
https://kspcrimeai-60074327607.development.catalystserverless.in/app/index.html
```

## Demo script for judges (2 min)

1. Show KPI row — total FIRs, districts, anomaly count
2. Click **Bengaluru City** on the map → district drilldown loads
3. Point to **Trend Alerts** — statistical anomaly spikes
4. Show **Predictive Risk Scoring** — district risk bars
5. Scroll to **Repeat Offender Tracking** table
6. Show **Criminal Network** — switch gangs in dropdown
7. Highlight **AI Pattern Detection** insights

## API endpoints (crime_api)

| Endpoint | Description |
|----------|-------------|
| `GET /dashboard` | Full analytics payload |
| `GET /anomalies` | Trend anomaly alerts |
| `GET /risk-scores` | District risk scoring |
| `GET /repeat-offenders` | Repeat offender list |
| `GET /socio-economic` | Demographic correlations |
| `GET /patterns` | ML-style pattern detection |
| `GET /district/:name` | District drilldown |

## Switch back to Challenge 01

Change `catalyst.json` client source back to `"client"` and redeploy.
