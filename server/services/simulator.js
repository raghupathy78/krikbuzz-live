
const { pool } = require("../config/db");
const {
  broadcastBall,
  broadcastCommentary,
} = require("../websocket/websocket");
const { scoreOver } = require("./prediction.service");
const { generateBallCommentary } = require("./ai.service");

const MATCH_ID = "demo";
const BALL_INTERVAL = 3000;
const COMMENTARY_INTERVAL = 10000;
const MAX_OVERS = 20;
const MAX_WICKETS = 10;
const MAX_COMMENTARY_QUEUE = 10;
const MAX_INNINGS = 1000;

let sequence = 0;
let currentInnings = 1;
let currentOver = 0;
let legalBalls = 0;
let wickets = 0;

let simulatorStarted = false;
let simulationTimer = null;
let ballInProgress = false;

const commentaryQueue = [];
let commentaryProcessing = false;
let commentaryPaused = false;
let lastCommentaryRequestAt = 0;

const batters = [
  "Rohit Sharma",
  "Virat Kohli",
  "Shubman Gill",
  "KL Rahul",
  "Hardik Pandya",
  "Suryakumar Yadav",
];

const bowlers = [
  "Mitchell Starc",
  "Pat Cummins",
  "Josh Hazlewood",
  "Adam Zampa",
];

const randomItem = (items) =>
  items[Math.floor(Math.random() * items.length)];

const sleep = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

// -------------------------------------
// AI COMMENTARY QUEUE
// -------------------------------------

const queueCommentary = (ball) => {
  if (commentaryPaused) return;

  if (commentaryQueue.length >= MAX_COMMENTARY_QUEUE) {
    console.warn("Commentary queue full. Oldest item dropped.");
    commentaryQueue.shift();
  }

  commentaryQueue.push(ball);
  processCommentaryQueue();
};

const processCommentaryQueue = async () => {
  if (commentaryProcessing || commentaryPaused) return;

  commentaryProcessing = true;

  try {
    while (commentaryQueue.length > 0 && !commentaryPaused) {
      const ball = commentaryQueue.shift();

      const waitTime = Math.max(
        0,
        COMMENTARY_INTERVAL - (Date.now() - lastCommentaryRequestAt)
      );

      if (waitTime > 0) await sleep(waitTime);
      if (commentaryPaused) break;

      lastCommentaryRequestAt = Date.now();

      try {
        const commentary = await generateBallCommentary(ball);

        if (!commentary) {
          throw new Error("AI returned empty commentary");
        }

        await pool.query(
          `UPDATE balls
           SET commentary = $1
           WHERE match_id = $2 AND seq = $3`,
          [commentary, MATCH_ID, ball.seq]
        );

        broadcastCommentary(MATCH_ID, ball.seq, commentary);

        console.log(`AI commentary saved for ball ${ball.seq}`);
      } catch (error) {
        const message = error.message || "";

        console.error(
          `Commentary failed for ball ${ball.seq}:`,
          message
        );

        if (
          message.includes("Rate limit") ||
          message.includes("rate_limit") ||
          message.includes("429") ||
          message.includes("requests per day")
        ) {
          commentaryPaused = true;
          commentaryQueue.length = 0;

          console.log("AI commentary paused: API quota exhausted.");
        }
      }
    }
  } finally {
    commentaryProcessing = false;

    if (commentaryQueue.length > 0 && !commentaryPaused) {
      processCommentaryQueue();
    }
  }
};

// -------------------------------------
// START NEXT INNINGS
// -------------------------------------

const startNextInnings = async () => {
  currentInnings++;

  if (currentInnings > MAX_INNINGS) {
    currentInnings = 1;
  }

  currentOver = 0;
  legalBalls = 0;
  wickets = 0;

  await pool.query(
    `UPDATE matches
     SET current_innings = $1,
         status = 'live'
     WHERE id = $2`,
    [currentInnings, MATCH_ID]
  );

  console.log("--------------------------------");
  console.log(`Starting innings ${currentInnings}`);
  console.log("New innings score: 0/0");
  console.log("--------------------------------");
};

// -------------------------------------
// SIMULATE ONE DELIVERY
// -------------------------------------

const simulateBall = async () => {
  if (ballInProgress || !simulatorStarted) return;

  ballInProgress = true;

  try {
    const outcome = Math.random();

    let runs = 0;
    let extras = 0;
    let isLegal = true;
    let isWicket = false;
    let wicketType = null;

    if (outcome < 0.04) {
      // Wide
      extras = 1;
      isLegal = false;
    } else if (outcome < 0.06) {
      // No-ball
      extras = 1;
      runs = Math.random() < 0.3 ? 4 : 0;
      isLegal = false;
    } else if (
      outcome < 0.11 &&
      wickets < MAX_WICKETS
    ) {
      // Wicket
      isWicket = true;
      wicketType = "bowled";
    } else {
      // Normal delivery
      runs = randomItem([0, 0, 1, 1, 1, 2, 2, 3, 4, 4, 6]);
    }

    const ballNumber = legalBalls + 1;

    const result = await pool.query(
      `INSERT INTO balls (
        match_id,
        seq,
        innings,
        over_number,
        ball_number,
        batter,
        bowler,
        runs_batter,
        extras,
        total_runs,
        is_legal,
        is_wicket,
        wicket_type
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
      RETURNING *`,
      [
        MATCH_ID,
        sequence + 1,
        currentInnings,
        currentOver,
        ballNumber,
        randomItem(batters),
        randomItem(bowlers),
        runs,
        extras,
        runs + extras,
        isLegal,
        isWicket,
        wicketType,
      ]
    );

    const ball = result.rows[0];

    // Increment only after successful database insertion.
    sequence++;

    if (isLegal) legalBalls++;
    if (isWicket) wickets++;

    // Broadcast immediately without waiting for AI.
    broadcastBall(MATCH_ID, ball);

    queueCommentary(ball);

    console.log(
      `Innings ${currentInnings} | ` +
      `Over ${currentOver}.${legalBalls} | ` +
      `${runs + extras} runs | ` +
      `${wickets} wickets | Seq ${sequence}`
    );

    // Score predictions after a completed over.
    if (legalBalls === 6) {
      const completedOver = currentOver;

      try {
        const scoring = await scoreOver(
          MATCH_ID,
          currentInnings,
          completedOver
        );

        console.log(
          `Over ${completedOver} scoring:`,
          scoring
        );
      } catch (error) {
        console.error("Prediction scoring error:", error.message);
      }

      currentOver++;
      legalBalls = 0;
    }

    // End innings at 20 overs or 10 wickets.
    if (
      currentOver >= MAX_OVERS ||
      wickets >= MAX_WICKETS
    ) {
      console.log(
        `Innings ${currentInnings} completed.`
      );

      await startNextInnings();
    }

    return ball;
  } catch (error) {
    console.error("Simulator error:", error.message);
    return null;
  } finally {
    ballInProgress = false;
  }
};

// -------------------------------------
// START / RECOVER SIMULATOR
// -------------------------------------

const startSimulator = async () => {
  if (simulatorStarted) return;

  try {
    const matchResult = await pool.query(
      `SELECT id, current_innings
       FROM matches
       WHERE id = $1`,
      [MATCH_ID]
    );

    if (matchResult.rowCount === 0) {
      throw new Error("Demo match does not exist");
    }

    // Recover global sequence across every innings.
    const sequenceResult = await pool.query(
      `SELECT COALESCE(MAX(seq), 0) AS sequence
       FROM balls
       WHERE match_id = $1`,
      [MATCH_ID]
    );

    sequence = Number(sequenceResult.rows[0].sequence);

    // Recover the current innings.
    currentInnings = Number(
      matchResult.rows[0].current_innings || 1
    );

    const inningsResult = await pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE is_legal = TRUE) AS legal_balls,
         COUNT(*) FILTER (WHERE is_wicket = TRUE) AS wickets
       FROM balls
       WHERE match_id = $1 AND innings = $2`,
      [MATCH_ID, currentInnings]
    );

    const totalLegalBalls = Number(
      inningsResult.rows[0].legal_balls
    );

    wickets = Number(
      inningsResult.rows[0].wickets
    );

    currentOver = Math.floor(totalLegalBalls / 6);
    legalBalls = totalLegalBalls % 6;

    // Recover pending AI commentary.
    const missingCommentary = await pool.query(
      `SELECT *
       FROM balls
       WHERE match_id = $1
         AND commentary IS NULL
       ORDER BY seq ASC
       LIMIT $2`,
      [MATCH_ID, MAX_COMMENTARY_QUEUE]
    );

    for (const ball of missingCommentary.rows) {
      queueCommentary(ball);
    }

    console.log(
      `Recovered ${missingCommentary.rows.length} pending commentary items.`
    );

    // If the previous process stopped at the end of an innings,
    // start the next one before generating another ball.
    if (
      currentOver >= MAX_OVERS ||
      wickets >= MAX_WICKETS
    ) {
      await startNextInnings();
    } else {
      await pool.query(
        `UPDATE matches
         SET status = 'live'
         WHERE id = $1`,
        [MATCH_ID]
      );
    }

    simulatorStarted = true;

    console.log("--------------------------------");
    console.log("Krikbuzz T20 simulator started");
    console.log(`Global sequence: ${sequence}`);
    console.log(`Current innings: ${currentInnings}`);
    console.log(`Current over: ${currentOver}.${legalBalls}`);
    console.log(`Wickets: ${wickets}`);
    console.log(`Ball interval: ${BALL_INTERVAL}ms`);
    console.log("--------------------------------");

    const runNextBall = async () => {
      if (!simulatorStarted) return;

      await simulateBall();

      if (simulatorStarted) {
        simulationTimer = setTimeout(
          runNextBall,
          BALL_INTERVAL
        );
      }
    };

    simulationTimer = setTimeout(
      runNextBall,
      BALL_INTERVAL
    );
  } catch (error) {
    console.error(
      "Simulator startup error:",
      error.message
    );

    simulatorStarted = false;
  }
};

// -------------------------------------
// STOP SIMULATOR
// -------------------------------------

const stopSimulator = () => {
  simulatorStarted = false;

  if (simulationTimer) {
    clearTimeout(simulationTimer);
    simulationTimer = null;
  }

  console.log("Krikbuzz simulator stopped.");
};

module.exports = {
  startSimulator,
  simulateBall,
  stopSimulator,
};
