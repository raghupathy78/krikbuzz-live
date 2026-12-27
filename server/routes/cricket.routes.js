
const express = require("express");
const router = express.Router();

const {
  getIPLFixtures,
  getLiveCricketMatches,
} = require("../services/cricketApi.service");

// GET IPL fixtures by date
router.get("/ipl", async (req, res) => {
  try {
    const date =
      req.query.date || new Date().toISOString().slice(0, 10);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({
        error: "Date must use YYYY-MM-DD format",
      });
    }

    const data = await getIPLFixtures(date);

    res.json({
      source: "SportScore",
      competition: "Indian Premier League",
      fixtures: data,
    });
  } catch (error) {
    console.error("IPL API error:", error.message);
    res.status(502).json({
      error: "Unable to fetch IPL fixtures",
    });
  }
});

// GET all currently live cricket matches
router.get("/live", async (req, res) => {
  try {
    const data = await getLiveCricketMatches();

    res.json({
      source: "SportScore",
      matches: data,
    });
  } catch (error) {
    console.error("Live cricket API error:", error.message);
    res.status(502).json({
      error: "Unable to fetch live cricket matches",
    });
  }
});

module.exports = router;
