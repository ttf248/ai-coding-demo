import { useEffect, useMemo, useRef } from 'react';
import { matches, useFeedStore } from '../store/useFeedStore';
import { Empty, Loading, Skeletons } from './Loading';
import { PullToRefresh } from './PullToRefresh';
import { SearchBar } from './SearchBar';
import { TagStrip } from './TagStrip';
import { Waterfall } from './Waterfall';

interface Props {
  onOpen: (id: string) => void;
}

/** 列表页：搜索栏 + 分类条 + 瀑布流 + 滚动加载 + 下拉刷新 */
export function Feed({ onOpen }: Props) {
  const pool = useFeedStore((s) => s.pool);
  const count = useFeedStore((s) => s.count);
  const query = useFeedStore((s) => s.query);
  const tag = useFeedStore((s) => s.tag);
  const loading = useFeedStore((s) => s.loading);
  const init = useFeedStore((s) => s.init);
  const loadMore = useFeedStore((s) => s.loadMore);
  const setQuery = useFeedStore((s) => s.setQuery);
  const sentinel = useRef<HTMLDivElement>(null);

  const { visible, total } = useMemo(() => {
    const all = pool.filter((note) => matches(note, query, tag));
    return { visible: all.slice(0, count), total: all.length };
  }, [pool, count, query, tag]);

  useEffect(() => {
    init();
  }, [init]);

  // 滚动到底部自动加载更多：哨兵元素进入视口（提前 400px）时触发。
  // count 变化后重新观察，保证内容不足一屏时能连续加载。
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore();
      },
      { rootMargin: '0px 0px 400px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loadMore, count, total]);

  const showSkeleton = loading && visible.length === 0;
  const hasMore = count < total;

  return (
    <div className="min-h-screen bg-page">
      <SearchBar />
      <TagStrip />
      <PullToRefresh>
        <main className="mx-auto max-w-[1200px] px-2 sm:px-4 pt-3 pb-12">
          {/* key 随分类和搜索词变化：切换分类或搜索时整页渐入 */}
          <div key={`${tag}|${query}`} className="animate-fade-in">
            {showSkeleton ? (
              <Skeletons />
            ) : (
              <Waterfall notes={visible} onOpen={onOpen} />
            )}
            {!loading && visible.length === 0 && <Empty query={query} onReset={() => setQuery('')} />}
          </div>
          {loading && visible.length > 0 && <Loading />}
          {!loading && !hasMore && visible.length > 0 && (
            <p data-testid="no-more" className="py-6 text-center text-[12px] text-[#999]">
              — 没有更多了 —
            </p>
          )}
          <div ref={sentinel} className="h-px" aria-hidden="true" />
        </main>
      </PullToRefresh>
    </div>
  );
}
