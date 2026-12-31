import { useCallback, useEffect, useState } from "react";
import ConfirmDeleteModal from "../components/ConfirmDeleteModal";
import TagsPercentageView from "../components/TagsPercentageView";
import PostLinkAnalyzer from "../components/PostLinkAnalyzer";
import { API_BASE, StatusBadge } from "../utils/format";
import { exportMovieReportAsPdf } from "../utils/exportMoviePdf";

const TABS = [
  { id: "comments", label: "Tagged Comments" },
  { id: "untagged", label: "Untagged Comments" },
  { id: "tags-percentage", label: "Tags Percentage" },
  { id: "tagger", label: "Tag Comments" },
  { id: "report", label: "Client Report" },
  { id: "context", label: "Context & Sources" },
];

export default function MovieWorkspacePage({
  movieId,
  onNavigate,
  onMoviesChanged,
  onRequestDeleteMovie,
}) {
  const [movie, setMovie] = useState(null);
  const [sources, setSources] = useState([]);
  const [generalCount, setGeneralCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("comments");

  // Comments sub-tab state (All / General / Post A / Post B...)
  const [comments, setComments] = useState([]);
  const [totalCommentsCount, setTotalCommentsCount] = useState(0);
  const [taggedCount, setTaggedCount] = useState(0);
  const [untaggedCount, setUntaggedCount] = useState(0);
  const [sourceFilter, setSourceFilter] = useState("all");
  const [sentimentFilter, setSentimentFilter] = useState("all");
  const [loadingComments, setLoadingComments] = useState(false);

  // Tagging state
  const [tagMode, setTagMode] = useState("general"); // "general" | "post" | "youtube"
  const [selectedSourceId, setSelectedSourceId] = useState("new");
  const [analyzedPost, setAnalyzedPost] = useState(null);
  const [analyzedSource, setAnalyzedSource] = useState(null);
  const [newPostUrl, setNewPostUrl] = useState("");
  const [newPostLabel, setNewPostLabel] = useState("");
  const [newPostType, setNewPostType] = useState("official_post");
  const [newPostAuthor, setNewPostAuthor] = useState("");
  const [newPostCaption, setNewPostCaption] = useState("");
  const [commentsInput, setCommentsInput] = useState("");
  const [tagging, setTagging] = useState(false);
  const [tagResult, setTagResult] = useState(null);
  const [tagError, setTagError] = useState("");

  // Real-time YouTube Auto-Fetch & Tag state
  const [ytJob, setYtJob] = useState(null);
  const [ytSourceId, setYtSourceId] = useState("trailer");
  const [ytCustomUrl, setYtCustomUrl] = useState("");
  const [ytLabel, setYtLabel] = useState("");
  const [ytMaxComments, setYtMaxComments] = useState(500);
  const [ytStarting, setYtStarting] = useState(false);
  const [ytError, setYtError] = useState("");

  // Report state
  const [reportData, setReportData] = useState(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);

  // Context & source delete state
  const [showJson, setShowJson] = useState(false);
  const [sourceToDelete, setSourceToDelete] = useState(null);
  const [confirmDeleteAllComments, setConfirmDeleteAllComments] = useState(false);
  const [deletingAllComments, setDeletingAllComments] = useState(false);

  const fetchMovie = useCallback(async () => {
    if (!movieId) return;
    try {
      const res = await fetch(`${API_BASE}/api/movies/${movieId}`);
      if (res.ok) {
        const data = await res.json();
        setMovie(data.movie);
        setSources(data.sources || []);
        setGeneralCount(data.generalCount || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [movieId]);

  const fetchComments = useCallback(async () => {
    if (!movieId) return;
    setLoadingComments(true);
    const taggedState = activeTab === "untagged" ? "untagged" : "tagged";
    try {
      const res = await fetch(
        `${API_BASE}/api/movies/${movieId}/comments?sourceId=${encodeURIComponent(
          sourceFilter
        )}&sentiment=${encodeURIComponent(
          activeTab === "untagged" ? "all" : sentimentFilter
        )}&taggedState=${taggedState}&limit=all`
      );
      if (res.ok) {
        const data = await res.json();
        setComments(data.comments || []);
        setTotalCommentsCount(data.totalCount || 0);
        setGeneralCount(data.generalCount || 0);
        setUntaggedCount(data.untaggedCount || 0);
        setTaggedCount(data.taggedCount ?? ((data.totalCount || 0) - (data.untaggedCount || 0)));
        if (Array.isArray(data.sources)) setSources(data.sources);
      }
    } finally {
      setLoadingComments(false);
    }
  }, [movieId, sourceFilter, sentimentFilter, activeTab]);

  const fetchReport = useCallback(
    async (withAi = false) => {
      if (!movieId) return;
      if (withAi) setGeneratingAi(true);
      else setLoadingReport(true);
      try {
        const res = await fetch(
          `${API_BASE}/api/movies/${movieId}/report${withAi ? "?ai=true" : ""}`
        );
        if (res.ok) {
          const data = await res.json();
          setReportData(data);
        }
      } finally {
        setLoadingReport(false);
        setGeneratingAi(false);
      }
    },
    [movieId]
  );

  useEffect(() => {
    setLoading(true);
    setSourceFilter("all");
    setSentimentFilter("all");
    setTagResult(null);
    setTagError("");
    fetchMovie();
  }, [movieId, fetchMovie]);

  useEffect(() => {
    fetchComments();
  }, [fetchComments]);

  useEffect(() => {
    if (activeTab === "report") {
      fetchReport(false);
    }
  }, [activeTab, fetchReport]);

  useEffect(() => {
    if (movie?.status !== "building") return;
    const t = setInterval(fetchMovie, 2200);
    return () => clearInterval(t);
  }, [movie?.status, fetchMovie]);

  // Auto-reconnect & poll live YouTube fetch+tag job
  const fetchActiveYtJob = useCallback(async () => {
    if (!movieId) return;
    try {
      const res = await fetch(`${API_BASE}/api/movies/${movieId}/youtube-jobs/active`);
      if (res.ok) {
        const data = await res.json();
        setYtJob(data.job || null);
      }
    } catch {
      // ignore transient error
    }
  }, [movieId]);

  useEffect(() => {
    fetchActiveYtJob();
  }, [fetchActiveYtJob]);

  useEffect(() => {
    if (ytJob?.status !== "running") return;
    const timer = setInterval(() => {
      fetchActiveYtJob();
      fetchComments();
      if (activeTab === "report") fetchReport(false);
    }, 1500);
    return () => clearInterval(timer);
  }, [ytJob?.status, fetchActiveYtJob, fetchComments, fetchReport, activeTab]);

  async function handleStartYouTubeFetch() {
    setYtError("");
    const maxCount = Math.max(10, Math.min(5000, Number(ytMaxComments) || 500));
    const payload = { maxComments: maxCount };

    if (ytSourceId === "trailer") {
      const trailerSrc = sources.find((s) => s.sourceType === "trailer");
      if (trailerSrc) {
        payload.sourceId = trailerSrc._id;
        payload.url = trailerSrc.url;
      } else if (movie?.trailerUrl) {
        payload.url = movie.trailerUrl;
        payload.sourceType = "trailer";
        payload.label = `Trailer: ${movie.movieName}`;
      } else {
        setYtError("No trailer URL saved for this movie. Choose Custom YouTube URL instead.");
        return;
      }
    } else if (ytSourceId === "new") {
      if (!ytCustomUrl.trim()) {
        setYtError("Please paste a valid YouTube video URL.");
        return;
      }
      payload.url = ytCustomUrl.trim();
      payload.label = ytLabel.trim() || undefined;
      payload.sourceType = "other";
    } else {
      payload.sourceId = ytSourceId;
    }

    setYtStarting(true);
    try {
      const res = await fetch(`${API_BASE}/api/movies/${movieId}/youtube-fetch-tag`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setYtError(data.error || "Failed to start YouTube fetch.");
        return;
      }
      setYtJob(data.job);
      setYtCustomUrl("");
      setYtLabel("");
      fetchMovie();
      if (onMoviesChanged) onMoviesChanged();
    } catch {
      setYtError("Cannot reach backend server.");
    } finally {
      setYtStarting(false);
    }
  }

  async function handleTagAllUntagged() {
    setYtError("");
    try {
      const res = await fetch(`${API_BASE}/api/movies/${movieId}/tag-untagged`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setTagError(data.error || "Failed to start untagged comments job.");
        return;
      }
      if (data.job) {
        setYtJob(data.job);
      }
    } catch {
      setTagError("Cannot reach backend server.");
    }
  }

  async function handleStopYouTubeJob() {
    if (!ytJob?.jobId) return;
    try {
      const res = await fetch(`${API_BASE}/api/youtube-jobs/${ytJob.jobId}/stop`, {
        method: "POST",
      });
      if (res.ok) {
        const data = await res.json();
        setYtJob(data.job);
        fetchComments();
      }
    } catch {
      // ignore
    }
  }

  function handleLoadFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCommentsInput(String(reader.result || ""));
    reader.readAsText(file);
    e.target.value = "";
  }

  async function handleTagSubmit(e) {
    e.preventDefault();
    setTagError("");
    setTagResult(null);

    const lines = commentsInput
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      setTagError("Paste at least one comment (one per line).");
      return;
    }

    const payload = { comments: lines };
    if (tagMode === "post") {
      if (selectedSourceId !== "new") {
        payload.sourceId = selectedSourceId;
      } else if (analyzedSource?._id) {
        payload.sourceId = analyzedSource._id;
      } else if (analyzedPost?._id) {
        payload.postAnalysisId = analyzedPost._id;
      } else {
        if (!newPostUrl.trim() && !newPostLabel.trim()) {
          setTagError("Paste a Post / Video link (or click Fetch & Analyze Post) or enter a Post Label.");
          return;
        }
        payload.newPostUrl = newPostUrl.trim();
        payload.newPostLabel = newPostLabel.trim();
        payload.newPostType = newPostType;
        payload.newPostAuthor = newPostAuthor.trim();
        payload.newPostCaption = newPostCaption.trim();
      }
    }

    setTagging(true);
    try {
      const res = await fetch(`${API_BASE}/api/movies/${movieId}/tag-comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setTagError(data.error || "Tagging failed.");
        return;
      }
      setTagResult(data);
      setCommentsInput("");
      setAnalyzedPost(null);
      setAnalyzedSource(null);
      setNewPostUrl("");
      setNewPostLabel("");
      setNewPostAuthor("");
      setNewPostCaption("");
      fetchMovie();
      await fetchComments();
      if (onMoviesChanged) onMoviesChanged();
      if (data.source?._id) {
        setSourceFilter(data.source._id);
      }
      if ((data.savedCount || 0) > 0) {
        setActiveTab("comments");
      }
    } catch {
      setTagError("Cannot reach backend server.");
    } finally {
      setTagging(false);
    }
  }

  async function handleDeleteAllComments() {
    setDeletingAllComments(true);
    try {
      const res = await fetch(`${API_BASE}/api/movies/${movieId}/comments`, {
        method: "DELETE",
      });
      if (res.ok) {
        setComments([]);
        setTotalCommentsCount(0);
        setTaggedCount(0);
        setUntaggedCount(0);
        setGeneralCount(0);
        setReportData(null);
        fetchMovie();
        fetchComments();
        if (onMoviesChanged) onMoviesChanged();
      }
    } finally {
      setDeletingAllComments(false);
      setConfirmDeleteAllComments(false);
    }
  }

  async function handleDeleteSource() {
    if (!sourceToDelete) return;
    try {
      await fetch(`${API_BASE}/api/movies/${movieId}/sources/${sourceToDelete._id}`, {
        method: "DELETE",
      });
      fetchMovie();
      fetchComments();
      if (sourceFilter === sourceToDelete._id) setSourceFilter("all");
    } finally {
      setSourceToDelete(null);
    }
  }

  if (loading) {
    return (
      <div className="corp-card rounded-lg flex items-center justify-center py-20 text-slate-600 gap-2.5 text-xs">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-blue-800 border-t-transparent" />
        Loading movie workspace...
      </div>
    );
  }

  if (!movie) {
    return (
      <div className="corp-card rounded-lg p-12 text-center space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Movie Not Found</h3>
        <button
          type="button"
          onClick={() => onNavigate("/movies")}
          className="btn-primary rounded-md px-4 py-2 text-xs cursor-pointer"
        >
          ← Back to Movies
        </button>
      </div>
    );
  }

  const parsedCount = commentsInput
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean).length;

  const agg = reportData?.aggregated;
  const ai = reportData?.aiReport;

  return (
    <div className="space-y-5">
      {/* Movie Header Card */}
      <div className="corp-card rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-4 p-5 border-b border-blue-800">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => onNavigate("/movies")}
              className="text-xs font-medium text-blue-800 hover:underline cursor-pointer"
            >
              ← Back to All Movies
            </button>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <h2 className="text-lg font-bold text-slate-900">{movie.movieName}</h2>
              {movie.releaseDate && (
                <span className="rounded border border-blue-800 bg-[#f5f2ec] px-2 py-0.5 text-[11px] font-medium text-slate-700">
                  Release: {movie.releaseDate}
                </span>
              )}
              <StatusBadge status={movie.status} />
            </div>
            {movie.status === "building" ? (
              <p className="text-xs text-blue-800">{movie.progressStep}</p>
            ) : (
              <p className="text-xs text-slate-600">
                {totalCommentsCount.toLocaleString()} comments · {sources.length} post/video
                sources · Dynamic 5-layer aspect intelligence
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`${API_BASE}/api/movies/${movie._id}/comments/export`}
              className="btn-secondary rounded-md px-3.5 py-1.5 text-xs"
            >
              Export Excel (.xlsx)
            </a>
            <button
              type="button"
              disabled={totalCommentsCount === 0}
              onClick={() => setConfirmDeleteAllComments(true)}
              className="rounded-md border border-blue-800 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-40 cursor-pointer"
            >
              Delete All Comments
            </button>
            <button
              type="button"
              onClick={() => onRequestDeleteMovie(movie)}
              className="rounded-md border border-blue-800 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 cursor-pointer"
            >
              Delete Movie
            </button>
          </div>
        </div>

        {/* 4 Workspace Tabs */}
        <div className="flex flex-wrap items-center gap-1 bg-[#faf8f5] px-5 pt-2">
          {TABS.map((t) => {
            const isActive = activeTab === t.id;
            const badge =
              t.id === "comments"
                ? ` (${taggedCount})`
                : t.id === "untagged"
                  ? ` (${untaggedCount})`
                  : t.id === "context"
                    ? ` (${sources.length})`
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

      {/* Persistent Live YouTube Fetch & Tag Banner */}
      {ytJob && (ytJob.status === "running" || ytJob.status === "partial" || ytJob.status === "done") && (
        <div
          className={`corp-card rounded-lg p-4 space-y-2 ${
            ytJob.status === "partial"
              ? "bg-amber-50"
              : ytJob.status === "done"
                ? "bg-emerald-50"
                : "bg-[#f7f4ef]"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {ytJob.status === "running" && (
                <span className="h-3 w-3 animate-spin rounded-full border-2 border-blue-800 border-t-transparent" />
              )}
              <div>
                <div className="text-xs font-semibold text-blue-800">
                  YouTube Live Fetch &amp; Tag — {ytJob.sourceLabel}{" "}
                  <span className="uppercase text-[10px]">({ytJob.status})</span>
                </div>
                <div className="text-[11px] text-slate-700">{ytJob.stage}</div>
                {ytJob.error && (
                  <div className="text-[11px] font-medium text-red-700 mt-0.5">
                    Error: {ytJob.error}
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center gap-4 text-xs tabular-nums">
              <span>
                {ytJob.phase === "tagging" ? "Tagged:" : "Fetched:"}{" "}
                <strong className="text-slate-900">
                  {ytJob.phase === "tagging"
                    ? `${(ytJob.taggedComments || 0).toLocaleString()} / ${(ytJob.maxComments || 0).toLocaleString()}`
                    : `${(ytJob.fetchedComments || 0).toLocaleString()} / ${(ytJob.maxComments || 0).toLocaleString()}`}
                </strong>
              </span>
              {ytJob.remainingUntagged !== null && ytJob.remainingUntagged !== undefined && (
                <span>
                  Untagged Left:{" "}
                  <strong className="text-amber-800">
                    {ytJob.remainingUntagged.toLocaleString()}
                  </strong>
                </span>
              )}
              <span>
                Saved to DB:{" "}
                <strong className="text-emerald-700">
                  {(ytJob.savedComments || 0).toLocaleString()}
                </strong>
              </span>
              {ytJob.status === "running" && (
                <button
                  type="button"
                  onClick={handleStopYouTubeJob}
                  className="rounded border border-blue-800 bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-100 cursor-pointer"
                >
                  Stop
                </button>
              )}
              {ytJob.status !== "running" && (
                <button
                  type="button"
                  onClick={() => setYtJob(null)}
                  className="text-[11px] text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>
          <div className="h-1.5 w-full rounded bg-[#ebe6dd] overflow-hidden">
            <div
              className="h-full bg-blue-800 transition-all duration-500"
              style={{ width: `${Math.max(3, ytJob.percent || 0)}%` }}
            />
          </div>
        </div>
      )}

      {/* TAB 1: TAGGED COMMENTS (with Sub-tabs: All / General / Post A / Post B...) */}
      {activeTab === "comments" && (
        <div className="corp-card rounded-lg p-5 space-y-4">
          {/* Source Sub-tabs */}
          <div className="space-y-2 border-b border-blue-800 pb-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              Filter by Source / Post
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSourceFilter("all")}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  sourceFilter === "all"
                    ? "border-blue-800 bg-blue-800 text-white"
                    : "border-blue-800 bg-[#fefdfb] text-slate-800 hover:bg-[#f6f3ed]"
                }`}
              >
                All Comments ({taggedCount})
              </button>
              <button
                type="button"
                onClick={() => setSourceFilter("general")}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  sourceFilter === "general"
                    ? "border-blue-800 bg-blue-800 text-white"
                    : "border-blue-800 bg-[#fefdfb] text-slate-800 hover:bg-[#f6f3ed]"
                }`}
              >
                General ({generalCount})
              </button>
              {sources.map((src) => (
                <button
                  key={src._id}
                  type="button"
                  onClick={() => setSourceFilter(src._id)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                    sourceFilter === src._id
                      ? "border-blue-800 bg-blue-800 text-white"
                      : "border-blue-800 bg-[#fefdfb] text-slate-800 hover:bg-[#f6f3ed]"
                  }`}
                >
                  {src.label} ({src.commentsCount || 0})
                </button>
              ))}
            </div>
          </div>

          {/* Sentiment Filter */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {["all", "Positive", "Negative", "Neutral", "Mixed"].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSentimentFilter(s)}
                  className={`rounded border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                    sentimentFilter === s
                      ? "border-blue-800 bg-blue-50 text-blue-800"
                      : "border-blue-800 bg-[#fefdfb] text-slate-700 hover:bg-[#f6f3ed]"
                  }`}
                >
                  {s === "all" ? "All Sentiments" : s}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              {untaggedCount > 0 && (
                <button
                  type="button"
                  disabled={ytJob?.status === "running"}
                  onClick={handleTagAllUntagged}
                  className="rounded-md border border-blue-800 bg-amber-100 px-3.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-200 disabled:opacity-50 cursor-pointer"
                >
                  {ytJob?.status === "running"
                    ? "Tagging Untagged..."
                    : `Tag All Untagged (${untaggedCount.toLocaleString()})`}
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab("tagger")}
                className="btn-primary rounded-md px-3.5 py-1.5 text-xs cursor-pointer"
              >
                + Tag Comments
              </button>
            </div>
          </div>

          {/* 5-Layer Comments Table */}
          {loadingComments ? (
            <div className="py-12 text-center text-xs text-slate-600">Loading comments...</div>
          ) : comments.length === 0 ? (
            <div className="corp-subcard rounded-md p-10 text-center text-xs text-slate-600 space-y-2">
              <p>No comments tagged under this filter yet.</p>
              <button
                type="button"
                onClick={() => setActiveTab("tagger")}
                className="btn-primary rounded-md px-4 py-1.5 text-xs cursor-pointer"
              >
                Go to Tag Comments →
              </button>
            </div>
          ) : (
            <div className="rounded-lg border border-blue-800 overflow-hidden">
              <div className="max-h-[500px] overflow-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 z-10 bg-[#f5f2ec] text-slate-800 border-b border-blue-800">
                    <tr>
                      <th className="px-2.5 py-2.5 font-semibold border-r border-blue-800 w-14 text-center">
                        Sr. No.
                      </th>
                      <th className="px-3 py-2.5 font-semibold border-r border-blue-800 w-36">
                        Source
                      </th>
                      <th className="px-3 py-2.5 font-semibold border-r border-blue-800">
                        Comment
                      </th>
                      <th className="px-3 py-2.5 font-semibold border-r border-blue-800 w-24">
                        Sentiment
                      </th>
                      <th className="px-3 py-2.5 font-semibold border-r border-blue-800 w-52">
                        Tagging
                      </th>
                      <th className="px-3 py-2.5 font-semibold border-r border-blue-800 w-40">
                        Topics &amp; Targets
                      </th>
                      <th className="px-3 py-2.5 font-semibold border-r border-blue-800 w-24">
                        Done By
                      </th>
                      <th className="px-3 py-2.5 font-semibold w-52">
                        Emotion · Intent · Reason
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-800 bg-[#fefdfb]">
                    {comments.map((c, idx) => {
                      const sCls =
                        c.sentiment === "Positive"
                          ? "bg-emerald-50 text-emerald-800 border-blue-800"
                          : c.sentiment === "Negative"
                            ? "bg-red-50 text-red-800 border-blue-800"
                            : c.sentiment === "Mixed"
                              ? "bg-amber-50 text-amber-800 border-blue-800"
                              : "bg-[#f5f2ec] text-slate-700 border-blue-800";
                      return (
                        <tr key={c._id} className="hover:bg-[#f6f3ed]">
                          <td className="px-2.5 py-2.5 align-top text-center font-medium text-slate-700 tabular-nums border-r border-blue-800">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-2.5 align-top border-r border-blue-800">
                            <div className="font-medium text-blue-800">{c.sourceLabel}</div>
                            <div className="text-[10px] uppercase text-slate-500">{c.platform}</div>
                          </td>
                          <td className="px-3 py-2.5 align-top text-slate-900 border-r border-blue-800 max-w-md break-words">
                            {c.comment}
                          </td>
                          <td className="px-3 py-2.5 align-top border-r border-blue-800">
                            <span className={`rounded border px-2 py-0.5 text-[11px] font-medium ${sCls}`}>
                              {c.sentiment}
                            </span>
                            {c.sarcasm === "Yes" && (
                              <div className="mt-1 text-[10px] font-semibold text-amber-800">
                                Sarcastic
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 align-top border-r border-blue-800 text-[11px] font-medium text-slate-900 leading-snug">
                            {c.tagging || "—"}
                          </td>
                          <td className="px-3 py-2.5 align-top border-r border-blue-800 space-y-1">
                            {(c.targets || []).length > 0 && (
                              <div className="text-[11px] font-semibold text-slate-900">
                                {c.targets.join(", ")}
                              </div>
                            )}
                            <div className="flex flex-wrap gap-1">
                              {(c.topics || []).map((t, i) => (
                                <span
                                  key={i}
                                  className="rounded border border-blue-800 bg-blue-50 px-1.5 py-0.5 text-[10px] text-blue-800"
                                >
                                  {t}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 align-top border-r border-blue-800">
                            <span
                              className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                                String(c.DoneBy || "").toLowerCase().includes("groq") ||
                                String(c.DoneBy || "").toLowerCase().includes("qwen")
                                  ? "border-blue-800 bg-blue-100 text-blue-900"
                                  : String(c.DoneBy || "").toLowerCase() === "batman"
                                    ? "border-blue-800 bg-slate-100 text-slate-900"
                                    : "border-blue-800 bg-[#f5f2ec] text-slate-600"
                              }`}
                            >
                              {c.DoneBy || "unknown"}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 align-top text-[11px] text-slate-700 space-y-1">
                            <div className="font-medium capitalize">
                              {c.emotion} · {c.intent}
                            </div>
                            {c.reason && <p className="text-slate-600 leading-snug">{c.reason}</p>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 1B: UNTAGGED COMMENTS (Excluded from Client Report) */}
      {activeTab === "untagged" && (
        <div className="corp-card rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-800 pb-4">
            <div>
              <h3 className="text-sm font-semibold text-blue-800">
                Untagged Raw Comments ({untaggedCount.toLocaleString()})
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                These comments are safely stored in MongoDB and <strong>excluded from the Client Report</strong> until tagged.
              </p>
            </div>
            {untaggedCount > 0 && (
              <button
                type="button"
                disabled={ytJob?.status === "running"}
                onClick={handleTagAllUntagged}
                className="btn-primary rounded-md px-4 py-1.5 text-xs disabled:opacity-50 cursor-pointer"
              >
                {ytJob?.status === "running"
                  ? "Tagging Untagged..."
                  : `Tag All Untagged (${untaggedCount.toLocaleString()})`}
              </button>
            )}
          </div>

          {loadingComments ? (
            <div className="py-12 text-center text-xs text-slate-600">Loading untagged comments...</div>
          ) : comments.length === 0 ? (
            <div className="corp-subcard rounded-md p-10 text-center text-xs text-emerald-800">
              All comments are tagged! Zero untagged comments remaining.
            </div>
          ) : (
            <div className="rounded-lg border border-blue-800 overflow-hidden">
              <div className="max-h-[500px] overflow-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 z-10 bg-[#f5f2ec] text-slate-800 border-b border-blue-800">
                    <tr>
                      <th className="px-2.5 py-2.5 font-semibold border-r border-blue-800 w-16 text-center">
                        Sr. No.
                      </th>
                      <th className="px-3 py-2.5 font-semibold border-r border-blue-800 w-44">
                        Source
                      </th>
                      <th className="px-3 py-2.5 font-semibold border-r border-blue-800">
                        Raw Comment
                      </th>
                      <th className="px-3 py-2.5 font-semibold w-28 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-800 bg-[#fefdfb]">
                    {comments.map((c, idx) => (
                      <tr key={c._id} className="hover:bg-[#f6f3ed]">
                        <td className="px-2.5 py-2.5 text-center font-medium text-slate-700 tabular-nums border-r border-blue-800">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2.5 border-r border-blue-800">
                          <div className="font-medium text-blue-800">{c.sourceLabel}</div>
                          <div className="text-[10px] uppercase text-slate-500">{c.platform}</div>
                        </td>
                        <td className="px-3 py-2.5 text-slate-900 border-r border-blue-800 break-words">
                          {c.comment}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span className="rounded border border-blue-800 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                            Untagged
                          </span>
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
          entityType="movie"
          entityId={movie._id}
          entityName={movie.movieName}
          sources={sources}
        />
      )}

      {/* TAB 2: TAG COMMENTS (General OR Post/Video Link) */}
      {activeTab === "tagger" && (
        <form onSubmit={handleTagSubmit} className="corp-card rounded-lg p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-800 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-blue-800">
                Tag Comments for {movie.movieName}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Choose General comments or attach a specific Post / Video link so the AI attributes comments accurately.
              </p>
            </div>
            <div className="inline-flex flex-wrap rounded-md border border-blue-800 bg-[#f5f2ec] p-0.5">
              <button
                type="button"
                onClick={() => setTagMode("youtube")}
                className={`rounded px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                  tagMode === "youtube" ? "bg-blue-800 text-white" : "text-slate-700"
                }`}
              >
                YouTube Live Fetch
              </button>
              <button
                type="button"
                onClick={() => setTagMode("general")}
                className={`rounded px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                  tagMode === "general" ? "bg-blue-800 text-white" : "text-slate-700"
                }`}
              >
                General Comments
              </button>
              <button
                type="button"
                onClick={() => setTagMode("post")}
                className={`rounded px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                  tagMode === "post" ? "bg-blue-800 text-white" : "text-slate-700"
                }`}
              >
                From Post / Video Link
              </button>
            </div>
          </div>

          {tagMode === "youtube" && (
            <div className="corp-subcard rounded-md p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-800 mb-1">
                    Select YouTube Video / Trailer
                  </label>
                  <select
                    value={ytSourceId}
                    onChange={(e) => setYtSourceId(e.target.value)}
                    className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3 py-2 text-xs text-slate-900"
                  >
                    <option value="trailer">
                      Movie Trailer ({movie.trailerUrl ? "Saved" : "Not set"})
                    </option>
                    {sources
                      .filter((s) => s.platform === "youtube")
                      .map((s) => (
                        <option key={s._id} value={s._id}>
                          {s.label}
                        </option>
                      ))}
                    <option value="new">+ Custom YouTube Link</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-800 mb-1">
                    Comments to Fetch (max 5,000)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min={10}
                      max={5000}
                      value={ytMaxComments}
                      onChange={(e) => setYtMaxComments(e.target.value)}
                      className="w-28 rounded-md border border-blue-800 bg-[#fefdfb] px-3 py-2 text-xs text-slate-900 tabular-nums"
                    />
                    {[250, 500, 1000, 2500, 5000].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setYtMaxComments(n)}
                        className={`rounded border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                          Number(ytMaxComments) === n
                            ? "border-blue-800 bg-blue-800 text-white"
                            : "border-blue-800 bg-[#fefdfb] text-slate-700 hover:bg-[#f6f3ed]"
                        }`}
                      >
                        {n.toLocaleString()}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {ytSourceId === "new" && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-800 mb-1">
                      YouTube URL
                    </label>
                    <input
                      type="url"
                      value={ytCustomUrl}
                      onChange={(e) => setYtCustomUrl(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
                      className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3 py-2 text-xs font-mono text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-800 mb-1">
                      Short Label (Optional)
                    </label>
                    <input
                      type="text"
                      value={ytLabel}
                      onChange={(e) => setYtLabel(e.target.value)}
                      placeholder="e.g. Title Song YT"
                      className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                </div>
              )}

              {ytError && (
                <div className="rounded-md border border-blue-800 bg-red-50 px-3.5 py-2 text-xs text-red-700">
                  {ytError}
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-blue-800">
                <span className="text-[11px] text-slate-600">
                  Comments stream page-by-page from YouTube and get tagged &amp; saved to MongoDB in real time.
                </span>
                <button
                  type="button"
                  disabled={ytStarting || ytJob?.status === "running"}
                  onClick={handleStartYouTubeFetch}
                  className="btn-primary rounded-md px-5 py-2 text-xs disabled:opacity-50 cursor-pointer"
                >
                  {ytStarting
                    ? "Starting..."
                    : ytJob?.status === "running"
                      ? "Fetching & Tagging Live..."
                      : `Fetch & Tag ${Math.min(5000, Math.max(10, Number(ytMaxComments) || 500)).toLocaleString()} Comments Live`}
                </button>
              </div>
            </div>
          )}

          {tagMode === "post" && (
            <div className="corp-subcard rounded-md p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-800 mb-1">
                    Select Saved Source or Add New Post
                  </label>
                  <select
                    value={selectedSourceId}
                    onChange={(e) => setSelectedSourceId(e.target.value)}
                    className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3 py-2 text-xs text-slate-900"
                  >
                    <option value="new">+ New Post / Video Link</option>
                    {sources.map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.label} ({s.platform})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedSourceId === "new" && (
                  <div>
                    <label className="block text-xs font-medium text-slate-800 mb-1">
                      Post Type
                    </label>
                    <select
                      value={newPostType}
                      onChange={(e) => setNewPostType(e.target.value)}
                      className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3 py-2 text-xs text-slate-900"
                    >
                      <option value="trailer">Official Trailer / Teaser</option>
                      <option value="song">Song / Music Video</option>
                      <option value="official_post">Official Movie Post / Reel</option>
                      <option value="cast_post">Cast / Actor Post</option>
                      <option value="paparazzi">Paparazzi / Media Page</option>
                      <option value="review">Influencer / Review</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                )}
              </div>

              {selectedSourceId === "new" && (
                <div className="space-y-3">
                  <PostLinkAnalyzer
                    entityType="movie"
                    entityId={movie._id}
                    createMovieSource={true}
                    analyzedPost={analyzedPost}
                    onPostAnalyzed={(post, createdSource) => {
                      setAnalyzedPost(post);
                      setNewPostUrl(post?.url || "");
                      if (createdSource) {
                        setAnalyzedSource(createdSource);
                        setSources((prev) => [
                          createdSource,
                          ...prev.filter((s) => s._id !== createdSource._id),
                        ]);
                      }
                      fetchMovie();
                    }}
                    onUrlChange={(u) => setNewPostUrl(u)}
                    onClearPost={() => {
                      setAnalyzedPost(null);
                      setAnalyzedSource(null);
                      setNewPostUrl("");
                    }}
                    compactLabel="Analyze Instagram / Facebook / YouTube Post Link"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-800 mb-1">
                        Short Label (Optional)
                      </label>
                      <input
                        type="text"
                        value={newPostLabel}
                        onChange={(e) => setNewPostLabel(e.target.value)}
                        placeholder="e.g. Viral Bhayani Post"
                        className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3 py-2 text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-800 mb-1">
                        Posted By / Subject (Optional Override)
                      </label>
                      <input
                        type="text"
                        value={newPostAuthor}
                        onChange={(e) => setNewPostAuthor(e.target.value)}
                        placeholder="e.g. Shah Rukh Khan / @viralbhayani"
                        className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3 py-2 text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-800 mb-1">
                        Caption / Image Context (Optional Override)
                      </label>
                      <input
                        type="text"
                        value={newPostCaption}
                        onChange={(e) => setNewPostCaption(e.target.value)}
                        placeholder="Optional if auto-fetch already got it..."
                        className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3 py-2 text-xs text-slate-900"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {tagMode !== "youtube" && (
            <>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-slate-800">
                    Comments (one per line) — <strong className="text-blue-800">{parsedCount}</strong>{" "}
                    detected
                  </label>
                  <label className="btn-secondary rounded-md px-3 py-1 text-xs cursor-pointer">
                    ↑ Load .txt / .csv
                    <input type="file" accept=".txt,.csv" onChange={handleLoadFile} className="hidden" />
                  </label>
                </div>
                <textarea
                  rows={8}
                  value={commentsInput}
                  onChange={(e) => setCommentsInput(e.target.value)}
                  disabled={tagging}
                  placeholder={"Paste comments here (one comment per line)..."}
                  className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3.5 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none leading-relaxed"
                />
              </div>

              {tagError && (
                <div className="rounded-md border border-blue-800 bg-red-50 px-3.5 py-2 text-xs text-red-700">
                  {tagError}
                </div>
              )}

              {tagResult && (
                <div className="rounded-md border border-blue-800 bg-emerald-50 p-3.5 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Saved <strong>{tagResult.savedCount}</strong> comments (unique AI calls:{" "}
                    {tagResult.uniqueTextTagged}, skipped emojis: {tagResult.emojiSkipped}, duplicates:{" "}
                    {tagResult.duplicateSkipped})
                    {tagResult.failedBatches > 0 ? ` · ${tagResult.failedBatches} batch(es) failed` : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab("comments")}
                    className="btn-primary rounded px-3 py-1 text-[11px] cursor-pointer"
                  >
                    View Tagged Comments →
                  </button>
                </div>
              )}

              <div className="flex justify-end border-t border-blue-800 pt-3">
                <button
                  type="submit"
                  disabled={tagging}
                  className="btn-primary inline-flex items-center gap-2 rounded-md px-5 py-2 text-xs disabled:opacity-50 cursor-pointer"
                >
                  {tagging && (
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  )}
                  {tagging ? "Analyzing & Saving..." : "Analyze & Save Comments"}
                </button>
              </div>
            </>
          )}
        </form>
      )}

      {/* TAB 3: CLIENT-READY MOVIE AUDIENCE INTELLIGENCE REPORT */}
      {activeTab === "report" && (
        <div className="space-y-5">
          <div className="corp-card rounded-lg p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-blue-800">
                {movie.movieName} — Audience Intelligence Report
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Live, data-driven report built dynamically from every tagged comment across all sources.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={generatingAi || !agg || agg.totals.totalComments === 0}
                onClick={() => fetchReport(true)}
                className="btn-primary rounded-md px-4 py-1.5 text-xs disabled:opacity-50 cursor-pointer"
              >
                {generatingAi ? "Generating AI Insights..." : "Generate AI Executive Report"}
              </button>
              <button
                type="button"
                disabled={!agg || agg.totals.totalComments === 0}
                onClick={() =>
                  exportMovieReportAsPdf({
                    movie,
                    aggregated: agg,
                    aiReport: ai,
                  })
                }
                className="btn-secondary rounded-md px-3.5 py-1.5 text-xs disabled:opacity-50 cursor-pointer"
              >
                Export as PDF
              </button>
            </div>
          </div>

          {loadingReport || !agg ? (
            <div className="corp-card rounded-lg py-16 text-center text-xs text-slate-600">
              Building live report from MongoDB...
            </div>
          ) : agg.totals.totalComments === 0 ? (
            <div className="corp-card rounded-lg p-12 text-center text-xs text-slate-600">
              Tag some comments first to generate the real-time client report.
            </div>
          ) : (
            <div className="space-y-5">
              {/* Executive KPIs */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="corp-card rounded-lg p-4">
                  <div className="text-[11px] font-semibold uppercase text-slate-600">Positive</div>
                  <div className="mt-1 text-2xl font-bold text-emerald-700">
                    {agg.sentiment.positivePct}%
                  </div>
                  <div className="text-[11px] text-slate-600">{agg.sentiment.positive} comments</div>
                </div>
                <div className="corp-card rounded-lg p-4">
                  <div className="text-[11px] font-semibold uppercase text-slate-600">Negative</div>
                  <div className="mt-1 text-2xl font-bold text-red-700">
                    {agg.sentiment.negativePct}%
                  </div>
                  <div className="text-[11px] text-slate-600">{agg.sentiment.negative} comments</div>
                </div>
                <div className="corp-card rounded-lg p-4">
                  <div className="text-[11px] font-semibold uppercase text-slate-600">
                    Neutral / Mixed
                  </div>
                  <div className="mt-1 text-2xl font-bold text-amber-700">
                    {agg.sentiment.neutralPct + agg.sentiment.mixedPct}%
                  </div>
                  <div className="text-[11px] text-slate-600">
                    {agg.sentiment.neutral + agg.sentiment.mixed} comments
                  </div>
                </div>
                <div className="corp-card rounded-lg p-4">
                  <div className="text-[11px] font-semibold uppercase text-slate-600">
                    Total Analyzed
                  </div>
                  <div className="mt-1 text-2xl font-bold text-blue-800">
                    {agg.totals.totalComments.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    {agg.totals.uniqueComments} unique · {agg.totals.duplicateCount} duplicates
                  </div>
                </div>
              </div>

              {/* Sentiment Bar */}
              <div className="corp-card rounded-lg p-4 space-y-2">
                <div className="text-xs font-semibold text-slate-800">Overall Sentiment Distribution</div>
                <div className="flex h-4 w-full overflow-hidden rounded border border-blue-800">
                  <div className="bg-emerald-600" style={{ width: `${agg.sentiment.positivePct}%` }} />
                  <div className="bg-amber-500" style={{ width: `${agg.sentiment.mixedPct}%` }} />
                  <div className="bg-slate-400" style={{ width: `${agg.sentiment.neutralPct}%` }} />
                  <div className="bg-red-600" style={{ width: `${agg.sentiment.negativePct}%` }} />
                </div>
              </div>

              {/* AI Executive Summary & Recommendations */}
              {ai && (
                <div className="corp-card rounded-lg p-5 space-y-4">
                  <div className="border-b border-blue-800 pb-3">
                    <div className="text-[11px] font-semibold uppercase text-blue-800">
                      Executive Summary
                    </div>
                    <h4 className="text-base font-bold text-slate-900 mt-1">{ai.headline}</h4>
                    <p className="text-xs text-slate-700 mt-1.5 leading-relaxed">
                      {ai.executive_summary}
                    </p>
                  </div>

                  {ai.key_findings?.length > 0 && (
                    <div>
                      <h5 className="text-xs font-semibold uppercase text-slate-600 mb-2">
                        Key Findings
                      </h5>
                      <ul className="list-disc list-inside space-y-1 text-xs text-slate-800">
                        {ai.key_findings.map((f, i) => (
                          <li key={i}>{f}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {ai.recommendations?.length > 0 && (
                    <div>
                      <h5 className="text-xs font-semibold uppercase text-slate-600 mb-2">
                        Recommended Actions
                      </h5>
                      <div className="rounded-lg border border-blue-800 overflow-hidden">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead className="bg-[#f5f2ec] border-b border-blue-800">
                            <tr>
                              <th className="px-3 py-2 font-semibold border-r border-blue-800 w-28">
                                Team
                              </th>
                              <th className="px-3 py-2 font-semibold border-r border-blue-800">
                                Finding
                              </th>
                              <th className="px-3 py-2 font-semibold">Suggested Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-blue-800 bg-[#fefdfb]">
                            {ai.recommendations.map((r, i) => (
                              <tr key={i}>
                                <td className="px-3 py-2 font-semibold text-blue-800 border-r border-blue-800">
                                  {r.team}
                                </td>
                                <td className="px-3 py-2 text-slate-800 border-r border-blue-800">
                                  {r.finding}
                                </td>
                                <td className="px-3 py-2 text-slate-700">{r.action}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* What Audiences Love vs Dislike */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="corp-card rounded-lg overflow-hidden">
                  <div className="bg-emerald-50 border-b border-blue-800 px-4 py-2.5 text-xs font-semibold text-emerald-900">
                    What Audiences Love (Discovered Dynamically)
                  </div>
                  <div className="p-4 space-y-3">
                    {agg.lovedTopics.length === 0 ? (
                      <p className="text-xs text-slate-500">Not enough positive topic mentions yet.</p>
                    ) : (
                      agg.lovedTopics.map((t, i) => (
                        <div key={i} className="corp-subcard rounded p-3 space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold capitalize text-slate-900">{t.topic}</span>
                            <span className="font-semibold text-emerald-700">
                              {t.positivePct}% pos · {t.count} mentions
                            </span>
                          </div>
                          {t.examples?.[0] && (
                            <p className="text-[11px] italic text-slate-600">
                              &ldquo;{t.examples[0]}&rdquo;
                            </p>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="corp-card rounded-lg overflow-hidden">
                  <div className="bg-red-50 border-b border-blue-800 px-4 py-2.5 text-xs font-semibold text-red-900">
                    What Audiences Dislike / Criticise
                  </div>
                  <div className="p-4 space-y-3">
                    {agg.dislikedTopics.length === 0 ? (
                      <p className="text-xs text-slate-500">No major negative topics detected yet.</p>
                    ) : (
                      agg.dislikedTopics.map((t, i) => (
                        <div key={i} className="corp-subcard rounded p-3 space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold capitalize text-slate-900">{t.topic}</span>
                            <span className="font-semibold text-red-700">
                              {t.negativePct}% neg · {t.count} mentions
                            </span>
                          </div>
                          {t.examples?.[0] && (
                            <p className="text-[11px] italic text-slate-600">
                              &ldquo;{t.examples[0]}&rdquo;
                            </p>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Actor & Character Entity Intelligence Table */}
              {agg.entities.length > 0 && (
                <div className="corp-card rounded-lg overflow-hidden">
                  <div className="bg-[#f5f2ec] border-b border-blue-800 px-4 py-2.5 text-xs font-semibold text-blue-800">
                    Actor, Character &amp; Entity Intelligence
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-[#f5f2ec] border-b border-blue-800">
                        <tr>
                          <th className="px-3.5 py-2 font-semibold border-r border-blue-800">Entity</th>
                          <th className="px-3 py-2 font-semibold border-r border-blue-800 w-24 text-center">
                            Mentions
                          </th>
                          <th className="px-3 py-2 font-semibold border-r border-blue-800 w-24 text-center">
                            Positive
                          </th>
                          <th className="px-3 py-2 font-semibold border-r border-blue-800 w-24 text-center">
                            Negative
                          </th>
                          <th className="px-3.5 py-2 font-semibold">Top Discussed Aspects</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-blue-800 bg-[#fefdfb]">
                        {agg.entities.map((e, i) => (
                          <tr key={i}>
                            <td className="px-3.5 py-2.5 font-semibold text-slate-900 border-r border-blue-800">
                              {e.entity}
                            </td>
                            <td className="px-3 py-2.5 text-center border-r border-blue-800">
                              {e.count}
                            </td>
                            <td className="px-3 py-2.5 text-center font-semibold text-emerald-700 border-r border-blue-800">
                              {e.positivePct}%
                            </td>
                            <td className="px-3 py-2.5 text-center font-semibold text-red-700 border-r border-blue-800">
                              {e.negativePct}%
                            </td>
                            <td className="px-3.5 py-2.5 text-slate-700">
                              {e.topAspects.join(", ") || "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Source & Platform Comparison Table */}
              {agg.sourceComparison.length > 0 && (
                <div className="corp-card rounded-lg overflow-hidden">
                  <div className="bg-[#f5f2ec] border-b border-blue-800 px-4 py-2.5 text-xs font-semibold text-blue-800">
                    Content Source &amp; Post Comparison
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-[#f5f2ec] border-b border-blue-800">
                        <tr>
                          <th className="px-3.5 py-2 font-semibold border-r border-blue-800">Source</th>
                          <th className="px-3 py-2 font-semibold border-r border-blue-800 w-28">
                            Platform
                          </th>
                          <th className="px-3 py-2 font-semibold border-r border-blue-800 w-24 text-center">
                            Comments
                          </th>
                          <th className="px-3 py-2 font-semibold border-r border-blue-800 w-24 text-center">
                            Positive
                          </th>
                          <th className="px-3 py-2 font-semibold w-24 text-center">Negative</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-blue-800 bg-[#fefdfb]">
                        {agg.sourceComparison.map((s, i) => (
                          <tr key={i}>
                            <td className="px-3.5 py-2.5 font-medium text-slate-900 border-r border-blue-800">
                              {s.label}
                            </td>
                            <td className="px-3 py-2.5 uppercase text-slate-600 border-r border-blue-800">
                              {s.platform}
                            </td>
                            <td className="px-3 py-2.5 text-center border-r border-blue-800">
                              {s.count}
                            </td>
                            <td className="px-3 py-2.5 text-center font-semibold text-emerald-700 border-r border-blue-800">
                              {s.positivePct}%
                            </td>
                            <td className="px-3 py-2.5 text-center font-semibold text-red-700">
                              {s.negativePct}%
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
        </div>
      )}

      {/* TAB 4: CONTEXT & SOURCES */}
      {activeTab === "context" && (
        <div className="corp-card rounded-lg p-5 space-y-5">
          {movie.trailerMeta?.transcript && (
            <div className="corp-subcard rounded-md p-4 space-y-1.5">
              <div className="text-xs font-semibold text-blue-800">
                YouTube Trailer Transcript ({movie.trailerMeta.transcriptStatus})
              </div>
              <p className="text-xs text-slate-700 leading-relaxed max-h-48 overflow-y-auto">
                {movie.trailerMeta.transcript}
              </p>
            </div>
          )}

          <div>
            <h3 className="text-xs font-semibold uppercase text-slate-600 mb-2">
              Tracked Post &amp; Video Sources ({sources.length})
            </h3>
            {sources.length === 0 ? (
              <p className="text-xs text-slate-500">No post/video sources added yet.</p>
            ) : (
              <div className="rounded-lg border border-blue-800 overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#f5f2ec] border-b border-blue-800">
                    <tr>
                      <th className="px-3.5 py-2 font-semibold border-r border-blue-800">Label</th>
                      <th className="px-3 py-2 font-semibold border-r border-blue-800 w-24">
                        Platform
                      </th>
                      <th className="px-3 py-2 font-semibold border-r border-blue-800 w-36">
                        Posted By
                      </th>
                      <th className="px-3 py-2 font-semibold border-r border-blue-800 w-24 text-center">
                        Comments
                      </th>
                      <th className="px-3 py-2 font-semibold text-right w-20">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-800 bg-[#fefdfb]">
                    {sources.map((s) => (
                      <tr key={s._id}>
                        <td className="px-3.5 py-2.5 border-r border-blue-800">
                          <div className="font-semibold text-slate-900">{s.label}</div>
                          {s.url && (
                            <a
                              href={s.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[11px] text-blue-800 hover:underline break-all"
                            >
                              {s.url}
                            </a>
                          )}
                        </td>
                        <td className="px-3 py-2.5 uppercase text-slate-700 border-r border-blue-800">
                          {s.platform}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700 border-r border-blue-800">
                          {s.authorOrAccount || "—"}
                        </td>
                        <td className="px-3 py-2.5 text-center border-r border-blue-800">
                          {s.commentsCount || 0}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => setSourceToDelete(s)}
                            className="rounded border border-blue-800 bg-red-50 px-2 py-1 text-[11px] text-red-700 cursor-pointer"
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

          <div className="border-t border-blue-800 pt-4 space-y-2">
            <button
              type="button"
              onClick={() => setShowJson((v) => !v)}
              className="btn-secondary rounded-md px-3 py-1.5 text-xs cursor-pointer"
            >
              {showJson ? "Hide Dynamic Movie Context JSON" : "View Dynamic Movie Context JSON"}
            </button>
            {showJson && (
              <pre className="rounded-md border border-blue-800 bg-[#f5f2ec] p-4 text-xs text-slate-800 overflow-x-auto max-h-96">
                {JSON.stringify(movie.context || {}, null, 2)}
              </pre>
            )}
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        isOpen={Boolean(sourceToDelete)}
        title="Remove Source?"
        message={`Remove "${sourceToDelete?.label}" from ${movie.movieName}?`}
        confirmLabel="Remove"
        onCancel={() => setSourceToDelete(null)}
        onConfirm={handleDeleteSource}
      />

      <ConfirmDeleteModal
        isOpen={confirmDeleteAllComments}
        title={`Delete ALL ${totalCommentsCount.toLocaleString()} comments?`}
        message={`This will permanently delete all tagged and untagged comments for "${movie.movieName}" and clear the cached report. The movie and its saved sources will stay intact.`}
        confirmLabel="Delete All Comments"
        loading={deletingAllComments}
        onCancel={() => setConfirmDeleteAllComments(false)}
        onConfirm={handleDeleteAllComments}
      />
    </div>
  );
}
