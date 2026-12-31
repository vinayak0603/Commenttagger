import { Fragment, useState } from "react";

export default function TaggedCommentsTable({
  rows = [],
  showId,
  apiBase,
  onRowUpdated,
  maxRows = 200,
}) {
  const [editingId, setEditingId] = useState(null);
  const [correctedTag, setCorrectedTag] = useState("");
  const [correctionNote, setCorrectionNote] = useState("");
  const [savingId, setSavingId] = useState(null);
  const [rowError, setRowError] = useState("");

  async function handleApprove(row) {
    if (!row._id) return;
    setSavingId(row._id);
    setRowError("");
    try {
      const res = await fetch(
        `${apiBase}/api/shows/${showId}/comments/${row._id}/review`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "approved" }),
        }
      );
      const data = await res.json();
      if (res.ok && data.comment) {
        onRowUpdated(data.comment);
        if (editingId === row._id) setEditingId(null);
      }
    } finally {
      setSavingId(null);
    }
  }

  function openCorrection(row) {
    setEditingId(row._id);
    setCorrectedTag(row.tag || "");
    setCorrectionNote(row.correctionNote || "");
    setRowError("");
  }

  async function handleSaveCorrection(e, row) {
    e.preventDefault();
    if (!row._id) return;
    if (!correctedTag.trim() && !correctionNote.trim()) {
      setRowError("Enter the correct tag and/or reason so AI can learn.");
      return;
    }

    setSavingId(row._id);
    setRowError("");
    try {
      const res = await fetch(
        `${apiBase}/api/shows/${showId}/comments/${row._id}/review`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: "corrected",
            correctedTag: correctedTag.trim(),
            correctionNote: correctionNote.trim(),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setRowError(data.error || "Failed to save correction.");
        return;
      }
      if (data.comment) {
        onRowUpdated(data.comment);
      }
      setEditingId(null);
      setCorrectedTag("");
      setCorrectionNote("");
    } catch {
      setRowError("Cannot reach backend server.");
    } finally {
      setSavingId(null);
    }
  }

  const visibleRows = rows.slice(0, maxRows);

  return (
    <div className="rounded-lg border border-blue-800 bg-[#fefdfb] overflow-hidden">
      <div className="max-h-[480px] overflow-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="sticky top-0 z-10 bg-[#f5f2ec] text-slate-700 border-b border-blue-800">
            <tr>
              <th className="px-2.5 py-2.5 font-semibold w-14 text-center border-r border-blue-800">
                Sr. No.
              </th>
              <th className="px-3 py-2.5 font-semibold w-24 text-center border-r border-blue-800">
                Review
              </th>
              <th className="px-3.5 py-2.5 font-semibold border-r border-blue-800">
                Comment
              </th>
              <th className="px-3.5 py-2.5 font-semibold w-48 border-r border-blue-800">
                Primary Tag
              </th>
              <th className="px-3.5 py-2.5 font-semibold w-52 border-r border-blue-800">
                Tagging
              </th>
              <th className="px-3.5 py-2.5 font-semibold w-64 border-r border-blue-800">
                All Intents &amp; Reason
              </th>
              <th className="px-3 py-2.5 font-semibold w-20 text-center">
                Sarcasm
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-blue-800">
            {visibleRows.map((row, idx) => {
              const rowKey = row._id || idx;
              const lower = String(row.tag || "").toLowerCase();
              const badgeCls = lower.includes("| positive")
                ? "bg-emerald-50 text-emerald-800 border-blue-800"
                : lower.includes("| negative")
                  ? "bg-red-50 text-red-800 border-blue-800"
                  : "bg-[#f5f2ec] text-slate-700 border-blue-800";

              const multiTags = String(row.allTags || row.tag || "")
                .split(";")
                .map((t) => t.trim())
                .filter(Boolean);

              const isApproved = row.reviewStatus === "approved";
              const isCorrected = row.reviewStatus === "corrected";
              const isEditing = editingId && editingId === row._id;
              const isSaving = savingId && savingId === row._id;

              return (
                <Fragment key={rowKey}>
                  <tr className="hover:bg-[#f6f3ed] transition-colors">
                    <td className="px-2.5 py-2.5 align-top text-center font-medium text-slate-700 tabular-nums border-r border-blue-800">
                      {idx + 1}
                    </td>
                    {/* Review Column: Tick (✓) & Cross (✕) */}
                    <td className="px-3 py-2.5 align-top text-center border-r border-blue-800">
                      {row._id ? (
                        <div className="flex flex-col items-center gap-1">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => handleApprove(row)}
                              title="Mark AI output as Correct"
                              className={`flex h-7 w-7 items-center justify-center rounded border text-xs font-bold transition cursor-pointer ${
                                isApproved
                                  ? "border-emerald-600 bg-emerald-600 text-white"
                                  : "border-blue-800 bg-[#fefdfb] text-slate-600 hover:border-emerald-600 hover:text-emerald-700"
                              }`}
                            >
                              ✓
                            </button>
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() =>
                                isEditing ? setEditingId(null) : openCorrection(row)
                              }
                              title="Mark Wrong & Train AI"
                              className={`flex h-7 w-7 items-center justify-center rounded border text-xs font-bold transition cursor-pointer ${
                                isCorrected || isEditing
                                  ? "border-red-600 bg-red-600 text-white"
                                  : "border-blue-800 bg-[#fefdfb] text-slate-600 hover:border-red-600 hover:text-red-700"
                              }`}
                            >
                              ✕
                            </button>
                          </div>
                          {isCorrected && (
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-800">
                              Trained
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-400">—</span>
                      )}
                    </td>

                    <td className="px-3.5 py-2.5 text-slate-900 max-w-md break-words align-top border-r border-blue-800">
                      {row.comment}
                    </td>

                    <td className="px-3.5 py-2.5 align-top border-r border-blue-800">
                      <span
                        className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium ${badgeCls}`}
                      >
                        {row.tag}
                      </span>
                      {isCorrected && row.originalAiTag && row.originalAiTag !== row.tag && (
                        <div className="mt-1 text-[10px] text-slate-500 line-through">
                          AI: {row.originalAiTag}
                        </div>
                      )}
                    </td>

                    <td className="px-3.5 py-2.5 align-top border-r border-blue-800 text-[11px] font-medium text-slate-900 leading-snug">
                      {row.tagging || "—"}
                    </td>

                    <td className="px-3.5 py-2.5 align-top space-y-1 border-r border-blue-800">
                      {multiTags.length > 1 && (
                        <div className="flex flex-wrap gap-1">
                          {multiTags.map((t, ti) => (
                            <span
                              key={ti}
                              className="rounded bg-blue-50 border border-blue-800 px-1.5 py-0.5 text-[10px] font-medium text-blue-800"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      )}
                      {row.reason && (
                        <p className="text-[11px] text-slate-600 leading-snug">
                          {row.reason}
                        </p>
                      )}
                    </td>

                    <td className="px-3 py-2.5 text-center align-top">
                      {row.sarcasm === "Yes" ? (
                        <span className="rounded bg-amber-50 border border-blue-800 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          Yes
                        </span>
                      ) : (
                        <span className="text-slate-500">No</span>
                      )}
                    </td>
                  </tr>

                  {/* Inline Correction & AI Self-Training Drawer Row */}
                  {isEditing && (
                    <tr className="bg-[#faf8f5]">
                      <td colSpan={7} className="px-4 py-3.5 border-t border-blue-800">
                        <form
                          onSubmit={(e) => handleSaveCorrection(e, row)}
                          className="space-y-3"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-blue-800">
                              Correct &amp; Train AI (Model will learn and avoid this mistake next time)
                            </span>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-600 mb-1">
                                Correct Tag (Format: Category | Sentiment)
                              </label>
                              <input
                                type="text"
                                value={correctedTag}
                                onChange={(e) => setCorrectedTag(e.target.value)}
                                placeholder="e.g. Dislike for Sara | Negative or Love Comment | Positive"
                                className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-600 mb-1">
                                Reason / Why AI Was Wrong (Teaches AI)
                              </label>
                              <input
                                type="text"
                                value={correctionNote}
                                onChange={(e) => setCorrectionNote(e.target.value)}
                                placeholder="e.g. 'dogli' is a Hindi insult, or no contestant name mentioned"
                                className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none"
                              />
                            </div>
                          </div>

                          {rowError && (
                            <p className="text-[11px] text-red-700 font-medium">{rowError}</p>
                          )}

                          <div className="flex justify-end">
                            <button
                              type="submit"
                              disabled={isSaving}
                              className="btn-primary inline-flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs disabled:opacity-50 cursor-pointer"
                            >
                              {isSaving ? "Saving & Training..." : "Save Correction & Train AI"}
                            </button>
                          </div>
                        </form>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length > maxRows && (
        <div className="bg-[#faf8f5] px-4 py-2 text-[11px] text-slate-600 border-t border-blue-800">
          Showing first {maxRows} of {rows.length.toLocaleString()} rows. All rows are included
          in the Excel download.
        </div>
      )}
    </div>
  );
}
