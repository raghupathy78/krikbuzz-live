
const { Pool } = require("pg");
require("dotenv").config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false,
  },
});

pool.on("connect", () => {
  console.log("PostgreSQL connection established!");
});

pool.on("error", (error) => {
  console.error("Unexpected database error:", error.message);
});

const testConnection = async () => {
  try {
    const result = await pool.query("SELECT NOW() AS current_time");

    console.log("Database connected successfully!");
    console.log("Database time:", result.rows[0].current_time);

    return true;
  } catch (error) {
    console.error("Database connection failed:", error.message);
    return false;
  }
};

module.exports = { pool, testConnection };
