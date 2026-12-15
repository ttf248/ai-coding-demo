import { CATEGORIES } from "../data/mockData";
import { useFeedStore } from "../store/useFeedStore";

export function CategoryTabs() {
  const category = useFeedStore((s) => s.category);
  const setCategory = useFeedStore((s) => s.setCategory);

  return (
    <nav aria-label="内容分类" className="border-b border-gray-200/70 bg-[#f5f5f5]/95">
      <div className="no-scrollbar mx-auto flex max-w-[1180px] gap-2 overflow-x-auto px-3 py-2 sm:px-5">
        {CATEGORIES.map((item) => {
          const active = item === category;
          return (
            <button
              key={item}
              type="button"
              data-category={item}
              aria-pressed={active}
              onClick={() => setCategory(item)}
              className={
                active
                  ? "shrink-0 rounded-full border border-brand bg-brand px-3.5 py-1 text-[13px] font-medium text-white shadow-sm transition active:scale-95"
                  : "shrink-0 rounded-full border border-gray-200 bg-white px-3.5 py-1 text-[13px] text-gray-600 transition hover:border-brand/40 hover:text-brand active:scale-95"
              }
            >
              {item}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
