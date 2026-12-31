import { useCallback, useEffect, useState } from "react";
import TaggedCommentsTable from "./TaggedCommentsTable";

const TABS = [
  { id: "tagger", label: "Tag Comments" },
  { id: "review", label: "Review & Train" },
  { id: "overview", label: "Overview & Cast" },
  { id: "sources", label: "Sources" },
  { id: "events", label: "Events & Slang" },
  { id: "history", label: "Update History" },
  { id: "json", label: "Raw JSON" },
];

export default function ShowDetailModal({
  show,
  loading,
  initialTab = "overview",
  apiBase,
  onClose,
  onShowUpdated,
}) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [copied, setCopied] = useState(false);

  // Add Sources state
  const [inputMode, setInputMode] = useState("urls");
  const [urlsInput, setUrlsInput] = useState("");
  const [textTitle, setTextTitle] = useState("");
  const [textContent, setTextContent] = useState("");
  const [submittingSources, setSubmittingSources] = useState(false);
  const [sourceError, setSourceError] = useState("");

  // Comment Tagger state
  const [commentsInput, setCommentsInput] = useState("");
  const [tagging, setTagging] = useState(false);
  const [tagJob, setTagJob] = useState(null);
  const [tagError, setTagError] = useState("");
  const [taggedData, setTaggedData] = useState(null);
  const [downloadingExcel, setDownloadingExcel] = useState(false);

  // Stored Comments & Human-in-the-Loop Training state
  const [storedComments, setStoredComments] = useState([]);
  const [storedCounts, setStoredCounts] = useState({
    total: 0,
    pending: 0,
    approved: 0,
    corrected: 0,
  });
  const [reviewFilter, setReviewFilter] = useState("all");
  const [loadingStored, setLoadingStored] = useState(false);

  const fetchStoredComments = useCallback(
    async (statusFilter = reviewFilter) => {
      if (!show?._id) return;
      setLoadingStored(true);
      try {
        const res = await fetch(
          `${apiBase}/api/shows/${show._id}/comments?status=${statusFilter}&limit=250`
        );
        if (res.ok) {
          const data = await res.json();
          setStoredComments(data.comments || []);
          if (data.counts) setStoredCounts(data.counts);
        }
      } finally {
        setLoadingStored(false);
      }
    },
    [apiBase, show?._id, reviewFilter]
  );

  useEffect(() => {
    setActiveTab(initialTab);
    setTaggedData(null);
    setTagJob(null);
    setTagError("");
  }, [initialTab, show?._id]);

  useEffect(() => {
    if (show?._id) {
      fetchStoredComments(reviewFilter);
    }
  }, [show?._id, reviewFilter, fetchStoredComments]);

  useEffect(() => {
    if (!show?._id) return;
    const isWorking =
      show.status === "updating" ||
      show.status === "building" ||
      (show.userSources || []).some((s) => s.status === "queued" || s.status === "reading");
    if (!isWorking) return;

    const timer = setInterval(async () => {
      try {
        const res = await fetch(`${apiBase}/api/shows/${show._id}`);
        if (res.ok) {
          const data = await res.json();
          onShowUpdated(data.show);
        }
      } catch {
        // ignore transient poll error
      }
    }, 2200);

    return () => clearInterval(timer);
  }, [show, apiBase, onShowUpdated]);

  if (!show && !loading) return null;

  const ctx = show?.context || {};
  const info = ctx.show_info || {};
  const people = ctx.people || {};
  const gangs = Array.isArray(ctx.gangs) ? ctx.gangs : [];
  const relationships = Array.isArray(ctx.relationships) ? ctx.relationships : [];
  const events = Array.isArray(ctx.events) ? ctx.events : [];
  const slang = ctx.slang_and_sarcasm_guide?.hinglish_slang || {};
  const sarcasmRules = ctx.slang_and_sarcasm_guide?.sarcasm_rules || [];
  const customFields = ctx.custom_fields || {};
  const userSources = Array.isArray(show?.userSources) ? [...show.userSources].reverse() : [];
  const history = Array.isArray(show?.updateHistory) ? [...show.updateHistory].reverse() : [];

  function handleCopyJson() {
    navigator.clipboard.writeText(JSON.stringify(ctx, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function handleAddSources(e) {
    e.preventDefault();
    setSourceError("");

    let payload = {};
    if (inputMode === "urls") {
      const urls = urlsInput
        .split(/\r?\n/)
        .map((u) => u.trim())
        .filter(Boolean);
      if (urls.length === 0) {
        setSourceError("Paste at least one article URL (starting with http:// or https://).");
        return;
      }
      payload = { urls };
    } else {
      if (!textContent.trim()) {
        setSourceError("Paste the article text, transcript, or notes.");
        return;
      }
      payload = {
        title: textTitle.trim() || undefined,
        text: textContent.trim(),
      };
    }

    setSubmittingSources(true);
    try {
      const res = await fetch(`${apiBase}/api/shows/${show._id}/sources`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setSourceError(data.error || "Failed to add sources.");
        setSubmittingSources(false);
        return;
      }

      setUrlsInput("");
      setTextTitle("");
      setTextContent("");
      setSubmittingSources(false);
      if (data.show) onShowUpdated(data.show);
    } catch {
      setSourceError("Cannot reach backend server.");
      setSubmittingSources(false);
    }
  }

  async function handleDeleteSource(sourceId) {
    try {
      const res = await fetch(`${apiBase}/api/shows/${show._id}/sources/${sourceId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        const data = await res.json();
        if (data.show) onShowUpdated(data.show);
      }
    } catch {
      // ignore
    }
  }

  async function downloadExcelFile(results, summary) {
    setDownloadingExcel(true);
    try {
      const res = await fetch(`${apiBase}/api/shows/${show._id}/tag-comments/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ results, summary }),
      });
      if (!res.ok) throw new Error("Failed to generate Excel file");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${show.showKey || "tagged"}_comments.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setTagError(err.message || "Excel download failed.");
    } finally {
      setDownloadingExcel(false);
    }
  }

  function formatDuration(sec) {
    if (sec === null || sec === undefined) return "calculating...";
    if (sec < 60) return `${sec}s`;
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}m ${s}s`;
  }

  async function handleTagComments(e) {
    e.preventDefault();
    setTagError("");

    const lines = commentsInput
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      setTagError("Paste at least one comment (one comment per line).");
      return;
    }

    setTagging(true);
    setTaggedData(null);
    setTagJob({
      status: "running",
      totalComments: lines.length,
      processedComments: 0,
      percent: 2,
      completedBatches: 0,
      totalBatches: 0,
      elapsedSec: 0,
      etaSec: null,
      stage: "Starting AI Tagging Agent...",
      logs: [`Queuing ${lines.length.toLocaleString()} comments...`],
    });

    try {
      const startRes = await fetch(`${apiBase}/api/shows/${show._id}/tag-comments/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comments: lines }),
      });
      const startData = await startRes.json();
      if (!startRes.ok) {
        setTagError(startData.error || "Failed to start tagging job.");
        setTagging(false);
        setTagJob(null);
        return;
      }

      setTagJob(startData);
      const jobId = startData.jobId;

      // Poll live agent progress every 700ms until done
      while (true) {
        await new Promise((r) => setTimeout(r, 700));
        const pollRes = await fetch(`${apiBase}/api/tag-jobs/${jobId}`);
        const jobData = await pollRes.json();

        if (!pollRes.ok) {
          throw new Error(jobData.error || "Lost connection to tagging job.");
        }

        setTagJob(jobData);

        if (jobData.status === "done" && jobData.result) {
          setTaggedData(jobData.result);
          setTagging(false);
          fetchStoredComments(reviewFilter);
          await downloadExcelFile(jobData.result.results, jobData.result.summary);
          break;
        }

        if (jobData.status === "error") {
          throw new Error(jobData.error || "Tagging agent encountered an error.");
        }
      }
    } catch (err) {
      setTagError(err.message || "Cannot reach backend server.");
      setTagging(false);
    }
  }

  function handleLoadTxtFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setCommentsInput(String(ev.target?.result || ""));
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  const parsedCommentCount = commentsInput
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col rounded-[24px] bento-modal overflow-hidden">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between border-b border-white/[0.07] px-6 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-semibold tracking-tight text-white">
                {show ? `${show.showName} — ${show.season}` : "Loading..."}
              </h2>
              {show?.version > 0 && (
                <span className="rounded-full bg-[#c47c9f]/15 border border-[#c47c9f]/30 px-2.5 py-0.5 text-[11px] font-medium text-[#d89bbd]">
                  v{show.version}
                </span>
              )}
              {(show?.status === "updating" || show?.status === "building") && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FCD34D]/12 border border-[#FCD34D]/30 px-2.5 py-0.5 text-[11px] font-medium text-[#FCD34D]">
                  <span className="h-2 w-2 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  Deep Reading...
                </span>
              )}
            </div>
            {show?.status === "updating" || show?.status === "building" ? (
              <p className="text-xs text-[#d89bbd] mt-0.5">{show.progressStep}</p>
            ) : info.network ? (
              <p className="text-xs text-[#8B95A7] mt-0.5">
                {info.network}
                {info.ott_platforms?.length ? ` · ${info.ott_platforms.join(", ")}` : ""}
                {info.theme ? ` · ${info.theme}` : ""}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-[#181C26] text-xs text-[#9AA6BC] hover:text-white hover:bg-[#222836] transition cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Sleek Dark Segmented Tab Bar */}
        <div className="shrink-0 border-b border-white/[0.07] bg-[#0B0E14]/60 px-6 py-2.5">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/[0.06] bg-[#0B0E14] p-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition whitespace-nowrap cursor-pointer ${
                  activeTab === t.id
                    ? "bg-gradient-to-r from-[#c47c9f]/25 to-[#8e476b]/20 text-white border border-[#c47c9f]/35 shadow-[0_2px_12px_rgba(168,95,131,0.2)]"
                    : "text-[#8E8D9E] hover:text-[#D5DCE8]"
                }`}
              >
                {t.id === "sources"
                  ? `Sources (${userSources.length})`
                  : t.id === "review"
                    ? `Review & Train (${storedCounts.total})`
                    : t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="flex items-center justify-center py-16 text-[#8B95A7] gap-3 text-sm">
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#B6CEFF]/30 border-t-[#B6CEFF]" />
              Loading RAG knowledge base...
            </div>
          ) : activeTab === "tagger" ? (
            <div className="space-y-6">
              <form
                onSubmit={handleTagComments}
                className="bento-subcard rounded-2xl p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      Tag Comments Using {show.showName} RAG Model
                    </h3>
                    <p className="text-xs text-[#8B95A7] mt-0.5">
                      Paste comments (one per line) or load a .txt file. AI uses Hinglish NLP,
                      fuzzy name matching &amp; sarcasm detection, then downloads Excel (.xlsx).
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#11141B] px-3.5 py-1.5 text-xs font-medium text-[#D5DCE8] hover:bg-[#1E2432] hover:text-white transition cursor-pointer">
                    Load .txt File
                    <input
                      type="file"
                      accept=".txt,.csv"
                      onChange={handleLoadTxtFile}
                      className="hidden"
                      disabled={tagging}
                    />
                  </label>
                </div>

                <div>
                  <textarea
                    rows={7}
                    value={commentsInput}
                    onChange={(e) => setCommentsInput(e.target.value)}
                    placeholder={"Paste your comments here (one comment per line)...\n# dogli saraaaaaa\n#bringbackkaira kaira ko kyu nikala...\n😍😍😍"}
                    disabled={tagging}
                    className="w-full rounded-xl border border-white/[0.08] bg-[#0E0D14] px-4 py-3 text-xs text-white placeholder-[#5C667A] focus:border-[#c47c9f]/60 focus:outline-none focus:ring-2 focus:ring-[#c47c9f]/15 leading-relaxed transition"
                  />
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#7D889C]">
                    <span>
                      <strong className="text-white">{parsedCommentCount}</strong> comment
                      {parsedCommentCount === 1 ? "" : "s"} detected
                    </span>
                    <span>Multi-intent extraction · Hinglish slang &amp; typo tolerant</span>
                  </div>
                </div>

                {tagError && (
                  <div className="rounded-xl border border-[#F87171]/30 bg-[#F87171]/10 px-3.5 py-2 text-xs text-[#FCA5A5]">
                    {tagError}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2.5">
                  {commentsInput && !tagging && (
                    <button
                      type="button"
                      onClick={() => {
                        setCommentsInput("");
                        setTaggedData(null);
                        setTagJob(null);
                      }}
                      className="rounded-full border border-white/[0.09] bg-[#11141B] px-4 py-2 text-xs font-medium text-[#9AA6BC] hover:text-white transition cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={tagging || parsedCommentCount === 0}
                    className="btn-ice inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs active:scale-[0.98] disabled:opacity-40 transition cursor-pointer"
                  >
                    {tagging && (
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#090C12]/30 border-t-[#090C12]" />
                    )}
                    {tagging
                      ? `Agent Analyzing (${tagJob?.processedComments || 0}/${tagJob?.totalComments || parsedCommentCount})...`
                      : "Tag Comments & Download Excel (.xlsx)"}
                  </button>
                </div>
              </form>

              {/* Live AI Agent Progress Panel */}
              {tagging && tagJob && (
                <div className="bento-hero rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="relative flex h-2.5 w-2.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#c47c9f] opacity-75" />
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#c47c9f]" />
                      </span>
                      <div>
                        <div className="text-sm font-semibold text-white">
                          AI Tagging Agent Active
                        </div>
                        <div className="text-xs text-[#d89bbd]">{tagJob.stage}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 text-xs tabular-nums">
                      <div className="text-right">
                        <div className="text-[10px] uppercase tracking-wider text-[#7D889C]">
                          Completed
                        </div>
                        <div className="font-semibold text-white">
                          {(tagJob.processedComments || 0).toLocaleString()} /{" "}
                          {(tagJob.totalComments || 0).toLocaleString()}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] uppercase tracking-wider text-[#7D889C]">
                          Est. Remaining
                        </div>
                        <div className="font-semibold text-[#6EE7B7]">
                          {formatDuration(tagJob.etaSec)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] uppercase tracking-wider text-[#7D889C]">
                          Elapsed
                        </div>
                        <div className="font-semibold text-[#D5DCE8]">
                          {formatDuration(tagJob.elapsedSec)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Animated Loading Line */}
                  <div className="space-y-1.5">
                    <div className="h-2 w-full rounded-full bg-white/[0.08] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#8e476b] via-[#c47c9f] to-[#d89bbd] shadow-[0_0_8px_rgba(184,115,153,0.5)] transition-all duration-500 ease-out"
                        style={{ width: `${Math.max(4, tagJob.percent || 0)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#8B95A7] tabular-nums">
                      <span>{tagJob.percent || 0}% complete</span>
                      {tagJob.totalBatches > 0 && (
                        <span>
                          Batches: {tagJob.completedBatches} / {tagJob.totalBatches} (5 parallel keys)
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Live Agent Activity Feed */}
                  {Array.isArray(tagJob.logs) && tagJob.logs.length > 0 && (
                    <div className="rounded-xl border border-white/[0.07] bg-[#090C12]/80 px-3.5 py-2.5 space-y-1 font-mono text-[11px] text-[#9AA6BC]">
                      {tagJob.logs.slice(-4).map((line, i) => (
                        <div key={i} className="flex items-center gap-2 truncate">
                          <span className="text-[#d89bbd]">›</span>
                          <span className="truncate">{line}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {taggedData && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-[#4ade80]/25 bg-[#4ade80]/[0.07] p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-[#86efac]">
                        Tagged {taggedData.total.toLocaleString()} comments &amp; downloaded Excel!
                      </div>
                      <div className="mt-1 text-[11px] text-[#9AA6BC]">
                        Sent only{" "}
                        <strong className="text-white">
                          {(taggedData.uniqueTextTagged ?? 0).toLocaleString()}
                        </strong>{" "}
                        unique text comments to AI · Skipped{" "}
                        <strong className="text-[#d89bbd]">
                          {(taggedData.emojiSkippedCount ?? 0).toLocaleString()}
                        </strong>{" "}
                        emoji-only &amp;{" "}
                        <strong className="text-amber-300">
                          {(taggedData.duplicateSkippedCount ?? 0).toLocaleString()}
                        </strong>{" "}
                        duplicates (0 tokens)
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {(taggedData.summary || []).map((s) => (
                          <span
                            key={s.tag}
                            className="rounded-full border border-white/[0.08] bg-[#11141B] px-2.5 py-0.5 text-[11px] text-[#D5DCE8]"
                          >
                            {s.tag}: <strong className="text-white">{s.count}</strong> ({s.percentage})
                          </span>
                        ))}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={downloadingExcel}
                      onClick={() =>
                        downloadExcelFile(taggedData.results, taggedData.summary)
                      }
                      className="btn-pink rounded-full px-4 py-2 text-xs disabled:opacity-50 transition cursor-pointer"
                    >
                      {downloadingExcel ? "Preparing..." : "Download Excel (.xlsx)"}
                    </button>
                  </div>

                  {/* Interactive Reviewable Results Table (with ✓ & ✕ Self-Training!) */}
                  <TaggedCommentsTable
                    rows={taggedData.results || []}
                    showId={show._id}
                    apiBase={apiBase}
                    maxRows={150}
                    onRowUpdated={(updatedDoc) => {
                      setTaggedData((prev) =>
                        prev
                          ? {
                              ...prev,
                              results: (prev.results || []).map((r) =>
                                r._id === updatedDoc._id ? { ...r, ...updatedDoc } : r
                              ),
                            }
                          : prev
                      );
                      fetchStoredComments(reviewFilter);
                    }}
                  />
                </div>
              )}
            </div>
          ) : activeTab === "review" ? (
            <div className="space-y-4">
              <div className="bento-subcard rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Stored Tagged Comments &amp; AI Self-Training
                  </h3>
                  <p className="text-xs text-[#8B95A7] mt-0.5">
                    Click <strong className="text-[#86efac]">✓</strong> if AI is right, or{" "}
                    <strong className="text-[#fca5a5]">✕</strong> to fix the tag &amp; enter why —
                    the model learns immediately and avoids repeating that mistake.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={`${apiBase}/api/shows/${show._id}/comments/export`}
                    className="btn-pink inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs transition"
                  >
                    Download Verified Excel (.xlsx)
                  </a>
                </div>
              </div>

              {/* Filter Pills */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex flex-wrap gap-1.5">
                  {[
                    { id: "all", label: `All (${storedCounts.total})` },
                    { id: "pending", label: `Pending (${storedCounts.pending})` },
                    { id: "approved", label: `Approved ✓ (${storedCounts.approved})` },
                    { id: "corrected", label: `Corrected & Trained (${storedCounts.corrected})` },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setReviewFilter(f.id)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer ${
                        reviewFilter === f.id
                          ? "border-[#c47c9f]/40 bg-[#c47c9f]/15 text-[#d89bbd]"
                          : "border-white/[0.08] bg-[#141822] text-[#8B95A7] hover:text-white"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => fetchStoredComments(reviewFilter)}
                  className="rounded-full border border-white/[0.08] bg-[#141822] px-3 py-1 text-[11px] text-[#9AA6BC] hover:text-white transition cursor-pointer"
                >
                  ↻ Refresh
                </button>
              </div>

              {loadingStored ? (
                <div className="flex items-center justify-center py-12 text-xs text-[#8B95A7] gap-2">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#B6CEFF]/30 border-t-[#B6CEFF]" />
                  Loading stored comments...
                </div>
              ) : storedComments.length === 0 ? (
                <div className="bento-subcard rounded-2xl p-10 text-center text-xs text-[#7D889C]">
                  No stored comments in this filter yet. Run the{" "}
                  <strong className="text-white">Tag Comments</strong> tab to analyze and store
                  comments here.
                </div>
              ) : (
                <TaggedCommentsTable
                  rows={storedComments}
                  showId={show._id}
                  apiBase={apiBase}
                  maxRows={250}
                  onRowUpdated={(updatedDoc) => {
                    setStoredComments((prev) =>
                      prev.map((r) => (r._id === updatedDoc._id ? { ...r, ...updatedDoc } : r))
                    );
                    fetchStoredComments(reviewFilter);
                  }}
                />
              )}
            </div>
          ) : activeTab === "sources" ? (
            <div className="space-y-6">
              <form
                onSubmit={handleAddSources}
                className="bento-subcard rounded-2xl p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      Add Article Links or Full Text Sources
                    </h3>
                    <p className="text-xs text-[#8B95A7] mt-0.5">
                      AI reads 100% of every source chunk-by-chunk (no truncation) and merges
                      all cast, events, relationships &amp; slang into this show&apos;s RAG model.
                    </p>
                  </div>
                  <div className="inline-flex rounded-full border border-white/[0.08] bg-[#0B0E14] p-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setInputMode("urls")}
                      className={`rounded-full px-3 py-1 font-medium transition cursor-pointer ${
                        inputMode === "urls"
                          ? "bg-[#1C2230] text-white"
                          : "text-[#7D889C] hover:text-white"
                      }`}
                    >
                      Article Links
                    </button>
                    <button
                      type="button"
                      onClick={() => setInputMode("text")}
                      className={`rounded-full px-3 py-1 font-medium transition cursor-pointer ${
                        inputMode === "text"
                          ? "bg-[#1C2230] text-white"
                          : "text-[#7D889C] hover:text-white"
                      }`}
                    >
                      Paste Text
                    </button>
                  </div>
                </div>

                {inputMode === "urls" ? (
                  <div>
                    <label className="block text-xs font-medium text-[#D5DCE8] mb-1.5">
                      Article / Wikipedia / News URLs (one link per line)
                    </label>
                    <textarea
                      rows={3}
                      value={urlsInput}
                      onChange={(e) => setUrlsInput(e.target.value)}
                      placeholder={"https://en.wikipedia.org/wiki/MTV_Roadies\nhttps://www.indiatimes.com/..."}
                      disabled={submittingSources}
                      className="w-full rounded-xl border border-white/[0.08] bg-[#0B0E14] px-3.5 py-2.5 text-xs text-white placeholder-[#5C667A] focus:border-[#B6CEFF]/60 focus:outline-none font-mono"
                    />
                  </div>
                ) : (
                  <div className="space-y-3">
                    <input
                      type="text"
                      value={textTitle}
                      onChange={(e) => setTextTitle(e.target.value)}
                      placeholder="Source title (optional, e.g. Episode 5 Recap)"
                      disabled={submittingSources}
                      className="w-full rounded-xl border border-white/[0.08] bg-[#0B0E14] px-3.5 py-2 text-xs text-white placeholder-[#5C667A] focus:border-[#B6CEFF]/60 focus:outline-none"
                    />
                    <textarea
                      rows={5}
                      value={textContent}
                      onChange={(e) => setTextContent(e.target.value)}
                      placeholder="Paste the full article, episode summary, or contestant list here..."
                      disabled={submittingSources}
                      className="w-full rounded-xl border border-white/[0.08] bg-[#0B0E14] px-3.5 py-2.5 text-xs text-white placeholder-[#5C667A] focus:border-[#B6CEFF]/60 focus:outline-none"
                    />
                  </div>
                )}

                {sourceError && (
                  <div className="rounded-xl border border-[#F87171]/30 bg-[#F87171]/10 px-3.5 py-2 text-xs text-[#FCA5A5]">
                    {sourceError}
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submittingSources}
                    className="btn-pink inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs disabled:opacity-50 transition cursor-pointer"
                  >
                    {submittingSources && (
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    )}
                    {submittingSources ? "Queuing..." : "Read Fully & Update RAG Model"}
                  </button>
                </div>
              </form>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6F7A8E] mb-3">
                  Added Sources ({userSources.length})
                </h3>
                {userSources.length === 0 ? (
                  <p className="text-xs text-[#6F7A8E]">
                    No custom sources added yet. Paste any article URL or full text above.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {userSources.map((src) => (
                      <div
                        key={src._id}
                        className="bento-subcard rounded-xl p-4 flex items-start justify-between gap-4"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-white truncate">
                              {src.title || src.url || "Untitled Source"}
                            </span>
                            {src.status === "ingested" && (
                              <span className="rounded-full bg-[#6EE7B7]/12 border border-[#6EE7B7]/25 px-2.5 py-0.5 text-[11px] font-medium text-[#6EE7B7]">
                                Ingested · {(src.charsRead || 0).toLocaleString()} chars ·{" "}
                                {src.chunksProcessed}/{src.totalChunks} chunks
                              </span>
                            )}
                            {src.status === "reading" && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#c47c9f]/15 border border-[#c47c9f]/30 px-2.5 py-0.5 text-[11px] font-medium text-[#d89bbd]">
                                <span className="h-2 w-2 animate-spin rounded-full border border-current border-t-transparent" />
                                Reading chunk {src.chunksProcessed || 0}/{src.totalChunks || "?"}...
                              </span>
                            )}
                            {src.status === "queued" && (
                              <span className="rounded-full bg-white/[0.07] px-2.5 py-0.5 text-[11px] text-[#9AA6BC]">
                                Queued
                              </span>
                            )}
                            {src.status === "error" && (
                              <span className="rounded-full bg-[#F87171]/12 border border-[#F87171]/30 px-2.5 py-0.5 text-[11px] text-[#F87171]">
                                Error
                              </span>
                            )}
                          </div>

                          {src.url && (
                            <a
                              href={src.url}
                              target="_blank"
                              rel="noreferrer"
                              className="block text-xs text-[#d89bbd] hover:underline truncate mt-1"
                            >
                              {src.url}
                            </a>
                          )}

                          {src.summary && (
                            <p className="text-xs text-[#9AA6BC] mt-1.5 leading-relaxed">
                              {src.summary}
                            </p>
                          )}

                          {src.errorMessage && (
                            <p className="text-xs text-[#FCA5A5] mt-1.5">{src.errorMessage}</p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteSource(src._id)}
                          title="Remove source"
                          className="rounded-full border border-white/[0.08] px-2 py-1 text-xs text-[#7D889C] hover:text-[#F87171] hover:border-[#F87171]/30 transition cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : activeTab === "overview" ? (
            <>
              {info.description && (
                <div className="bento-subcard rounded-xl p-4 text-sm text-[#C2CBD9] leading-relaxed">
                  {info.description}
                </div>
              )}

              {[
                ["Hosts", people.hosts],
                ["Special Authorities", people.special_authorities],
                ["Judges / Mentors / Gang Leaders", people.judges_and_mentors],
                ["Contestants", people.contestants],
                ["Other Key People", people.other_people],
              ].map(([title, list]) =>
                Array.isArray(list) && list.length > 0 ? (
                  <div key={title}>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6F7A8E] mb-2.5">
                      {title} ({list.length})
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {list.map((p, idx) => (
                        <div key={p.id || idx} className="bento-subcard rounded-xl p-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-white text-sm">{p.name}</span>
                            {(p.role || p.status) && (
                              <span className="rounded-full bg-[#B6CEFF]/12 border border-[#B6CEFF]/25 px-2.5 py-0.5 text-[11px] font-medium text-[#B6CEFF]">
                                {p.role || p.status}
                              </span>
                            )}
                          </div>
                          {p.aliases?.length > 0 && (
                            <p className="text-xs text-[#7D889C] mt-1">
                              Aliases: {p.aliases.slice(0, 6).join(", ")}
                            </p>
                          )}
                          {p.notable_context?.length > 0 && (
                            <p className="text-xs text-[#A9B4C7] mt-1.5 leading-relaxed">
                              {p.notable_context[0]}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null
              )}

              {gangs.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6F7A8E] mb-2.5">
                    Gangs / Camps ({gangs.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {gangs.map((g, i) => (
                      <div key={g.id || i} className="bento-subcard rounded-xl p-3.5">
                        <div className="font-medium text-white text-sm">{g.name}</div>
                        {g.description && (
                          <p className="text-xs text-[#8B95A7] mt-1">{g.description}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {relationships.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6F7A8E] mb-2.5">
                    Relationships &amp; Rivalries ({relationships.length})
                  </h3>
                  <div className="space-y-2">
                    {relationships.map((r, i) => (
                      <div key={i} className="bento-subcard rounded-xl p-3.5 text-xs">
                        <span className="font-semibold text-[#B6CEFF]">
                          {r.person_1} ↔ {r.person_2}
                        </span>{" "}
                        <span className="text-[#6F7A8E]">({r.relationship_type})</span>
                        <p className="mt-1 text-[#A9B4C7]">{r.context}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {Object.keys(customFields).length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6F7A8E] mb-2.5">
                    Dynamic Show-Specific Fields
                  </h3>
                  <pre className="rounded-xl border border-white/[0.07] bg-[#0B0E14] p-4 text-xs text-[#6EE7B7] overflow-x-auto">
                    {JSON.stringify(customFields, null, 2)}
                  </pre>
                </div>
              )}
            </>
          ) : activeTab === "events" ? (
            <>
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6F7A8E] mb-2.5">
                  Events &amp; Controversies ({events.length})
                </h3>
                {events.length === 0 ? (
                  <p className="text-sm text-[#6F7A8E]">No events recorded yet.</p>
                ) : (
                  <div className="space-y-3">
                    {events.map((ev, i) => (
                      <div key={ev.event_id || i} className="bento-subcard rounded-xl p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-white text-sm">{ev.title}</span>
                          {ev.event_type && (
                            <span className="rounded-full bg-[#FCD34D]/12 border border-[#FCD34D]/30 px-2.5 py-0.5 text-[11px] font-medium text-[#FCD34D]">
                              {ev.event_type}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#A9B4C7] mt-1.5 leading-relaxed">
                          {ev.summary}
                        </p>
                        {ev.sentiment_context && (
                          <p className="text-xs text-[#B6CEFF] mt-1.5">
                            Sentiment guide: {ev.sentiment_context}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {Object.keys(slang).length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6F7A8E] mb-2.5">
                    Hinglish Slang Dictionary ({Object.keys(slang).length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {Object.entries(slang).map(([term, meaning]) => (
                      <div key={term} className="bento-subcard rounded-xl p-3 text-xs">
                        <span className="font-semibold text-white">{term}:</span>{" "}
                        <span className="text-[#9AA6BC]">{String(meaning)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {sarcasmRules.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6F7A8E] mb-2.5">
                    Sarcasm Detection Rules
                  </h3>
                  <ul className="space-y-1.5 list-disc list-inside text-xs text-[#A9B4C7]">
                    {sarcasmRules.map((rule, i) => (
                      <li key={i}>{rule}</li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          ) : activeTab === "history" ? (
            <div className="space-y-3">
              {history.length === 0 ? (
                <p className="text-sm text-[#6F7A8E]">No update history yet.</p>
              ) : (
                history.map((h, i) => (
                  <div
                    key={i}
                    className="bento-subcard rounded-xl p-4 flex items-start justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-[#c47c9f]/15 border border-[#c47c9f]/30 px-2.5 py-0.5 text-xs font-semibold text-[#d89bbd]">
                          v{h.version}
                        </span>
                        <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[11px] text-[#9AA6BC]">
                          {h.trigger}
                        </span>
                        <span className="text-xs text-[#6F7A8E]">
                          {h.sourcesCount || 0} sources
                        </span>
                      </div>
                      <p className="text-sm text-[#E5EAF4] mt-1.5">{h.summary}</p>
                    </div>
                    <span className="text-xs text-[#6F7A8E] whitespace-nowrap">
                      {h.updatedAt ? new Date(h.updatedAt).toLocaleString() : ""}
                    </span>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div>
              <div className="flex justify-end mb-2">
                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="rounded-full border border-white/[0.1] bg-[#181C26] px-4 py-1.5 text-xs font-medium text-[#D5DCE8] hover:bg-[#222836] hover:text-white transition cursor-pointer"
                >
                  {copied ? "Copied!" : "Copy JSON"}
                </button>
              </div>
              <pre className="rounded-xl border border-white/[0.07] bg-[#0B0E14] p-4 text-xs text-[#C2CBD9] overflow-x-auto leading-relaxed">
                {JSON.stringify(ctx, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
