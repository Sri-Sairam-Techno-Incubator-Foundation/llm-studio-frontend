
import { useState } from "react";
import "./App.css";

const API_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"
).replace(/\/+$/, "");

function App() {
  const [mode, setMode] = useState("chat");
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [systemPrompt, setSystemPrompt] = useState(
    "You are a helpful AI assistant."
  );
  const [loading, setLoading] = useState(false);
  const [provider, setProvider] = useState("");
  const [model, setModel] = useState("");
  const [error, setError] = useState("");
  const [extractResult, setExtractResult] = useState(null);

  async function sendMessage(e) {
    e.preventDefault();

    const message = input.trim();
    if (!message || loading) return;

    setError("");
    setInput("");
    setLoading(true);

    const assistantId = crypto.randomUUID();

    setMessages((previous) => [
      ...previous,
      { role: "user", content: message },
      { id: assistantId, role: "assistant", content: "" },
    ]);

    try {
      const response = await fetch(`${API_URL}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          system_prompt: systemPrompt,
        }),
      });

      if (!response.ok) {
        throw new Error(`Backend returned HTTP ${response.status}`);
      }

      if (!response.body) {
        throw new Error("Streaming response is unavailable.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      function processEvent(rawEvent) {
        const dataLine = rawEvent
          .split(/\r?\n/)
          .find((line) => line.startsWith("data:"));

        if (!dataLine) return;

        const rawData = dataLine.slice(5).trim();
        if (!rawData || rawData === "[DONE]") return;

        let event;

        try {
          event = JSON.parse(rawData);
        } catch {
          return;
        }

        if (event.provider) setProvider(event.provider);
        if (event.model) setModel(event.model);

        if (typeof event.token === "string") {
          setMessages((previous) =>
            previous.map((item) =>
              item.id === assistantId
                ? { ...item, content: item.content + event.token }
                : item
            )
          );
        }

        if (event.error) {
          throw new Error(event.error);
        }

        if (event.type === "error" || event.event === "error") {
          throw new Error(event.message || "The model request failed.");
        }
      }

      while (true) {
        const { value, done } = await reader.read();

        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        const events = buffer.split(/\r?\n\r?\n/);
        buffer = events.pop() || "";

        for (const rawEvent of events) {
          processEvent(rawEvent);
        }
      }

      buffer += decoder.decode();

      if (buffer.trim()) {
        processEvent(buffer);
      }

    } catch (err) {
      setError(err.message || "Something went wrong.");

      setMessages((previous) =>
        previous.filter(
          (item) => item.id !== assistantId || item.content
        )
      );
    } finally {
      setLoading(false);
    }
  }

  async function extractInformation(e) {
    e.preventDefault();

    const text = input.trim();
    if (!text || loading) return;

    setLoading(true);
    setError("");
    setExtractResult(null);

    try {
      const response = await fetch(`${API_URL}/extract`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.detail || `Backend returned HTTP ${response.status}`
        );
      }

      setExtractResult(result);
      if (result.provider) setProvider(result.provider);
      if (result.model) setModel(result.model);
      setInput("");

    } catch (err) {
      setError(err.message || "Extraction failed.");
    } finally {
      setLoading(false);
    }
  }

  function clearChat() {
    setMessages([]);
    setProvider("");
    setModel("");
    setError("");
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">✦</div>
          <div>
            <h2>LLM Studio</h2>
            <span>Multi-provider AI platform</span>
          </div>
        </div>

        <div className="sidebar-label">WORKSPACE</div>

        <button
          className={`nav-item ${mode === "chat" ? "active" : ""}`}
          onClick={() => setMode("chat")}
        >
          <span>◈</span> AI Chat
        </button>

        <button
          className={`nav-item ${mode === "extract" ? "active" : ""}`}
          onClick={() => setMode("extract")}
        >
          <span>⌘</span> Data Extraction
        </button>

        <div className="sidebar-bottom">
          <div className="connection">
            <span className="status-dot"></span>
            Backend configured
          </div>
          <p>Powered by FastAPI and multiple LLM providers</p>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <span className="eyebrow">AI WORKSPACE</span>
            <h1>{mode === "chat" ? "AI Assistant" : "Structured Extraction"}</h1>
          </div>

          <button className="clear-button" onClick={clearChat}>
            Clear chat
          </button>
        </header>

        <section className="workspace">
          {mode === "chat" ? (
            <>
              <div className="prompt-settings">
                <label htmlFor="systemPrompt">System prompt</label>
                <input
                  id="systemPrompt"
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  placeholder="Customize assistant behavior..."
                />
              </div>

              <div className="messages">
                {messages.length === 0 && (
                  <div className="welcome">
                    <div className="welcome-icon">✦</div>
                    <h2>What can I help you with?</h2>
                    <p>
                      Ask a question and watch the AI response stream
                      in real time.
                    </p>
                    <div className="suggestions">
                      {[
                        "Explain artificial intelligence",
                        "What is machine learning?",
                        "Explain REST APIs",
                      ].map((suggestion) => (
                        <button
                          key={suggestion}
                          onClick={() => setInput(suggestion)}
                        >
                          {suggestion} →
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((message, index) => (
                  <div
                    key={message.id || index}
                    className={`message ${message.role}`}
                  >
                    <div className="avatar">
                      {message.role === "user" ? "Y" : "✦"}
                    </div>
                    <div className="message-content">
                      <span className="message-role">
                        {message.role === "user" ? "You" : "AI Assistant"}
                      </span>
                      <p>
                        {message.content ||
                          (loading && message.role === "assistant"
                            ? "Thinking..."
                            : "")}
                      </p>
                    </div>
                  </div>
                ))}

                {error && <div className="error">{error}</div>}
              </div>

              <form className="input-area" onSubmit={sendMessage}>
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Message your AI assistant..."
                  rows="2"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage(e);
                    }
                  }}
                />
                <div className="input-footer">
                  <span>Enter to send · Shift + Enter for new line</span>
                  <button
                    type="submit"
                    disabled={loading || !input.trim()}
                  >
                    {loading ? "Sending..." : "Send ↑"}
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="extract-panel">
              <div className="extract-heading">
                <div className="welcome-icon">⌘</div>
                <h2>Extract structured information</h2>
                <p>
                  Convert unstructured text into structured JSON
                  using your LLM backend.
                </p>
              </div>

              <form onSubmit={extractInformation}>
                <label htmlFor="extractInput">Input text</label>
                <textarea
                  id="extractInput"
                  rows="7"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Example: John purchased a laptop for USD 1200 on 2026-12-01."
                />
                <button
                  type="submit"
                  disabled={loading || !input.trim()}
                >
                  {loading ? "Extracting..." : "Extract information"}
                </button>
              </form>

              {error && <div className="error">{error}</div>}

              {extractResult && (
                <div className="result">
                  <h3>Extraction result</h3>
                  <pre>{JSON.stringify(extractResult, null, 2)}</pre>
                </div>
              )}
            </div>
          )}
        </section>

        <footer className="footer">
          <span>
            {provider
              ? `Provider: ${provider}${model ? ` · ${model}` : ""}`
              : "Multi-provider LLM backend"}
          </span>
          <span>LLM Studio · AI Internship Project</span>
        </footer>
      </main>
    </div>
  );
}

export default App;
