import { StatusBadge, formatRelativeTime } from "../utils/format";

export default function DashboardPage({
  shows,
  filteredShows,
  loading,
  usage,
  probingUsage,
  onProbeUsage,
  onNavigate,
  onOpenAddModal,
  onRefreshShow,
  onRequestDeleteShow,
}) {
  const totalPeople = shows.reduce((sum, s) => sum + (s.stats?.peopleCount || 0), 0);
  const totalEvents = shows.reduce((sum, s) => sum + (s.stats?.eventsCount || 0), 0);
  const totalSources = shows.reduce((sum, s) => sum + (s.stats?.userSourcesCount || 0), 0);

  const dailyLimit = usage?.today?.dailyTokenLimit || 1000000;
  const dailyRemaining = usage?.today?.remainingDailyTokens ?? dailyLimit;
  const dailyUsed = usage?.today?.totalTokens || 0;
  const dailyRemainPct = Math.max(0, Math.min(100, (dailyRemaining / dailyLimit) * 100));

  return (
    <div className="space-y-6">
      {/* Top Corporate KPI Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="corp-card rounded-lg p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Total Shows
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-blue-800 tabular-nums">{shows.length}</span>
            <span className="text-xs text-slate-600">
              {shows.filter((s) => s.status === "ready").length} ready
            </span>
          </div>
        </div>

        <div className="corp-card rounded-lg p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Tracked Cast &amp; People
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">{totalPeople}</span>
            <span className="text-xs text-slate-600">Across all shows</span>
          </div>
        </div>

        <div className="corp-card rounded-lg p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Events &amp; Sources
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">
              {totalEvents + totalSources}
            </span>
            <span className="text-xs text-slate-600">
              {totalEvents} events · {totalSources} sources
            </span>
          </div>
        </div>

        <div className="corp-card rounded-lg p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Daily Groq Tokens
            </span>
            <button
              type="button"
              disabled={probingUsage}
              onClick={onProbeUsage}
              className="text-[11px] font-medium text-blue-800 hover:underline disabled:opacity-50 cursor-pointer"
            >
              {probingUsage ? "Checking..." : "↻ Check"}
            </button>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-xl font-bold text-slate-900 tabular-nums">
              {dailyRemaining.toLocaleString()}
            </span>
            <span className="text-[11px] text-slate-500">left</span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded bg-[#ebe6dd] overflow-hidden">
            <div
              className="h-full bg-blue-800 transition-all duration-500"
              style={{ width: `${dailyRemainPct}%` }}
            />
          </div>
          <div className="mt-1 text-[10px] text-slate-500 tabular-nums">
            Used today: {dailyUsed.toLocaleString()} · {usage?.keyCount || 5} keys active
          </div>
        </div>
      </section>

      {/* Main Shows Directory Table */}
      <section className="corp-card rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-800 bg-[#faf8f5] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-blue-800">Shows Directory</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Select a show to view tagged comments, tag new comments, or add model context.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500">
              Showing {filteredShows.length} of {shows.length}
            </span>
            <button
              type="button"
              onClick={onOpenAddModal}
              className="btn-primary rounded-md px-3.5 py-1.5 text-xs cursor-pointer"
            >
              + Add Show
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16 text-slate-600 gap-2.5 text-xs">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-blue-800 border-t-transparent" />
            Loading shows from MongoDB...
          </div>
        ) : shows.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">No Shows Added Yet</h3>
            <p className="mx-auto max-w-md text-xs text-slate-600">
              Click <strong>+ Add Show</strong> to create your first show model. Once created, open
              the show to tag comments and add context.
            </p>
            <button
              type="button"
              onClick={onOpenAddModal}
              className="btn-primary rounded-md px-4 py-2 text-xs cursor-pointer"
            >
              + Add Your First Show
            </button>
          </div>
        ) : filteredShows.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No shows match your current filter or search.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#f5f2ec] text-slate-700 border-b border-blue-800">
                <tr>
                  <th className="px-4 py-3 font-semibold border-r border-blue-800">Show Name</th>
                  <th className="px-4 py-3 font-semibold border-r border-blue-800">Season</th>
                  <th className="px-4 py-3 font-semibold border-r border-blue-800 w-28">Status</th>
                  <th className="px-3 py-3 font-semibold text-center border-r border-blue-800 w-20">
                    Cast
                  </th>
                  <th className="px-3 py-3 font-semibold text-center border-r border-blue-800 w-20">
                    Events
                  </th>
                  <th className="px-3 py-3 font-semibold text-center border-r border-blue-800 w-20">
                    Sources
                  </th>
                  <th className="px-4 py-3 font-semibold border-r border-blue-800 w-32">
                    Updated
                  </th>
                  <th className="px-4 py-3 font-semibold text-right w-44">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-800 bg-[#fefdfb]">
                {filteredShows.map((show) => (
                  <tr
                    key={show._id}
                    onClick={() => onNavigate(`/shows/${show._id}`)}
                    className="hover:bg-[#f3efe7] transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3 border-r border-blue-800">
                      <div className="font-semibold text-blue-800 hover:underline">
                        {show.showName}
                      </div>
                      {(show.status === "building" || show.status === "updating") && (
                        <div className="text-[11px] text-blue-800 mt-0.5 truncate max-w-xs">
                          {show.progressStep || "Processing..."}
                        </div>
                      )}
                      {show.status === "error" && (
                        <div className="text-[11px] text-red-700 mt-0.5 truncate max-w-xs">
                          {show.errorMessage || "Build error"}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700 border-r border-blue-800">
                      {show.season}
                    </td>
                    <td className="px-4 py-3 border-r border-blue-800">
                      <StatusBadge status={show.status} />
                    </td>
                    <td className="px-3 py-3 text-center font-medium text-slate-800 tabular-nums border-r border-blue-800">
                      {show.stats?.peopleCount ?? 0}
                    </td>
                    <td className="px-3 py-3 text-center font-medium text-slate-800 tabular-nums border-r border-blue-800">
                      {show.stats?.eventsCount ?? 0}
                    </td>
                    <td className="px-3 py-3 text-center font-medium text-slate-800 tabular-nums border-r border-blue-800">
                      {show.stats?.userSourcesCount ?? 0}
                    </td>
                    <td className="px-4 py-3 text-slate-600 border-r border-blue-800 whitespace-nowrap">
                      {formatRelativeTime(show.lastUpdatedAt)}
                    </td>
                    <td
                      className="px-4 py-3 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onNavigate(`/shows/${show._id}`)}
                          className="btn-primary rounded px-3 py-1 text-[11px] cursor-pointer"
                        >
                          Open →
                        </button>
                        <button
                          type="button"
                          disabled={show.status === "building" || show.status === "updating"}
                          onClick={() => onRefreshShow(show._id)}
                          title="Re-analyze show context"
                          className="btn-secondary rounded px-2 py-1 text-[11px] disabled:opacity-40 cursor-pointer"
                        >
                          ↻
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestDeleteShow(show)}
                          title="Delete show"
                          className="rounded border border-blue-800 bg-red-50 px-2 py-1 text-[11px] text-red-700 hover:bg-red-100 cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
