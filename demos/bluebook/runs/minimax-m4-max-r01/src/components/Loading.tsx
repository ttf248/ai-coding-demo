import { Spinner } from './icons';

/** 加载更多时的 loading 动画 */
export function Loading({ text = '加载中…' }: { text?: string }) {
  return (
    <div role="status" data-testid="loading" className="flex items-center justify-center gap-2 py-6 text-[13px] text-[#999]">
      <Spinner className="w-5 h-5 text-brand" />
      <span>{text}</span>
    </div>
  );
}

const SKELETON_RATIOS = ['3 / 4', '1 / 1', '4 / 5', '2 / 3', '1 / 1', '3 / 4'];

/** 首次加载时的骨架屏 */
export function Skeletons() {
  return (
    <div data-testid="skeletons" className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
      {SKELETON_RATIOS.map((ratio, i) => (
        <div key={i} className="bg-white rounded-[8px] overflow-hidden">
          <div className="animate-pulse bg-[#ececec]" style={{ aspectRatio: ratio }} />
          <div className="p-2 space-y-2">
            <div className="h-4 rounded bg-[#ececec] animate-pulse" />
            <div className="h-4 w-2/3 rounded bg-[#ececec] animate-pulse" />
            <div className="flex items-center gap-1.5">
              <div className="w-6 h-6 rounded-full bg-[#ececec] animate-pulse" />
              <div className="h-3 w-16 rounded bg-[#ececec] animate-pulse" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** 搜索无结果 */
export function Empty({ query, onReset }: { query: string; onReset: () => void }) {
  return (
    <div className="py-20 text-center">
      <p className="text-[15px] text-[#666]">没有找到与「{query}」相关的笔记</p>
      <button type="button" onClick={onReset} className="mt-4 h-9 px-5 rounded-full bg-brand text-white text-[14px] font-medium">
        看看全部
      </button>
    </div>
  );
}
