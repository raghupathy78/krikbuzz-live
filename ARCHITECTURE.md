# Krikbuzz Live – System Architecture

## 1. Overview

Krikbuzz Live is a real-time cricket match centre with AI-powered features.

The application uses a React frontend, Node.js backend, PostgreSQL database, WebSocket communication and Groq AI integration.

## 2. High-Level Architecture

```mermaid
flowchart TD
    A[Fan / User] --> B[React Frontend]
    B --> C[Express REST API]
    B <--> D[WebSocket Hub]
    C --> E[Authentication Middleware]
    E --> F[Application Routes]
    F --> G[PostgreSQL Database]
    F --> H[AI Service - Groq]
    I[Cricket Simulator] --> G
    I --> D
    G --> D
```

## 3. Frontend Architecture

Technology: React.js and Vite.

Main components:

- App.jsx – Main dashboard and match state.
- Auth.jsx – Signup and login.
- AskMatch.jsx – AI-powered match questions.
- Predictions.jsx – Prediction submission and leaderboard.
- CSS files – Responsive user interface.

Frontend responsibilities:

- Display match scoreboard.
- Receive WebSocket events.
- Maintain the latest ball sequence.
- Reconnect after connection loss.
- Display AI commentary.
- Submit predictions and chat requests.
- Display leaderboard information.

## 4. Backend Architecture

Technology: Node.js and Express.js.

Main responsibilities:

- REST API management.
- Authentication and authorization.
- Match and ball data management.
- Prediction validation and scoring.
- Fan chat moderation.
- AI-powered match answers.
- WebSocket event broadcasting.

Backend routes are separated by feature to improve maintainability.

## 5. Database Architecture

Database: Supabase PostgreSQL.

### Users

Stores registered user information, password hashes and roles.

### Matches

Stores teams, match status and innings information.

### Balls

Stores sequenced ball events, innings, over number, runs, extras, wickets and commentary.

### Predictions

Stores user predictions, selected buckets, points and scoring status.

### Chat Messages

Stores fan chat messages and associated user information.

## 6. Real-Time WebSocket Architecture

Connection:

```text
/ws?matchId=demo&since=0
```

Event flow:

1. Frontend connects to the WebSocket server.
2. Client sends its latest received sequence number.
3. Backend retrieves missing ball events from PostgreSQL.
4. Events are replayed in ascending sequence order.
5. New ball events are broadcast to connected clients.
6. If the connection closes, the frontend reconnects.
7. The frontend resumes from its latest received sequence.

This supports event recovery and reduces duplicate ball rendering.

## 7. Cricket Simulation

The backend simulator generates test cricket deliveries.

Each delivery contains:

- Sequence number.
- Innings number.
- Over number.
- Ball number.
- Batter and bowler.
- Batter runs.
- Extras.
- Total runs.
- Legal delivery indicator.
- Wicket indicator.

The simulator updates the database and broadcasts ball events through WebSocket.

The demo simulator is for testing, not a verified live cricket data feed.

## 8. AI Integration

AI provider: Groq.

AI capabilities:

### Ball Commentary

Generates short match-event commentary.

### Ask the Match

Processes user questions and produces answers using available match statistics.

### Chat Moderation

Checks fan messages and blocks messages that violate moderation rules.

AI operations should not block the delivery of cricket events.

## 9. Prediction Architecture

Prediction flow:

1. User selects a prediction bucket.
2. Backend validates the match and innings.
3. Backend checks whether the over has started.
4. Backend prevents duplicate predictions.
5. Prediction is stored in PostgreSQL.
6. Once an over is complete, the scoring service calculates points.
7. Leaderboard displays player rankings.

Scoring:

- Exact prediction: 10 points.
- Adjacent prediction: 3 points.
- Incorrect prediction: 0 points.

## 10. Security Architecture

- bcrypt password hashing.
- JWT-based authentication.
- Protected API routes.
- Server-side role authorization.
- Input validation.
- Unique prediction constraints.
- Chat rate limiting.
- AI-based chat moderation.
- Environment-based secret management.

## 11. Technology Summary

| Component         | Technology |
| ----------------- | ---------- |
| Frontend          | React.js   |
| Build Tool        | Vite       |
| Backend           | Node.js    |
| API               | Express.js |
| Database          | PostgreSQL |
| Database Platform | Supabase   |
| Real-time         | WebSocket  |
| Authentication    | JWT        |
| Password Security | bcrypt     |
| AI                | Groq API   |

## 12. Future Improvements

- Redis Pub/Sub for horizontal WebSocket scaling.
- Verified external live cricket data provider.
- Full multi-innings match management.
- Push notifications for wickets.
- PWA offline scorecard.
- AI innings summaries.
- Production deployment and monitoring.

## 13. Conclusion

Krikbuzz Live combines real-time event processing, persistent cricket match data, AI-powered interaction and fan engagement in a modular full-stack architecture.

## 14. Data Model and Relationships

The application uses Supabase PostgreSQL with the following logical relationships:

- **Users → Predictions:** One user can submit multiple predictions.
- **Users → Chat Messages:** One user can send multiple chat messages.
- **Matches → Balls:** One match contains multiple sequenced ball events.
- **Matches → Predictions:** One match contains predictions from multiple users.
- **Matches → Chat Messages:** One match contains multiple fan messages.

Primary data entities:

| Table | Purpose |
|---|---|
| users | User accounts and roles |
| matches | Match information and current innings |
| balls | Sequenced delivery events and commentary |
| predictions | User predictions and scoring |
| chat_messages | Fan messages |

## 15. Architecture Trade-offs

| Decision | Benefit | Trade-off |
|---|---|---|
| PostgreSQL persistence | Reliable stored match history | Database queries add latency |
| WebSockets | Low-latency live updates | Requires connection and reconnection management |
| React frontend | Reusable UI components | Client-side state must remain synchronized |
| Groq AI integration | AI-powered commentary and moderation | API quotas and availability affect AI features |
| Single backend simulator | Simple deployment and operation | Not designed for multi-instance simulation |
| Sequence-based replay | Recovers missed events | Requires correct sequence management |

## 16. AI Usage

Groq AI is integrated for:
- Ball-by-ball commentary generation.
- Match-data-grounded question answering.
- Fan chat moderation.

AI requests are handled separately from the main ball delivery flow. AI availability depends on provider quota and service availability.

## 17. Known Limitations

- The cricket simulator generates demonstration data, not verified live cricket scores.
- AI features depend on Groq API availability and usage limits.
- The current deployment is a demonstration setup, not a horizontally scaled production architecture.
