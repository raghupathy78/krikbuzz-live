
const WebSocket = require("ws");
const { pool } = require("../config/db");

let wss;

const clients = new Map();

const initializeWebSocket = (server) => {
  wss = new WebSocket.Server({
    server,
    path: "/ws",
  });

  wss.on("connection", async (socket, request) => {
    const url = new URL(request.url, "http://localhost");

    const matchId = url.searchParams.get("matchId") || "demo";
    const since = Number(url.searchParams.get("since") || 0);

    if (
      !matchId.trim() ||
      !Number.isSafeInteger(since) ||
      since < 0
    ) {
      socket.close(1008, "Invalid connection parameters");
      return;
    }

    const client = {
      socket,
      ready: false,
      pending: [],
    };

    if (!clients.has(matchId)) {
      clients.set(matchId, new Set());
    }

    clients.get(matchId).add(client);

    const removeClient = () => {
      const subscribers = clients.get(matchId);

      if (!subscribers) return;

      subscribers.delete(client);

      if (subscribers.size === 0) {
        clients.delete(matchId);
      }
    };

    socket.on("close", removeClient);
    socket.on("error", removeClient);

    try {
      // Get a snapshot boundary before replay.
      const highWaterResult = await pool.query(
        `SELECT COALESCE(MAX(seq), 0)::BIGINT AS high_water
         FROM balls
         WHERE match_id = $1`,
        [matchId]
      );

      const highWater = Number(highWaterResult.rows[0].high_water);

      // Replay only events up to the snapshot boundary.
      const result = await pool.query(
        `SELECT *
         FROM balls
         WHERE match_id = $1
           AND seq > $2
           AND seq <= $3
         ORDER BY seq ASC`,
        [matchId, since, highWater]
      );

      if (socket.readyState !== WebSocket.OPEN) {
        removeClient();
        return;
      }

      // Send stored balls in sequence order.
      for (const ball of result.rows) {
        if (socket.readyState !== WebSocket.OPEN) break;

        socket.send(
          JSON.stringify({
            type: "ball",
            ...ball,
          })
        );
      }

      // Events received during replay are buffered.
      // Ignore events already included in database replay.
      const pendingEvents = client.pending
        .filter((event) => {
          const seq = Number(event.seq);

          return Number.isSafeInteger(seq) && seq > highWater;
        })
        .sort((a, b) => {
          const seqDifference = Number(a.seq) - Number(b.seq);

          if (seqDifference !== 0) return seqDifference;

          // Ball event should arrive before commentary for the same ball.
          if (a.type === "ball" && b.type === "commentary") return -1;
          if (a.type === "commentary" && b.type === "ball") return 1;

          return 0;
        });

      for (const event of pendingEvents) {
        if (socket.readyState !== WebSocket.OPEN) break;

        socket.send(JSON.stringify(event));
      }

      client.pending = [];
      client.ready = true;

      console.log(
        `WebSocket connected: ${matchId}, replayed ${result.rows.length} balls, delivered ${pendingEvents.length} pending events`
      );

    } catch (error) {
      console.error("WebSocket replay error:", error.message);

      removeClient();

      if (socket.readyState === WebSocket.OPEN) {
        socket.close(1011, "Replay failed");
      }
    }
  });

  console.log("WebSocket hub initialized!");
};

const broadcastEvent = (matchId, event) => {
  const subscribers = clients.get(matchId);

  if (!subscribers) return;

  const message = JSON.stringify(event);

  subscribers.forEach((client) => {
    if (client.socket.readyState !== WebSocket.OPEN) return;

    if (!client.ready) {
      client.pending.push(event);
    } else {
      client.socket.send(message);
    }
  });
};

const broadcastBall = (matchId, ball) => {
  broadcastEvent(matchId, {
    type: "ball",
    ...ball,
  });
};

const broadcastChat = (matchId, chat) => {
  broadcastEvent(matchId, {
    type: "chat",
    chat,
  });
};

const broadcastCommentary = (matchId, seq, commentary) => {
  broadcastEvent(matchId, {
    type: "commentary",
    seq,
    commentary,
  });
};

module.exports = {
  initializeWebSocket,
  broadcastBall,
  broadcastCommentary,
  broadcastChat,
};