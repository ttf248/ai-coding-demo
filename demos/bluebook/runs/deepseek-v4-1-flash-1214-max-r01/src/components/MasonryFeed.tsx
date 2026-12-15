import { useEffect, useMemo, useRef } from "react";
import { filterItems } from "../data/mockData";
import { useFeedStore } from "../store/useFeedStore";
import type { FeedItem } from "../types";
import { NoteCard } from "./NoteCard";

interface MasonryFeedProps {
  onOpenItem: (item: FeedItem) => void;
}

export function MasonryFeed({ onOpenItem }: MasonryFeedProps) {
  const items = useFeedStore((s) => s.items);
  const category = useFeedStore((s) => s.category);
  const query = useFeedStore((s) => s.query);
  const visibleCount = useFeedStore((s) => s.visibleCount);
  const loading = useFeedStore((s) => s.loading);
  const refreshCount = useFeedStore((s) => s.refreshCount);
  const likedIds = useFeedStore((s) => s.likedIds);
  const toggleLike = useFeedStore((s) => s.toggleLike);

  const filtered = useMemo(() => filterItems(items, category, query), [items, category, query]);
  const displayed = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          const state = useFeedStore.getState();
          if (!state.loading && !state.refreshing) {
            const currentFiltered = filterItems(state.items, state.category, state.query);
            if (state.visibleCount < currentFiltered.length) state.loadMore();
          }
        }
      },
      { rootMargin: "220px 0px", threshold: 0 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loading, refreshCount, category, query, visibleCount]);

  return (
    <section
      key={`${category}|${query}`}
      className="mx-auto max-w-[1180px] animate-fade-in px-3 pb-10 pt-3 sm:px-5"
      aria-label="瀑布流内容"
    >
      <div className="mb-2 flex items-center justify-between px-0.5 text-xs text-gray-400" data-feed-meta>
        <span>
          {category === "全部" ? "推荐" : category}
          {query.trim() ? ` · 搜索“${query.trim()}”` : ""}
        </span>
        <span data-feed-count>
          已展示 {displayed.length} / {filtered.length}
        </span>
      </div>

      {displayed.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl bg-white px-6 py-16 text-center shadow-sm">
          <div className="text-4xl" aria-hidden="true">
            🔍
          </div>
          <p className="mt-3 text-sm font-medium text-gray-700">没有找到相关内容</p>
          <p className="mt-1 text-xs text-gray-400">试试更换关键词，或切换到其他分类看看</p>
        </div>
      ) : (
        <div className="columns-2 gap-3 md:columns-3 lg:columns-4" data-masonry-columns>
          {displayed.map((item) => (
            <NoteCard
              key={item.id}
              item={item}
              liked={Boolean(likedIds[item.id])}
              onToggleLike={toggleLike}
              onOpen={onOpenItem}
            />
          ))}
        </div>
      )}

      <div ref={sentinelRef} className="flex h-16 items-center justify-center" aria-live="polite">
        {loading ? (
          <div className="flex items-center gap-2 text-xs text-gray-500" data-loading="true">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand border-t-transparent" aria-hidden="true" />
            加载中…
          </div>
        ) : hasMore ? (
          <span className="text-xs text-gray-400">继续下滑加载更多</span>
        ) : displayed.length > 0 ? (
          <span className="text-xs text-gray-400">— 已经到底啦 —</span>
        ) : null}
      </div>
    </section>
  );
}
