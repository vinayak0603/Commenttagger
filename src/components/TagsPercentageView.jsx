import { Fragment, useCallback, useEffect, useState } from "react";
import { API_BASE } from "../utils/format";

export default function TagsPercentageView({
  entityType = "show", // "show" | "movie"
  entityId,
  entityName = "",
  sources = [], // optional (for movie source filtering)
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [sentFilter, setSentFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [expandedKey, setExpandedKey] = useState(null);

  const endpointBase =
    entityType === "movie"
      ? `${API_BASE}/api/movies/${entityId}/tags-percentage`
      : `${API_BASE}/api/shows/${entityId}/tags-percentage`;

  const fetchReport = useCallback(async () => {
    if (!entityId) return;
    setLoading(true);
    setError("");
    try {
      const qs =
        entityType === "movie" && sourceFilter !== "all"
          ? `?sourceId=${encodeURIComponent(sourceFilter)}`
          : "";
      const res = await fetch(`${endpointBase}${qs}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to load tags percentage report");
      }
      const json = await res.json();
      setData(json);
    } catch (err) {
      setError(err.message || "Unable to load report");
    } finally {
      setLoading(false);
    }
  }, [endpointBase, entityId, entityType, sourceFilter]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const exportUrl =
    entityType === "movie" && sourceFilter !== "all"
      ? `${endpointBase}/export?sourceId=${encodeURIComponent(sourceFilter)}`
      : `${endpointBase}/export`;

  const groups = (data?.groups || [])
    .map((grp) => {
      const filteredRows = (grp.rows || []).filter((r) => {
        if (sentFilter !== "all" && r.sentiment !== sentFilter) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            String(r.bucket || "").toLowerCase().includes(q) ||
            String(grp.group || "").toLowerCase().includes(q) ||
            (r.sampleReasons || []).some((sr) => String(sr).toLowerCase().includes(q))
          );
        }
        return true;
      });
      return { ...grp, rows: filteredRows };
    })
    .filter((grp) => grp.rows.length > 0);

  const totals = data?.totals || {
    totalComments: 0,
    totalBuckets: 0,
    totalGroups: 0,
    sentiment: { positivePct: 0, negativePct: 0, neutralPct: 0, mixedPct: 0 },
  };

  function sentimentCellCls(sent) {
    if (sent === "Positive") return "text-emerald-800 bg-emerald-50";
    if (sent === "Negative") return "text-red-800 bg-red-50";
    if (sent === "Mixed") return "text-amber-800 bg-amber-50";
    return "text-slate-700 bg-[#f5f2ec]";
  }

  return (
    <div className="corp-card rounded-lg p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-800 pb-4">
        <div>
          <h3 className="text-sm font-semibold text-blue-800">
            Tags Percentage — Conversation Buckets {entityName ? `(${entityName})` : ""}
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Dynamically grouped from canonical reusable tags created as comments are scanned (not predefined). Click any row to inspect sample reasons.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchReport}
            className="btn-secondary rounded-md px-3 py-1.5 text-xs cursor-pointer"
          >
            ↻ Refresh
          </button>
          <a
            href={exportUrl}
            className="btn-primary inline-flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs"
          >
            Export Excel (.xlsx)
          </a>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="corp-subcard rounded-md p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Total Tagged Comments
          </div>
          <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
            {(totals.totalComments || 0).toLocaleString()}
          </div>
        </div>
        <div className="corp-subcard rounded-md p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Dynamic Tag Buckets
          </div>
          <div className="text-lg font-bold text-blue-800 tabular-nums mt-0.5">
            {totals.totalBuckets || 0}
          </div>
        </div>
        <div className="corp-subcard rounded-md p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Bucket Groups
          </div>
          <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
            {totals.totalGroups || 0}
          </div>
        </div>
        <div className="corp-subcard rounded-md p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Sentiment Split
          </div>
          <div className="text-xs font-semibold text-slate-800 mt-1 flex flex-wrap gap-x-2 tabular-nums">
            <span className="text-emerald-700">{totals.sentiment?.positivePct || 0}% Pos</span>
            <span className="text-red-700">{totals.sentiment?.negativePct || 0}% Neg</span>
            <span className="text-slate-600">{totals.sentiment?.neutralPct || 0}% Neu</span>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {["all", "Positive", "Negative", "Neutral", "Mixed"].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSentFilter(s)}
              className={`rounded border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                sentFilter === s
                  ? "border-blue-800 bg-blue-800 text-white"
                  : "border-blue-800 bg-[#fefdfb] text-slate-700 hover:bg-[#f6f3ed]"
              }`}
            >
              {s === "all" ? "All Sentiments" : s}
            </button>
          ))}

          {entityType === "movie" && sources.length > 0 && (
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="ml-1 rounded border border-blue-800 bg-[#fefdfb] px-2.5 py-1 text-[11px] text-slate-800 focus:outline-none"
            >
              <option value="all">All Sources</option>
              <option value="general">General</option>
              {sources.map((src) => (
                <option key={src._id} value={src._id}>
                  {src.label}
                </option>
              ))}
            </select>
          )}
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search buckets or groups..."
          className="w-full sm:w-64 rounded-md border border-blue-800 bg-[#fefdfb] px-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none"
        />
      </div>

      {/* Loading / Error / Empty */}
      {loading ? (
        <div className="py-12 text-center text-xs text-slate-600">
          Calculating conversation buckets &amp; percentages...
        </div>
      ) : error ? (
        <div className="rounded-md border border-red-300 bg-red-50 p-4 text-xs text-red-700">
          {error}
        </div>
      ) : groups.length === 0 ? (
        <div className="corp-subcard rounded-md p-10 text-center text-xs text-slate-600">
          No tagged comments found yet for this filter. Tag comments first to generate the dynamic Tags Percentage table.
        </div>
      ) : (
        /* Exact Spreadsheet-style Table matching the reference image */
        <div className="rounded-lg border border-blue-800 overflow-hidden bg-[#fefdfb]">
          <div className="max-h-[620px] overflow-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 z-10 bg-blue-800 text-white">
                <tr>
                  <th className="px-4 py-2.5 font-semibold border-r border-blue-700">
                    Conversation Buckets
                  </th>
                  <th className="px-4 py-2.5 font-semibold text-center w-28 border-r border-blue-700">
                    %
                  </th>
                  <th className="px-4 py-2.5 font-semibold text-center w-36">
                    Sentiments
                  </th>
                </tr>
              </thead>
              <tbody>
                {groups.map((grp) => (
                  <Fragment key={grp.group}>
                    {/* Group Header Row (e.g. "Neutral:", "Show Reception:", "Mentors:", "Contestants:") */}
                    <tr className="bg-[#eff6ff] border-y border-blue-800/40">
                      <td
                        colSpan={3}
                        className="px-4 py-2 font-bold text-blue-900 text-xs tracking-wide"
                      >
                        {grp.group}:
                      </td>
                    </tr>

                    {grp.rows.map((r) => {
                      const isExpanded = expandedKey === r.bucketKey;
                      return (
                        <Fragment key={r.bucketKey}>
                          <tr
                            onClick={() => setExpandedKey(isExpanded ? null : r.bucketKey)}
                            className="border-b border-slate-300 hover:bg-[#f6f3ed] cursor-pointer transition-colors"
                            title="Click to inspect sample comment reasons"
                          >
                            <td className="px-4 py-2 text-slate-900 border-r border-slate-300">
                              <div className="flex items-center justify-between gap-2">
                                <span className="leading-snug">{r.bucket}</span>
                                <span className="text-[10px] text-slate-500 tabular-nums shrink-0">
                                  ({r.count})
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-2 text-center font-semibold text-slate-900 tabular-nums border-r border-slate-300">
                              {r.percentLabel}
                            </td>
                            <td
                              className={`px-4 py-2 text-center font-medium ${sentimentCellCls(
                                r.sentiment
                              )}`}
                            >
                              {r.sentiment}
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-[#faf8f5] border-b border-slate-300">
                              <td colSpan={3} className="px-6 py-2.5 text-[11px] text-slate-700 space-y-1">
                                <div className="font-semibold text-blue-800">
                                  Bucket Details — {r.count} comment{r.count === 1 ? "" : "s"} ({r.percent}%)
                                </div>
                                {(r.sampleReasons || []).length > 0 ? (
                                  <ul className="list-disc pl-4 space-y-0.5 text-slate-600">
                                    {r.sampleReasons.map((sr, i) => (
                                      <li key={i}>{sr}</li>
                                    ))}
                                  </ul>
                                ) : (
                                  <div className="text-slate-500 italic">
                                    No sample reasons recorded yet.
                                  </div>
                                )}
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
