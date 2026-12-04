export function Loading() {
  return (
    <div className="flex items-center justify-center gap-2 py-6 text-xs text-neutral-400" role="status" aria-live="polite">
      <span className="h-4 w-4 animate-spin-slow rounded-full border-2 border-neutral-300 border-t-brand" />
      <span>加载中…</span>
    </div>
  );
}
