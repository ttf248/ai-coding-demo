import { useRef } from 'react';
import { Compose } from './components/Compose';
import { Detail } from './components/Detail';
import { Feed } from './components/Feed';
import { useFeedStore } from './store/useFeedStore';

/** 列表页与详情页之间切换：进入详情时回到顶部，返回时恢复原来的滚动位置 */
export default function App() {
  const activeId = useFeedStore((s) => s.activeId);
  const pool = useFeedStore((s) => s.pool);
  const open = useFeedStore((s) => s.open);
  const scrollY = useRef(0);

  const note = activeId ? (pool.find((n) => n.id === activeId) ?? null) : null;

  const handleOpen = (id: string) => {
    scrollY.current = window.scrollY;
    open(id);
    window.scrollTo(0, 0);
  };

  const handleBack = () => {
    open(null);
    window.requestAnimationFrame(() => window.scrollTo(0, scrollY.current));
  };

  return (
    <>
      {note ? <Detail key={note.id} note={note} onBack={handleBack} /> : <Feed key="feed" onOpen={handleOpen} />}
      <Compose />
    </>
  );
}
