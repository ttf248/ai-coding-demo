import { useFeedStore } from '../store/useFeedStore';
import { CloseIcon, PlusIcon, SearchIcon } from './icons';

/** 顶部搜索栏：logo、搜索框、发布按钮 */
export function SearchBar() {
  const query = useFeedStore((s) => s.query);
  const setQuery = useFeedStore((s) => s.setQuery);
  const setComposing = useFeedStore((s) => s.setComposing);

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-black/5">
      <div className="mx-auto max-w-[1200px] h-14 px-3 sm:px-4 flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => setQuery('')}
          className="shrink-0 text-[18px] font-bold tracking-tight text-brand"
          aria-label="小蓝书首页"
        >
          小蓝书
        </button>

        <label className="flex-1 min-w-0 h-9 rounded-full bg-[#f5f5f5] px-3 flex items-center gap-2 focus-within:ring-2 focus-within:ring-brand/30">
          <SearchIcon className="w-4 h-4 shrink-0 text-[#999]" />
          <input
            type="text"
            inputMode="search"
            enterKeyHint="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索你感兴趣的内容"
            aria-label="搜索你感兴趣的内容"
            className="flex-1 min-w-0 bg-transparent outline-none text-[14px] text-[#333] placeholder:text-[#999]"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label="清空搜索" className="text-[#999] hover:text-[#666]">
              <CloseIcon className="w-4 h-4" />
            </button>
          )}
        </label>

        <button
          type="button"
          onClick={() => setComposing(true)}
          className="shrink-0 h-9 px-3.5 rounded-full bg-brand text-white text-[14px] font-medium flex items-center gap-1 active:scale-95 transition-transform"
        >
          <PlusIcon className="w-4 h-4" />
          发布
        </button>
      </div>
    </header>
  );
}
