import { useEffect, useRef } from "react";
import { useFeedStore } from "./store/useFeedStore";
import { SearchHeader } from "./components/SearchHeader";
import { Masonry } from "./components/Masonry";
import { Loading } from "./components/Loading";
import { PullToRefresh } from "./components/PullToRefresh";
import { NoteDetail } from "./components/NoteDetail";
import { PublishModal } from "./components/PublishModal";

export default function App() {
  const notes = useFeedStore((s) => s.notes);
  const loading = useFeedStore((s) => s.loading);
  const hasMore = useFeedStore((s) => s.hasMore);
  const query = useFeedStore((s) => s.query);
  const generation = useFeedStore((s) => s.generation);
  const loadInitial = useFeedStore((s) => s.loadInitial);
  const loadMore = useFeedStore((s) => s.loadMore);
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  // 滚动到底部自动加载更多
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) loadMore();
      },
      { rootMargin: "240px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loadMore]);

  return (
    <div id="top" className="min-h-full">
      <SearchHeader />
      <PullToRefresh>
        {/* generation 变化时重新挂载，列表整体播放渐入过渡 */}
        <main key={generation} className="animate-fade-in mx-auto max-w-5xl px-2 pb-10 pt-3">
          {notes.length === 0 && !loading ? (
            <p className="py-20 text-center text-sm text-neutral-400">没有找到与“{query}”相关的内容</p>
          ) : (
            <Masonry notes={notes} />
          )}
          {loading && <Loading />}
          {!hasMore && notes.length > 0 && <p className="py-6 text-center text-xs text-neutral-400">— 没有更多了 —</p>}
        </main>
        {/* 哨兵放在 main 之外：列表重新挂载（刷新/搜索）后仍然被观察 */}
        <div ref={sentinel} className="h-px" />
      </PullToRefresh>
      <NoteDetail />
      <PublishModal />
    </div>
  );
}
