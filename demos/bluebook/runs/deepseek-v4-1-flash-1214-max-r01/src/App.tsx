import { useEffect, useRef, useState } from "react";
import { CategoryTabs } from "./components/CategoryTabs";
import { DetailModal } from "./components/DetailModal";
import { MasonryFeed } from "./components/MasonryFeed";
import { PublishModal } from "./components/PublishModal";
import { TopBar } from "./components/TopBar";
import { useFeedStore } from "./store/useFeedStore";
import type { FeedItem } from "./types";

const PULL_THRESHOLD = 52;

export default function App() {
  const [selectedItem, setSelectedItem] = useState<FeedItem | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [pull, setPull] = useState(0);
  const [pulling, setPulling] = useState(false);
  const refreshing = useFeedStore((s) => s.refreshing);
  const refresh = useFeedStore((s) => s.refresh);
  const likedIds = useFeedStore((s) => s.likedIds);
  const toggleLike = useFeedStore((s) => s.toggleLike);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const pullRef = useRef(0);
  const modalOpenRef = useRef(false);
  modalOpenRef.current = selectedItem !== null || publishOpen;

  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    let startY: number | null = null;
    let tracking = false;

    const onTouchStart = (event: TouchEvent) => {
      if (modalOpenRef.current || event.touches.length !== 1) return;
      if (window.scrollY > 0 || useFeedStore.getState().refreshing) {
        tracking = false;
        return;
      }
      tracking = true;
      startY = event.touches[0].clientY;
    };

    const onTouchMove = (event: TouchEvent) => {
      if (!tracking || startY === null || event.touches.length !== 1) return;
      if (window.scrollY > 0) {
        tracking = false;
        startY = null;
        pullRef.current = 0;
        setPull(0);
        setPulling(false);
        return;
      }
      const dy = event.touches[0].clientY - startY;
      if (dy <= 0) {
        pullRef.current = 0;
        setPull(0);
        setPulling(false);
        return;
      }
      if (event.cancelable) event.preventDefault();
      const next = Math.min(96, dy * 0.5);
      pullRef.current = next;
      setPull(next);
      setPulling(true);
    };

    const finishPull = () => {
      if (!tracking) return;
      tracking = false;
      startY = null;
      const value = pullRef.current;
      pullRef.current = 0;
      setPull(0);
      setPulling(false);
      if (value >= PULL_THRESHOLD) {
        refresh();
      }
    };

    shell.addEventListener("touchstart", onTouchStart, { passive: true });
    shell.addEventListener("touchmove", onTouchMove, { passive: false });
    shell.addEventListener("touchend", finishPull, { passive: true });
    shell.addEventListener("touchcancel", finishPull, { passive: true });
    return () => {
      shell.removeEventListener("touchstart", onTouchStart);
      shell.removeEventListener("touchmove", onTouchMove);
      shell.removeEventListener("touchend", finishPull);
      shell.removeEventListener("touchcancel", finishPull);
    };
  }, [refresh]);

  const indicatorHeight = refreshing ? 44 : pull;
  const indicatorVisible = refreshing || pull > 0;
  const indicatorText = refreshing
    ? "正在刷新…"
    : pull >= PULL_THRESHOLD
      ? "松手刷新"
      : "下拉刷新";

  return (
    <div ref={shellRef} id="top" className="min-h-screen bg-canvas">
      <TopBar onPublish={() => setPublishOpen(true)} />
      <CategoryTabs />
      <div
        data-pull-indicator
        aria-hidden={!indicatorVisible}
        style={{
          height: `${indicatorHeight}px`,
          opacity: indicatorVisible ? 1 : 0,
          transition: pulling ? "none" : "height 180ms ease, opacity 180ms ease",
        }}
        className="flex items-center justify-center overflow-hidden text-xs text-gray-500"
      >
        <span className="flex items-center gap-1.5">
          {refreshing ? (
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-brand border-t-transparent" aria-hidden="true" />
          ) : (
            <svg
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5 transition-transform"
              style={{ transform: `rotate(${pull >= PULL_THRESHOLD ? 180 : 0}deg)` }}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M12 5v14M6 13l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
          {indicatorText}
        </span>
      </div>
      <main>
        <MasonryFeed onOpenItem={setSelectedItem} />
      </main>
      <footer className="safe-bottom pb-6 text-center text-[11px] text-gray-400">
        小蓝书 · 本地 mock 瀑布流演示
      </footer>

      {selectedItem && (
        <DetailModal
          item={selectedItem}
          liked={Boolean(likedIds[selectedItem.id])}
          onToggleLike={toggleLike}
          onClose={() => setSelectedItem(null)}
        />
      )}
      {publishOpen && <PublishModal onClose={() => setPublishOpen(false)} />}
    </div>
  );
}
