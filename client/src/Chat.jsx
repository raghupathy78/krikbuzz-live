
import { useCallback, useEffect, useRef, useState } from "react";
import "./Chat.css";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";

function Chat({ token, matchId = "demo", user }) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);

  const socketRef = useRef(null);
  const bottomRef = useRef(null);

  const addMessage = useCallback((message) => {
    if (!message?.id) return;

    setMessages((previous) => {
      if (previous.some((item) => item.id === message.id)) {
        return previous;
      }

      return [...previous, message].slice(-50);
    });
  }, []);

  // Load recent messages
  useEffect(() => {
    let cancelled = false;

    const loadMessages = async () => {
      try {
        const response = await fetch(
          `${API}/api/matches/${matchId}/chat`
        );

        if (!response.ok) {
          throw new Error("Unable to load chat messages");
        }

        const data = await response.json();

        if (!cancelled) {
          setMessages(data.messages || []);
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadMessages();

    return () => {
      cancelled = true;
    };
  }, [matchId]);

  // Connect to WebSocket for real-time chat
  useEffect(() => {
    const wsUrl = API.replace(/^http/, "ws");

    const socket = new WebSocket(
      `${wsUrl}/ws?matchId=${encodeURIComponent(matchId)}&since=0`
    );

    socketRef.current = socket;

    socket.onopen = () => setConnected(true);

    socket.onclose = () => setConnected(false);

    socket.onerror = () => setConnected(false);

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.type === "chat") {
          addMessage(data.chat);
        }
      } catch (err) {
        console.error("Invalid WebSocket message:", err);
      }
    };

    return () => {
      socket.close();
      socketRef.current = null;
    };
  }, [matchId, addMessage]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async (event) => {
    event.preventDefault();

    const messageText = text.trim();

    if (!messageText || sending || !token) return;

    setSending(true);
    setError("");

    try {
      const response = await fetch(
        `${API}/api/matches/${matchId}/chat`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ text: messageText }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to send message");
      }

      addMessage({
        ...data.chat,
        user_name: user?.name || "You",
      });

      setText("");
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="chat-panel">
      <div className="chat-heading">
        <div>
          <span className="chat-eyebrow">FAN ZONE</span>
          <h2>Live Fan Chat</h2>
        </div>

        <span className={`chat-connection ${connected ? "online" : ""}`}>
          {connected ? "● CONNECTED" : "○ CONNECTING"}
        </span>
      </div>

      <div
        className="chat-messages"
        aria-live="polite"
        aria-label="Recent fan messages"
      >
        {loading ? (
          <p className="chat-empty">Loading messages...</p>
        ) : messages.length === 0 ? (
          <p className="chat-empty">
            No messages yet. Start the conversation!
          </p>
        ) : (
          messages.map((message) => (
            <article className="chat-message" key={message.id}>
              <div className="chat-avatar">
                {(message.user_name || "F").charAt(0).toUpperCase()}
              </div>

              <div className="chat-message-content">
                <strong>{message.user_name || "Fan"}</strong>
                <p>{message.text}</p>
              </div>
            </article>
          ))
        )}

        <div ref={bottomRef} />
      </div>

      <form className="chat-form" onSubmit={sendMessage}>
        <label className="chat-sr-only" htmlFor="fan-chat-input">
          Write a chat message
        </label>

        <input
          id="fan-chat-input"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Share your thoughts..."
          maxLength={500}
          disabled={sending}
        />

        <button
          type="submit"
          disabled={!text.trim() || sending}
        >
          {sending ? "Sending..." : "Send"}
        </button>
      </form>

      <p className="chat-hint">
        Messages are moderated by AI. Maximum 5 messages per 10 seconds.
      </p>

      {error && (
        <p className="chat-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

export default Chat;
