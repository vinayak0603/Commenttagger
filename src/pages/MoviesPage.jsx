import { StatusBadge } from "../utils/format";

export default function MoviesPage({
  movies,
  loading,
  onNavigate,
  onOpenAddMovie,
  onRequestDeleteMovie,
}) {
  const totalComments = movies.reduce((s, m) => s + (m.stats?.commentsCount || 0), 0);
  const totalSources = movies.reduce((s, m) => s + (m.stats?.sourcesCount || 0), 0);

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="corp-card rounded-lg p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
            Total Movies
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-blue-800 tabular-nums">{movies.length}</span>
            <span className="text-xs text-slate-600">
              {movies.filter((m) => m.status === "ready").length} ready
            </span>
          </div>
        </div>

        <div className="corp-card rounded-lg p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
            Tracked Posts &amp; Videos
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{totalSources}</div>
        </div>

        <div className="corp-card rounded-lg p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
            Analyzed Comments
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {totalComments.toLocaleString()}
          </div>
        </div>
      </section>

      {/* Movies Directory Table */}
      <section className="corp-card rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-800 bg-[#f5f2ec] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-blue-800">Movies Directory</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Select a movie to tag comments (General or per-post), view sub-tabs, and open the live client report.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAddMovie}
            className="btn-primary rounded-md px-3.5 py-1.5 text-xs cursor-pointer"
          >
            + Add Movie
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16 text-slate-600 gap-2.5 text-xs">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-blue-800 border-t-transparent" />
            Loading movies from MongoDB...
          </div>
        ) : movies.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">No Movies Added Yet</h3>
            <p className="mx-auto max-w-md text-xs text-slate-600">
              Click <strong>+ Add Movie</strong> with a movie name, release date, YouTube trailer link, and optional Wikipedia link to build your first Movie Audience Intelligence workspace.
            </p>
            <button
              type="button"
              onClick={onOpenAddMovie}
              className="btn-primary rounded-md px-4 py-2 text-xs cursor-pointer"
            >
              + Add Your First Movie
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#f5f2ec] text-slate-800 border-b border-blue-800">
                <tr>
                  <th className="px-4 py-3 font-semibold border-r border-blue-800">Movie Name</th>
                  <th className="px-4 py-3 font-semibold border-r border-blue-800 w-32">Release Date</th>
                  <th className="px-4 py-3 font-semibold border-r border-blue-800 w-28">Status</th>
                  <th className="px-3 py-3 font-semibold text-center border-r border-blue-800 w-20">Cast</th>
                  <th className="px-3 py-3 font-semibold text-center border-r border-blue-800 w-20">Sources</th>
                  <th className="px-3 py-3 font-semibold text-center border-r border-blue-800 w-24">Comments</th>
                  <th className="px-4 py-3 font-semibold text-right w-40">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-800 bg-[#fefdfb]">
                {movies.map((m) => (
                  <tr
                    key={m._id}
                    onClick={() => onNavigate(`/movies/${m._id}`)}
                    className="hover:bg-[#f6f3ed] transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3 border-r border-blue-800">
                      <div className="font-semibold text-blue-800 hover:underline">
                        {m.movieName}
                      </div>
                      {m.status === "building" && (
                        <div className="text-[11px] text-blue-700 mt-0.5 truncate max-w-xs">
                          {m.progressStep || "Building context..."}
                        </div>
                      )}
                      {m.status === "error" && (
                        <div className="text-[11px] text-red-700 mt-0.5 truncate max-w-xs">
                          {m.errorMessage || "Build error"}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700 border-r border-blue-800 whitespace-nowrap">
                      {m.releaseDate || "—"}
                    </td>
                    <td className="px-4 py-3 border-r border-blue-800">
                      <StatusBadge status={m.status} />
                    </td>
                    <td className="px-3 py-3 text-center font-medium text-slate-800 tabular-nums border-r border-blue-800">
                      {m.stats?.castCount ?? 0}
                    </td>
                    <td className="px-3 py-3 text-center font-medium text-slate-800 tabular-nums border-r border-blue-800">
                      {m.stats?.sourcesCount ?? 0}
                    </td>
                    <td className="px-3 py-3 text-center font-medium text-slate-800 tabular-nums border-r border-blue-800">
                      {(m.stats?.commentsCount ?? 0).toLocaleString()}
                    </td>
                    <td
                      className="px-4 py-3 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onNavigate(`/movies/${m._id}`)}
                          className="btn-primary rounded px-3 py-1 text-[11px] cursor-pointer"
                        >
                          Open →
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestDeleteMovie(m)}
                          title="Delete movie"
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
