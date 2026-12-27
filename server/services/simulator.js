
const { pool } = require("../config/db");
const {
  broadcastBall,
  broadcastCommentary,
} = require("../websocket/websocket");
const { scoreOver } = require("./prediction.service");
const { generateBallCommentary } = require("./ai.service");

const MATCH_ID = "demo";
const INNINGS = 1;
const BALL_INTERVAL = 3000;
const COMMENTARY_INTERVAL = 10000;
const MAX_WICKETS = 9;
const MAX_COMMENTARY_QUEUE = 10;

let sequence = 0;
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

  // Prevent an unlimited backlog if AI is slower than the simulator.
  if (commentaryQueue.length >= MAX_COMMENTARY_QUEUE) {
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

      if (waitTime > 0) {
        await sleep(waitTime);
      }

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

        // Do not retry when Groq has exhausted its quota.
        if (
          message.includes("Rate limit") ||
          message.includes("rate_limit") ||
          message.includes("429") ||
          message.includes("requests per day")
        ) {
          commentaryPaused = true;
          commentaryQueue.length = 0;

          console.log(
            "AI commentary paused because the Groq quota is exhausted."
          );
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
// SIMULATE ONE DELIVERY
// -------------------------------------

const simulateBall = async () => {
  if (ballInProgress) return;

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
    } else if (outcome < 0.11 && wickets < MAX_WICKETS) {
      // Wicket
      isWicket = true;
      wicketType = "bowled";
    } else {
      // Normal delivery
      const options = [0, 0, 1, 1, 1, 2, 2, 3, 4, 4, 6];
      runs = randomItem(options);
    }

    const totalRuns = runs + extras;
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
        INNINGS,
        currentOver,
        ballNumber,
        randomItem(batters),
        randomItem(bowlers),
        runs,
        extras,
        totalRuns,
        isLegal,
        isWicket,
        wicketType,
      ]
    );

    const ball = result.rows[0];

    sequence++;

    if (isLegal) legalBalls++;
    if (isWicket) wickets++;

    // Keep the match on one simulated innings.
    await pool.query(
      `UPDATE matches
       SET current_innings = $1,
           status = 'live'
       WHERE id = $2`,
      [INNINGS, MATCH_ID]
    );

    // Broadcast immediately. Never wait for AI.
    broadcastBall(MATCH_ID, ball);

    // AI commentary runs separately.
    queueCommentary(ball);

    console.log(
      `Innings 1 | Over ${currentOver}.${legalBalls} | ` +
      `${totalRuns} runs | ${wickets} wickets | Seq ${sequence}`
    );

    // Score predictions after six legal deliveries.
    if (legalBalls === 6) {
      const completedOver = currentOver;

      try {
        const scoring = await scoreOver(
          MATCH_ID,
          INNINGS,
          completedOver
        );

        console.log(
          `Over ${completedOver} prediction scoring:`,
          scoring
        );
      } catch (error) {
        console.error("Prediction scoring error:", error.message);
      }

      currentOver++;
      legalBalls = 0;
    }

    // Continuous demo: do not start another innings or stop at 20 overs.
    return ball;
  } catch (error) {
    console.error("Simulator error:", error.message);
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
      `SELECT id
       FROM matches
       WHERE id = $1`,
      [MATCH_ID]
    );

    if (matchResult.rowCount === 0) {
      throw new Error("Demo match does not exist");
    }

    // Recover the global sequence.
    const sequenceResult = await pool.query(
      `SELECT COALESCE(MAX(seq), 0) AS sequence
       FROM balls
       WHERE match_id = $1`,
      [MATCH_ID]
    );

    sequence = Number(sequenceResult.rows[0].sequence);

    // Recover the current single-innings statistics.
    const inningsResult = await pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE is_legal = TRUE) AS legal_balls,
         COUNT(*) FILTER (WHERE is_wicket = TRUE) AS wickets
       FROM balls
       WHERE match_id = $1 AND innings = $2`,
      [MATCH_ID, INNINGS]
    );

    const totalLegalBalls = Number(
      inningsResult.rows[0].legal_balls
    );

    wickets = Math.min(
      Number(inningsResult.rows[0].wickets),
      MAX_WICKETS
    );

    currentOver = Math.floor(totalLegalBalls / 6);
    legalBalls = totalLegalBalls % 6;

    // Force the demo match back to the intended innings.
    await pool.query(
      `UPDATE matches
       SET current_innings = $1,
           status = 'live'
       WHERE id = $2`,
      [INNINGS, MATCH_ID]
    );

    simulatorStarted = true;

    console.log("--------------------------------");
    console.log("Krikbuzz continuous demo started");
    console.log(`Sequence: ${sequence}`);
    console.log(`Innings: ${INNINGS}`);
    console.log(`Over: ${currentOver}.${legalBalls}`);
    console.log("Ball interval: 3 seconds");
    console.log("--------------------------------");

    // Run one delivery at a time, avoiding overlapping database writes.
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
    console.error("Simulator startup error:", error.message);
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
