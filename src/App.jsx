import { useCallback, useEffect, useState } from "react";
import AddShowModal from "./components/AddShowModal";
import AddMovieModal from "./components/AddMovieModal";
import ConfirmDeleteModal from "./components/ConfirmDeleteModal";
import DashboardPage from "./pages/DashboardPage";
import MoviesPage from "./pages/MoviesPage";
import MovieWorkspacePage from "./pages/MovieWorkspacePage";
import BatmanChatPage from "./pages/BatmanChatPage";
import SlangQuotaPage from "./pages/SlangQuotaPage";
import ShowWorkspacePage from "./pages/ShowWorkspacePage";
import { API_BASE } from "./utils/format";

function parseLocation() {
  const path = window.location.pathname || "/";
  const params = new URLSearchParams(window.location.search || "");
  const showMatch = path.match(/^\/shows\/([^/]+)\/?$/);
  const movieMatch = path.match(/^\/movies\/([^/]+)\/?$/);

  if (showMatch) {
    return { route: "show", showId: showMatch[1], tab: params.get("tab") || "comments" };
  }
  if (movieMatch) {
    return { route: "movie", movieId: movieMatch[1] };
  }
  if (path.startsWith("/movies")) {
    return { route: "movies", movieId: "" };
  }
  if (path.startsWith("/batman")) {
    return { route: "batman", showId: "" };
  }
  if (path.startsWith("/settings")) {
    return { route: "settings", showId: "" };
  }
  return { route: "dashboard", showId: "" };
}

const PAGE_TITLES = {
  dashboard: {
    title: "Shows Directory",
    subtitle: "Select a show to view tagged comments, tag new comments, or add model context",
  },
  movies: {
    title: "Movie Audience Intelligence",
    subtitle: "Dynamic 5-layer sentiment analysis across trailers, songs, reels, cast & media posts",
  },
  movie: {
    title: "Movie Workspace",
    subtitle: "General & post-specific comment tagging with real-time client-ready reports",
  },
  batman: {
    title: "Batman AI Chat (100% Offline)",
    subtitle: "Chat in Hinglish, Hindi or English — live meaning translation, word breakdown & ML sentiment analysis",
  },
  settings: {
    title: "Slang Lexicon & API Quota",
    subtitle: "Auto-learned Hinglish dictionary and multi-key Groq quota health",
  },
  show: {
    title: "Show Workspace",
    subtitle: "View tagged comments, tag new comments, and manage show context",
  },
};

export default function App() {
  const [shows, setShows] = useState([]);
  const [movies, setMovies] = useState([]);
  const [moviesLoading, setMoviesLoading] = useState(true);
  const [usage, setUsage] = useState(null);
  const [probingUsage, setProbingUsage] = useState(false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [backendOnline, setBackendOnline] = useState(true);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addMovieOpen, setAddMovieOpen] = useState(false);
  const [movieToDelete, setMovieToDelete] = useState(null);
  const [deletingMovie, setDeletingMovie] = useState(false);
  const [activeEngine, setActiveEngine] = useState("batman");

  const fetchBatmanEngine = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/batman`);
      if (res.ok) {
        const data = await res.json();
        if (data.activeEngine) setActiveEngine(data.activeEngine);
      }
    } catch {
      // ignore
    }
  }, []);

  async function handleToggleEngine(engine) {
    setActiveEngine(engine);
    try {
      await fetch(`${API_BASE}/api/batman/engine`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ engine }),
      });
    } catch {
      // ignore
    }
  }
  const [activeFilter, setActiveFilter] = useState("all");

  const [locationState, setLocationState] = useState(parseLocation);
  const [showToDelete, setShowToDelete] = useState(null);
  const [deletingShow, setDeletingShow] = useState(false);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => localStorage.getItem("ct_sidebar_collapsed") === "true"
  );

  useEffect(() => {
    localStorage.setItem("ct_sidebar_collapsed", String(sidebarCollapsed));
  }, [sidebarCollapsed]);

  const navigate = useCallback((to) => {
    if (window.location.pathname + window.location.search !== to) {
      window.history.pushState({}, "", to);
    }
    setLocationState(parseLocation());
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  useEffect(() => {
    const onPopState = () => setLocationState(parseLocation());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const fetchUsage = useCallback(async (probe = false) => {
    try {
      if (probe) setProbingUsage(true);
      const res = await fetch(`${API_BASE}/api/usage${probe ? "?probe=true" : ""}`);
      if (res.ok) {
        const data = await res.json();
        setUsage(data);
      }
    } catch {
      // ignore if backend offline
    } finally {
      if (probe) setProbingUsage(false);
    }
  }, []);

  const fetchShows = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/shows`);
      if (!res.ok) throw new Error("API error");
      const data = await res.json();
      setShows(data.shows || []);
      setBackendOnline(true);
    } catch {
      setBackendOnline(false);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchMovies = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/movies`);
      if (res.ok) {
        const data = await res.json();
        setMovies(data.movies || []);
      }
    } catch {
      // ignore if backend offline
    } finally {
      setMoviesLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchShows();
    fetchMovies();
    fetchUsage(false);
    fetchBatmanEngine();
  }, [fetchShows, fetchMovies, fetchUsage, fetchBatmanEngine]);

  useEffect(() => {
    const hasActiveJob = shows.some(
      (s) => s.status === "building" || s.status === "updating"
    );
    if (!hasActiveJob) return;

    const timer = setInterval(() => {
      fetchShows();
      fetchUsage(false);
    }, 2500);
    return () => clearInterval(timer);
  }, [shows, fetchShows, fetchUsage]);

  async function handleRefreshShow(showId) {
    try {
      const res = await fetch(`${API_BASE}/api/shows/${showId}/refresh`, {
        method: "POST",
      });
      if (res.ok) fetchShows();
    } catch {
      // handled on next poll
    }
  }

  async function handleConfirmDeleteShow() {
    if (!showToDelete) return;
    setDeletingShow(true);
    try {
      const res = await fetch(`${API_BASE}/api/shows/${showToDelete._id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setShows((prev) => prev.filter((s) => s._id !== showToDelete._id));
        if (locationState.route === "show" && locationState.showId === showToDelete._id) {
          navigate("/");
        }
      }
    } finally {
      setDeletingShow(false);
      setShowToDelete(null);
    }
  }

  const filteredShows = shows.filter((s) => {
    const matchesFilter =
      activeFilter === "all"
        ? true
        : activeFilter === "ready"
          ? s.status === "ready"
          : activeFilter === "active"
            ? s.status === "building" || s.status === "updating"
            : true;

    if (!matchesFilter) return false;

    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.showName.toLowerCase().includes(q) ||
      s.season.toLowerCase().includes(q) ||
      (s.stats?.network || "").toLowerCase().includes(q)
    );
  });

  const headerMeta = PAGE_TITLES[locationState.route] || PAGE_TITLES.dashboard;

  return (
    <div className="min-h-screen bg-[#faf8f5] text-slate-900 flex flex-col md:flex-row antialiased">
      {/* Minimal Corporate blue-800 + White Sidebar */}
      <aside
        className={`w-full shrink-0 border-b md:border-b-0 md:border-r border-blue-800 bg-[#fefdfb] flex flex-col justify-between transition-all duration-200 ${
          sidebarCollapsed ? "md:w-[72px] p-3" : "md:w-[228px] p-4"
        }`}
      >
        <div className="space-y-6">
          <div
            className={`flex items-center ${
              sidebarCollapsed ? "justify-center flex-col gap-2.5" : "justify-between"
            }`}
          >
            <button
              type="button"
              onClick={() => navigate("/")}
              title="CommentsTager"
              className="flex items-center gap-2.5 text-left cursor-pointer"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-blue-800 text-xs font-bold text-white">
                CT
              </div>
              {!sidebarCollapsed && (
                <div>
                  <div className="text-sm font-bold tracking-tight text-blue-800">
                    CommentsTager
                  </div>
                  <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                    Studio Console
                  </p>
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              title={sidebarCollapsed ? "Expand sidebar" : "Minimize sidebar"}
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Minimize sidebar"}
              className="hidden md:flex h-7 w-7 items-center justify-center rounded-md border border-blue-800 bg-[#fefdfb] text-slate-600 hover:bg-[#f5f2ec] hover:text-slate-900 transition cursor-pointer"
            >
              <svg
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  sidebarCollapsed ? "rotate-180" : ""
                }`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
          </div>

          <nav className="space-y-1">
            <button
              type="button"
              title="Shows"
              onClick={() => navigate("/")}
              className={`w-full flex items-center ${
                sidebarCollapsed ? "justify-center px-2" : "gap-2.5 px-3"
              } py-2 rounded-md text-xs font-medium transition cursor-pointer ${
                locationState.route === "dashboard" || locationState.route === "show"
                  ? "bg-blue-800 text-white"
                  : "text-slate-700 hover:bg-[#f5f2ec] hover:text-slate-900"
              }`}
            >
              <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5.5v-6.5h-5V21H4a1 1 0 01-1-1v-9.5z" />
              </svg>
              {!sidebarCollapsed && <span>Shows</span>}
            </button>

            <button
              type="button"
              title="Movies"
              onClick={() => navigate("/movies")}
              className={`w-full flex items-center ${
                sidebarCollapsed ? "justify-center px-2" : "gap-2.5 px-3"
              } py-2 rounded-md text-xs font-medium transition cursor-pointer ${
                locationState.route === "movies" || locationState.route === "movie"
                  ? "bg-blue-800 text-white"
                  : "text-slate-700 hover:bg-[#f5f2ec] hover:text-slate-900"
              }`}
            >
              <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M7 4v16M17 4v16M3 8h4m10 0h4M3 12h18M3 16h4m10 0h4M4 20h16a1 1 0 001-1V5a1 1 0 00-1-1H4a1 1 0 00-1 1v14a1 1 0 001 1z" />
              </svg>
              {!sidebarCollapsed && <span>Movies</span>}
            </button>

            <button
              type="button"
              title="Batman Chat"
              onClick={() => navigate("/batman")}
              className={`w-full flex items-center ${
                sidebarCollapsed ? "justify-center px-2" : "gap-2.5 px-3"
              } py-2 rounded-md text-xs font-medium transition cursor-pointer ${
                locationState.route === "batman"
                  ? "bg-blue-800 text-white"
                  : "text-slate-700 hover:bg-[#f5f2ec] hover:text-slate-900"
              }`}
            >
              <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
              </svg>
              {!sidebarCollapsed && <span>Batman Chat</span>}
            </button>

            <button
              type="button"
              title="Slang & API Quota"
              onClick={() => navigate("/settings")}
              className={`w-full flex items-center ${
                sidebarCollapsed ? "justify-center px-2" : "gap-2.5 px-3"
              } py-2 rounded-md text-xs font-medium transition cursor-pointer ${
                locationState.route === "settings"
                  ? "bg-blue-800 text-white"
                  : "text-slate-700 hover:bg-[#f5f2ec] hover:text-slate-900"
              }`}
            >
              <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
              {!sidebarCollapsed && <span>Slang &amp; API Quota</span>}
            </button>
          </nav>
        </div>

        {/* Bottom Status & Sync */}
        <div className="pt-4 border-t border-blue-800 space-y-2.5">
          <div
            title={backendOnline ? "Database Online" : "Database Offline"}
            className={`flex items-center ${
              sidebarCollapsed ? "justify-center" : "justify-between px-1"
            } text-xs`}
          >
            {!sidebarCollapsed && <span className="text-slate-500">MongoDB</span>}
            <div className="flex items-center gap-1.5">
              <span
                className={`h-2 w-2 rounded-full ${
                  backendOnline ? "bg-emerald-600" : "bg-red-600"
                }`}
              />
              {!sidebarCollapsed && (
                <span className="text-[11px] font-medium text-slate-800">
                  {backendOnline ? "Online" : "Offline"}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            title="Sync Engine"
            onClick={() => {
              fetchShows();
              fetchUsage(true);
            }}
            className="btn-secondary w-full flex items-center justify-center gap-1.5 rounded-md py-1.5 px-2.5 text-xs cursor-pointer"
          >
            <span>↻</span>
            {!sidebarCollapsed && <span>Sync</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 border-b border-blue-800 bg-[#fefdfb]">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3.5 gap-4">
            <div>
              <h1 className="text-base md:text-lg font-bold tracking-tight text-blue-800">
                {headerMeta.title}
              </h1>
              <p className="text-xs text-slate-600">{headerMeta.subtitle}</p>
            </div>

            {locationState.route === "dashboard" && (
              <div className="hidden lg:flex items-center gap-1 rounded-md border border-blue-800 bg-[#faf8f5] p-0.5">
                <button
                  type="button"
                  onClick={() => setActiveFilter("all")}
                  className={`rounded px-3 py-1 text-xs font-medium transition cursor-pointer ${
                    activeFilter === "all"
                      ? "bg-blue-800 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  All ({shows.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveFilter("ready")}
                  className={`rounded px-3 py-1 text-xs font-medium transition cursor-pointer ${
                    activeFilter === "ready"
                      ? "bg-blue-800 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Ready
                </button>
                <button
                  type="button"
                  onClick={() => setActiveFilter("active")}
                  className={`rounded px-3 py-1 text-xs font-medium transition cursor-pointer ${
                    activeFilter === "active"
                      ? "bg-blue-800 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Building
                </button>
              </div>
            )}

            <div className="flex items-center gap-2.5">
              {locationState.route === "dashboard" && (
                <div className="relative w-44 sm:w-56">
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search shows..."
                    className="w-full rounded-md border border-blue-800 bg-[#fefdfb] px-3 py-1.5 pl-8 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none"
                  />
                  <svg
                    className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </div>
              )}

              {/* Unified Hybrid Engine Badge (Batman + Indic LID + Groq/Qwen working together, 50 comments/batch) */}
              <div
                title="Batman + indic-chat-lid-small + Groq/Qwen work together automatically (50 comments per batch)"
                className="inline-flex items-center gap-1.5 rounded-md border border-blue-800 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-900"
              >
                <span className="h-2 w-2 rounded-full bg-emerald-600" />
                Hybrid: Batman + Groq (50/batch)
              </div>

              {locationState.route === "movies" || locationState.route === "movie" ? (
                <button
                  type="button"
                  onClick={() => setAddMovieOpen(true)}
                  className="btn-primary inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs cursor-pointer"
                >
                  + Add Movie
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAddModalOpen(true)}
                  className="btn-primary inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs cursor-pointer"
                >
                  + Add Show
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl w-full px-6 py-6 flex-1">
          {locationState.route === "dashboard" && (
            <DashboardPage
              shows={shows}
              filteredShows={filteredShows}
              loading={loading}
              usage={usage}
              probingUsage={probingUsage}
              onProbeUsage={() => fetchUsage(true)}
              onNavigate={navigate}
              onOpenAddModal={() => setAddModalOpen(true)}
              onRefreshShow={handleRefreshShow}
              onRequestDeleteShow={setShowToDelete}
            />
          )}

          {locationState.route === "movies" && (
            <MoviesPage
              movies={movies}
              loading={moviesLoading}
              onNavigate={navigate}
              onOpenAddMovie={() => setAddMovieOpen(true)}
              onRequestDeleteMovie={setMovieToDelete}
            />
          )}

          {locationState.route === "movie" && (
            <MovieWorkspacePage
              movieId={locationState.movieId}
              onNavigate={navigate}
              onMoviesChanged={fetchMovies}
              onRequestDeleteMovie={setMovieToDelete}
            />
          )}

          {locationState.route === "batman" && <BatmanChatPage />}

          {locationState.route === "settings" && (
            <SlangQuotaPage
              usage={usage}
              probingUsage={probingUsage}
              onProbeUsage={() => fetchUsage(true)}
            />
          )}

          {locationState.route === "show" && (
            <ShowWorkspacePage
              showId={locationState.showId}
              initialTab={locationState.tab}
              onNavigate={navigate}
              onShowsChanged={fetchShows}
              onRequestDeleteShow={setShowToDelete}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <AddShowModal
        isOpen={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onCreated={(newShow) => {
          setShows((prev) => [newShow, ...prev]);
          navigate(`/shows/${newShow._id}`);
        }}
        apiBase={API_BASE}
      />

      <AddMovieModal
        isOpen={addMovieOpen}
        onClose={() => setAddMovieOpen(false)}
        onCreated={(newMovie) => {
          setMovies((prev) => [newMovie, ...prev]);
          navigate(`/movies/${newMovie._id}`);
        }}
        apiBase={API_BASE}
      />

      <ConfirmDeleteModal
        isOpen={Boolean(movieToDelete)}
        title={`Delete "${movieToDelete?.movieName || "Movie"}"?`}
        message={`This will permanently delete "${movieToDelete?.movieName}" along with all tracked sources and tagged comments.`}
        confirmLabel="Delete Movie"
        loading={deletingMovie}
        onCancel={() => setMovieToDelete(null)}
        onConfirm={async () => {
          if (!movieToDelete) return;
          setDeletingMovie(true);
          try {
            const res = await fetch(`${API_BASE}/api/movies/${movieToDelete._id}`, {
              method: "DELETE",
            });
            if (res.ok) {
              setMovies((prev) => prev.filter((m) => m._id !== movieToDelete._id));
              if (
                locationState.route === "movie" &&
                locationState.movieId === movieToDelete._id
              ) {
                navigate("/movies");
              }
            }
          } finally {
            setDeletingMovie(false);
            setMovieToDelete(null);
          }
        }}
      />

      <ConfirmDeleteModal
        isOpen={Boolean(showToDelete)}
        title={`Delete "${showToDelete?.showName || "Show"}"?`}
        message={`This will permanently delete "${showToDelete?.showName}" (${showToDelete?.season}) and its context model.`}
        confirmLabel="Delete Show"
        loading={deletingShow}
        onCancel={() => setShowToDelete(null)}
        onConfirm={handleConfirmDeleteShow}
      />
    </div>
  );
}
