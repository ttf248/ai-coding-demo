import { TAGS } from '../data/mock';
import { useFeedStore } from '../store/useFeedStore';
import { clsx } from '../utils';

/** 分类条：点一下只看这个分类，再点一下回到全部 */
export function TagStrip() {
  const tag = useFeedStore((s) => s.tag);
  const setTag = useFeedStore((s) => s.setTag);

  return (
    <nav aria-label="内容分类" className="bg-white border-b border-black/5">
      <div className="mx-auto max-w-[1200px] px-2 sm:px-4 h-11 flex items-center gap-1 overflow-x-auto no-scrollbar">
        {['全部', ...TAGS].map((name) => {
          const active = name === '全部' ? tag === '' : tag === name;
          return (
            <button
              key={name}
              type="button"
              aria-pressed={active}
              onClick={() => setTag(active && name !== '全部' ? '' : name)}
              className={clsx(
                'shrink-0 h-7 px-3 rounded-full text-[13px] transition-colors',
                active ? 'bg-brand/10 text-brand font-medium' : 'text-[#666] hover:bg-black/5',
              )}
            >
              {name}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
