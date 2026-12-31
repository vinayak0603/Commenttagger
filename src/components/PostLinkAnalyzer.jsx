import { useState } from "react";
import { API_BASE } from "../utils/format";

export default function PostLinkAnalyzer({
  entityType = "general",
  entityId = "",
  createMovieSource = false,
  analyzedPost = null,
  onPostAnalyzed,
  onClearPost,
  onUrlChange,
  compactLabel = "Attach Post Link (Instagram / Facebook / YouTube) — Optional",
}) {
  const [url, setUrl] = useState(analyzedPost?.url || "");
  const [manualAuthor, setManualAuthor] = useState("");
  const [manualCaption, setManualCaption] = useState("");
  const [showOverrides, setShowOverrides] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [reanalyzing, setReanalyzing] = useState(false);
  const [error, setError] = useState("");

  async function handleAnalyze() {
    const cleanUrl = url.trim();
    if (!cleanUrl) {
      setError("Please paste an Instagram, Facebook, YouTube, or post URL first.");
      return;
    }

    setError("");
    setAnalyzing(true);
    try {
      const res = await fetch(`${API_BASE}/api/posts/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: cleanUrl,
          entityType,
          entityId,
          createMovieSource,
          manualAuthor: manualAuthor.trim(),
          manualCaption: manualCaption.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to analyze post URL.");
        return;
      }
      if (onPostAnalyzed) {
        onPostAnalyzed(data.post, data.movieSource || null);
      }
    } catch {
      setError("Cannot reach backend server while analyzing post.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleReanalyze() {
    if (!analyzedPost?._id) return;
    setError("");
    setReanalyzing(true);
    try {
      const res = await fetch(`${API_BASE}/api/posts/${analyzedPost._id}/reanalyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          manualAuthor: manualAuthor.trim(),
          manualCaption: manualCaption.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to re-analyze media.");
        return;
      }
      if (onPostAnalyzed) {
        onPostAnalyzed(data.post, data.movieSource || null);
      }
    } catch {
      setError("Cannot reach backend server while re-analyzing media.");
    } finally {
      setReanalyzing(false);
    }
  }

  function handleClear() {
    setUrl("");
    setManualAuthor("");
    setManualCaption("");
    setError("");
    if (onUrlChange) onUrlChange("");
    if (onClearPost) onClearPost();
  }

  const gc = analyzedPost?.generatedContext || {};
  const mediaSrc = analyzedPost?.publicUrl ? `${API_BASE}${analyzedPost.publicUrl}` : "";
  const isVideo = analyzedPost?.mediaType === "video";
  const isImage = analyzedPost?.mediaType === "image";

  return (
    <div className="corp-subcard rounded-md p-4 space-y-3 border border-blue-800/40">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-blue-800">{compactLabel}</div>
          <p className="text-[11px] text-slate-600 mt-0.5">
            Automatically downloads the image/video to <code>uploads/</code>, extracts account,
            caption &amp; date, transcribes video or runs image OCR, and builds full post context.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowOverrides((v) => !v)}
          className="text-[11px] font-medium text-blue-800 hover:underline cursor-pointer"
        >
          {showOverrides ? "Hide manual overrides" : "+ Manual caption/account"}
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="url"
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            if (onUrlChange) onUrlChange(e.target.value);
            setError("");
          }}
          placeholder="https://www.instagram.com/reel/... or https://www.facebook.com/... or YouTube link"
          disabled={analyzing}
          className="flex-1 rounded-md border border-blue-800 bg-[#fefdfb] px-3 py-2 text-xs font-mono text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-800"
        />
        <button
          type="button"
          onClick={handleAnalyze}
          disabled={analyzing || !url.trim()}
          className="btn-primary inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap"
        >
          {analyzing && (
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
          )}
          {analyzing ? "Downloading & Analyzing..." : "Fetch & Analyze Post"}
        </button>
        {analyzedPost && (
          <button
            type="button"
            onClick={handleClear}
            disabled={analyzing}
            className="btn-secondary rounded-md px-3 py-2 text-xs cursor-pointer"
          >
            Clear
          </button>
        )}
      </div>

      {showOverrides && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <input
            type="text"
            value={manualAuthor}
            onChange={(e) => setManualAuthor(e.target.value)}
            placeholder="Posted by / Account (optional override)"
            className="rounded-md border border-blue-800/60 bg-[#fefdfb] px-3 py-1.5 text-xs text-slate-900"
          />
          <input
            type="text"
            value={manualCaption}
            onChange={(e) => setManualCaption(e.target.value)}
            placeholder="Caption / context override (helpful if IG/FB private)"
            className="rounded-md border border-blue-800/60 bg-[#fefdfb] px-3 py-1.5 text-xs text-slate-900"
          />
        </div>
      )}

      {analyzing && (
        <div className="rounded border border-blue-800/30 bg-blue-50 px-3 py-2 text-[11px] text-blue-900 flex items-center gap-2">
          <span className="h-3 w-3 animate-spin rounded-full border-2 border-blue-800 border-t-transparent" />
          Downloading media to uploads folder, extracting metadata, transcribing video / analyzing
          image OCR, and generating full post context...
        </div>
      )}

      {error && (
        <div className="rounded border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {analyzedPost && (
        <div className="rounded-md border border-blue-800 bg-[#fefdfb] p-3.5 space-y-3">
          {/* Header Badges */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-800/20 pb-2">
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold uppercase">
              <span className="rounded border border-blue-800 bg-blue-50 px-2 py-0.5 text-blue-900">
                {analyzedPost.platform}
              </span>
              <span className="rounded border border-blue-800 bg-[#f5f2ec] px-2 py-0.5 text-slate-800">
                {analyzedPost.mediaType}
              </span>
              <span
                className={`rounded border px-2 py-0.5 ${
                  analyzedPost.downloadStatus === "downloaded"
                    ? "border-emerald-700 bg-emerald-50 text-emerald-800"
                    : "border-amber-700 bg-amber-50 text-amber-800"
                }`}
              >
                {analyzedPost.downloadStatus === "downloaded"
                  ? "Saved in uploads/"
                  : analyzedPost.downloadStatus === "metadata_only"
                    ? "Metadata Only"
                    : "Download Limited"}
              </span>
              <span
                className={`rounded border px-2 py-0.5 ${
                  analyzedPost.analysisStatus === "analyzed"
                    ? "border-emerald-700 bg-emerald-50 text-emerald-800"
                    : "border-slate-500 bg-slate-50 text-slate-700"
                }`}
              >
                {analyzedPost.analysisStatus === "analyzed"
                  ? isVideo
                    ? "Transcribed"
                    : "OCR + Vision Done"
                  : analyzedPost.analysisStatus}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {analyzedPost?._id && analyzedPost?.publicUrl && (
                <button
                  type="button"
                  onClick={handleReanalyze}
                  disabled={reanalyzing || analyzing}
                  className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-50 ${
                    analyzedPost.analysisStatus !== "analyzed"
                      ? "border-amber-700 bg-amber-100 text-amber-900 hover:bg-amber-200"
                      : "border-blue-800 bg-blue-50 text-blue-900 hover:bg-blue-100"
                  }`}
                >
                  {reanalyzing && (
                    <span className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  )}
                  {reanalyzing ? "Re-Analyzing..." : "↻ Re-Analyze Media"}
                </button>
              )}
              <span className="text-[11px] font-medium text-emerald-700">
                ✓ Ready to tag comments with this post context
              </span>
            </div>
          </div>

          {/* Media Preview + Metadata Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {mediaSrc && (
              <div className="rounded border border-blue-800/30 bg-black/5 overflow-hidden flex items-center justify-center max-h-60">
                {isVideo ? (
                  <video
                    src={mediaSrc}
                    controls
                    className="w-full max-h-60 object-contain bg-black"
                  />
                ) : isImage ? (
                  <img
                    src={mediaSrc}
                    alt={analyzedPost.postTitle || "Downloaded post"}
                    className="w-full max-h-60 object-contain"
                  />
                ) : null}
              </div>
            )}

            <div className={`${mediaSrc ? "md:col-span-2" : "md:col-span-3"} space-y-2 text-xs`}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] uppercase text-slate-500 font-semibold">
                    Posted By / Account
                  </span>
                  <div className="font-semibold text-slate-900">
                    {analyzedPost.authorOrAccount || "—"}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-slate-500 font-semibold">
                    Post Date
                  </span>
                  <div className="font-medium text-slate-800">
                    {analyzedPost.postedAt || "—"}
                  </div>
                </div>
              </div>

              {analyzedPost.caption && (
                <div>
                  <span className="text-[10px] uppercase text-slate-500 font-semibold">
                    Caption
                  </span>
                  <p className="text-[11px] text-slate-800 leading-relaxed max-h-20 overflow-auto whitespace-pre-wrap">
                    {analyzedPost.caption}
                  </p>
                </div>
              )}

              {gc.post_summary && (
                <div className="rounded border border-blue-800/25 bg-blue-50/70 p-2.5">
                  <span className="text-[10px] uppercase text-blue-900 font-bold">
                    Generated Post Context
                  </span>
                  <p className="text-[11px] text-slate-900 mt-0.5 leading-relaxed">
                    {gc.post_summary}
                  </p>
                  {gc.main_subject && (
                    <div className="mt-1 text-[11px] text-blue-900">
                      <strong>Main Subject:</strong> {gc.main_subject}
                    </div>
                  )}
                  {Array.isArray(gc.key_entities) && gc.key_entities.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {gc.key_entities.map((ent, idx) => (
                        <span
                          key={idx}
                          className="rounded border border-blue-800/40 bg-white px-1.5 py-0.5 text-[10px] text-blue-900"
                        >
                          {ent}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Transcript OR Image OCR */}
          {(analyzedPost.transcript || analyzedPost.imageOcrText || analyzedPost.visualAnalysis) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2 border-t border-blue-800/20 text-[11px]">
              {analyzedPost.transcript && (
                <div className="rounded border border-blue-800/20 bg-[#f7f4ef] p-2.5">
                  <div className="text-[10px] uppercase font-semibold text-slate-600 mb-1">
                    Video Transcript
                  </div>
                  <p className="text-slate-800 max-h-28 overflow-auto whitespace-pre-wrap leading-relaxed">
                    {analyzedPost.transcript}
                  </p>
                </div>
              )}
              {analyzedPost.imageOcrText && (
                <div className="rounded border border-blue-800/20 bg-[#f7f4ef] p-2.5">
                  <div className="text-[10px] uppercase font-semibold text-slate-600 mb-1">
                    Extracted Image Text (OCR)
                  </div>
                  <p className="text-slate-800 max-h-28 overflow-auto whitespace-pre-wrap leading-relaxed">
                    {analyzedPost.imageOcrText}
                  </p>
                </div>
              )}
              {analyzedPost.visualAnalysis && (
                <div className="rounded border border-blue-800/20 bg-[#f7f4ef] p-2.5">
                  <div className="text-[10px] uppercase font-semibold text-slate-600 mb-1">
                    Visual Analysis
                  </div>
                  <p className="text-slate-800 max-h-28 overflow-auto leading-relaxed">
                    {analyzedPost.visualAnalysis}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Warnings */}
          {Array.isArray(analyzedPost.warnings) && analyzedPost.warnings.length > 0 && (
            <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 space-y-0.5">
              {analyzedPost.warnings.map((w, i) => (
                <div key={i}>⚠ {w}</div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
