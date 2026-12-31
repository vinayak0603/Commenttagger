export default function ConfirmDeleteModal({
  isOpen,
  title = "Confirm Delete",
  message = "Are you sure you want to delete this item? This action cannot be undone.",
  confirmLabel = "Delete",
  loading = false,
  onConfirm,
  onCancel,
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-lg corp-modal p-6 space-y-4">
        <div className="flex items-start justify-between gap-3 border-b border-blue-800 pb-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-blue-800 bg-[#fefdfb] text-xs text-slate-600 hover:bg-[#f5f2ec] hover:text-slate-900 cursor-pointer"
          >
            ✕
          </button>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">{message}</p>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-blue-800">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="btn-secondary rounded-md px-4 py-2 text-xs cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-red-700 bg-red-700 px-4 py-2 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-50 transition cursor-pointer"
          >
            {loading ? "Deleting..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
