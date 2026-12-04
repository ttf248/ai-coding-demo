import { useRef, useState, type ReactNode } from 'react';
import { useFeedStore } from '../store/useFeedStore';
import { Spinner } from './icons';

const THRESHOLD = 70; // 拉动超过这个距离松手即刷新（px）
const MAX_PULL = 110;
const REFRESH_OFFSET = 44; // 刷新中内容下移的距离（px）

/**
 * 下拉刷新：页面在顶部时向下拖动，超过阈值后松手触发刷新。
 * 只监听触摸事件，移动端浏览器自带的下拉刷新已在 index.css 里关闭。
 */
export function PullToRefresh({ children }: { children: ReactNode }) {
  const refresh = useFeedStore((s) => s.refresh);
  const refreshing = useFeedStore((s) => s.refreshing);
  const [pull, setPull] = useState(0);
  const startY = useRef<number | null>(null);

  const onTouchStart = (e: React.TouchEvent) => {
    startY.current = window.scrollY <= 0 && !refreshing ? e.touches[0].clientY : null;
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (startY.current === null) return;
    const dy = e.touches[0].clientY - startY.current;
    if (dy > 0 && window.scrollY <= 0) {
      // 阻尼：手指移动两倍距离，内容才移动一倍
      setPull(Math.min(MAX_PULL, dy * 0.5));
    } else {
      startY.current = null;
      setPull(0);
    }
  };

  const onTouchEnd = () => {
    if (pull >= THRESHOLD) void refresh();
    startY.current = null;
    setPull(0);
  };

  const ready = pull >= THRESHOLD;
  const offset = refreshing ? REFRESH_OFFSET : pull;

  // 提示条的高度就是内容被拉下来的距离；松手后高度过渡回 0。
  return (
    <div onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
      <div
        data-testid="pull-indicator"
        data-state={refreshing ? 'refreshing' : ready ? 'ready' : pull > 0 ? 'pulling' : 'idle'}
        role={refreshing ? 'status' : undefined}
        className="flex items-center justify-center gap-2 overflow-hidden text-[12px] text-[#999]"
        style={{
          height: offset,
          opacity: Math.min(1, offset / THRESHOLD),
          transition: pull === 0 ? 'height 0.25s ease, opacity 0.25s ease' : 'none',
        }}
      >
        <Spinner className="w-4 h-4 text-brand" />
        <span>{refreshing ? '正在刷新…' : ready ? '释放立即刷新' : '下拉刷新'}</span>
      </div>
      {children}
    </div>
  );
}
