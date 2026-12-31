import { useEffect, useRef, useState } from "react";
import { API_BASE } from "../utils/format";

const STARTER_PROMPTS = [
  "tera naam kya hai",
  "kaise ho bhai",
  "500 crore club loading😅😅😂",
  "Ye bhosdi vale fir love ka bol kr army valo ko bura bta denge ...",
  "movie ekdam bakwas thi paisa barbaad",
  "Pearl Harbour from meesho",
  "Alia is looking horrible in those hairstyle but will watch if i get to see a better bond between vicky and ranbir",
  "I'M SEATED THIS LOOOKS FABBBBBB ❤❤❤❤",
  "Look at her 🍑",
  "Love this peach smoothie 🍑",
];

function SentimentBadge({ sentiment }) {
  const cls =
    sentiment === "Positive"
      ? "bg-emerald-50 text-emerald-800 border-blue-800"
      : sentiment === "Negative"
        ? "bg-red-50 text-red-800 border-blue-800"
        : sentiment === "Mixed"
          ? "bg-amber-50 text-amber-800 border-blue-800"
          : "bg-[#f5f2ec] text-slate-800 border-blue-800";
  return (
    <span className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${cls}`}>
      {sentiment}
    </span>
  );
}

export default function BatmanChatPage() {
  const [status, setStatus] = useState(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      reply:
        "Namaste! Main **Batman** hoon — tumhara 100% pure offline Hinglish & Social-Media Intelligence AI (zero Groq, zero Ollama). Kuch bhi Hinglish, Hindi, slang ya emoji mein type karo — jaise `tera naam kya hai` — main matlab, English translation, word-by-word decode aur full sentiment analysis turant dikhaunga.",
      englishMeaning: "Welcome message from Batman AI (100% Offline Mode)",
      wordBreakdown: [],
      analysis: null,
    },
  ]);

  const endRef = useRef(null);

  useEffect(() => {
    fetch(`${API_BASE}/api/batman`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => data && setStatus(data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  async function sendMessage(textToSend) {
    const text = String(textToSend ?? input).trim();
    if (!text || sending) return;

    setInput("");
    setMessages((prev) => [...prev, { role: "user", text }]);
    setSending(true);

    try {
      const res = await fetch(`${API_BASE}/api/batman/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to talk to Batman");
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          reply: data.reply,
          englishMeaning: data.englishMeaning,
          wordBreakdown: data.wordBreakdown || [],
          analysis: data.analysis || null,
          engine: data.engine,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          reply: `Error: ${err.message}. Make sure the backend server is running.`,
          englishMeaning: "",
          wordBreakdown: [],
          analysis: null,
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }

  function renderBold(text = "") {
    const parts = String(text).split(/(\*\*[^*]+\*\*)/g);
    return parts.map((p, i) =>
      p.startsWith("**") && p.endsWith("**") ? (
        <strong key={i} className="font-semibold text-slate-900">
          {p.slice(2, -2)}
        </strong>
      ) : (
        <span key={i}>{p}</span>
      )
    );
  }

  const pyAcc = status?.stats?.estimatedAccuracy;
  const pySize = status?.stats?.modelSizeMB;

  return (
    <div className="flex flex-col h-[calc(100vh-140px)] min-h-[540px] max-w-4xl mx-auto corp-card rounded-lg overflow-hidden">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-800 bg-[#f5f2ec] px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md border border-blue-800 bg-blue-800 text-white text-xs font-bold">
            B
          </div>
          <div>
            <div className="text-xs font-bold text-blue-800 flex items-center gap-2">
              Batman AI · Hinglish &amp; Social Listening Chat
              <span className="inline-flex items-center gap-1 rounded border border-blue-800 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                100% Offline
              </span>
            </div>
            <div className="text-[10px] text-slate-600">
              {pyAcc
                ? `Python Soft-Voting Ensemble (LinearSVC + LogReg + ComplementNB) · ${pyAcc}% Val Acc · ${pySize || 8.57} MB`
                : "Pure Offline Hinglish Brain + Emoji Intelligence"}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            setMessages((prev) => prev.slice(0, 1))
          }
          className="btn-secondary rounded-md px-2.5 py-1 text-[11px] cursor-pointer"
        >
          Clear Chat
        </button>
      </div>

      {/* Chat Messages Area */}
      <div className="flex-1 overflow-y-auto bg-[#faf8f5] px-4 py-4 space-y-4">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
          >
            {m.role === "user" ? (
              <div className="max-w-[78%] rounded-lg border border-blue-800 bg-blue-800 px-3.5 py-2.5 text-xs text-white leading-relaxed">
                {m.text}
              </div>
            ) : (
              <div className="max-w-[88%] rounded-lg border border-blue-800 bg-[#fefdfb] p-3.5 text-xs text-slate-800 space-y-2.5">
                {/* Conversational Reply */}
                <p className="leading-relaxed text-slate-900">{renderBold(m.reply)}</p>

                {/* English Meaning Callout */}
                {m.englishMeaning && idx > 0 && (
                  <div className="rounded-md border border-blue-800 bg-blue-50/70 px-3 py-2 text-[11px]">
                    <span className="font-semibold text-blue-900">Meaning (English): </span>
                    <span className="text-slate-900">{m.englishMeaning}</span>
                  </div>
                )}

                {/* Live Analysis Strip */}
                {m.analysis && (
                  <div className="rounded-md border border-blue-800 bg-[#faf8f5] p-2.5 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <SentimentBadge sentiment={m.analysis.sentiment} />
                      <span className="rounded border border-blue-800 bg-[#fefdfb] px-2 py-0.5 text-[10px] font-medium text-slate-700">
                        Conf: {Math.round((m.analysis.confidence || 0) * 100)}%
                      </span>
                      <span className="rounded border border-blue-800 bg-[#fefdfb] px-2 py-0.5 text-[10px] font-medium capitalize text-slate-700">
                        {m.analysis.emotion} · {m.analysis.intent}
                      </span>
                      <span
                        className={`rounded border border-blue-800 px-2 py-0.5 text-[10px] font-semibold ${
                          m.analysis.toxicity === "High"
                            ? "bg-red-100 text-red-800"
                            : m.analysis.toxicity === "Mild"
                              ? "bg-amber-50 text-amber-800"
                              : "bg-[#fefdfb] text-slate-600"
                        }`}
                      >
                        Toxicity: {m.analysis.toxicity}
                      </span>
                      {m.analysis.sarcasm === "Yes" && (
                        <span className="rounded border border-blue-800 bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                          Sarcastic
                        </span>
                      )}
                    </div>
                    {m.analysis.reason && (
                      <div className="text-[11px] text-slate-700 leading-snug">
                        <span className="font-semibold text-slate-900">Analyst Note: </span>
                        {m.analysis.reason}
                      </div>
                    )}
                    {m.analysis.topics?.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {m.analysis.topics.map((t, ti) => (
                          <span
                            key={ti}
                            className="rounded border border-blue-800 bg-blue-50 px-1.5 py-0.5 text-[10px] text-blue-800"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Word-by-Word Hinglish / Emoji Decoder */}
                {m.wordBreakdown?.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      Word / Emoji Breakdown
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {m.wordBreakdown.map((wb, wi) => (
                        <span
                          key={wi}
                          className="rounded border border-blue-800 bg-[#f5f2ec] px-2 py-0.5 text-[10px] text-slate-800"
                        >
                          <strong className="text-blue-800">{wb.word}</strong> → {wb.meaning}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}

        {sending && (
          <div className="flex justify-start">
            <div className="rounded-lg border border-blue-800 bg-[#fefdfb] px-3.5 py-2.5 text-xs text-slate-600 flex items-center gap-2">
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-blue-800 border-t-transparent" />
              Batman is decoding Hinglish &amp; running ML ensemble...
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Starter Prompt Pills */}
      {messages.length <= 2 && (
        <div className="border-t border-blue-800 bg-[#f5f2ec] px-4 py-2 flex flex-wrap gap-1.5">
          {STARTER_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => sendMessage(p)}
              className="rounded border border-blue-800 bg-[#fefdfb] px-2.5 py-1 text-[10px] font-medium text-blue-800 hover:bg-blue-50 cursor-pointer truncate max-w-[240px]"
              title={p}
            >
              {p}
            </button>
          ))}
        </div>
      )}

      {/* Input Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="border-t border-blue-800 bg-[#fefdfb] p-3 flex items-end gap-2"
      >
        <textarea
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Type anything in Hinglish, Hindi, English, slang or emojis... (e.g. tera naam kya hai)"
          className="corp-input flex-1 rounded-md px-3 py-2 text-xs resize-none max-h-28"
        />
        <button
          type="submit"
          disabled={!input.trim() || sending}
          className="btn-primary rounded-md px-4 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer shrink-0"
        >
          Send →
        </button>
      </form>
    </div>
  );
}
