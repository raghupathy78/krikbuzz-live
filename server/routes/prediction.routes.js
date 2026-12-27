
const express = require("express");
const { pool } = require("../config/db");
const { authenticate } = require("../middleware/auth");

const router = express.Router();

const VALID_BUCKETS = ["0-5", "6-10", "11+"];

// =====================================
// POST: Submit prediction
// =====================================
router.post("/:id/predictions", authenticate, async (req, res) => {
  try {
    const matchId = req.params.id;
    const { innings, over, bucket } = req.body;

    if (
      !Number.isInteger(innings) ||
      innings < 1 ||
      !Number.isInteger(over) ||
      over < 0 ||
      !VALID_BUCKETS.includes(bucket)
    ) {
      return res.status(400).json({
        error: "Invalid prediction details",
      });
    }

    // Check match exists and its status
    const match = await pool.query(
      "SELECT id, status FROM matches WHERE id = $1",
      [matchId]
    );

    if (match.rowCount === 0) {
      return res.status(404).json({
        error: "Match not found",
      });
    }

    // Prevent predictions after match completion
    if (match.rows[0].status === "completed") {
      return res.status(409).json({
        error: "Match is completed. Predictions are closed.",
      });
    }

    // Lock prediction after the first ball starts
    const ballCheck = await pool.query(
      `SELECT EXISTS (
        SELECT 1
        FROM balls
        WHERE match_id = $1
          AND innings = $2
          AND over_number = $3
      ) AS over_started`,
      [matchId, innings, over]
    );

    if (ballCheck.rows[0].over_started) {
      return res.status(409).json({
        error: "Predictions are locked for this over",
      });
    }

    // Insert prediction
    const result = await pool.query(
      `INSERT INTO predictions (
        match_id,
        user_id,
        innings,
        over_number,
        bucket
      )
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, match_id, innings, over_number, bucket, points`,
      [matchId, req.user.id, innings, over, bucket]
    );

    return res.status(201).json({
      message: "Prediction submitted successfully",
      prediction: result.rows[0],
    });

  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        error: "You already predicted for this over",
      });
    }

    console.error("Prediction error:", error.message);

    return res.status(500).json({
      error: "Unable to submit prediction",
    });
  }
});

// =====================================
// GET: Current user's prediction
// =====================================
router.get("/:id/predictions/mine", authenticate, async (req, res) => {
  try {
    const { innings, over } = req.query;

    const inningsNumber = Number(innings);
    const overNumber = Number(over);

    if (
      !Number.isInteger(inningsNumber) ||
      inningsNumber < 1 ||
      !Number.isInteger(overNumber) ||
      overNumber < 0
    ) {
      return res.status(400).json({
        error: "Invalid innings or over",
      });
    }

    const result = await pool.query(
      `SELECT
        id,
        innings,
        over_number,
        bucket,
        points,
        is_scored
      FROM predictions
      WHERE match_id = $1
        AND user_id = $2
        AND innings = $3
        AND over_number = $4`,
      [req.params.id, req.user.id, inningsNumber, overNumber]
    );

    return res.status(200).json({
      prediction: result.rows[0] || null,
    });

  } catch (error) {
    console.error("Get my prediction error:", error.message);

    return res.status(500).json({
      error: "Unable to fetch your prediction",
    });
  }
});

// =====================================
// GET: Live leaderboard
// =====================================
router.get("/:id/leaderboard", async (req, res) => {
  try {
    const matchId = req.params.id;

    const result = await pool.query(
      `SELECT
        u.id AS user_id,
        u.name,
        COALESCE(SUM(p.points), 0)::INTEGER AS points,
        COUNT(p.id)::INTEGER AS total_predictions,
        COUNT(p.id) FILTER (
          WHERE p.points = 10
        )::INTEGER AS exact_predictions,
        COUNT(p.id) FILTER (
          WHERE p.points = 3
        )::INTEGER AS adjacent_predictions
      FROM users u
      LEFT JOIN predictions p
        ON p.user_id = u.id
        AND p.match_id = $1
      GROUP BY u.id, u.name
      ORDER BY points DESC, exact_predictions DESC, u.name ASC`,
      [matchId]
    );

    return res.status(200).json({
      leaderboard: result.rows.map((player, index) => ({
        rank: index + 1,
        ...player,
      })),
    });

  } catch (error) {
    console.error("Leaderboard error:", error.message);

    return res.status(500).json({
      error: "Unable to fetch leaderboard",
    });
  }
});

module.exports = router;
