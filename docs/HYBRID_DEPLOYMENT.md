# Hybrid Deployment Checklist — DavidOkereke AI

Target architecture:
- **Frontend (Vercel):** `https://ai.davidokereke.com.ng`
- **Backend (Google Cloud Run):** `https://api.davidokereke.com.ng`
- **Database:** Existing Google Cloud SQL PostgreSQL (`europe-west1`) via Unix socket
- **Auth:** Firebase Authentication (`online-cab-xdrm3`)
- **AI:** Gemini API (`GEMINI_API_KEY` stored only on Cloud Run)
- **Messaging:** Twilio WhatsApp webhook on Cloud Run

---

## 1. Current Environment Snapshot
- Current Cloud Run service region: **`europe-west1`**
- Current Cloud SQL connection mode: **Unix socket** (Cloud Run standard mount: `/cloudsql/<PROJECT>:<REGION>:<INSTANCE>`)
- Existing database & schema are **retained as-is** (no second database required).
- The existing AI Studio preview deployment continues working unchanged when `VITE_API_BASE_URL` and `API_ONLY` are unset.

---

## 2. Cloud SQL & IAM Setup (Backend Identity)
1. Confirm the Cloud SQL instance name and region in Google Cloud Console (`PROJECT:europe-west1:INSTANCE`).
2. Create or reuse a dedicated Cloud Run service account (e.g. `davidokereke-api@<PROJECT>.iam.gserviceaccount.com`) with:
   - `roles/cloudsql.client` (for Unix socket access to Cloud SQL)
   - `roles/secretmanager.secretAccessor` (to read Gemini, DB, and Twilio secrets)
   - `roles/firebaseauth.viewer` (or default Firebase Admin ADC access on the project)
3. Ensure `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, and `SQL_PASSWORD` point to the existing PostgreSQL instance/database. Keep **`SQL_POOL_MAX=5`** per Cloud Run instance so autoscaling stays safely under Postgres `max_connections`.

---

## 3. Deploy Backend to Google Cloud Run (`api.davidokereke.com.ng`)
Deploy from the repo root using the included `Dockerfile`:

```bash
gcloud run deploy davidokereke-ai-api \
  --source . \
  --region europe-west1 \
  --service-account davidokereke-api@<PROJECT>.iam.gserviceaccount.com \
  --add-cloudsql-instances <PROJECT>:europe-west1:<INSTANCE> \
  --concurrency 40 \
  --min-instances 0 \
  --max-instances 5 \
  --timeout 300 \
  --set-env-vars "NODE_ENV=production,API_ONLY=true,CORS_ORIGINS=https://ai.davidokereke.com.ng,PUBLIC_WEBHOOK_BASE_URL=https://api.davidokereke.com.ng,FIREBASE_PROJECT_ID=online-cab-xdrm3,OWNER_EMAIL=docziet@gmail.com,SQL_HOST=/cloudsql/<PROJECT>:europe-west1:<INSTANCE>,SQL_DB_NAME=<DB_NAME>,SQL_USER=<DB_USER>,SQL_POOL_MAX=5" \
  --set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest,SQL_PASSWORD=SQL_PASSWORD:latest,TWILIO_AUTH_TOKEN=TWILIO_AUTH_TOKEN:latest,TWILIO_ACCOUNT_SID=TWILIO_ACCOUNT_SID:latest"
```

Optional WhatsApp env vars (if using Twilio):
- `TWILIO_WHATSAPP_PUBLIC_NUMBER` (e.g. `whatsapp:+14155238886`)
- `TWILIO_WHATSAPP_PRIVATE_NUMBER` (optional)
- `AUTHORIZED_WHATSAPP_PRIVATE_NUMBERS` (comma-separated E.164 numbers, e.g. `+2348012345678`)

Then map custom domain **`api.davidokereke.com.ng`** to `davidokereke-ai-api` in Cloud Run → **Custom Domains** and add the DNS records provided by Google.

---

## 4. Deploy Frontend to Vercel (`ai.davidokereke.com.ng`)
1. Import the repository into Vercel (auto-detects Vite using `vercel.json`).
2. Add **only** frontend environment variables in **Vercel → Project Settings → Environment Variables**:
   - `VITE_API_BASE_URL=https://api.davidokereke.com.ng`
   - *(Optional)* `VITE_FIREBASE_*` variables only if overriding `firebase-applet-config.json`.
   - **Never** add `GEMINI_API_KEY`, `SQL_*`, or `TWILIO_*` to Vercel.
3. Attach custom domain **`ai.davidokereke.com.ng`** in Vercel → **Domains**.
4. Verify `vercel.json` SPA rewrites allow refreshing `/public`, `/auth`, and `/workspace/dashboard` cleanly.

---

## 5. Firebase Authentication Authorized Domains
In **Firebase Console → Authentication → Settings → Authorized domains**, add:
- `ai.davidokereke.com.ng`
- Your Vercel preview domain(s) if testing sign-in on preview URLs (also add those preview origins to `CORS_ORIGINS` on Cloud Run if needed).

---

## 6. Twilio WhatsApp Production Webhook
Once `api.davidokereke.com.ng` has a valid TLS certificate, set your Twilio WhatsApp Sender / Sandbox **When a message comes in** webhook (`HTTP POST`) to:

```text
https://api.davidokereke.com.ng/api/webhooks/twilio/whatsapp
```

---

## 7. Post-Deployment Verification Checklist
```bash
# 1. API health & API-only mode
curl -sS https://api.davidokereke.com.ng/api/health

# 2. Cloud SQL Unix socket connectivity
curl -sS https://api.davidokereke.com.ng/api/health/db

# 3. CORS preflight for Vercel domain (expect HTTP 204 + Access-Control-Allow-Origin)
curl -i -X OPTIONS https://api.davidokereke.com.ng/api/public/profile \
  -H "Origin: https://ai.davidokereke.com.ng" \
  -H "Access-Control-Request-Method: GET"

# 4. Private route auth guard (expect HTTP 401 without Firebase token)
curl -sS -o /dev/null -w "%{http_code}\n" https://api.davidokereke.com.ng/api/private/dashboard
```

Finally, in the browser on `https://ai.davidokereke.com.ng`:
1. Confirm landing page loads and `/public` streams a grounded AI reply.
2. Refresh `/public` and `/auth` directly (verify no Vercel 404).
3. Sign in with `docziet@gmail.com` and verify `/workspace/dashboard` loads data, private chat streams, and logout works.
4. Send a test WhatsApp message to your Twilio number and confirm the reply comes back cleanly.
