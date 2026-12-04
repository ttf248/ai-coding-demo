import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Note } from '../types';
import { Card } from './Card';

const GAP = 12; // 卡片间距（px）
const TEXT_HEIGHT = 70; // 标题两行 + 作者栏的估算高度（px）
const TITLE_LINE = 20; // 标题一行的高度（px）

/** 按视口宽度分列：移动端两列、平板（≥768px）三列、桌面（≥1024px）四列 */
function columnsFor(viewport: number): number {
  if (viewport >= 1024) return 4;
  if (viewport >= 768) return 3;
  return 2;
}

interface Props {
  notes: Note[];
  onOpen: (id: string) => void;
}

/**
 * 瀑布流：按视口宽度决定列数，再把每张卡片放进当前最矮的一列。
 * 卡片高度由图片比例和标题行数估算，不需要读取 DOM。
 */
export function Waterfall({ notes, onOpen }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(() => ({ width: 0, cols: columnsFor(window.innerWidth) }));
  const { width, cols } = size;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setSize({ width: el.clientWidth, cols: columnsFor(window.innerWidth) });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const columns = useMemo(() => {
    const colWidth = (width - GAP * (cols - 1)) / cols;
    const heights = new Array<number>(cols).fill(0);
    const result: Note[][] = Array.from({ length: cols }, () => []);
    for (const note of notes) {
      const charsPerLine = Math.max(6, Math.floor((colWidth - 16) / 14));
      const lines = Math.min(2, Math.ceil(note.title.length / charsPerLine));
      const height = colWidth / note.ratio + TEXT_HEIGHT - (2 - lines) * TITLE_LINE;
      const target = heights.indexOf(Math.min(...heights));
      result[target].push(note);
      heights[target] += height + GAP;
    }
    return result;
  }, [notes, width, cols]);

  return (
    <div
      ref={ref}
      data-testid="waterfall"
      data-cols={cols}
      className="grid gap-3"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
    >
      {/* 宽度量出来之前不渲染卡片：懒加载组件挂载时就会判断一次是否在视口内，
          如果先用 0 宽度排版再重排，视口内的图片会一直等到下一次滚动才加载。 */}
      {width > 0 &&
        columns.map((column, i) => (
          <div key={i} className="flex flex-col gap-3 min-w-0">
            {column.map((note) => (
              <Card key={note.id} note={note} onOpen={onOpen} />
            ))}
          </div>
        ))}
    </div>
  );
}
