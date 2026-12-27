
import { useCallback, useEffect, useState } from "react";
import "./Predictions.css";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";

const buckets = ["0-5", "6-10", "11+"];

function Predictions({
  token,
  matchId = "demo",
  innings = 1,
  status = "upcoming",
}) {
  const [over, setOver] = useState(null);
  const [selectedBucket, setSelectedBucket] = useState("");
  const [myPrediction, setMyPrediction] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const isCompleted = status === "completed";

  const headers = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };

  const loadData = useCallback(async () => {
    try {
      setError("");

      const [ballsResponse, leaderboardResponse] = await Promise.all([
        fetch(`${API}/api/matches/${matchId}/balls?since=0`),
        fetch(`${API}/api/matches/${matchId}/leaderboard`),
      ]);

      if (!ballsResponse.ok || !leaderboardResponse.ok) {
        throw new Error("Unable to load prediction data");
      }

      const ballsData = await ballsResponse.json();
      const leaderboardData = await leaderboardResponse.json();

      const balls = ballsData.balls || [];

      const inningsBalls = balls.filter(
        (ball) => Number(ball.innings) === Number(innings)
      );

      const latestOver = inningsBalls.reduce(
        (max, ball) => Math.max(max, Number(ball.over_number)),
        -1
      );

      const nextOver = latestOver + 1;

      setOver(nextOver);
      setLeaderboard(leaderboardData.leaderboard || []);

      if (!isCompleted) {
        const myResponse = await fetch(
          `${API}/api/matches/${matchId}/predictions/mine?innings=${innings}&over=${nextOver}`,
          { headers }
        );

        if (!myResponse.ok) {
          throw new Error("Unable to check your existing prediction");
        }

        const myData = await myResponse.json();
        setMyPrediction(myData.prediction || null);
      } else {
        setMyPrediction(null);
      }

    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [matchId, innings, token, isCompleted]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const submitPrediction = async () => {
    if (
      !selectedBucket ||
      over === null ||
      myPrediction ||
      isCompleted
    ) {
      return;
    }

    setSubmitting(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch(
        `${API}/api/matches/${matchId}/predictions`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            innings,
            over,
            bucket: selectedBucket,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        if (response.status === 409) {
          await loadData();
        }

        throw new Error(data.error || "Prediction submission failed");
      }

      setMessage("Prediction submitted successfully!");
      setSelectedBucket("");
      setMyPrediction(data.prediction);

      await loadData();

    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <section className="prediction-panel">
        Loading predictions...
      </section>
    );
  }

  return (
    <section className="prediction-panel">

      {isCompleted ? (
        <div className="prediction-heading">
          <div>
            <span className="prediction-eyebrow">
              🏆 FAN CHALLENGE
            </span>

            <h2>Match Completed</h2>

            <p>
              This match has ended. Predictions are now closed.
            </p>
          </div>

          <span className="prediction-over">
            COMPLETED
          </span>
        </div>
      ) : (
        <>
          <div className="prediction-heading">
            <div>
              <span className="prediction-eyebrow">
                🏆 FAN CHALLENGE
              </span>

              <h2>Predict the Next Over</h2>

              <p>Choose how many runs will be scored.</p>
            </div>

            <span className="prediction-over">
              OVER {over !== null ? over : "--"}
            </span>
          </div>

          <div className="prediction-options">
            {buckets.map((bucket) => (
              <button
                key={bucket}
                type="button"
                disabled={!!myPrediction || submitting}
                className={`prediction-option ${
                  selectedBucket === bucket ? "selected" : ""
                }`}
                onClick={() => setSelectedBucket(bucket)}
              >
                <strong>{bucket}</strong>
                <span>Runs</span>
              </button>
            ))}
          </div>

          <button
            className="prediction-submit"
            onClick={submitPrediction}
            disabled={
              !selectedBucket ||
              submitting ||
              over === null ||
              !!myPrediction
            }
          >
            {submitting
              ? "Submitting..."
              : myPrediction
                ? "Prediction Locked"
                : "Submit Prediction →"}
          </button>

          {myPrediction && (
            <p className="prediction-message">
              Your prediction: {myPrediction.bucket} runs for Over{" "}
              {myPrediction.over_number}.
            </p>
          )}

          {message && (
            <p className="prediction-message">{message}</p>
          )}
        </>
      )}

      {error && (
        <p className="prediction-error">{error}</p>
      )}

      <div className="leaderboard">
        <div className="leaderboard-heading">
          <h3>🏅 Leaderboard</h3>
          <span>TOP FANS</span>
        </div>

        {leaderboard.length === 0 ? (
          <p className="prediction-empty">
            No scores yet. Be the first!
          </p>
        ) : (
          leaderboard.map((player, index) => (
            <div
              className="leaderboard-row"
              key={player.user_id || index}
            >
              <span className="leaderboard-rank">
                #{player.rank || index + 1}
              </span>

              <strong>{player.name || "Fan"}</strong>

              <span className="leaderboard-points">
                {player.points ?? player.total_points ?? 0} pts
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

export default Predictions;
