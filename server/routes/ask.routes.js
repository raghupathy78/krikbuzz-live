
const express = require("express");
const { pool } = require("../config/db");
const { authenticate } = require("../middleware/auth");
const { answerMatchQuestion } = require("../services/ai.service");

const router = express.Router();

const UNKNOWN_ANSWER =
  "I don't have enough match data to answer that yet.";

router.post("/:id/ask", authenticate, async (req, res) => {
  try {
    const question = req.body.question?.trim();
    const matchId = req.params.id;

    if (
      typeof question !== "string" ||
      !question ||
      question.length > 500
    ) {
      return res.status(400).json({
        error: "Question must contain 1 to 500 characters",
      });
    }

    const matchResult = await pool.query(
      `SELECT id, team_a, team_b, status
       FROM matches
       WHERE id = $1`,
      [matchId]
    );

    if (matchResult.rowCount === 0) {
      return res.status(404).json({ error: "Match not found" });
    }

    // Toss information is not stored in our current database.
    if (/\b(toss|coin toss|elected to bat|elected to bowl)\b/i.test(question)) {
      return res.status(200).json({
        question,
        answer: UNKNOWN_ANSWER,
      });
    }

    const statsResult = await pool.query(
      `SELECT
        COUNT(*)::INTEGER AS total_balls,
        COALESCE(SUM(total_runs), 0)::INTEGER AS total_runs,
        COUNT(*) FILTER (WHERE is_wicket = TRUE)::INTEGER AS wickets,
        COUNT(*) FILTER (WHERE is_legal = TRUE)::INTEGER AS legal_balls
       FROM balls
       WHERE match_id = $1 AND innings = 1`,
      [matchId]
    );

    const stats = statsResult.rows[0];
    const legalBalls = Number(stats.legal_balls);
    const totalRuns = Number(stats.total_runs);

    const topScorerResult = await pool.query(
      `SELECT batter, SUM(runs_batter)::INTEGER AS runs
       FROM balls
       WHERE match_id = $1 AND innings = 1
       GROUP BY batter
       ORDER BY runs DESC
       LIMIT 1`,
      [matchId]
    );

    const match = matchResult.rows[0];

    const matchContext = {
      match: `${match.team_a} vs ${match.team_b}`,
      status: match.status,
      innings: 1,
      score: `${totalRuns}/${stats.wickets}`,
      totalRuns,
      wickets: Number(stats.wickets),
      overs: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,
      runRate: legalBalls > 0
        ? Number(((totalRuns / legalBalls) * 6).toFixed(2))
        : 0,
      topScorer: topScorerResult.rows[0] || null,
      totalBalls: Number(stats.total_balls),
    };

    const normalizedQuestion = question.toLowerCase();

let answer;

// Answer factual questions directly from PostgreSQL data.
if (
  normalizedQuestion.includes("current score") ||
  normalizedQuestion.includes("score now") ||
  normalizedQuestion.includes("how many runs")
) {
  answer = `The current score is ${matchContext.score} in ${matchContext.overs} overs.`;

} else if (
  normalizedQuestion.includes("run rate")
) {
  answer = `The current run rate is ${matchContext.runRate}.`;

} else if (
  normalizedQuestion.includes("top scorer") ||
  normalizedQuestion.includes("most runs") ||
  normalizedQuestion.includes("scored the most")
) {
  answer = matchContext.topScorer
    ? `${matchContext.topScorer.batter} is the top scorer with ${matchContext.topScorer.runs} runs.`
    : "I don't have enough match data to answer that yet.";

} else {
  answer = await answerMatchQuestion(
    question,
    matchContext
  );
}

    return res.status(200).json({
      question,
      answer: answer || UNKNOWN_ANSWER,
      matchContext,
    });

  } catch (error) {
    console.error("Ask Match error:", error.message);

    return res.status(503).json({
      error: "AI service is temporarily unavailable. Please try again.",
    });
  }
});

module.exports = router;
