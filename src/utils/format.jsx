export const API_BASE = (import.meta.env.VITE_API_BASE || "http://20.235.3.132").replace(/\/$/, "");

export function formatRelativeTime(iso) {
  if (!iso) return "—";
  const date = new Date(iso);
  const diffMs = date.getTime() - Date.now();
  const absMins = Math.round(Math.abs(diffMs) / 60000);

  if (absMins < 1) return diffMs >= 0 ? "in <1m" : "just now";
  if (absMins < 60) return diffMs >= 0 ? `in ${absMins}m` : `${absMins}m ago`;
  const hrs = Math.floor(absMins / 60);
  const mins = absMins % 60;
  return diffMs >= 0 ? `in ${hrs}h ${mins}m` : `${hrs}h ${mins}m ago`;
}

export function formatDuration(sec) {
  if (sec === null || sec === undefined) return "calculating...";
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

export function StatusBadge({ status }) {
  const styles = {
    building: "bg-blue-50 text-blue-800 border-blue-800",
    updating: "bg-amber-50 text-amber-800 border-blue-800",
    ready: "bg-emerald-50 text-emerald-800 border-blue-800",
    error: "bg-red-50 text-red-800 border-blue-800",
  };
  const labels = {
    building: "Building",
    updating: "Updating",
    ready: "Ready",
    error: "Error",
  };

  const spinning = status === "building" || status === "updating";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-medium ${
        styles[status] || styles.ready
      }`}
    >
      {spinning ? (
        <span className="h-2 w-2 animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : (
        <span className="h-1.5 w-1.5 rounded-full bg-current" />
      )}
      {labels[status] || status}
    </span>
  );
}
