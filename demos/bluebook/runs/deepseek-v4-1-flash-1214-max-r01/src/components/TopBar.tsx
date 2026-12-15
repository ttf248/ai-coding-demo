import { useFeedStore } from "../store/useFeedStore";

interface TopBarProps {
  onPublish: () => void;
}

export function TopBar({ onPublish }: TopBarProps) {
  const query = useFeedStore((s) => s.query);
  const setQuery = useFeedStore((s) => s.setQuery);

  return (
    <header className="safe-top sticky top-0 z-30 border-b border-gray-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1180px] items-center gap-2 px-3 sm:gap-4 sm:px-5">
        <a
          href="#top"
          className="shrink-0 select-none text-[20px] font-extrabold tracking-tight text-brand sm:text-[22px]"
          aria-label="小蓝书首页"
        >
          小蓝书
        </a>
        <div className="relative min-w-0 flex-1">
          <svg
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.2-3.2" />
          </svg>
          <input
            id="search-input"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索你感兴趣的内容"
            aria-label="搜索内容"
            autoComplete="off"
            className="h-9 w-full rounded-full border border-transparent bg-[#f5f5f5] pl-9 pr-8 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-brand/50 focus:bg-white focus:ring-2 focus:ring-brand/15"
          />
          {query && (
            <button
              type="button"
              aria-label="清空搜索"
              onClick={() => setQuery("")}
              className="absolute right-2.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full bg-gray-300/70 text-[11px] leading-none text-gray-600 hover:bg-gray-300"
            >
              ×
            </button>
          )}
        </div>
        <button
          id="publish-button"
          type="button"
          onClick={onPublish}
          className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-brand px-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#e6254c] active:scale-95 sm:px-4"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          发布
        </button>
      </div>
    </header>
  );
}
