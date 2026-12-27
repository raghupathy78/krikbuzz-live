require("dotenv").config();

const express = require("express");
const cors = require("cors");
const http = require("http");

const { testConnection } = require("./config/db");
const authRoutes = require("./routes/auth.routes");
const matchRoutes = require("./routes/match.routes");
const predictionRoutes = require("./routes/prediction.routes");
const chatRoutes = require("./routes/chat.routes");
const cricketRoutes = require("./routes/cricket.routes");

const { startSimulator } = require("./services/simulator");
const { initializeWebSocket } = require("./websocket/websocket");
const askRoutes = require("./routes/ask.routes");

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use("/api/cricket", cricketRoutes);


// Health check
app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/matches", matchRoutes);
app.use("/api/matches", predictionRoutes);
app.use("/api/matches", chatRoutes);
app.use("/api/matches", askRoutes);


// Create HTTP server
const server = http.createServer(app);

const PORT = process.env.PORT || 5000;

// Start application
const startServer = async () => {
  const connected = await testConnection();

  if (!connected) {
    console.error("Database unavailable. Server stopped.");
    process.exit(1);
  }

  server.listen(PORT, () => {
    console.log(`Krikbuzz Live API running on port ${PORT}`);

    initializeWebSocket(server);
    startSimulator();
  });
};

startServer();
