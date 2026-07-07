# KSP Crime Intelligence — Challenge 01

**Intelligent Conversational AI for the Karnataka State Crime Records Bureau (SCRB)**

Built for **Karnataka Police Datathon 2026** · Hosted on **Zoho Catalyst**

---

## What this does

| Feature | Status |
|---------|--------|
| Natural language chatbot (English + Kannada) | ✅ |
| Voice input & read-aloud | ✅ |
| Context-aware follow-up questions | ✅ |
| PDF export of conversation | ✅ |
| Criminal network visualization | ✅ |
| Crime trend & hotspot charts | ✅ |
| Predictive analytics & early warnings | ✅ |
| Explainable AI + audit trail | ✅ |
| Role-based secure access | ✅ |

---

## Fastest way to run (no deploy needed — demo in 30 seconds)

The **client works 100% offline** with a built-in crime engine and synthetic SCRB dataset.

1. Open this folder in File Explorer:
   ```
   client\index.html
   ```
2. Double-click `index.html` → opens in your browser.
3. Sign in with any Officer ID → start asking questions.

**Sample queries to try:**
- `How many cybercrimes in Bengaluru in 2025?`
- `Show the theft trend over time`
- `Which districts are robbery hotspots?`
- `Predict chain snatching for next month`
- `Network around the Silent Rider Gang`
- Kannada: `ಬೆಂಗಳೂರಿನಲ್ಲಿ 2025 ರಲ್ಲಿ ಎಷ್ಟು ಸೈಬರ್ ಅಪರಾಧಗಳು?`

---

## Install dependencies (correct command)

Run from the **project root** (`New folder`):

```powershell
npm install
```

This installs the API dependencies inside `functions/crime_api`.

To run the API locally (optional):

```powershell
npm run start:api
```

Then open `http://localhost:9000/health` — you should see `{"ok":true,...}`.

---

## Deploy to Zoho Catalyst (submission)

### Step 1 — Install Catalyst CLI

```powershell
npm install -g zcatalyst-cli
```

### Step 2 — Login to Zoho

```powershell
catalyst login
```

A browser window opens → sign in with your Zoho account used for the datathon.

### Step 3 — Create / link a Catalyst project

```powershell
cd "C:\Users\DeekshaKC\OneDrive - Careator Technologies Private Limited\Desktop\New folder"
catalyst init
```

- Choose **Create a new project** (or link existing)
- Project name: `KSPCrimeAI`
- Select: **Functions** + **Client** (Web Hosting)

### Step 4 — Deploy the serverless function

```powershell
catalyst deploy --only functions
```

After deploy, copy your function URL from the Catalyst console. It looks like:

```
https://<project-id>.development.catalystserverless.in/server/crime_api
```

### Step 5 — Point the client to the API

Edit `client/config.js`:

```javascript
window.KSP_CONFIG = {
  CRIME_API_URL: "https://<YOUR-PROJECT>.development.catalystserverless.in/server/crime_api"
};
```

### Step 6 — Deploy the web client

```powershell
catalyst deploy --only client
```

Your live URL will appear in the Catalyst console under **Web Client Hosting**.

### Step 7 — Submit

Submit the **Catalyst Web Client URL** as your hosted solution link.

---

## Project structure

```
New folder/
├── catalyst.json              # Catalyst project config
├── client/                    # Frontend (deploy to Web Hosting)
│   ├── index.html
│   ├── app.js                 # Chat, voice, PDF, charts, network
│   ├── engine.js              # NL + analytics (offline fallback)
│   ├── data.js                # Synthetic SCRB dataset (520 FIRs)
│   └── config.js              # Set CRIME_API_URL after deploy
└── functions/
    └── crime_api/             # Serverless Advanced I/O function
        ├── index.js           # Express API (/query, /stats, /health)
        └── lib/
            ├── data.js        # Same dataset as client
            ├── analytics.js   # Trends, hotspots, network, predict
            └── nlp.js         # English + Kannada NL understanding
```

---

## Demo script for judges (2 minutes)

1. **Login** as Investigator `KA-SCRB-2041`
2. **Ask:** "How many cybercrimes in Bengaluru in 2025?" → count + district chart
3. **Follow-up:** "Show the trend" → context-aware line chart
4. **Ask:** "Network around Silent Rider Gang" → interactive criminal network graph
5. **Ask:** "Predict chain snatching for next month" → early-warning forecast + risk level
6. Click **Why this answer?** → explainability trace
7. Click **Export PDF** → downloadable audit report
8. Switch to **ಕನ್ನಡ** → ask in Kannada
9. Click **🎙️** → voice query

---

## Notes for production

- Replace synthetic data in `lib/data.js` with Catalyst **Data Store** or **ZCQL** queries against real SCRB tables.
- Persist audit logs to a Catalyst Data Store table `audit_log`.
- Add Catalyst **Authentication** (Zoho SSO) for real role-based access.

---

**Team:** Karnataka Police Datathon 2026 · Built on Zoho Catalyst
