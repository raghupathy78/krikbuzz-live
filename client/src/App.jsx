
import Auth from "./Auth";
import { useCallback, useEffect, useRef, useState } from "react";
import "./App.css";
import AskMatch from "./AskMatch";
import Predictions from "./Predictions";
import Chat from "./Chat";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";
const RECONNECT_DELAY = 2000;

function App() {
  const [user, setUser] = useState(() => {
    const savedUser = localStorage.getItem("krikbuzz_user");
    return savedUser ? JSON.parse(savedUser) : null;
  });

  const [token, setToken] = useState(
    () => localStorage.getItem("krikbuzz_token") || ""
  );

  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [commentaries, setCommentaries] = useState({});
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const lastSeqRef = useRef(0);

  // =====================================
  // LOGIN
  // =====================================
  const handleLogin = (loggedInUser, loggedInToken) => {
    localStorage.setItem("krikbuzz_user", JSON.stringify(loggedInUser));
    localStorage.setItem("krikbuzz_token", loggedInToken);

    setUser(loggedInUser);
    setToken(loggedInToken);
  };

  // =====================================
  // LOGOUT
  // =====================================
  const handleLogout = () => {
    localStorage.removeItem("krikbuzz_token");
    localStorage.removeItem("krikbuzz_user");

    setToken("");
    setUser(null);
  };

  // =====================================
  // WEBSOCKET CONNECTION
  // =====================================
  const connectWebSocket = useCallback((matchId, cancelledRef) => {
    if (cancelledRef.current) return null;

    const wsUrl = API.replace(/^http/, "ws");

    const socket = new WebSocket(
      `${wsUrl}/ws?matchId=${matchId}&since=${lastSeqRef.current}`
    );

    socket.onopen = () => {
      if (cancelledRef.current) {
        socket.close();
        return;
      }

      setConnected(true);

      console.log(
        "WebSocket connected. Resuming from sequence:",
        lastSeqRef.current
      );
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.type === "ball") {
          const seq = Number(data.seq);

          if (!Number.isSafeInteger(seq) || seq < 1) return;

          setBalls((previous) => {
            if (
              previous.some(
                (ball) => Number(ball.seq) === seq
              )
            ) {
              return previous;
            }

            const updated = [...previous, data].sort(
              (a, b) => Number(a.seq) - Number(b.seq)
            );

            lastSeqRef.current = Math.max(
              lastSeqRef.current,
              seq
            );

            return updated;
          });

          // Keep the selected innings in sync with incoming deliveries.
          if (Number(data.innings) > 0) {
            setMatch((previous) => {
              if (!previous) return previous;

              return {
                ...previous,
                current_innings: Math.max(
                  Number(previous.current_innings || 1),
                  Number(data.innings)
                ),
              };
            });
          }
        }

        if (data.type === "commentary") {
          setCommentaries((previous) => ({
            ...previous,
            [data.seq]: data.commentary,
          }));
        }
      } catch (err) {
        console.error("WebSocket message error:", err);
      }
    };

    socket.onclose = () => {
      setConnected(false);
    };

    socket.onerror = (err) => {
      console.error("WebSocket error:", err);
      setConnected(false);
      socket.close();
    };

    return socket;
  }, []);

  // =====================================
  // LOAD MATCH AND START LIVE CONNECTION
  // =====================================
  useEffect(() => {
    let socket = null;
    let reconnectTimer = null;
    let cancelled = false;

    const cancelledRef = {
      get current() {
        return cancelled;
      },
    };

    let selectedMatchId = null;

    const scheduleReconnect = () => {
      if (cancelled || !selectedMatchId) return;

      clearTimeout(reconnectTimer);

      reconnectTimer = setTimeout(() => {
        if (cancelled) return;

        console.log(
          "Reconnecting WebSocket from sequence:",
          lastSeqRef.current
        );

        socket = connectWebSocket(
          selectedMatchId,
          cancelledRef
        );
      }, RECONNECT_DELAY);
    };

    const startLiveMatch = async () => {
      try {
        const matchResponse = await fetch(`${API}/api/matches`);

        if (!matchResponse.ok) {
          throw new Error("Unable to load matches");
        }

        const matchData = await matchResponse.json();

        if (cancelled) return;

        const selectedMatch =
          matchData.matches.find((item) => item.id === "demo") ||
          matchData.matches[0];

        if (!selectedMatch) {
          throw new Error("No match available");
        }

        selectedMatchId = selectedMatch.id;

        setMatch(selectedMatch);

        const ballResponse = await fetch(
          `${API}/api/matches/${selectedMatch.id}/balls?since=0`
        );

        if (!ballResponse.ok) {
          throw new Error("Unable to load ball history");
        }

        const ballData = await ballResponse.json();

        if (cancelled) return;

        const history = ballData.balls || [];

        setBalls(history);

        const latestInnings = history.reduce(
          (max, ball) => Math.max(max, Number(ball.innings) || 1),
          Number(selectedMatch.current_innings || 1)
        );

        if (latestInnings !== Number(selectedMatch.current_innings || 1)) {
          setMatch((previous) =>
            previous
              ? { ...previous, current_innings: latestInnings }
              : previous
          );
        }

        lastSeqRef.current = history.reduce(
          (max, ball) =>
            Math.max(max, Number(ball.seq) || 0),
          0
        );

        socket = connectWebSocket(
          selectedMatch.id,
          cancelledRef
        );

        const monitorSocket = () => {
          if (cancelled || !socket) return;

          if (
            socket.readyState === WebSocket.CLOSED ||
            socket.readyState === WebSocket.CLOSING
          ) {
            scheduleReconnect();
            return;
          }

          socket.addEventListener(
            "close",
            scheduleReconnect,
            { once: true }
          );
        };

        monitorSocket();

      } catch (err) {
        if (!cancelled) {
          console.error("Match loading error:", err);
          setError(err.message);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    startLiveMatch();

    return () => {
      cancelled = true;

      clearTimeout(reconnectTimer);

      if (socket) {
        socket.close();
      }
    };
  }, [connectWebSocket]);

  // =====================================
  // SCOREBOARD CALCULATIONS
  // =====================================
  // Use the latest innings present in the match record or ball feed.
  const currentInnings = Math.max(
    Number(match?.current_innings || 1),
    balls.reduce(
      (max, ball) => Math.max(max, Number(ball.innings) || 1),
      1
    )
  );

  const currentInningsBalls = balls.filter(
    (ball) => Number(ball.innings) === currentInnings
  );

  const totalRuns = currentInningsBalls.reduce(
    (sum, ball) => sum + Number(ball.total_runs || 0),
    0
  );

  const wickets = currentInningsBalls.filter(
    (ball) => ball.is_wicket === true
  ).length;

  const legalBalls = currentInningsBalls.filter(
    (ball) => ball.is_legal === true
  ).length;

  const overs = `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;

  const runRate =
    legalBalls > 0
      ? ((totalRuns / legalBalls) * 6).toFixed(2)
      : "0.00";

  const recentBalls = currentInningsBalls.slice(-12).reverse();

  // =====================================
  // LATEST AI COMMENTARY
  // =====================================
  const latestCommentary = [...currentInningsBalls]
    .reverse()
    .map((ball) => ({
      seq: ball.seq,
      text: commentaries[ball.seq] || ball.commentary,
    }))
    .find((item) => item.text);

  // =====================================
  // AUTHENTICATION SCREEN
  // =====================================
  if (!token || !user) {
    return <Auth onLogin={handleLogin} />;
  }

  if (loading) {
    return (
      <main className="loading">
        Loading Krikbuzz Live...
      </main>
    );
  }

  if (error) {
    return (
      <main className="loading error">
        {error}
        <button onClick={() => window.location.reload()}>
          Retry
        </button>
      </main>
    );
  }

  if (!match) {
    return (
      <main className="loading">
        No match available.
      </main>
    );
  }

  // =====================================
  // MAIN DASHBOARD
  // =====================================
  return (
    <div className="app">
      <header className="navbar">
        <a className="brand" href="/">
          <span className="brand-icon">K</span>
          KRIKBUZZ <span>LIVE</span>
        </a>

        <div className="navbar-right">
          <div className="live-status">
            <span className="live-dot" />

            {connected
              ? "CONNECTED"
              : "RECONNECTING"}
          </div>

          <span className="user-name">
            Hi, {user.name}
          </span>

          <button
            className="logout-btn"
            onClick={handleLogout}
          >
            Logout
          </button>
        </div>
      </header>

      <main className="dashboard">

        {/* WELCOME */}
        <section className="welcome">
          <div>
            <p className="eyebrow">
              CRICKET MATCH CENTRE
            </p>

            <h1>
              Live Cricket. <span>Real Excitement.</span>
            </h1>

            <p className="subheading">
              Follow every delivery with AI-powered insights.
            </p>
          </div>

          <div className="live-tag">
            ● {match.status === "completed" ? "MATCH COMPLETED" : "LIVE MATCH"}
          </div>
        </section>

        {/* SCORECARD */}
        <section className="score-card">
          <div className="match-heading">
            <span>INTERNATIONAL CRICKET</span>
            <span>
              INNINGS {currentInnings}
            </span>
          </div>

          <div className="teams">
            <div className="team">
              <div className="team-icon">🏏</div>
              <h2>{match.team_a}</h2>
              <p>Batting team</p>
            </div>

            <div className="score">
              <h2>{totalRuns}/{wickets}</h2>
              <p>{overs} Overs</p>
              <span>Run Rate {runRate}</span>
            </div>

            <div className="team">
              <div className="team-icon">🏏</div>
              <h2>{match.team_b}</h2>
              <p>Opponent</p>
            </div>
          </div>

          <div className="score-footer">
            <span>
              STATUS: {match.status?.toUpperCase()}
            </span>
            <span>DEMO LIVE MATCH</span>
          </div>
        </section>

        {/* MATCH STATISTICS */}
        <section className="stats-grid">
          <div className="stat-card">
            <span>TOTAL RUNS</span>
            <strong>{totalRuns}</strong>
          </div>

          <div className="stat-card">
            <span>WICKETS</span>
            <strong>{wickets}</strong>
          </div>

          <div className="stat-card">
            <span>OVERS</span>
            <strong>{overs}</strong>
          </div>

          <div className="stat-card">
            <span>RUN RATE</span>
            <strong>{runRate}</strong>
          </div>
        </section>

        {/* BALL FEED AND AI COMMENTARY */}
        <section className="content-grid">
          <div className="panel">
            <div className="panel-heading">
              <h2>Ball by Ball</h2>
              <span>RECENT DELIVERIES</span>
            </div>

            <div className="ball-list">
              {recentBalls.length === 0 ? (
                <p className="empty">
                  Waiting for the first delivery...
                </p>
              ) : (
                recentBalls.map((ball) => (
                  <div
                    className="ball-row"
                    key={ball.seq}
                  >
                    <span className="ball-number">
                      #{ball.seq}
                    </span>

                    <span
                      className={`ball-value ${
                        ball.is_wicket
                          ? "wicket"
                          : Number(ball.total_runs) >= 4
                            ? "boundary"
                            : ""
                      }`}
                    >
                      {ball.is_wicket
                        ? "W"
                        : Number(ball.total_runs) === 0
                          ? "•"
                          : ball.total_runs}
                    </span>

                    <span className="ball-description">
                      {ball.is_wicket
                        ? "Wicket!"
                        : `${ball.total_runs} run(s)`}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="panel ai-panel">
            <div className="panel-heading">
              <h2>AI Commentary</h2>
              <span className="ai-label">
                ✦ GROQ AI
              </span>
            </div>

            {latestCommentary ? (
              <>
                <div className="ai-symbol">✦</div>

                <p className="commentary">
                  {latestCommentary.text}
                </p>

                <span className="commentary-seq">
                  BALL #{latestCommentary.seq}
                </span>
              </>
            ) : (
              <p className="empty">
                AI commentary is loading...
              </p>
            )}
          </div>
        </section>

        {/* ASK THE MATCH */}
        <AskMatch
          token={token}
          matchId={match.id}
        />

        {/* FAN CHAT */}
        <Chat
        token={token}
        matchId={match?.id || "demo"}
        user={user}
        />

        {/* FAN PREDICTIONS */}
        <Predictions
          token={token}
          matchId={match.id}
          innings={currentInnings}
          status={match.status || "upcoming"}
        />

        {/* FOOTER */}
        <footer className="footer">
          KRIKBUZZ LIVE · REAL-TIME CRICKET EXPERIENCE
        </footer>

      </main>
    </div>
  );
}

export default App;
