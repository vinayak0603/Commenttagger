import { useCallback, useEffect, useState } from "react";
import TaggedCommentsTable from "../components/TaggedCommentsTable";
import { API_BASE } from "../utils/format";

export default function ReviewTrainPage({ shows, initialShowId = "", onNavigate }) {
  const [selectedShowId, setSelectedShowId] = useState(initialShowId);
  const [storedComments, setStoredComments] = useState([]);
  const [storedCounts, setStoredCounts] = useState({
    total: 0,
    pending: 0,
    approved: 0,
    corrected: 0,
  });
  const [reviewFilter, setReviewFilter] = useState("all");
  const [loadingStored, setLoadingStored] = useState(false);

  useEffect(() => {
    if (initialShowId) {
      setSelectedShowId(initialShowId);
    } else if (!selectedShowId && shows.length > 0) {
      setSelectedShowId(shows[0]._id);
    }
  }, [initialShowId, shows, selectedShowId]);

  const fetchStoredComments = useCallback(
    async (statusFilter = reviewFilter) => {
      if (!selectedShowId) return;
      setLoadingStored(true);
      try {
        const res = await fetch(
          `${API_BASE}/api/shows/${selectedShowId}/comments?status=${statusFilter}&limit=250`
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
    [selectedShowId, reviewFilter]
  );

  useEffect(() => {
    fetchStoredComments(reviewFilter);
  }, [fetchStoredComments, reviewFilter]);

  const activeShow = shows.find((s) => s._id === selectedShowId) || null;

  return (
    <div className="space-y-5">
      {/* Top Bar: Show Selector & Export */}
      <div className="bento-card rounded-[26px] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#8A899C] mb-1">
              Show Model
            </label>
            <select
              value={selectedShowId}
              disabled={shows.length === 0}
              onChange={(e) => setSelectedShowId(e.target.value)}
              className="rounded-2xl border border-white/[0.1] bg-[#14121E] px-4 py-2 text-xs font-medium text-white focus:border-[#c47c9f]/60 focus:outline-none min-w-[260px]"
            >
              {shows.length === 0 ? (
                <option value="">No shows available</option>
              ) : (
                shows.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.showName} — {s.season}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="pt-3 text-xs text-[#A8A7BB]">
            Click <strong className="text-[#86efac]">✓</strong> if AI is right, or{" "}
            <strong className="text-[#fca5a5]">✕</strong> to fix the tag &amp; teach the model.
          </div>
        </div>

        {activeShow && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate(`/tagger?show=${activeShow._id}`)}
              className="btn-glass rounded-full px-4 py-2 text-xs cursor-pointer"
            >
              Tag More Comments
            </button>
            <a
              href={`${API_BASE}/api/shows/${activeShow._id}/comments/export`}
              className="btn-pink inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs transition"
            >
              Download Verified Excel (.xlsx)
            </a>
          </div>
        )}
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
              className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                reviewFilter === f.id
                  ? "border-[#c47c9f]/40 bg-[#c47c9f]/15 text-[#d89bbd]"
                  : "border-white/[0.08] bg-[#15131E] text-[#8E8D9E] hover:text-white"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => fetchStoredComments(reviewFilter)}
          className="btn-glass rounded-full px-3.5 py-1.5 text-[11px] cursor-pointer"
        >
          ↻ Refresh
        </button>
      </div>

      {/* Table */}
      {!activeShow ? (
        <div className="bento-card rounded-[26px] p-12 text-center text-xs text-[#8E8D9E]">
          Add a show first to start reviewing and training tagged comments.
        </div>
      ) : loadingStored ? (
        <div className="bento-card rounded-[26px] flex items-center justify-center py-16 text-xs text-[#8E8D9E] gap-2">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#c47c9f] border-t-transparent" />
          Loading stored comments...
        </div>
      ) : storedComments.length === 0 ? (
        <div className="bento-card rounded-[26px] p-12 text-center text-xs text-[#8E8D9E] space-y-3">
          <p>
            No stored comments in this filter yet for{" "}
            <strong className="text-white">{activeShow.showName}</strong>.
          </p>
          <button
            type="button"
            onClick={() => onNavigate(`/tagger?show=${activeShow._id}`)}
            className="btn-pink rounded-full px-5 py-2 text-xs cursor-pointer"
          >
            Go to Batch Tagger →
          </button>
        </div>
      ) : (
        <TaggedCommentsTable
          rows={storedComments}
          showId={activeShow._id}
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
  );
}
