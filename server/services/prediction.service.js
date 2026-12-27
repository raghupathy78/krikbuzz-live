
const { pool } = require("../config/db");

const VALID_BUCKETS = ["0-5", "6-10", "11+"];

const getBucket = (runs) => {
  if (runs <= 5) return "0-5";
  if (runs <= 10) return "6-10";
  return "11+";
};

const getPoints = (predicted, actual) => {
  const predictedIndex = VALID_BUCKETS.indexOf(predicted);
  const actualIndex = VALID_BUCKETS.indexOf(actual);

  if (predictedIndex === -1 || actualIndex === -1) {
    return 0;
  }

  if (predictedIndex === actualIndex) return 10;

  if (Math.abs(predictedIndex - actualIndex) === 1) {
    return 3;
  }

  return 0;
};

// Score a completed over exactly once.
const scoreOver = async (matchId, innings, overNumber) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Lock this over's prediction rows during scoring.
    const predictions = await client.query(
      `SELECT id, bucket
       FROM predictions
       WHERE match_id = $1
         AND innings = $2
         AND over_number = $3
         AND is_scored = FALSE
       FOR UPDATE`,
      [matchId, innings, overNumber]
    );

    // Calculate actual over runs and legal deliveries.
    const ballsResult = await client.query(
      `SELECT
         COALESCE(SUM(total_runs), 0) AS total_runs,
         COUNT(*) AS delivery_count,
         COUNT(*) FILTER (WHERE is_legal = TRUE) AS legal_balls
       FROM balls
       WHERE match_id = $1
         AND innings = $2
         AND over_number = $3`,
      [matchId, innings, overNumber]
    );

    const totalRuns = Number(ballsResult.rows[0].total_runs);
    const legalBalls = Number(ballsResult.rows[0].legal_balls);
    const deliveryCount = Number(ballsResult.rows[0].delivery_count);

    // A completed over requires six legal balls.
    if (legalBalls < 6) {
      await client.query("ROLLBACK");

      return {
        scored: false,
        reason: "Over is not complete",
        legalBalls,
        deliveryCount,
      };
    }

    const actualBucket = getBucket(totalRuns);

    let predictionsScored = 0;

    for (const prediction of predictions.rows) {
      const points = getPoints(
        prediction.bucket,
        actualBucket
      );

      await client.query(
        `UPDATE predictions
         SET points = $1,
             is_scored = TRUE
         WHERE id = $2
           AND is_scored = FALSE`,
        [points, prediction.id]
      );

      predictionsScored++;
    }

    await client.query("COMMIT");

    return {
      scored: true,
      totalRuns,
      legalBalls,
      actualBucket,
      predictionsScored,
    };

  } catch (error) {
    await client.query("ROLLBACK");
    throw error;

  } finally {
    client.release();
  }
};

module.exports = {
  getBucket,
  getPoints,
  scoreOver,
};
