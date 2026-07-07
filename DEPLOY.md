# Step-by-Step: Git Push + Zoho Catalyst Hosting

## PART A — Push to GitHub

### Step 1: Create a GitHub repository

1. Go to https://github.com/new
2. Repository name: `ksp-crime-ai`
3. Visibility: **Public** (or Private if you prefer)
4. **Do NOT** check "Add README" (we already have one)
5. Click **Create repository**
6. Copy the repo URL, e.g. `https://github.com/YOUR_USERNAME/ksp-crime-ai.git`

### Step 2: Initialize Git in THIS project folder only

Open PowerShell in the project folder and run:

```powershell
cd "C:\Users\DeekshaKC\OneDrive - Careator Technologies Private Limited\Desktop\New folder"

git init
git add .
git commit -m "KSP Crime Intelligence platform for Karnataka Police Datathon 2026"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/ksp-crime-ai.git
git push -u origin main
```

> Replace `YOUR_USERNAME` with your actual GitHub username.

If Git asks you to sign in, use a **Personal Access Token** as the password:
- GitHub → Settings → Developer settings → Personal access tokens → Generate new token (classic)
- Scope: `repo`

---

## PART B — Deploy to Zoho Catalyst

### Step 1: Install Catalyst CLI

```powershell
npm install -g zcatalyst-cli
```

Verify:

```powershell
catalyst --version
```

### Step 2: Login to Zoho

```powershell
catalyst login
```

- Browser opens → sign in with your **Zoho account** (same one used for datathon)
- Allow permissions when prompted

### Step 3: Initialize Catalyst project

From the project folder:

```powershell
cd "C:\Users\DeekshaKC\OneDrive - Careator Technologies Private Limited\Desktop\New folder"
catalyst init
```

When prompted:

| Question | Answer |
|----------|--------|
| Create new project or link? | **Create a new project** |
| Project name | `KSPCrimeAI` |
| Data center | **India (IN)** if available, else closest |
| Components | Select **Functions** and **Client** |

This updates `catalyst.json` with your real project ID.

### Step 4: Deploy the backend function

```powershell
catalyst deploy --only functions
```

After success, go to **Catalyst Console** → your project → **Functions** → `crime_api` → copy the **Function URL**.

It looks like:
```
https://1234567890.development.catalystserverless.in/server/crime_api
```

### Step 5: Connect frontend to backend

Edit `client/config.js`:

```javascript
window.KSP_CONFIG = {
  CRIME_API_URL: "https://YOUR-PROJECT-ID.development.catalystserverless.in/server/crime_api"
};
```

Save the file.

### Step 6: Deploy the web client

```powershell
catalyst deploy --only client
```

### Step 7: Get your live URL

1. Open https://catalyst.zoho.com
2. Select project **KSPCrimeAI**
3. Go to **Web Client Hosting**
4. Copy the **live URL** (e.g. `https://kspcrimeai-12345.development.catalystapps.in`)

**Submit this URL** for the datathon.

### Step 8: (Optional) Push config change to GitHub

```powershell
git add client/config.js
git commit -m "Point client to Catalyst API URL"
git push
```

---

## Quick test after deploy

Open your Catalyst URL and try:

1. Sign in as `KA-SCRB-2041`
2. Ask: `How many cybercrimes in Bengaluru in 2025?`
3. Ask: `Network around Silent Rider Gang`
4. Click **Export PDF**

Top-right pill should say **Catalyst API** (green) instead of **Local engine**.

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| `catalyst: command not found` | Run `npm install -g zcatalyst-cli` again, restart PowerShell |
| Function deploy fails | Run `npm install` in project root first |
| Client shows "Local engine" | Set `CRIME_API_URL` in `client/config.js` and redeploy client |
| Git push rejected | Make sure you created the GitHub repo first and used correct URL |
| Voice not working | Use Chrome/Edge; allow microphone permission |
