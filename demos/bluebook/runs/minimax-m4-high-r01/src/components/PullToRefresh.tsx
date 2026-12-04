import { useRef, useState, type ReactNode } from "react";
import { useFeedStore } from "../store/useFeedStore";

const THRESHOLD = 70;

/** 下拉刷新：仅在页面顶部向下拖动时触发，刷新时重新加载首批数据 */
export function PullToRefresh({ children }: { children: ReactNode }) {
  const refreshing = useFeedStore((s) => s.refreshing);
  const refresh = useFeedStore((s) => s.refresh);
  const [pull, setPull] = useState(0);
  const startY = useRef<number | null>(null);

  return (
    <div
      onTouchStart={(e) => {
        startY.current = window.scrollY <= 0 && !refreshing ? e.touches[0].clientY : null;
      }}
      onTouchMove={(e) => {
        if (startY.current === null) return;
        const delta = e.touches[0].clientY - startY.current;
        if (delta > 0) setPull(Math.min(110, delta * 0.5));
      }}
      onTouchEnd={() => {
        if (pull >= THRESHOLD) void refresh();
        setPull(0);
        startY.current = null;
      }}
    >
      <div
        className="flex items-center justify-center overflow-hidden transition-[height] duration-150"
        style={{ height: refreshing ? 48 : pull }}
        aria-hidden={!refreshing && pull === 0}
      >
        {(refreshing || pull > 0) && (
          <>
            <span className={`h-4 w-4 rounded-full border-2 border-neutral-300 border-t-brand ${refreshing ? "animate-spin-slow" : ""}`} style={refreshing ? undefined : { transform: `rotate(${pull * 4}deg)` }} />
            <span className="ml-2 text-xs text-neutral-500">
              {refreshing ? "正在刷新…" : pull >= THRESHOLD ? "松开立即刷新" : "下拉刷新"}
            </span>
          </>
        )}
      </div>
      {children}
    </div>
  );
}
