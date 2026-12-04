import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Note } from "../types";
import { NoteCard } from "./NoteCard";

/** 根据视口宽度决定列数：移动端 2 列，平板（≥640px）3 列，桌面（≥1024px）4 列 */
function columnsFor(width: number) {
  if (width >= 1024) return 4;
  if (width >= 640) return 3;
  return 2;
}

export function Masonry({ notes }: { notes: Note[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [cols, setCols] = useState(2);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // 以视口宽度为准，与 Tailwind 的 sm / lg 断点一致
    const update = () => setCols(columnsFor(window.innerWidth));
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  // 依次把卡片放进当前最矮的一列，追加数据时已有卡片不会重新排位
  const columns = useMemo(() => {
    const result: Note[][] = Array.from({ length: cols }, () => []);
    const heights = new Array<number>(cols).fill(0);
    for (const note of notes) {
      let target = 0;
      for (let i = 1; i < cols; i += 1) {
        if (heights[i] < heights[target]) target = i;
      }
      result[target].push(note);
      heights[target] += 1 / note.aspect + 0.4;
    }
    return result;
  }, [notes, cols]);

  return (
    <div ref={ref} className="flex gap-3" data-cols={cols}>
      {columns.map((column, i) => (
        <div key={i} className="flex min-w-0 flex-1 flex-col gap-3">
          {column.map((note) => (
            <NoteCard key={note.id} note={note} />
          ))}
        </div>
      ))}
    </div>
  );
}
