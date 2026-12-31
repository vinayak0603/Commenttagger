import { useState } from "react";

export default function AddMovieModal({ isOpen, onClose, onCreated, apiBase }) {
  const [movieName, setMovieName] = useState("");
  const [releaseDate, setReleaseDate] = useState("");
  const [trailerUrl, setTrailerUrl] = useState("");
  const [wikipediaUrl, setWikipediaUrl] = useState("");
  const [rawContext, setRawContext] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!movieName.trim()) {
      setError("Please enter the Movie Name.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const res = await fetch(`${apiBase}/api/movies`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          movieName: movieName.trim(),
          releaseDate: releaseDate.trim(),
          trailerUrl: trailerUrl.trim(),
          wikipediaUrl: wikipediaUrl.trim(),
          rawContext: rawContext.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to add movie.");
        setSubmitting(false);
        return;
      }

      setMovieName("");
      setReleaseDate("");
      setTrailerUrl("");
      setWikipediaUrl("");
      setRawContext("");
      setSubmitting(false);
      onCreated(data.movie);
      onClose();
    } catch {
      setError("Cannot reach backend server at http://localhost:5000.");
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col rounded-lg corp-modal overflow-hidden">
        <div className="shrink-0 flex items-center justify-between border-b border-blue-800 bg-[#f5f2ec] px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-blue-800">Add New Movie</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              AI will fetch the YouTube trailer transcript, Wikipedia details, and build a dynamic movie context.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-blue-800 bg-[#fefdfb] text-xs text-slate-700 hover:bg-[#efeae2] cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-800 mb-1.5">
                Movie Name *
              </label>
              <input
                type="text"
                autoFocus
                value={movieName}
                onChange={(e) => setMovieName(e.target.value)}
                placeholder="e.g. King"
                disabled={submitting}
                className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-800 mb-1.5">
                Release Date
              </label>
              <input
                type="date"
                value={releaseDate}
                onChange={(e) => setReleaseDate(e.target.value)}
                disabled={submitting}
                className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3.5 py-2 text-sm text-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-800 mb-1.5">
              YouTube Trailer Link (auto-extracts transcript &amp; details)
            </label>
            <input
              type="url"
              value={trailerUrl}
              onChange={(e) => setTrailerUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              disabled={submitting}
              className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3.5 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-800 mb-1.5">
              Wikipedia Link (Optional)
            </label>
            <input
              type="url"
              value={wikipediaUrl}
              onChange={(e) => setWikipediaUrl(e.target.value)}
              placeholder="https://en.wikipedia.org/wiki/..."
              disabled={submitting}
              className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3.5 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-800 mb-1.5">
              Raw Context / Notes (Optional)
            </label>
            <textarea
              rows={3}
              value={rawContext}
              onChange={(e) => setRawContext(e.target.value)}
              placeholder="Paste cast list, plot notes, song titles, buzz, or trailer description..."
              disabled={submitting}
              className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3.5 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none leading-relaxed"
            />
          </div>

          {error && (
            <div className="rounded-md border border-blue-800 bg-red-50 px-3.5 py-2 text-xs text-red-700">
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
              className="btn-primary rounded-md px-5 py-2 text-xs disabled:opacity-50 cursor-pointer"
            >
              {submitting ? "Creating..." : "Create Movie & Build Context"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
