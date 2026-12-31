import { useCallback, useEffect, useState } from "react";
import { API_BASE } from "../utils/format";

export default function SlangQuotaPage({ usage, probingUsage, onProbeUsage }) {
  const [slangWords, setSlangWords] = useState([]);
  const [slangSearch, setSlangSearch] = useState("");
  const [loadingSlang, setLoadingSlang] = useState(true);

  const [batman, setBatman] = useState(null);
  const [trainingBatman, setTrainingBatman] = useState(false);
  const [batmanError, setBatmanError] = useState("");

  const fetchBatman = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/batman`);
      if (res.ok) setBatman(await res.json());
    } catch {
      // ignore
    }
  }, []);

  async function handleTrainBatman() {
    setTrainingBatman(true);
    setBatmanError("");
    try {
      const res = await fetch(`${API_BASE}/api/batman/train`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setBatmanError(data.error || "Failed to train Batman.");
        return;
      }
      setBatman(data);
    } catch {
      setBatmanError("Cannot reach backend server.");
    } finally {
      setTrainingBatman(false);
    }
  }

  async function handleSwitchEngine(engine) {
    try {
      const res = await fetch(`${API_BASE}/api/batman/engine`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ engine }),
      });
      if (res.ok) setBatman(await res.json());
    } catch {
      // ignore
    }
  }

  const fetchSlang = useCallback(async () => {
    setLoadingSlang(true);
    try {
      const res = await fetch(`${API_BASE}/api/slang`);
      if (res.ok) {
        const data = await res.json();
        setSlangWords(data.words || []);
      }
    } finally {
      setLoadingSlang(false);
    }
  }, []);

  useEffect(() => {
    fetchSlang();
    fetchBatman();
  }, [fetchSlang, fetchBatman]);

  const dailyLimit = usage?.today?.dailyTokenLimit || 1000000;
  const dailyRemaining = usage?.today?.remainingDailyTokens ?? dailyLimit;
  const dailyUsed = usage?.today?.totalTokens || 0;
  const dailyRemainPct = Math.max(0, Math.min(100, (dailyRemaining / dailyLimit) * 100));

  const reqLimit = usage?.rateLimits?.limitRequests;
  const reqRemaining = usage?.rateLimits?.remainingRequests;
  const reqRemainPct =
    reqLimit && reqRemaining !== null
      ? Math.max(0, Math.min(100, (reqRemaining / reqLimit) * 100))
      : null;

  const tpmLimit = usage?.rateLimits?.limitTokens;
  const tpmRemaining = usage?.rateLimits?.remainingTokens;
  const tpmRemainPct =
    tpmLimit && tpmRemaining !== null
      ? Math.max(0, Math.min(100, (tpmRemaining / tpmLimit) * 100))
      : null;

  const filteredWords = slangWords.filter((item) => {
    const q = slangSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      String(item.word || "").toLowerCase().includes(q) ||
      String(item.meaning || "").toLowerCase().includes(q) ||
      String(item.sentiment || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Batman Local Self-Trained Model Card */}
      <section className="corp-card rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-800 pb-3.5">
          <div>
            <h2 className="text-sm font-semibold text-blue-800">
              Unified Hybrid Engine: Batman + Indic LID + Groq/Qwen (30/batch)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Both models work together automatically on every Show &amp; Movie batch · Batman learns from every Groq/Qwen tag
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-800 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
              <span className="h-2 w-2 rounded-full bg-emerald-600" />
              Hybrid Active (30 comments/batch)
            </span>
            <button
              type="button"
              disabled={trainingBatman}
              onClick={handleTrainBatman}
              className="btn-primary inline-flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs disabled:opacity-50 cursor-pointer"
            >
              {trainingBatman ? "Training..." : "Train / Retrain Batman"}
            </button>
          </div>
        </div>

        {batmanError && (
          <div className="rounded-md border border-blue-800 bg-red-50 px-3.5 py-2 text-xs text-red-700">
            {batmanError}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="corp-subcard rounded-md p-3">
            <div className="text-[10px] font-semibold uppercase text-slate-500">Version</div>
            <div className="mt-1 text-lg font-bold text-blue-800 tabular-nums">
              v{batman?.version || 0}
            </div>
          </div>
          <div className="corp-subcard rounded-md p-3">
            <div className="text-[10px] font-semibold uppercase text-slate-500">Samples</div>
            <div className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
              {(batman?.stats?.trainingSamples || 0).toLocaleString()}
            </div>
          </div>
          <div className="corp-subcard rounded-md p-3">
            <div className="text-[10px] font-semibold uppercase text-slate-500">Parameters</div>
            <div className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
              {(batman?.stats?.parameterCount || 0).toLocaleString()}
            </div>
          </div>
          <div className="corp-subcard rounded-md p-3">
            <div className="text-[10px] font-semibold uppercase text-slate-500">Vocab Size</div>
            <div className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
              {(batman?.stats?.vocabSize || 0).toLocaleString()}
            </div>
          </div>
          <div className="corp-subcard rounded-md p-3">
            <div className="text-[10px] font-semibold uppercase text-slate-500">Est. Accuracy</div>
            <div className="mt-1 text-lg font-bold text-emerald-700 tabular-nums">
              {batman?.stats?.estimatedAccuracy || 0}%
            </div>
          </div>
          <div className="corp-subcard rounded-md p-3">
            <div className="text-[10px] font-semibold uppercase text-slate-500">Model Size</div>
            <div className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
              {batman?.stats?.fileSizeKB || 0} KB
            </div>
          </div>
        </div>
      </section>

      {/* Combined Groq + Gemini API Pool & Per-Key Limits */}
      <section className="corp-card rounded-lg p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-800 pb-3.5">
          <div>
            <h2 className="text-sm font-semibold text-blue-800">
              API Keys Pool &amp; Individual Limits ({usage?.groqKeyCount ?? 0} Groq +{" "}
              {usage?.geminiKeyCount ?? 0} Gemini = {usage?.keyCount || 0} Total)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              All Groq and Gemini keys run in parallel simultaneously (30 comments/batch per key). Each key&apos;s live limit, usage, and cooldown is tracked separately below.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded border border-blue-800 bg-blue-50 px-2.5 py-1 text-[11px] font-mono text-blue-800">
              Groq: {usage?.model || "qwen/qwen3.8-27b"}
            </span>
            <span className="rounded border border-blue-800 bg-indigo-50 px-2.5 py-1 text-[11px] font-mono text-indigo-800">
              Gemini: {usage?.geminiModel || "gemini-3.5-flash-lite"}
            </span>
            <button
              type="button"
              disabled={probingUsage}
              onClick={onProbeUsage}
              className="btn-primary inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs disabled:opacity-50 cursor-pointer"
            >
              <span className={probingUsage ? "animate-spin inline-block" : ""}>↻</span>
              {probingUsage ? "Probing All Keys..." : "Check Live Quota (All Keys)"}
            </button>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="corp-subcard rounded-md p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 font-medium">Groq Daily Tokens Left</span>
              <span className="font-bold text-slate-900 tabular-nums">
                {dailyRemaining.toLocaleString()}
              </span>
            </div>
            <div className="h-2 w-full rounded bg-[#ebe6dd] overflow-hidden">
              <div
                className="h-full bg-blue-800 transition-all duration-500"
                style={{ width: `${dailyRemainPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
              <span>Used: {dailyUsed.toLocaleString()}</span>
              <span>Limit: {(dailyLimit / 1000).toFixed(0)}K/day</span>
            </div>
          </div>

          <div className="corp-subcard rounded-md p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 font-medium">Groq Requests Left (RPD)</span>
              <span className="font-bold text-slate-900 tabular-nums">
                {reqRemaining !== null && reqLimit
                  ? `${reqRemaining.toLocaleString()} / ${reqLimit.toLocaleString()}`
                  : `${usage?.today?.requestsCount || 0} used`}
              </span>
            </div>
            <div className="h-2 w-full rounded bg-[#ebe6dd] overflow-hidden">
              <div
                className="h-full bg-blue-800 transition-all duration-500"
                style={{ width: `${reqRemainPct ?? 100}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-600">
              <span>
                {usage?.rateLimits?.resetRequests
                  ? `Resets in ${usage.rateLimits.resetRequests}`
                  : "Auto-rotates keys"}
              </span>
              <span>Today: {usage?.today?.requestsCount || 0} total calls</span>
            </div>
          </div>

          <div className="corp-subcard rounded-md p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 font-medium">Groq Minute Tokens (TPM)</span>
              <span className="font-bold text-slate-900 tabular-nums">
                {tpmRemaining !== null && tpmLimit
                  ? `${tpmRemaining.toLocaleString()} / ${tpmLimit.toLocaleString()}`
                  : "Burst bucket ready"}
              </span>
            </div>
            <div className="h-2 w-full rounded bg-[#ebe6dd] overflow-hidden">
              <div
                className="h-full bg-emerald-600 transition-all duration-500"
                style={{ width: `${tpmRemainPct ?? 100}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-600">
              <span>
                {usage?.rateLimits?.resetTokens
                  ? `Refills in ${usage.rateLimits.resetTokens}`
                  : "Click Check Live Quota"}
              </span>
              <span>Prompt: {(usage?.today?.promptTokens || 0).toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Separate Per-Key Table: GROQ API Keys */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-blue-800 uppercase tracking-wider">
            Groq API Keys — Individual Limits ({(usage?.perKey?.groq || []).length})
          </div>
          <div className="rounded-lg border border-blue-800 overflow-x-auto bg-[#fefdfb]">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#f5f2ec] text-slate-700 border-b border-blue-800">
                <tr>
                  <th className="px-3.5 py-2 font-semibold border-r border-slate-300">Key</th>
                  <th className="px-3.5 py-2 font-semibold border-r border-slate-300">Status</th>
                  <th className="px-3.5 py-2 font-semibold border-r border-slate-300">Requests Left (RPD)</th>
                  <th className="px-3.5 py-2 font-semibold border-r border-slate-300">Tokens Left (TPM)</th>
                  <th className="px-3.5 py-2 font-semibold border-r border-slate-300">Used Today</th>
                  <th className="px-3.5 py-2 font-semibold">Reset / Cooldown / Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {(usage?.perKey?.groq || []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-4 text-center text-slate-500">
                      Click &quot;Check Live Quota (All Keys)&quot; to load per-key Groq limits.
                    </td>
                  </tr>
                ) : (
                  (usage?.perKey?.groq || []).map((k) => {
                    const stCls =
                      k.status === "ready"
                        ? "bg-emerald-50 text-emerald-800 border-emerald-400"
                        : k.status === "cooldown"
                          ? "bg-amber-50 text-amber-800 border-amber-400"
                          : k.status === "auth_error" || k.status === "error"
                            ? "bg-red-50 text-red-800 border-red-400"
                            : "bg-slate-100 text-slate-700 border-slate-300";
                    return (
                      <tr key={k.id} className="hover:bg-[#faf8f5]">
                        <td className="px-3.5 py-2 font-medium text-slate-900 border-r border-slate-200 whitespace-nowrap">
                          {k.label}{" "}
                          <span className="font-mono text-[10px] text-slate-500">{k.maskedKey}</span>
                        </td>
                        <td className="px-3.5 py-2 border-r border-slate-200">
                          <span className={`inline-block rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${stCls}`}>
                            {k.status === "cooldown" ? `Cooldown ${k.cooldownSec}s` : k.status}
                          </span>
                        </td>
                        <td className="px-3.5 py-2 tabular-nums border-r border-slate-200">
                          {k.remainingRequests !== null && k.limitRequests
                            ? `${k.remainingRequests.toLocaleString()} / ${k.limitRequests.toLocaleString()}`
                            : "—"}
                        </td>
                        <td className="px-3.5 py-2 tabular-nums border-r border-slate-200">
                          {k.remainingTokens !== null && k.limitTokens
                            ? `${k.remainingTokens.toLocaleString()} / ${k.limitTokens.toLocaleString()}`
                            : "—"}
                        </td>
                        <td className="px-3.5 py-2 tabular-nums border-r border-slate-200">
                          {k.requestsToday.toLocaleString()} req · {k.totalTokensToday.toLocaleString()} tok
                        </td>
                        <td className="px-3.5 py-2 text-[11px] text-slate-600">
                          {k.lastError ? (
                            <span className="text-red-700 font-medium">{k.lastError}</span>
                          ) : k.resetRequests || k.resetTokens ? (
                            `Req: ${k.resetRequests || "—"} · Tok: ${k.resetTokens || "—"}`
                          ) : (
                            "Ready"
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Separate Per-Key Table: GEMINI API Keys */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-indigo-800 uppercase tracking-wider">
            Gemini API Keys — Individual Limits ({(usage?.perKey?.gemini || []).length})
          </div>
          <div className="rounded-lg border border-blue-800 overflow-x-auto bg-[#fefdfb]">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#f5f2ec] text-slate-700 border-b border-blue-800">
                <tr>
                  <th className="px-3.5 py-2 font-semibold border-r border-slate-300">Key</th>
                  <th className="px-3.5 py-2 font-semibold border-r border-slate-300">Status</th>
                  <th className="px-3.5 py-2 font-semibold border-r border-slate-300">Requests Left (Est. RPD)</th>
                  <th className="px-3.5 py-2 font-semibold border-r border-slate-300">Used Today</th>
                  <th className="px-3.5 py-2 font-semibold border-r border-slate-300">Model</th>
                  <th className="px-3.5 py-2 font-semibold">Cooldown / Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {(usage?.perKey?.gemini || []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-4 text-center text-slate-500">
                      Click &quot;Check Live Quota (All Keys)&quot; to load per-key Gemini limits.
                    </td>
                  </tr>
                ) : (
                  (usage?.perKey?.gemini || []).map((k) => {
                    const stCls =
                      k.status === "ready"
                        ? "bg-emerald-50 text-emerald-800 border-emerald-400"
                        : k.status === "cooldown"
                          ? "bg-amber-50 text-amber-800 border-amber-400"
                          : k.status === "auth_error" || k.status === "error"
                            ? "bg-red-50 text-red-800 border-red-400"
                            : "bg-slate-100 text-slate-700 border-slate-300";
                    return (
                      <tr key={k.id} className="hover:bg-[#faf8f5]">
                        <td className="px-3.5 py-2 font-medium text-slate-900 border-r border-slate-200 whitespace-nowrap">
                          {k.label}{" "}
                          <span className="font-mono text-[10px] text-slate-500">{k.maskedKey}</span>
                        </td>
                        <td className="px-3.5 py-2 border-r border-slate-200">
                          <span className={`inline-block rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${stCls}`}>
                            {k.status === "cooldown" ? `Cooldown ${k.cooldownSec}s` : k.status}
                          </span>
                        </td>
                        <td className="px-3.5 py-2 tabular-nums border-r border-slate-200">
                          {k.remainingRequests !== null && k.limitRequests
                            ? `${k.remainingRequests.toLocaleString()} / ${k.limitRequests.toLocaleString()}`
                            : "—"}
                        </td>
                        <td className="px-3.5 py-2 tabular-nums border-r border-slate-200">
                          {k.requestsToday.toLocaleString()} req · {k.totalTokensToday.toLocaleString()} tok
                        </td>
                        <td className="px-3.5 py-2 font-mono text-[11px] text-slate-600 border-r border-slate-200">
                          {k.model}
                        </td>
                        <td className="px-3.5 py-2 text-[11px] text-slate-600">
                          {k.lastError ? (
                            <span className="text-red-700 font-medium">{k.lastError}</span>
                          ) : (
                            "Ready"
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-slate-500">
            Note: Google Gemini API does not expose exact remaining RPD in HTTP headers, so Gemini shows live health/cooldown + estimated remaining requests based on today&apos;s tracked calls (1,500 RPD default).
          </p>
        </div>
      </section>

      {/* Auto-Learned Hinglish Slang Lexicon Table */}
      <section className="corp-card rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-800 bg-[#faf8f5] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-blue-800">
              Auto-Learned Hinglish Slang Lexicon ({slangWords.length})
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Unknown slang discovered during tagging is saved here to improve accuracy and reduce
              token usage.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={slangSearch}
              onChange={(e) => setSlangSearch(e.target.value)}
              placeholder="Filter slang words..."
              className="rounded-md border border-blue-800 bg-[#fefdfb] px-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none"
            />
            <button
              type="button"
              onClick={fetchSlang}
              className="btn-secondary rounded-md px-3 py-1.5 text-xs cursor-pointer"
            >
              ↻ Refresh
            </button>
          </div>
        </div>

        {loadingSlang ? (
          <div className="py-12 text-center text-xs text-slate-600">
            Loading learned slang dictionary...
          </div>
        ) : filteredWords.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            {slangWords.length === 0
              ? "No auto-learned slang words stored yet."
              : "No slang words match your search."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#f5f2ec] text-slate-700 border-b border-blue-800">
                <tr>
                  <th className="px-4 py-2.5 font-semibold border-r border-blue-800 w-48">Word</th>
                  <th className="px-4 py-2.5 font-semibold border-r border-blue-800 w-32">
                    Sentiment
                  </th>
                  <th className="px-4 py-2.5 font-semibold">Meaning</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-800 bg-[#fefdfb]">
                {filteredWords.map((item, idx) => {
                  const s = String(item.sentiment || "").toLowerCase();
                  const badgeCls =
                    s === "positive"
                      ? "bg-emerald-50 text-emerald-800 border-blue-800"
                      : s === "negative"
                      ? "bg-red-50 text-red-800 border-blue-800"
                      : "bg-[#f5f2ec] text-slate-700 border-blue-800";

                  return (
                    <tr key={item.word || idx} className="hover:bg-[#faf8f5]">
                      <td className="px-4 py-2.5 font-semibold text-slate-900 border-r border-blue-800">
                        {item.word}
                      </td>
                      <td className="px-4 py-2.5 border-r border-blue-800">
                        {item.sentiment ? (
                          <span
                            className={`rounded border px-2 py-0.5 text-[10px] font-medium capitalize ${badgeCls}`}
                          >
                            {item.sentiment}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{item.meaning || "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
