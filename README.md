# 🏏 Krikbuzz Live

### Live Cricket Match Centre with AI-Powered Insights

Krikbuzz Live is a mobile-first cricket match centre that brings real-time match updates, ball-by-ball tracking, AI-powered commentary, fan predictions, leaderboard rankings, live fan chat, and interactive cricket Q&A into one platform.

**Built for India AI Open – Round 2**

## 🚀 Live Demo

- **Frontend:** https://krikbuzz-live-beryl-eta.vercel.app/
- **Backend API:** https://krikbuzz-live-6v1f.onrender.com
- **GitHub Repository:** https://github.com/raghupathy78/krikbuzz-live

> The project includes a simulated cricket match for demonstration and testing. It does not represent an actual live cricket fixture.

## ✨ Features

### 1. Live Match Centre
- Real-time cricket scoreboard.
- Ball-by-ball delivery feed.
- Runs, wickets and overs tracking.
- Run rate calculation.
- WebSocket-based match updates.

### 2. AI Commentary
- Groq API integration for cricket commentary.
- Ball-event-based commentary generation.
- Asynchronous processing to avoid blocking live match updates.
- Commentary stored alongside ball events.

### 3. Ask the Match
- Ask questions about match progress.
- AI-generated answers using supplied match statistics.
- Designed to avoid inventing match information.

### 4. Fan Predictions
- Predict runs scored in the next over.
- Prediction buckets: 0–5, 6–10 and 11+.
- One prediction per user per over.
- Predictions lock when an over begins.
- Exact prediction: 10 points.
- Adjacent prediction: 3 points.

### 5. Leaderboard
- Player rankings.
- Total prediction points.
- Exact and adjacent prediction scoring.

### 6. Fan Chat
- Authenticated fan messaging.
- Message rate limiting.
- AI moderation integration.
- WebSocket chat broadcasting.

### 7. Authentication
- User registration and login.
- Password hashing with bcrypt.
- JWT-based authentication.
- Role-based authorization.

### 8. WebSocket Reconnection
- Real-time event broadcasting.
- Database-backed event replay.
- Resume from the last received sequence.
- Automatic client reconnection.
- Duplicate event prevention.

## 🛠️ Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React.js, Vite |
| Styling | CSS |
| Backend | Node.js, Express.js |
| Database | Supabase PostgreSQL |
| Real-time | WebSocket (`ws`) |
| Authentication | JWT, bcrypt |
| AI | Groq API |
| Deployment | Vercel, Render |
| API Validation | Zod |

## 📁 Project Structure

```text
krikbuzz-live/
│
├── client/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── App.css
│   │   ├── Auth.jsx
│   │   ├── AskMatch.jsx
│   │   ├── Predictions.jsx
│   │   └── Chat.jsx
│   └── package.json
│
├── server/
│   ├── config/
│   │   └── db.js
│   ├── middleware/
│   │   └── auth.js
│   ├── routes/
│   ├── services/
│   ├── websocket/
│   ├── server.js
│   └── package.json
│
├── README.md
└── ARCHITECTURE.md
```

## ⚙️ Local Installation

### Prerequisites
- Node.js and npm
- Supabase PostgreSQL database
- Groq API key

### 1. Clone the repository

```bash
git clone https://github.com/raghupathy78/krikbuzz-live.git
cd krikbuzz-live
```

### 2. Configure the backend

```bash
cd server
npm install
```

Create `server/.env`:

```env
PORT=5000
NODE_ENV=development
DATABASE_URL=YOUR_SUPABASE_DATABASE_URL
JWT_SECRET=YOUR_SECURE_JWT_SECRET
GROQ_API_KEY=YOUR_GROQ_API_KEY
GROQ_MODEL=openai/gpt-oss-20b
```

Start the backend:

```bash
npm run dev
```

Backend: `http://localhost:5000`

### 3. Configure the frontend

Open another terminal:

```bash
cd client
npm install
```

Create `client/.env`:

```env
VITE_API_URL=http
