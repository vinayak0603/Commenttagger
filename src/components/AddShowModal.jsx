import { useState } from "react";

export default function AddShowModal({ isOpen, onClose, onCreated, apiBase }) {
  const [showName, setShowName] = useState("");
  const [season, setSeason] = useState("");
  const [sourceLinks, setSourceLinks] = useState("");
  const [sourceText, setSourceText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmedName = showName.trim();
    const trimmedSeason = season.trim();

    if (!trimmedName || !trimmedSeason) {
      setError("Please enter both Show Name and Season.");
      return;
    }

    const sourceUrls = sourceLinks
      .split(/\r?\n/)
      .map((u) => u.trim())
      .filter(Boolean);

    setSubmitting(true);
    setError("");

    try {
      const res = await fetch(`${apiBase}/api/shows`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          showName: trimmedName,
          season: trimmedSeason,
          sourceUrls,
          sourceText: sourceText.trim(),
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Failed to add show.");
        setSubmitting(false);
        return;
      }

      setShowName("");
      setSeason("");
      setSourceLinks("");
      setSourceText("");
      setSubmitting(false);
      onCreated(data.show);
      onClose();
    } catch {
      setError("Cannot reach backend server at http://localhost:5000.");
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col rounded-lg corp-modal overflow-hidden">
        <div className="shrink-0 flex items-center justify-between border-b border-blue-800 bg-[#faf8f5] px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-blue-800">Add New Show</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              AI will research and build the show context model automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-blue-800 bg-[#fefdfb] text-xs text-slate-600 hover:bg-[#f5f2ec] hover:text-slate-900 transition cursor-pointer"
            aria-label="Close modal"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="showName"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Show Name
              </label>
              <input
                id="showName"
                type="text"
                autoFocus
                value={showName}
                onChange={(e) => setShowName(e.target.value)}
                placeholder="e.g. MTV Roadies, Bigg Boss"
                className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:ring-1 focus:ring-blue-800 focus:outline-none"
                disabled={submitting}
              />
            </div>

            <div>
              <label
                htmlFor="season"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Season
              </label>
              <input
                id="season"
                type="text"
                value={season}
                onChange={(e) => setSeason(e.target.value)}
                placeholder="e.g. Season 21"
                className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:ring-1 focus:ring-blue-800 focus:outline-none"
                disabled={submitting}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="sourceLinks"
                className="block text-xs font-medium text-slate-700"
              >
                Source Links
              </label>
              <span className="text-[11px] text-slate-500">Optional · one URL per line</span>
            </div>
            <textarea
              id="sourceLinks"
              rows={2}
              value={sourceLinks}
              onChange={(e) => setSourceLinks(e.target.value)}
              placeholder={"https://en.wikipedia.org/wiki/...\nhttps://www.indiatimes.com/..."}
              className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3.5 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:ring-1 focus:ring-blue-800 focus:outline-none font-mono"
              disabled={submitting}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="sourceText"
                className="block text-xs font-medium text-slate-700"
              >
                Context / Notes
              </label>
              <span className="text-[11px] text-slate-500">Optional · full article / notes</span>
            </div>
            <textarea
              id="sourceText"
              rows={3}
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              placeholder="Paste contestant list, episode recaps, controversies, or notes..."
              className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3.5 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:ring-1 focus:ring-blue-800 focus:outline-none leading-relaxed"
              disabled={submitting}
            />
          </div>

          {error && (
            <div className="rounded-md border border-blue-800 bg-red-50 px-4 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-blue-800">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="btn-secondary rounded-md px-4 py-2 text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary inline-flex items-center gap-2 rounded-md px-5 py-2 text-xs disabled:opacity-50 cursor-pointer"
            >
              {submitting && (
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              )}
              {submitting ? "Building Model..." : "Create Show"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
