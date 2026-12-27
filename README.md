# 🏏 Krikbuzz Live

### Live Cricket Match Centre with AI-Powered Insights

Krikbuzz Live is a mobile-first cricket match centre that combines real-time match updates, ball-by-ball tracking, AI-powered commentary, fan predictions, leaderboard rankings, and interactive cricket Q&A.

Built for India AI Open – Round 2.

---

## 🚀 Features

### 1. Live Match Centre

- Real-time cricket scoreboard.
- Ball-by-ball delivery feed.
- Runs, wickets and overs tracking.
- Run rate calculation.
- WebSocket-based match updates.

### 2. AI Commentary

- AI-powered ball commentary integration.
- Match-event-based insights.
- Non-blocking AI integration design.

### 3. Ask the Match

- Ask questions about match progress.
- AI-generated answers grounded in match statistics.

### 4. Fan Predictions

- Predict runs scored in the next over.
- Prediction buckets: 0–5, 6–10 and 11+.
- Predictions lock when an over starts.
- One prediction per user per over.
- Exact prediction: 10 points.
- Adjacent prediction: 3 points.

### 5. Leaderboard

- Player rankings.
- Total points.
- Exact and adjacent prediction scoring.

### 6. Fan Chat

- Authenticated fan messaging.
- Rate limiting.
- AI moderation integration.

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
- Duplicate ball prevention.

---

## 🛠️ Technology Stack

| Layer          | Technology          |
| -------------- | ------------------- |
| Frontend       | React.js, Vite      |
| Styling        | CSS                 |
| Backend        | Node.js, Express.js |
| Database       | Supabase PostgreSQL |
| Real-time      | WebSocket (`ws`)    |
| Authentication | JWT, bcrypt         |
| AI             | Groq API            |
| API Validation | Zod                 |

---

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
│   │   └── Predictions.css
│   └── package.json
│
├── server/
│   ├── config/
│   │   └── db.js
│   ├── middleware/
│   │   └── auth.js
│   ├── routes/
│   ├── services/
│   ├── server.js
│   ├── websocket.js
│   └── package.json
│
├── README.md
└── ARCHITECTURE.md
```

---

## ⚙️ Installation and Setup

### Prerequisites

- Node.js
- npm
- Supabase account
- Groq API key

### 1. Clone the repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd krikbuzz-live
```

### 2. Setup Backend

```bash
cd server
npm install
```

Create a `.env` file inside the server directory:

```env
PORT=5000
NODE_ENV=development
DATABASE_URL=YOUR_SUPABASE_DATABASE_URL
JWT_SECRET=YOUR_SECURE_JWT_SECRET
GROQ_API_KEY=YOUR_GROQ_API_KEY
GROQ_MODEL=openai/gpt-oss-20b
```

### 3. Start Backend

```bash
npm run dev
```

Backend runs at:

http://localhost:5000

### 4. Setup Frontend

Open another terminal:

```bash
cd client
npm install
```

Create `.env` if required:

```env
VITE_API_URL=http://localhost:5000
```

Start frontend:

```bash
npm run dev
```

Frontend runs at:

http://localhost:5173

---

## 🔌 API Endpoints

| Method | Endpoint                            | Description         |
| ------ | ----------------------------------- | ------------------- |
| GET    | `/api/health`                       | Health check        |
| POST   | `/api/auth/signup`                  | User registration   |
| POST   | `/api/auth/login`                   | User login          |
| GET    | `/api/matches`                      | Get matches         |
| GET    | `/api/matches/:id/balls`            | Get ball history    |
| POST   | `/api/matches/:id/predictions`      | Submit prediction   |
| GET    | `/api/matches/:id/leaderboard`      | Get leaderboard     |
| GET    | `/api/matches/:id/predictions/mine` | Get user prediction |
| POST   | `/api/matches/:id/chat`             | Send fan message    |
| POST   | `/api/matches/:id/ask`              | Ask AI about match  |
| POST   | `/api/matches/:id/simulate`         | Simulate match      |

### WebSocket

```text
ws://localhost:5000/ws?matchId=demo&since=0
```

WebSocket delivers sequenced ball events and supports replay after reconnection.

---

## 🧮 Prediction Scoring

| Prediction Result | Points |
| ----------------- | -----: |
| Exact bucket      |     10 |
| Adjacent bucket   |      3 |
| Incorrect bucket  |      0 |

Prediction buckets:

- 0–5 runs
- 6–10 runs
- 11+ runs

Predictions are locked once the first delivery of an over begins.

---

## 🗄️ Database

Supabase PostgreSQL stores:

- Users
- Matches
- Ball events
- Predictions
- Chat messages

Ball events use sequence numbers to support ordered delivery and replay.

---

## 🔐 Security

- Password hashing.
- JWT authentication.
- Server-side authorization.
- Prediction validation.
- Duplicate prediction prevention.
- Chat rate limiting.
- AI chat moderation.

Never commit `.env` files or expose API keys, database credentials or JWT secrets.

---

## 🧪 Demo

The project includes a simulated T20 cricket match for testing:

- Scoreboard updates.
- Ball-by-ball delivery history.
- WebSocket events.
- Prediction scoring.
- Leaderboard rankings.
- Match completion handling.

The demo simulator generates test data and does not represent an actual live cricket fixture.

---

## 👨‍💻 Developer

**Ragupathy S**

B.Sc Computer Science

India AI Open – Round 2

Project: Krikbuzz Live

---

## 📌 Project Summary

Krikbuzz Live brings together real-time cricket data delivery, AI-powered match interaction, and fan engagement in one responsive cricket experience.
