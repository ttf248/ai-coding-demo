import { useEffect, useState } from "react";
import { useFeedStore } from "../store/useFeedStore";

export function SearchHeader() {
  const query = useFeedStore((s) => s.query);
  const setQuery = useFeedStore((s) => s.setQuery);
  const setPublishOpen = useFeedStore((s) => s.setPublishOpen);
  const [value, setValue] = useState(query);

  // 输入后稍作停顿再搜索，避免每敲一个字就重置列表
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(value), 300);
    return () => window.clearTimeout(timer);
  }, [value, setQuery]);

  return (
    <header className="sticky top-0 z-20 border-b border-neutral-100 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-3">
        <a href="#top" className="shrink-0 text-lg font-bold tracking-tight text-brand" onClick={(e) => { e.preventDefault(); setValue(""); }}>
          小蓝书
        </a>
        <form
          className="relative min-w-0 flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(value);
          }}
        >
          <svg className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="搜索你感兴趣的内容"
            aria-label="搜索你感兴趣的内容"
            className="h-9 w-full rounded-full bg-[#f5f5f5] pl-9 pr-8 text-sm outline-none transition focus:bg-white focus:ring-2 focus:ring-brand/30"
          />
          {value && (
            <button type="button" aria-label="清空搜索" onClick={() => setValue("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-neutral-400 hover:text-neutral-600">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
              </svg>
            </button>
          )}
        </form>
        <button
          type="button"
          onClick={() => setPublishOpen(true)}
          className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-brand px-3 text-sm font-medium text-white transition active:scale-95"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
            <path d="M12 5v14M5 12h14" strokeLinecap="round" />
          </svg>
          <span className="hidden sm:inline">发布</span>
        </button>
      </div>
    </header>
  );
}
