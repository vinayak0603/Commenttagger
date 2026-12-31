import { useCallback, useEffect, useRef, useState } from "react";
import ConfirmDeleteModal from "../components/ConfirmDeleteModal";
import TaggedCommentsTable from "../components/TaggedCommentsTable";
import TagsPercentageView from "../components/TagsPercentageView";
import PostLinkAnalyzer from "../components/PostLinkAnalyzer";
import { API_BASE, StatusBadge, formatDuration, formatRelativeTime } from "../utils/format";

const WORKSPACE_TABS = [
  { id: "comments", label: "Tagged Comments" },
  { id: "untagged", label: "Untagged Comments" },
  { id: "tags-percentage", label: "Tags Percentage" },
  { id: "tagger", label: "Tag New Comments" },
  { id: "sources", label: "Add Context / Sources" },
  { id: "overview", label: "Cast, Events & Info" },
];

export default function ShowWorkspacePage({
  showId,
  initialTab = "comments",
  onNavigate,
  onShowsChanged,
  onRequestDeleteShow,
}) {
  const [show, setShow] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(initialTab);
  const [showJson, setShowJson] = useState(false);
  const [copied, setCopied] = useState(false);

  // Stored Tagged Comments & Review state
  const [storedComments, setStoredComments] = useState([]);
  const [untaggedComments, setUntaggedComments] = useState([]);
  const [loadingUntagged, setLoadingUntagged] = useState(false);
  const [storedCounts, setStoredCounts] = useState({
    total: 0,
    pending: 0,
    approved: 0,
    corrected: 0,
    untagged: 0,
  });
  const [reviewFilter, setReviewFilter] = useState("all");
  const [loadingStored, setLoadingStored] = useState(false);

  // Tag New Comments state
  const [commentsInput, setCommentsInput] = useState("");
  const [analyzedPost, setAnalyzedPost] = useState(null);
  const [pendingPostUrl, setPendingPostUrl] = useState("");
  const [tagging, setTagging] = useState(false);
  const [tagJob, setTagJob] = useState(null);
  const [tagError, setTagError] = useState("");
  const [taggedData, setTaggedData] = useState(null);
  const [downloadingExcel, setDownloadingExcel] = useState(false);

  // Add Sources / Context state
  const [inputMode, setInputMode] = useState("urls");
  const [urlsInput, setUrlsInput] = useState("");
  const [textTitle, setTextTitle] = useState("");
  const [textContent, setTextContent] = useState("");
  const [submittingSources, setSubmittingSources] = useState(false);
  const [sourceError, setSourceError] = useState("");
  const [sourceToDelete, setSourceToDelete] = useState(null);
  const [confirmDeleteAllComments, setConfirmDeleteAllComments] = useState(false);
  const [deletingAllComments, setDeletingAllComments] = useState(false);

  const pollTimerRef = useRef(null);
  const autoDownloadedJobRef = useRef(null);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const fetchShow = useCallback(async () => {
    if (!showId) return;
    try {
      const res = await fetch(`${API_BASE}/api/shows/${showId}`);
      if (res.ok) {
        const data = await res.json();
        setShow(data.show);
      }
    } finally {
      setLoading(false);
    }
  }, [showId]);

  const fetchStoredComments = useCallback(
    async (statusFilter = reviewFilter) => {
      if (!showId) return;
      setLoadingStored(true);
      try {
        const res = await fetch(
          `${API_BASE}/api/shows/${showId}/comments?status=${statusFilter}&limit=250`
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
    [showId, reviewFilter]
  );

  const fetchUntaggedComments = useCallback(async () => {
    if (!showId) return;
    setLoadingUntagged(true);
    try {
      const res = await fetch(
        `${API_BASE}/api/shows/${showId}/comments?status=untagged&limit=1000`
      );
      if (res.ok) {
        const data = await res.json();
        setUntaggedComments(data.comments || []);
        if (data.counts) setStoredCounts(data.counts);
      }
    } finally {
      setLoadingUntagged(false);
    }
  }, [showId]);

  const startPollingJob = useCallback(
    (jobId, downloadOnDone = false) => {
      stopPolling();
      const pollOnce = async () => {
        try {
          const pollRes = await fetch(`${API_BASE}/api/tag-jobs/${jobId}`);
          if (!pollRes.ok) return;
          const jobData = await pollRes.json();
          setTagJob(jobData);

          if (jobData.status === "running") {
            setTagging(true);
            return;
          }

          stopPolling();
          setTagging(false);
          fetchStoredComments(reviewFilter);

          if ((jobData.status === "done" || jobData.status === "partial") && jobData.result) {
            setTaggedData(jobData.result);
            if (downloadOnDone && autoDownloadedJobRef.current !== jobData.jobId) {
              autoDownloadedJobRef.current = jobData.jobId;
              // Download Excel automatically if user stayed on page
              const expRes = await fetch(
                `${API_BASE}/api/shows/${showId}/tag-comments/export`,
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    results: jobData.result.results,
                    summary: jobData.result.summary,
                  }),
                }
              );
              if (expRes.ok) {
                const blob = await expRes.blob();
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `${jobData.result.showName || "tagged"}_comments.xlsx`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                window.URL.revokeObjectURL(url);
              }
            }
          } else if (jobData.status === "error") {
            setTagError(jobData.error || "Tagging agent encountered an error.");
          }
        } catch {
          // Transient network blip — keep polling so nothing is lost!
        }
      };

      pollOnce();
      pollTimerRef.current = setInterval(pollOnce, 1200);
    },
    [stopPolling, fetchStoredComments, reviewFilter, showId]
  );

  useEffect(() => {
    setLoading(true);
    setActiveTab(initialTab || "comments");
    setTaggedData(null);
    setTagJob(null);
    setTagError("");
    stopPolling();
    fetchShow();

    // Auto-reconnect to any active background tagging job (survives reload & tab switching!)
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/shows/${showId}/tag-jobs/active`);
        if (res.ok) {
          const data = await res.json();
          if (data.job) {
            setTagJob(data.job);
            if (data.job.status === "running") {
              setTagging(true);
              startPollingJob(data.job.jobId, false);
            }
          }
        }
      } catch {
        // ignore if offline
      }
    })();

    return () => stopPolling();
  }, [showId, initialTab, fetchShow, stopPolling, startPollingJob]);

  useEffect(() => {
    fetchStoredComments(reviewFilter);
  }, [fetchStoredComments, reviewFilter]);

  useEffect(() => {
    if (activeTab === "untagged") {
      fetchUntaggedComments();
    }
  }, [activeTab, fetchUntaggedComments]);

  useEffect(() => {
    if (!show?._id) return;
    const isWorking =
      show.status === "updating" ||
      show.status === "building" ||
      (show.userSources || []).some((s) => s.status === "queued" || s.status === "reading");
    if (!isWorking) return;

    const timer = setInterval(fetchShow, 2200);
    return () => clearInterval(timer);
  }, [show, fetchShow]);

  async function handleStopJob() {
    if (!tagJob?.jobId) return;
    try {
      const res = await fetch(`${API_BASE}/api/tag-jobs/${tagJob.jobId}/stop`, {
        method: "POST",
      });
      if (res.ok) {
        const data = await res.json();
        stopPolling();
        setTagging(false);
        setTagJob(data);
        fetchStoredComments(reviewFilter);
        fetchUntaggedComments();
      }
    } catch {
      // ignore transient error
    }
  }

  async function handleTagAllUntaggedShow() {
    if (!show?._id) return;
    setTagError("");
    try {
      const res = await fetch(`${API_BASE}/api/shows/${show._id}/tag-untagged`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setTagError(data.error || "Failed to resume untagged comments.");
        return;
      }
      if (data.job) {
        setTagJob(data.job);
        setTagging(true);
        startPollingJob(data.job.jobId, false);
        setUntaggedComments([]);
        fetchStoredComments(reviewFilter);
      }
    } catch {
      setTagError("Cannot reach backend server.");
    }
  }

  async function handleRefresh() {
    if (!show?._id) return;
    const res = await fetch(`${API_BASE}/api/shows/${show._id}/refresh`, { method: "POST" });
    if (res.ok) {
      fetchShow();
      if (onShowsChanged) onShowsChanged();
    }
  }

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
    if (!show) return;
    setDownloadingExcel(true);
    try {
      const res = await fetch(`${API_BASE}/api/shows/${show._id}/tag-comments/export`, {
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

  async function handleTagComments(e) {
    e.preventDefault();
    setTagError("");
    if (!show) return;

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
      const payload = { comments: lines };
      if (analyzedPost?._id) {
        payload.postAnalysisId = analyzedPost._id;
      } else if (pendingPostUrl.trim()) {
        payload.postUrl = pendingPostUrl.trim();
      }
      const startRes = await fetch(`${API_BASE}/api/shows/${show._id}/tag-comments/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const startData = await startRes.json();
      if (!startRes.ok) {
        setTagError(startData.error || "Failed to start tagging job.");
        setTagging(false);
        setTagJob(null);
        return;
      }

      setTagJob(startData);
      startPollingJob(startData.jobId, true);
    } catch (err) {
      setTagError(err.message || "Cannot reach backend server.");
      setTagging(false);
    }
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
      const res = await fetch(`${API_BASE}/api/shows/${show._id}/sources`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setSourceError(data.error || "Failed to add sources.");
        return;
      }
      setUrlsInput("");
      setTextTitle("");
      setTextContent("");
      if (data.show) setShow(data.show);
      if (onShowsChanged) onShowsChanged();
    } catch {
      setSourceError("Cannot reach backend server.");
    } finally {
      setSubmittingSources(false);
    }
  }

  async function handleConfirmDeleteAllComments() {
    if (!show?._id) return;
    setDeletingAllComments(true);
    try {
      const res = await fetch(`${API_BASE}/api/shows/${show._id}/comments`, {
        method: "DELETE",
      });
      if (res.ok) {
        setStoredComments([]);
        setStoredCounts({ total: 0, pending: 0, approved: 0, corrected: 0 });
        setTaggedData(null);
      }
    } finally {
      setDeletingAllComments(false);
      setConfirmDeleteAllComments(false);
    }
  }

  async function handleConfirmDeleteSource() {
    if (!sourceToDelete || !show?._id) return;
    try {
      const res = await fetch(
        `${API_BASE}/api/shows/${show._id}/sources/${sourceToDelete._id}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        const data = await res.json();
        if (data.show) setShow(data.show);
        if (onShowsChanged) onShowsChanged();
      }
    } finally {
      setSourceToDelete(null);
    }
  }

  function handleCopyJson() {
    navigator.clipboard.writeText(JSON.stringify(show?.context || {}, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  if (loading) {
    return (
      <div className="corp-card rounded-lg flex items-center justify-center py-20 text-slate-600 gap-3 text-xs">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-blue-800 border-t-transparent" />
        Loading show workspace...
      </div>
    );
  }

  if (!show) {
    return (
      <div className="corp-card rounded-lg p-12 text-center space-y-4">
        <h3 className="text-base font-semibold text-slate-900">Show Not Found</h3>
        <button
          type="button"
          onClick={() => onNavigate("/")}
          className="btn-primary rounded-md px-5 py-2 text-xs cursor-pointer"
        >
          ← Back to Shows
        </button>
      </div>
    );
  }

  const ctx = show.context || {};
  const info = ctx.show_info || {};
  const people = ctx.people || {};
  const gangs = Array.isArray(ctx.gangs) ? ctx.gangs : [];
  const relationships = Array.isArray(ctx.relationships) ? ctx.relationships : [];
  const events = Array.isArray(ctx.events) ? ctx.events : [];
  const slang = ctx.slang_and_sarcasm_guide?.hinglish_slang || {};
  const sarcasmRules = ctx.slang_and_sarcasm_guide?.sarcasm_rules || [];
  const userSources = Array.isArray(show.userSources) ? [...show.userSources].reverse() : [];
  const history = Array.isArray(show.updateHistory) ? [...show.updateHistory].reverse() : [];

  const parsedCommentCount = commentsInput
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean).length;

  return (
    <div className="space-y-5">
      {/* Show Header Card */}
      <div className="corp-card rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-4 p-5 border-b border-blue-800">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => onNavigate("/")}
              className="text-xs font-medium text-blue-800 hover:underline cursor-pointer"
            >
              ← Back to All Shows
            </button>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <h2 className="text-lg font-bold text-slate-900">
                {show.showName} — {show.season}
              </h2>
              <StatusBadge status={show.status} />
              {show.version > 0 && (
                <span className="rounded border border-blue-800 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-800">
                  v{show.version}
                </span>
              )}
            </div>
            {show.status === "updating" || show.status === "building" ? (
              <p className="text-xs text-blue-800">{show.progressStep}</p>
            ) : (
              <p className="text-xs text-slate-600">
                {info.network ? `${info.network} · ` : ""}
                Updated {formatRelativeTime(show.lastUpdatedAt)} · Auto-refresh{" "}
                {formatRelativeTime(show.nextUpdateAt)}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={show.status === "building" || show.status === "updating"}
              onClick={handleRefresh}
              className="btn-secondary rounded-md px-3.5 py-1.5 text-xs disabled:opacity-40 cursor-pointer"
            >
              ↻ Re-analyze Model
            </button>
            <button
              type="button"
              onClick={() => onRequestDeleteShow(show)}
              className="rounded-md border border-blue-800 bg-red-50 px-3.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 cursor-pointer"
            >
              Delete Show
            </button>
          </div>
        </div>

        {/* Clean Corporate Tab Bar */}
        <div className="flex flex-wrap items-center gap-1 bg-[#faf8f5] px-5 pt-2">
          {WORKSPACE_TABS.map((t) => {
            const isActive = activeTab === t.id;
            const badge =
              t.id === "comments"
                ? ` (${storedCounts.total})`
                : t.id === "untagged"
                  ? ` (${storedCounts.untagged || 0})`
                  : t.id === "sources"
                    ? ` (${userSources.length})`
                    : "";
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-4 py-2.5 text-xs font-medium border-b-2 transition cursor-pointer ${
                  isActive
                    ? "border-blue-800 text-blue-800 bg-[#fefdfb] rounded-t-md"
                    : "border-transparent text-slate-600 hover:text-slate-900"
                }`}
              >
                {t.label}
                {badge}
              </button>
            );
          })}
        </div>
      </div>

      {/* Persistent Background Tagging / Partial Save Status Banner (visible across ALL tabs!) */}
      {tagJob && tagJob.status === "running" && (
        <div className="corp-card rounded-lg border-blue-800 bg-[#f7f4ef] p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-blue-800 border-t-transparent" />
              <div>
                <div className="text-xs font-semibold text-blue-800">
                  Background AI Tagging Running (Safe to reload or switch tabs)
                </div>
                <div className="text-[11px] text-slate-600">{tagJob.stage}</div>
              </div>
            </div>
            <div className="flex items-center gap-4 text-xs tabular-nums">
              <span>
                Done:{" "}
                <strong className="text-slate-900">
                  {(tagJob.processedComments || 0).toLocaleString()} /{" "}
                  {(tagJob.totalComments || 0).toLocaleString()}
                </strong>
              </span>
              <span>
                Saved to DB:{" "}
                <strong className="text-emerald-700">
                  {(tagJob.savedComments || 0).toLocaleString()}
                </strong>
              </span>
              <span>
                ETA:{" "}
                <strong className="text-blue-800">{formatDuration(tagJob.etaSec)}</strong>
              </span>
              <button
                type="button"
                onClick={handleStopJob}
                className="rounded border border-blue-800 bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-100 cursor-pointer"
              >
                Stop Job
              </button>
            </div>
          </div>
          <div className="h-1.5 w-full rounded bg-[#ebe6dd] overflow-hidden">
            <div
              className="h-full bg-blue-800 transition-all duration-500"
              style={{ width: `${Math.max(4, tagJob.percent || 0)}%` }}
            />
          </div>
        </div>
      )}

      {tagJob && tagJob.status === "partial" && (
        <div className="rounded-lg border border-blue-800 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-amber-900">
              Job Interrupted — {(tagJob.savedComments || 0).toLocaleString()} Analyzed Comments Safely Saved in MongoDB
            </div>
            <div className="text-[11px] text-amber-800 mt-0.5">
              {tagJob.stage}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab("comments");
                fetchStoredComments("all");
              }}
              className="btn-secondary rounded-md px-3 py-1.5 text-xs cursor-pointer"
            >
              View Saved Comments
            </button>
            <a
              href={`${API_BASE}/api/shows/${show._id}/comments/export`}
              className="btn-primary rounded-md px-3 py-1.5 text-xs"
            >
              Download Saved Excel (.xlsx)
            </a>
          </div>
        </div>
      )}

      {/* TAB 1: ALREADY TAGGED COMMENTS & REVIEW */}
      {activeTab === "comments" && (
        <div className="corp-card rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-800 pb-4">
            <div>
              <h3 className="text-sm font-semibold text-blue-800">
                Tagged Comments for {show.showName}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Click <strong className="text-emerald-700">✓</strong> if the AI tag is correct, or{" "}
                <strong className="text-red-700">✕</strong> to correct it and train the model.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("tagger")}
                className="btn-secondary rounded-md px-3.5 py-1.5 text-xs cursor-pointer"
              >
                + Tag New Comments
              </button>
              <a
                href={`${API_BASE}/api/shows/${show._id}/comments/export`}
                className="btn-primary inline-flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs"
              >
                Download Verified Excel (.xlsx)
              </a>
            </div>
          </div>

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
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                    reviewFilter === f.id
                      ? "border-blue-800 bg-blue-800 text-white"
                      : "border-blue-800 bg-[#fefdfb] text-slate-700 hover:bg-[#faf8f5]"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fetchStoredComments(reviewFilter)}
                className="btn-secondary rounded-md px-3 py-1.5 text-xs cursor-pointer"
              >
                ↻ Refresh
              </button>
              {storedCounts.total > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteAllComments(true)}
                  className="rounded-md border border-blue-800 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 cursor-pointer"
                >
                  Delete All Comments
                </button>
              )}
            </div>
          </div>

          {loadingStored ? (
            <div className="flex items-center justify-center py-12 text-xs text-slate-600 gap-2">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-blue-800 border-t-transparent" />
              Loading tagged comments...
            </div>
          ) : storedComments.length === 0 ? (
            <div className="corp-subcard rounded-md p-10 text-center text-xs text-slate-600 space-y-3">
              <p>No tagged comments found in this filter for {show.showName}.</p>
              <button
                type="button"
                onClick={() => setActiveTab("tagger")}
                className="btn-primary rounded-md px-4 py-2 text-xs cursor-pointer"
              >
                Tag New Comments →
              </button>
            </div>
          ) : (
            <TaggedCommentsTable
              rows={storedComments}
              showId={show._id}
              apiBase={API_BASE}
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
      )}

      {/* TAB: UNTAGGED COMMENTS */}
      {activeTab === "untagged" && (
        <div className="corp-card rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-800 pb-4">
            <div>
              <h3 className="text-sm font-semibold text-blue-800">
                Untagged Comments ({storedCounts.untagged || 0})
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Comments saved here when a tagging job is stopped early so zero comments are ever lost. Excluded from Tags Percentage until tagged.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={fetchUntaggedComments}
                className="btn-secondary rounded-md px-3 py-1.5 text-xs cursor-pointer"
              >
                ↻ Refresh
              </button>
              <button
                type="button"
                disabled={tagging || (storedCounts.untagged || 0) === 0}
                onClick={handleTagAllUntaggedShow}
                className="btn-primary rounded-md px-4 py-1.5 text-xs disabled:opacity-40 cursor-pointer"
              >
                {tagging
                  ? "Tagging Running..."
                  : `Tag All Untagged (${(storedCounts.untagged || 0).toLocaleString()})`}
              </button>
            </div>
          </div>

          {loadingUntagged ? (
            <div className="py-12 text-center text-xs text-slate-600">
              Loading untagged comments...
            </div>
          ) : untaggedComments.length === 0 ? (
            <div className="corp-subcard rounded-md p-10 text-center text-xs text-slate-600">
              All comments are tagged! No untagged comments waiting.
            </div>
          ) : (
            <div className="rounded-lg border border-blue-800 overflow-hidden bg-[#fefdfb]">
              <div className="max-h-[520px] overflow-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 z-10 bg-[#f5f2ec] text-slate-700 border-b border-blue-800">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold w-14 text-center border-r border-blue-800">
                        Sr. No.
                      </th>
                      <th className="px-3.5 py-2.5 font-semibold border-r border-blue-800">
                        Comment
                      </th>
                      <th className="px-3.5 py-2.5 font-semibold w-64">
                        Status / Note
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {untaggedComments.map((c, idx) => (
                      <tr key={c._id || idx} className="hover:bg-[#f6f3ed]">
                        <td className="px-3 py-2 text-center font-medium text-slate-600 tabular-nums border-r border-slate-200">
                          {idx + 1}
                        </td>
                        <td className="px-3.5 py-2 text-slate-900 break-words border-r border-slate-200">
                          {c.comment}
                        </td>
                        <td className="px-3.5 py-2 text-[11px] text-amber-800">
                          <span className="inline-block rounded border border-amber-400 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold mr-1.5">
                            Untagged
                          </span>
                          {c.reason || "Pending tagging"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB: TAGS PERCENTAGE (Dynamic Conversation Buckets Report) */}
      {activeTab === "tags-percentage" && (
        <TagsPercentageView
          entityType="show"
          entityId={show._id}
          entityName={`${show.showName} — ${show.season}`}
        />
      )}

      {/* TAB 2: TAG NEW COMMENTS */}
      {activeTab === "tagger" && (
        <div className="space-y-5">
          <form onSubmit={handleTagComments} className="corp-card rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-800 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-blue-800">
                  Tag New Comments for {show.showName}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Paste comments (one per line) or upload a .txt / .csv file. Duplicates &amp;
                  emoji-only comments are skipped automatically.
                </p>
              </div>
              <label className="btn-secondary inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs cursor-pointer">
                <span>↑ Load .txt / .csv</span>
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
              <PostLinkAnalyzer
                entityType="show"
                entityId={show._id}
                analyzedPost={analyzedPost}
                onPostAnalyzed={(post) => {
                  setAnalyzedPost(post);
                  setPendingPostUrl(post?.url || "");
                }}
                onUrlChange={(u) => setPendingPostUrl(u)}
                onClearPost={() => {
                  setAnalyzedPost(null);
                  setPendingPostUrl("");
                }}
                compactLabel="Post Link Context (Instagram / Facebook / YouTube) — Optional"
              />
            </div>

            <div>
              <textarea
                rows={8}
                value={commentsInput}
                onChange={(e) => setCommentsInput(e.target.value)}
                placeholder={
                  "Paste comments here (one comment per line)...\n# dogli saraaaaaa\n#bringbackkaira kaira ko kyu nikala..."
                }
                disabled={tagging}
                className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3.5 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:ring-1 focus:ring-blue-800 focus:outline-none leading-relaxed"
              />
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-600">
                <span>
                  <strong className="text-slate-900">{parsedCommentCount.toLocaleString()}</strong>{" "}
                  comment{parsedCommentCount === 1 ? "" : "s"} detected
                </span>
                <span>Using {show.showName} context model</span>
              </div>
            </div>

            {tagError && (
              <div className="rounded-md border border-blue-800 bg-red-50 px-3.5 py-2 text-xs text-red-700">
                {tagError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-blue-800">
              {commentsInput && !tagging && (
                <button
                  type="button"
                  onClick={() => {
                    setCommentsInput("");
                    setTaggedData(null);
                    setTagJob(null);
                  }}
                  className="btn-secondary rounded-md px-4 py-2 text-xs cursor-pointer"
                >
                  Clear
                </button>
              )}
              <button
                type="submit"
                disabled={tagging}
                className="btn-primary inline-flex items-center gap-2 rounded-md px-5 py-2 text-xs disabled:opacity-50 cursor-pointer"
              >
                {tagging && (
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                )}
                {tagging ? "Tagging..." : "Tag Comments & Download Excel (.xlsx)"}
              </button>
            </div>
          </form>

          {tagging && tagJob && (
            <div className="corp-card rounded-lg border-blue-800/30 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-blue-800">
                    AI Tagging Agent Running
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">{tagJob.stage}</div>
                </div>
                <div className="flex items-center gap-5 text-xs tabular-nums">
                  <div>
                    <div className="text-[10px] uppercase text-slate-500">Completed</div>
                    <div className="font-semibold text-slate-900">
                      {(tagJob.processedComments || 0).toLocaleString()} /{" "}
                      {(tagJob.totalComments || 0).toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-slate-500">Est. Left</div>
                    <div className="font-semibold text-emerald-700">
                      {formatDuration(tagJob.etaSec)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-slate-500">Elapsed</div>
                    <div className="font-semibold text-slate-700">
                      {formatDuration(tagJob.elapsedSec)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <div className="h-2 w-full rounded bg-[#ebe6dd] overflow-hidden">
                  <div
                    className="h-full bg-blue-800 transition-all duration-500"
                    style={{ width: `${Math.max(4, tagJob.percent || 0)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
                  <span>{tagJob.percent || 0}% complete</span>
                  {tagJob.totalBatches > 0 && (
                    <span>
                      Batches: {tagJob.completedBatches} / {tagJob.totalBatches}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {taggedData && (
            <div className="corp-card rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-800 pb-4">
                <div>
                  <div className="text-sm font-semibold text-emerald-800">
                    Tagged {taggedData.total.toLocaleString()} comments &amp; downloaded Excel
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    Sent <strong>{(taggedData.uniqueTextTagged ?? 0).toLocaleString()}</strong>{" "}
                    unique comments to AI · Skipped{" "}
                    <strong>{(taggedData.emojiSkippedCount ?? 0).toLocaleString()}</strong>{" "}
                    emoji-only &amp;{" "}
                    <strong>{(taggedData.duplicateSkippedCount ?? 0).toLocaleString()}</strong>{" "}
                    duplicates
                  </div>
                </div>
                <button
                  type="button"
                  disabled={downloadingExcel}
                  onClick={() => downloadExcelFile(taggedData.results, taggedData.summary)}
                  className="btn-primary rounded-md px-4 py-2 text-xs disabled:opacity-50 cursor-pointer"
                >
                  {downloadingExcel ? "Preparing..." : "Download Excel (.xlsx)"}
                </button>
              </div>

              <TaggedCommentsTable
                rows={taggedData.results || []}
                showId={show._id}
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
                  fetchStoredComments(reviewFilter);
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ADD CONTEXT / SOURCES */}
      {activeTab === "sources" && (
        <div className="corp-card rounded-lg p-5 space-y-6">
          <form onSubmit={handleAddSources} className="corp-subcard rounded-md p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-800 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-blue-800">
                  Add Context to {show.showName}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Paste article links or text notes. AI reads 100% of the content and updates the
                  show model.
                </p>
              </div>
              <div className="inline-flex rounded-md border border-blue-800 bg-[#fefdfb] p-0.5">
                <button
                  type="button"
                  onClick={() => setInputMode("urls")}
                  className={`rounded px-3 py-1 text-xs font-medium cursor-pointer ${
                    inputMode === "urls" ? "bg-blue-800 text-white" : "text-slate-600"
                  }`}
                >
                  URLs
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode("text")}
                  className={`rounded px-3 py-1 text-xs font-medium cursor-pointer ${
                    inputMode === "text" ? "bg-blue-800 text-white" : "text-slate-600"
                  }`}
                >
                  Paste Text
                </button>
              </div>
            </div>

            {inputMode === "urls" ? (
              <textarea
                rows={3}
                value={urlsInput}
                onChange={(e) => setUrlsInput(e.target.value)}
                placeholder={"https://en.wikipedia.org/wiki/...\nhttps://www.indiatimes.com/..."}
                disabled={submittingSources}
                className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3.5 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none font-mono"
              />
            ) : (
              <div className="space-y-3">
                <input
                  type="text"
                  value={textTitle}
                  onChange={(e) => setTextTitle(e.target.value)}
                  placeholder="Context title (optional, e.g. Episode 5 Recap)"
                  disabled={submittingSources}
                  className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3.5 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none"
                />
                <textarea
                  rows={5}
                  value={textContent}
                  onChange={(e) => setTextContent(e.target.value)}
                  placeholder="Paste contestant details, episode summary, rivalries, or rules here..."
                  disabled={submittingSources}
                  className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3.5 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none"
                />
              </div>
            )}

            {sourceError && (
              <div className="rounded-md border border-blue-800 bg-red-50 px-3.5 py-2 text-xs text-red-700">
                {sourceError}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submittingSources}
                className="btn-primary rounded-md px-4 py-2 text-xs disabled:opacity-50 cursor-pointer"
              >
                {submittingSources ? "Queuing..." : "Add Context & Update Model"}
              </button>
            </div>
          </form>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600 mb-3">
              Ingested Sources ({userSources.length})
            </h4>
            {userSources.length === 0 ? (
              <p className="text-xs text-slate-500">No custom context sources added yet.</p>
            ) : (
              <div className="rounded-lg border border-blue-800 overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#f5f2ec] text-slate-700 border-b border-blue-800">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold border-r border-blue-800">Source</th>
                      <th className="px-4 py-2.5 font-semibold border-r border-blue-800 w-44">
                        Status
                      </th>
                      <th className="px-4 py-2.5 font-semibold text-right w-20">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-800 bg-[#fefdfb]">
                    {userSources.map((src) => (
                      <tr key={src._id}>
                        <td className="px-4 py-3 border-r border-blue-800">
                          <div className="font-medium text-slate-900">
                            {src.title || src.url || "Untitled Source"}
                          </div>
                          {src.url && (
                            <a
                              href={src.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[11px] text-blue-800 hover:underline break-all"
                            >
                              {src.url}
                            </a>
                          )}
                          {src.summary && (
                            <p className="text-[11px] text-slate-600 mt-1">{src.summary}</p>
                          )}
                          {src.errorMessage && (
                            <p className="text-[11px] text-red-700 mt-1">{src.errorMessage}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 border-r border-blue-800">
                          {src.status === "ingested" ? (
                            <span className="rounded border border-blue-800 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                              Ingested ({src.chunksProcessed}/{src.totalChunks})
                            </span>
                          ) : src.status === "reading" ? (
                            <span className="rounded border border-blue-800 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-800">
                              Reading {src.chunksProcessed || 0}/{src.totalChunks || "?"}
                            </span>
                          ) : src.status === "error" ? (
                            <span className="rounded border border-blue-800 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-800">
                              Error
                            </span>
                          ) : (
                            <span className="rounded border border-blue-800 bg-[#f5f2ec] px-2 py-0.5 text-[11px] text-slate-700">
                              Queued
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setSourceToDelete(src)}
                            className="rounded border border-blue-800 bg-red-50 px-2 py-1 text-[11px] text-red-700 hover:bg-red-100 cursor-pointer"
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: CAST, EVENTS & INFO */}
      {activeTab === "overview" && (
        <div className="corp-card rounded-lg p-5 space-y-6">
          {info.description && (
            <div className="corp-subcard rounded-md p-4 text-xs text-slate-800 leading-relaxed">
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
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 mb-2">
                  {title} ({list.length})
                </h3>
                <div className="rounded-lg border border-blue-800 overflow-hidden">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#f5f2ec] text-slate-700 border-b border-blue-800">
                      <tr>
                        <th className="px-3.5 py-2 font-semibold border-r border-blue-800 w-48">
                          Name
                        </th>
                        <th className="px-3.5 py-2 font-semibold border-r border-blue-800 w-36">
                          Role / Status
                        </th>
                        <th className="px-3.5 py-2 font-semibold border-r border-blue-800">
                          Aliases
                        </th>
                        <th className="px-3.5 py-2 font-semibold">Context</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-blue-800 bg-[#fefdfb]">
                      {list.map((p, idx) => (
                        <tr key={p.id || idx}>
                          <td className="px-3.5 py-2.5 font-semibold text-slate-900 border-r border-blue-800">
                            {p.name}
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-700 border-r border-blue-800">
                            {p.role || p.status || "—"}
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-600 border-r border-blue-800">
                            {p.aliases?.length ? p.aliases.slice(0, 6).join(", ") : "—"}
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-600">
                            {p.notable_context?.[0] || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null
          )}

          {gangs.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 mb-2">
                Gangs / Camps ({gangs.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {gangs.map((g, i) => (
                  <div key={g.id || i} className="corp-subcard rounded-md p-3.5">
                    <div className="font-semibold text-slate-900 text-xs">{g.name}</div>
                    {g.description && (
                      <p className="text-xs text-slate-600 mt-1">{g.description}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {relationships.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 mb-2">
                Relationships &amp; Rivalries ({relationships.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {relationships.map((r, i) => (
                  <div key={i} className="corp-subcard rounded-md p-3.5 text-xs">
                    <span className="font-semibold text-blue-800">
                      {r.person_1} ↔ {r.person_2}
                    </span>{" "}
                    <span className="text-slate-500">({r.relationship_type})</span>
                    <p className="mt-1 text-slate-700">{r.context}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {events.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 mb-2">
                Events &amp; Controversies ({events.length})
              </h3>
              <div className="space-y-2.5">
                {events.map((ev, i) => (
                  <div key={ev.event_id || i} className="corp-subcard rounded-md p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 text-xs">{ev.title}</span>
                      {ev.event_type && (
                        <span className="rounded border border-blue-800 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                          {ev.event_type}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{ev.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {Object.keys(slang).length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 mb-2">
                Show Hinglish Slang ({Object.keys(slang).length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {Object.entries(slang).map(([term, meaning]) => (
                  <div key={term} className="corp-subcard rounded-md p-3 text-xs">
                    <span className="font-semibold text-slate-900">{term}:</span>{" "}
                    <span className="text-slate-600">{String(meaning)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {sarcasmRules.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 mb-2">
                Sarcasm Detection Rules
              </h3>
              <ul className="space-y-1 list-disc list-inside text-xs text-slate-700">
                {sarcasmRules.map((rule, i) => (
                  <li key={i}>{rule}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="border-t border-blue-800 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Model Update History ({history.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowJson((v) => !v)}
                className="btn-secondary rounded-md px-3 py-1 text-xs cursor-pointer"
              >
                {showJson ? "Hide Raw JSON" : "View Raw JSON"}
              </button>
            </div>

            {history.length > 0 && (
              <div className="rounded-lg border border-blue-800 overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#f5f2ec] text-slate-700 border-b border-blue-800">
                    <tr>
                      <th className="px-3 py-2 font-semibold border-r border-blue-800 w-20">Ver</th>
                      <th className="px-3 py-2 font-semibold border-r border-blue-800 w-28">
                        Trigger
                      </th>
                      <th className="px-3 py-2 font-semibold border-r border-blue-800">Summary</th>
                      <th className="px-3 py-2 font-semibold w-40">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-800 bg-[#fefdfb]">
                    {history.map((h, i) => (
                      <tr key={i}>
                        <td className="px-3 py-2 font-semibold text-blue-800 border-r border-blue-800">
                          v{h.version}
                        </td>
                        <td className="px-3 py-2 text-slate-700 border-r border-blue-800">
                          {h.trigger}
                        </td>
                        <td className="px-3 py-2 text-slate-700 border-r border-blue-800">
                          {h.summary}
                        </td>
                        <td className="px-3 py-2 text-slate-500">
                          {h.updatedAt ? new Date(h.updatedAt).toLocaleString() : ""}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {showJson && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-900">Raw Context JSON</span>
                  <button
                    type="button"
                    onClick={handleCopyJson}
                    className="btn-secondary rounded-md px-3 py-1 text-xs cursor-pointer"
                  >
                    {copied ? "Copied!" : "Copy JSON"}
                  </button>
                </div>
                <pre className="rounded-md border border-blue-800 bg-[#faf8f5] p-4 text-xs text-slate-800 overflow-x-auto leading-relaxed max-h-[400px]">
                  {JSON.stringify(ctx, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        isOpen={Boolean(sourceToDelete)}
        title="Remove Source?"
        message={`Remove "${sourceToDelete?.title || sourceToDelete?.url || "this source"}" from ${show.showName}?`}
        confirmLabel="Remove Source"
        onCancel={() => setSourceToDelete(null)}
        onConfirm={handleConfirmDeleteSource}
      />

      <ConfirmDeleteModal
        isOpen={confirmDeleteAllComments}
        title={`Delete ALL comments for "${show.showName}"?`}
        message={`This will permanently delete all ${storedCounts.total.toLocaleString()} stored comments for "${show.showName}". The show and its context model will remain intact.`}
        confirmLabel="Delete All Comments"
        loading={deletingAllComments}
        onCancel={() => setConfirmDeleteAllComments(false)}
        onConfirm={handleConfirmDeleteAllComments}
      />
    </div>
  );
}
