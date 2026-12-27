const express = require("express");
const { pool } = require("../config/db");

const router = express.Router();

// GET all matches
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
        id,
        team_a,
        team_b,
        status,
        current_innings,
        created_at
       FROM matches
       ORDER BY created_at DESC`,
    );

    res.status(200).json({
      matches: result.rows,
    });
  } catch (error) {
    console.error("Get matches error:", error.message);

    res.status(500).json({
      error: "Unable to fetch matches",
    });
  }
});

// GET balls for a specific match
router.get("/:id/balls", async (req, res) => {
  try {
    const matchId = req.params.id;
    const since = Number(req.query.since || 0);

    if (!Number.isSafeInteger(since) || since < 0) {
      return res.status(400).json({
        error: "Invalid sequence number",
      });
    }

    const result = await pool.query(
      `SELECT *
       FROM balls
       WHERE match_id = $1 AND seq > $2
       ORDER BY seq ASC`,
      [matchId, since],
    );

    res.status(200).json({
      balls: result.rows,
    });
  } catch (error) {
    console.error("Get balls error:", error.message);

    res.status(500).json({
      error: "Unable to fetch match balls",
    });
  }
});

module.exports = router;
