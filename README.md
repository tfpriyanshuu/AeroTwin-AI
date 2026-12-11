# AeroTwin AI — Air Quality Intelligence Platform

AeroTwin AI is a React, TypeScript, Vite, and Tailwind CSS environmental intelligence frontend for monitoring ambient air quality, trace gases, meteorology, and historical AI model demonstrations.

## Key Features

- **Global AeroTwin Assistant (`AIChatbot`)**: Floating, responsive AI assistant accessible from every view with Markdown rendering (headings, tables, lists, bold text, code), expandable scientific citations (document name, page, excerpt, score), response time indicator, copy response, retry on error, request cancellation, session history, and keyboard accessibility.
- **Historical TensorFlow LSTM & CNN Forecast Integration (`PredictionView`)**: Connects to `GET /api/forecast/historical` to display LSTM temporal PM2.5 predictions, CNN spatial PM2.5 predictions, previous-day PM2.5 concentration, forecast date, model inference time, and pollutant units—explicitly labeled as historical forecast demonstrations.
- **Live Air Quality & Meteorology**: Integrates `GET /api/live` when the backend is configured and falls back to Open-Meteo Air Quality & Weather APIs (explicitly labeled as model-based estimates rather than official ground-station measurements), displaying PM2.5, PM10, NO2, SO2, CO, and O3 with units, timestamps, and distinct US EPA AQI vs. Indian CPCB NAQI values.
- **Interactive Maps, Trends, & Ground Station Views**: Preserves Leaflet spatial layers, Recharts time-series charts, and demonstration station/pipeline views.

## Environment Variables

Copy `.env.example` to `.env.local` and configure:

```bash
VITE_API_BASE_URL=https://your-fastapi-backend-url
```

- Do **not** place Gemini API keys or backend secrets in frontend environment variables (`VITE_*` variables are bundled into client assets).
- If `VITE_API_BASE_URL` is unset, the frontend runs cleanly and displays disconnected status notices for the AI Assistant and Historical Forecast panel.

## Backend API Endpoints Expected

- `GET /health` — Backend health and model availability
- `GET /api/live?lat=28.6139&lon=77.2090` — Live air quality, pollutants, weather, units, and source
- `GET /api/forecast/historical?lat=28.6139&lon=77.2090` — Historical LSTM & CNN PM2.5 forecast demonstration
- `POST /api/chat` — RAG + Gemini environmental assistant (`{ question, latitude, longitude, include_live }`)

## Local Development

```bash
npm install
npm run dev
```

## Build & Type Checking

```bash
npx tsc --noEmit
npm run lint
npm run build
```

## Vercel Deployment

1. Import this repository into Vercel (Framework Preset: **Vite**).
2. `vercel.json` is configured with SPA rewrites (`/(.*) -> /index.html`).
3. Add `VITE_API_BASE_URL` in Vercel Project Settings → Environment Variables once your FastAPI backend is deployed.
4. Build Command: `npm run build` | Output Directory: `dist`.
