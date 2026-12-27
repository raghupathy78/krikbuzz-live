
import { useState } from "react";
import "./AskMatch.css";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";

function AskMatch({ token, matchId = "demo" }) {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);

  const askQuestion = async (event) => {
    event.preventDefault();

    if (!question.trim() || loading) return;

    const currentQuestion = question.trim();

    setMessages((previous) => [
      ...previous,
      { type: "user", text: currentQuestion },
    ]);

    setQuestion("");
    setLoading(true);

    try {
      const response = await fetch(
        `${API}/api/matches/${matchId}/ask`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ question: currentQuestion }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to get an answer");
      }

      setMessages((previous) => [
        ...previous,
        { type: "ai", text: data.answer },
      ]);
    } catch (error) {
      setMessages((previous) => [
        ...previous,
        { type: "error", text: error.message },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="ask-panel">
      <div className="ask-heading">
        <div>
          <span>✦ GROQ POWERED</span>
          <h2>Ask the Match</h2>
          <p>Your AI cricket assistant</p>
        </div>
        <div className="ask-icon">✦</div>
      </div>

      <div className="ask-suggestions">
        {[
          "What is the current score?",
          "Who scored the most runs?",
          "What is the current run rate?",
        ].map((item) => (
          <button
            type="button"
            key={item}
            onClick={() => setQuestion(item)}
          >
            {item}
          </button>
        ))}
      </div>

      <div className="ask-messages" aria-live="polite">
        {messages.length === 0 && (
          <p className="ask-empty">
            Ask anything about the current match.
          </p>
        )}

        {messages.map((message, index) => (
          <div className={`ask-message ${message.type}`} key={index}>
            <strong>
              {message.type === "user"
                ? "You"
                : message.type === "ai"
                  ? "Krikbuzz AI"
                  : "Notice"}
            </strong>
            <p>{message.text}</p>
          </div>
        ))}

        {loading && (
          <p className="ask-loading">Krikbuzz AI is thinking...</p>
        )}
      </div>

      <form className="ask-form" onSubmit={askQuestion}>
        <input
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Ask about this match..."
          maxLength={500}
          aria-label="Ask a question about the match"
        />
        <button type="submit" disabled={loading || !question.trim()}>
          Ask →
        </button>
      </form>
    </section>
  );
}

export default AskMatch;
