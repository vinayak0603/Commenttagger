import { useEffect, useState } from "react";
import TaggedCommentsTable from "../components/TaggedCommentsTable";
import { API_BASE, formatDuration } from "../utils/format";

export default function BatchTaggerPage({
  shows,
  initialShowId = "",
  onNavigate,
  onUsageRefresh,
}) {
  const [selectedShowId, setSelectedShowId] = useState(initialShowId);
  const [commentsInput, setCommentsInput] = useState("");
  const [tagging, setTagging] = useState(false);
  const [tagJob, setTagJob] = useState(null);
  const [tagError, setTagError] = useState("");
  const [taggedData, setTaggedData] = useState(null);
  const [downloadingExcel, setDownloadingExcel] = useState(false);

  useEffect(() => {
    if (initialShowId) {
      setSelectedShowId(initialShowId);
    } else if (!selectedShowId && shows.length > 0) {
      const ready = shows.find((s) => s.status === "ready") || shows[0];
      setSelectedShowId(ready._id);
    }
  }, [initialShowId, shows, selectedShowId]);

  const activeShow = shows.find((s) => s._id === selectedShowId) || null;
  const parsedCommentCount = commentsInput
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean).length;

  function handleLoadTxtFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCommentsInput(String(reader.result || ""));
      setTagError("");
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  async function downloadExcelFile(results, summary) {
    if (!activeShow) return;
    setDownloadingExcel(true);
    try {
      const res = await fetch(
        `${API_BASE}/api/shows/${activeShow._id}/tag-comments/export`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ results, summary }),
        }
      );
      if (!res.ok) throw new Error("Failed to generate Excel file");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${activeShow.showKey || "tagged"}_comments.xlsx`;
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

  async function handleTagComments(e) {
    e.preventDefault();
    setTagError("");

    if (!activeShow) {
      setTagError("Please select a show first.");
      return;
    }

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
      const startRes = await fetch(
        `${API_BASE}/api/shows/${activeShow._id}/tag-comments/start`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ comments: lines }),
        }
      );
      const startData = await startRes.json();
      if (!startRes.ok) {
        setTagError(startData.error || "Failed to start tagging job.");
        setTagging(false);
        setTagJob(null);
        return;
      }

      setTagJob(startData);
      const jobId = startData.jobId;

      while (true) {
        await new Promise((r) => setTimeout(r, 700));
        const pollRes = await fetch(`${API_BASE}/api/tag-jobs/${jobId}`);
        const jobData = await pollRes.json();

        if (!pollRes.ok) {
          throw new Error(jobData.error || "Lost connection to tagging job.");
        }

        setTagJob(jobData);

        if (jobData.status === "done" && jobData.result) {
          setTaggedData(jobData.result);
          setTagging(false);
          if (onUsageRefresh) onUsageRefresh();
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

  return (
    <div className="space-y-6">
      {/* Page Header Strip */}
      <div className="bento-card rounded-[26px] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#8A899C] mb-1">
              Target Show Model
            </label>
            <select
              value={selectedShowId}
              disabled={tagging || shows.length === 0}
              onChange={(e) => {
                setSelectedShowId(e.target.value);
                setTaggedData(null);
                setTagError("");
              }}
              className="rounded-2xl border border-white/[0.1] bg-[#14121E] px-4 py-2 text-xs font-medium text-white focus:border-[#c47c9f]/60 focus:outline-none min-w-[260px]"
            >
              {shows.length === 0 ? (
                <option value="">No shows available</option>
              ) : (
                shows.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.showName} — {s.season} ({s.status})
                  </option>
                ))
              )}
            </select>
          </div>
          {activeShow && (
            <button
              type="button"
              onClick={() => onNavigate(`/shows/${activeShow._id}`)}
              className="btn-glass mt-4 rounded-full px-4 py-2 text-xs font-medium cursor-pointer"
            >
              Inspect Show Context →
            </button>
          )}
        </div>

        <label className="btn-glass inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium cursor-pointer">
          <span>↑ Load .txt / .csv File</span>
          <input
            type="file"
            accept=".txt,.csv"
            onChange={handleLoadTxtFile}
            className="hidden"
            disabled={tagging}
          />
        </label>
      </div>

      {/* Main Comment Input Form */}
      <form
        onSubmit={handleTagComments}
        className="bento-card rounded-[28px] p-6 space-y-4"
      >
        <div>
          <textarea
            rows={9}
            value={commentsInput}
            onChange={(e) => setCommentsInput(e.target.value)}
            placeholder={
              "Paste your comments here (one comment per line)...\n# dogli saraaaaaa\n#bringbackkaira kaira ko kyu nikala...\n😍😍😍"
            }
            disabled={tagging}
            className="w-full rounded-2xl border border-white/[0.08] bg-[#0E0D14]/90 px-4 py-3.5 text-xs text-white placeholder-[#5C667A] focus:border-[#c47c9f]/60 focus:outline-none focus:ring-2 focus:ring-[#c47c9f]/15 leading-relaxed transition"
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8E8D9E]">
            <span>
              <strong className="text-white">{parsedCommentCount.toLocaleString()}</strong> comment
              {parsedCommentCount === 1 ? "" : "s"} detected
            </span>
            <span>
              Auto-skips emoji-only &amp; duplicates (0 tokens) · Multi-intent Hinglish NLP
            </span>
          </div>
        </div>

        {tagError && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
            {tagError}
          </div>
        )}

        <div className="flex items-center justify-end gap-3">
          {commentsInput && !tagging && (
            <button
              type="button"
              onClick={() => {
                setCommentsInput("");
                setTaggedData(null);
                setTagJob(null);
              }}
              className="btn-glass rounded-full px-4 py-2 text-xs cursor-pointer"
            >
              Clear
            </button>
          )}
          <button
            type="submit"
            disabled={tagging || !activeShow}
            className="btn-pink inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            {tagging && (
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            )}
            {tagging ? "Tagging..." : "Tag Comments & Download Excel (.xlsx)"}
          </button>
        </div>
      </form>

      {/* Live AI Agent Progress Panel */}
      {tagging && tagJob && (
        <div className="bento-hero rounded-[28px] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#c47c9f] opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#c47c9f]" />
              </span>
              <div>
                <div className="text-sm font-semibold text-white">AI Tagging Agent Active</div>
                <div className="text-xs text-[#d89bbd]">{tagJob.stage}</div>
              </div>
            </div>

            <div className="flex items-center gap-5 text-xs tabular-nums">
              <div className="text-right">
                <div className="text-[10px] uppercase tracking-wider text-[#8E8D9E]">Completed</div>
                <div className="font-semibold text-white">
                  {(tagJob.processedComments || 0).toLocaleString()} /{" "}
                  {(tagJob.totalComments || 0).toLocaleString()}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] uppercase tracking-wider text-[#8E8D9E]">
                  Est. Remaining
                </div>
                <div className="font-semibold text-emerald-300">
                  {formatDuration(tagJob.etaSec)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] uppercase tracking-wider text-[#8E8D9E]">Elapsed</div>
                <div className="font-semibold text-[#D5DCE8]">
                  {formatDuration(tagJob.elapsedSec)}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="h-2 w-full rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#8e476b] via-[#c47c9f] to-[#d89bbd] shadow-[0_0_8px_rgba(184,115,153,0.5)] transition-all duration-500 ease-out"
                style={{ width: `${Math.max(4, tagJob.percent || 0)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#8E8D9E] tabular-nums">
              <span>{tagJob.percent || 0}% complete</span>
              {tagJob.totalBatches > 0 && (
                <span>
                  Batches: {tagJob.completedBatches} / {tagJob.totalBatches} (5 parallel keys)
                </span>
              )}
            </div>
          </div>

          {Array.isArray(tagJob.logs) && tagJob.logs.length > 0 && (
            <div className="rounded-xl border border-white/[0.07] bg-[#0B0A10]/80 px-3.5 py-2.5 space-y-1 font-mono text-[11px] text-[#A8A7BB]">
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

      {/* Results + Inline Review & Train */}
      {taggedData && activeShow && (
        <div className="space-y-4">
          <div className="bento-card rounded-[24px] border border-emerald-500/25 p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-emerald-300">
                Tagged {taggedData.total.toLocaleString()} comments &amp; downloaded Excel!
              </div>
              <div className="mt-1 text-[11px] text-[#A8A7BB]">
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
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {(taggedData.summary || []).map((s) => (
                  <span
                    key={s.tag}
                    className="rounded-full border border-white/[0.08] bg-[#14121E] px-2.5 py-0.5 text-[11px] text-[#D5DCE8]"
                  >
                    {s.tag}: <strong className="text-white">{s.count}</strong> ({s.percentage})
                  </span>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate(`/review?show=${activeShow._id}`)}
                className="btn-glass rounded-full px-4 py-2 text-xs cursor-pointer"
              >
                Open Review Queue →
              </button>
              <button
                type="button"
                disabled={downloadingExcel}
                onClick={() => downloadExcelFile(taggedData.results, taggedData.summary)}
                className="btn-pink rounded-full px-4 py-2 text-xs disabled:opacity-50 cursor-pointer"
              >
                {downloadingExcel ? "Preparing..." : "Download Excel (.xlsx)"}
              </button>
            </div>
          </div>

          <TaggedCommentsTable
            rows={taggedData.results || []}
            showId={activeShow._id}
            apiBase={API_BASE}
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
            }}
          />
        </div>
      )}
    </div>
  );
}
