
const express = require("express");
const rateLimit = require("express-rate-limit");
const { pool } = require("../config/db");
const { authenticate } = require("../middleware/auth");
const { moderateChat } = require("../services/ai.service");
const { broadcastChat } = require("../websocket/websocket");

const router = express.Router();

// Limit each authenticated user to 5 messages per 10 seconds
const chatLimiter = rateLimit({
  windowMs: 10 * 1000,
  limit: 5,
  keyGenerator: (req) => req.user.id,
  message: {
    error: "Too many messages. Please wait 10 seconds.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// GET recent chat messages
router.get("/:id/chat", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
        c.id,
        c.text,
        c.created_at,
        u.name AS user_name
       FROM chat_messages c
       JOIN users u ON u.id = c.user_id
       WHERE c.match_id = $1
       ORDER BY c.created_at DESC
       LIMIT 50`,
      [req.params.id]
    );

    res.status(200).json({
      messages: result.rows.reverse(),
    });
  } catch (error) {
    console.error("Chat fetch error:", error.message);

    res.status(500).json({
      error: "Unable to fetch chat messages",
    });
  }
});

// POST a chat message with AI moderation
router.post(
  "/:id/chat",
  authenticate,
  chatLimiter,
  async (req, res) => {
    try {
      const text = req.body.text?.trim();
      const matchId = req.params.id;

      if (!text || text.length > 500) {
        return res.status(400).json({
          error: "Message must contain 1 to 500 characters",
        });
      }

      // Check that the match exists
      const match = await pool.query(
        "SELECT id FROM matches WHERE id = $1",
        [matchId]
      );

      if (match.rows.length === 0) {
        return res.status(404).json({
          error: "Match not found",
        });
      }

      // AI moderation using Groq
      let moderation;

      try {
        moderation = await moderateChat(text);
      } catch (aiError) {
        console.error("AI moderation error:", aiError.message);

        return res.status(503).json({
          error: "Chat moderation is temporarily unavailable. Please try again.",
        });
      }

      // Reject messages blocked by AI
      if (!moderation.allowed) {
        return res.status(422).json({
          error: "Message blocked by AI moderation",
          reason: moderation.reason,
        });
      }

      // Save approved message
      const result = await pool.query(
        `INSERT INTO chat_messages (match_id, user_id, text)
         VALUES ($1, $2, $3)
         RETURNING id, match_id, user_id, text, created_at`,
        [matchId, req.user.id, text]
      );

      const savedMessage = result.rows[0];

      // Broadcast approved message to connected fans
      broadcastChat(matchId, {
        ...savedMessage,
        user_name: req.user.name,
      });

      return res.status(201).json({
        message: "Chat message sent",
        chat: savedMessage,
      });
    } catch (error) {
      console.error("Chat send error:", error.message);

      res.status(500).json({
        error: "Unable to send chat message",
      });
    }
  }
);

module.exports = router;
