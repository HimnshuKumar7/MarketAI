# 🧠 AI Market Research Generator

> Transform any product idea into a comprehensive market research report — powered by a multi-agent AI pipeline.

**Team**

| Name | Roll No. | Email |
|------|----------|-------|
| Himanshu Kumar | 230122020 | himanshu.2020@iitg.ac.in |
| Vaibhav Sonowal | 230122062 | v.sonowal@iitg.ac.in |

---

## ✨ What It Does

Enter a product or startup idea, and **5 specialized AI agents** (running on **Groq**) collaborate to produce a full market research report covering:

| Agent | Role |
|-------|------|
| 📊 **Market Research Specialist** | Market size, growth trends, and technology adoption analysis |
| 🔍 **Competitive Intelligence Analyst** | Competitor mapping, SWOT analysis, and strategic gaps |
| 👥 **Customer Insights Researcher** | Customer personas, pain points, and acquisition channels |
| ⭐ **Product Strategy Advisor** | MVP features, differentiation, and product roadmap |
| 📋 **Business Analyst & Synthesizer** | Pricing strategy, revenue model, risk analysis, and go/no-go recommendation |

The agents run **sequentially** — each builds on the previous agent's output to create a deeply researched, coherent business report.

---

## 🏗️ Architecture

This project is split into two independently-run local services:

```
market_research_multiagentai-main/
├── backend/                      # FastAPI + CrewAI (Python) — deploys to Render
│   ├── app.py                    # FastAPI app: /run, /status, /history, /report, /download
│   ├── src/market_research_crew/ # CrewAI agents, tasks, and Groq LLM config
│   ├── report/                   # Generated reports are saved here (git-ignored)
│   ├── requirements.txt
│   ├── pyproject.toml
│   ├── Procfile                  # `web: uvicorn app:app --host 0.0.0.0 --port $PORT`
│   ├── .python-version
│   └── .env.example
│
├── frontend/                     # React + Vite (JavaScript) — deploys to Vercel
│   ├── src/
│   │   ├── App.jsx               # Main UI (ported 1:1 from the original design)
│   │   ├── api.js                # Talks to the backend via VITE_API_URL
│   │   └── App.css               # Original stylesheet (dark/light mode)
│   ├── package.json
│   ├── vercel.json
│   └── .env.example
│
├── render.yaml                   # Optional Render Blueprint for one-click backend deploy
└── README.md
```

The frontend never talks to the LLM directly — it only calls the FastAPI backend, which runs the CrewAI pipeline and calls Groq's API on the server side. Your Groq API key is never exposed to the browser.

---

## 🔑 Prerequisites

- **Python** ≥ 3.10, < 3.14
- **Node.js** ≥ 18 and **npm**
- A **[Groq API key](https://console.groq.com/keys)** (free tier available)
- *(Optional)* A **[Serper.dev](https://serper.dev) API key** (if omitted, the app uses **DuckDuckGo** — 100% free with no key required)

---

## 🚀 Getting Started (Local Development)

You'll run two servers in two separate terminals: the FastAPI backend (port `8000`) and the React dev server (port `5173`).

### 1. Backend — FastAPI

```bash
cd backend

# Create and activate a virtual environment
python -m venv .venv
source .venv/bin/activate      # Windows: .venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt
# (equivalently, if you use uv: uv pip install -r requirements.txt)

# Set up environment variables
cp .env.example .env
```

Edit `backend/.env` and fill in your Groq key:

```env
GROQ_API_KEY=your_groq_api_key_here
MODEL=qwen/qwen3.8-27b
# SERPER_API_KEY is optional (leave blank for free DuckDuckGo search)
SERPER_API_KEY=
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

> Groq periodically deprecates older models (e.g. `llama-3.3-70b-versatile` has been retired). Check [console.groq.com/docs/models](https://console.groq.com/docs/models) for the current list if `MODEL` stops working.

Run the API server:

```bash
uvicorn app:app --reload --host 0.0.0.0 --port 8000
```

The API is now running at **http://localhost:8000** (interactive docs at `http://localhost:8000/docs`).

### 2. Frontend — React

In a **second terminal**:

```bash
cd frontend

# Install dependencies
npm install

# Set up environment variables
cp .env.example .env
```

`frontend/.env` should point at your local backend:

```env
VITE_API_URL=http://localhost:8000
```

Run the dev server:

```bash
npm run dev
```

Open **http://localhost:5173** in your browser. 🎉

---

## 🔑 Environment Variables

### Backend (`backend/.env`)

| Variable | Description | Required |
|----------|-------------|----------|
| `GROQ_API_KEY` | [Groq](https://console.groq.com/keys) API key used by every AI agent | ✅ |
| `MODEL` | Groq model name (e.g. `qwen/qwen3.8-27b`, `openai/gpt-oss-120b`) | ✅ |
| `SERPER_API_KEY` | [Serper.dev](https://serper.dev) API key (defaults to free DuckDuckGo if omitted) | ❌ |
| `CORS_ORIGINS` | Comma-separated list of origins allowed to call the API | ❌ (defaults to `http://localhost:5173`) |

### Frontend (`frontend/.env`)

| Variable | Description | Required |
|----------|-------------|----------|
| `VITE_API_URL` | Base URL of the FastAPI backend | ✅ (defaults to `http://localhost:8000`) |

> **Never commit `.env` files.** Both are already excluded via `.gitignore`; only the `.env.example` templates are committed.

---

## 🖥️ Features

- **Modern Web UI** — Clean, responsive interface with dark/light mode toggle
- **Real-time Progress** — Watch each AI agent activate as the pipeline progresses
- **Report History** — Browse and revisit previously generated reports
- **Export Options** — Download reports as `.md` or `.pdf` (via print), or copy to clipboard
- **Background Processing** — Reports generate asynchronously so the UI stays responsive

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|------------|
| **AI Framework** | [CrewAI](https://crewai.com) — Multi-agent orchestration |
| **LLM** | [Groq](https://groq.com) (configurable via `MODEL`) |
| **Web Search** | [Serper.dev](https://serper.dev) API |
| **Backend** | [FastAPI](https://fastapi.tiangolo.com) (Python) |
| **Frontend** | [React](https://react.dev) + [Vite](https://vitejs.dev) |

---

## 📝 Usage

1. Make sure both the backend (`:8000`) and frontend (`:5173`) are running
2. Open `http://localhost:5173` in your browser
3. Type or paste your **product/startup idea** in the text box
4. Click **"Generate Report"**
5. Watch the 5 AI agents process your idea in real time (~3–8 minutes)
6. View, copy, or download the finished report

---

## ☁️ Deployment (GitHub → Render → Vercel)

The backend deploys to **Render** (Python web service) and the frontend deploys to **Vercel** (static Vite build). They're pushed as one GitHub repo but deployed as two separate services, connected via `VITE_API_URL` / `CORS_ORIGINS`.

### 1. Push to GitHub

```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

`git status` first to confirm no `.env` file is staged — it's excluded by `.gitignore`, but it's worth double-checking before your first push.

### 2. Deploy the backend on Render

1. Go to [dashboard.render.com](https://dashboard.render.com) → **New** → **Web Service**.
2. Connect your GitHub account and select this repository.
3. Configure the service:
   - **Root Directory**: `backend`
   - **Runtime**: Python 3
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `uvicorn app:app --host 0.0.0.0 --port $PORT`
   - **Instance Type**: Free (or paid, for less cold-start latency)
4. Add environment variables under **Environment**:
   - `GROQ_API_KEY` = your real Groq key
   - `MODEL` = e.g. `qwen/qwen3.8-27b`
   - `SERPER_API_KEY` = (optional)
   - `CORS_ORIGINS` = `http://localhost:5173` for now — you'll update this after step 3
5. Click **Create Web Service**. Render will build and deploy; note the resulting URL, e.g. `https://market-research-backend.onrender.com`.
6. Sanity-check it: open `https://<your-backend>.onrender.com/` in a browser — you should see `{"status": "ok", ...}`.

> A `render.yaml` blueprint is included at the repo root if you'd rather use Render's **Blueprint** deploy flow (New → Blueprint) instead of the manual steps above — it pre-fills the same settings.

> **Free tier note**: Render's free web services spin down after inactivity, so the first request after idling can take 30–60s to wake up before your report generation even starts.

### 3. Deploy the frontend on Vercel

1. Go to [vercel.com/new](https://vercel.com/new) and import the same GitHub repository.
2. Configure the project:
   - **Root Directory**: `frontend`
   - **Framework Preset**: Vite (auto-detected)
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Add an environment variable:
   - `VITE_API_URL` = `https://<your-backend>.onrender.com` (the Render URL from step 2, no trailing slash)
4. Click **Deploy**. Vercel gives you a URL, e.g. `https://your-app.vercel.app`.

### 4. Close the loop: update CORS on Render

Go back to the Render service → **Environment** → update `CORS_ORIGINS` to include your Vercel domain(s), then save (Render will redeploy automatically):

```env
CORS_ORIGINS=https://your-app.vercel.app,http://localhost:5173
```

Include any Vercel preview-deployment domains too if you plan to test those (e.g. `https://your-app-git-branch-name.vercel.app`).

### 5. Verify end-to-end

Open your Vercel URL, submit a product idea, and confirm the request reaches Render (Network tab → calls to `/run` and repeated polling of `/status/{job_id}`) and a report comes back. If it fails, see Troubleshooting below.

---

## 🧪 Troubleshooting

- **"Could not connect to the server"** in the UI → make sure the FastAPI backend is running on the port set in `frontend/.env` (`VITE_API_URL`).
- **CORS errors in the browser console** → make sure `backend/.env`'s `CORS_ORIGINS` includes the exact origin your frontend is served from (default `http://localhost:5173`).
- **`GroqException` / authentication errors** → double check `GROQ_API_KEY` and `MODEL` in `backend/.env`; make sure the model name is currently supported by Groq (see `https://console.groq.com/docs/models`).
- **Report generation seems stuck** → this is expected; a full 5-agent run can take several minutes. The frontend polls `/status/{job_id}` every 5 seconds until it completes or fails.
- **Works locally but fails after deploying** → almost always `CORS_ORIGINS` on Render doesn't yet include your Vercel domain, or `VITE_API_URL` on Vercel is wrong/missing a scheme (`https://`). Check both, then redeploy.
- **First request after a while is very slow on Render** → the free instance type spins down when idle and needs ~30–60s to cold-start. This is a Render free-tier characteristic, not a bug in the app.

---

## 📄 License

This project is open source and available under the MIT License.

---

<p align="center">
  Built with ♥ using <a href="https://fastapi.tiangolo.com/">FastAPI</a>, <a href="https://react.dev/">React</a> &amp; <a href="https://crewai.com">CrewAI</a>
</p>
