import { useEffect, useState } from "react";
import { useFeedStore } from "../store/useFeedStore";
import { LazyImage } from "./LazyImage";
import { HeartIcon, formatLikes } from "./NoteCard";

interface Comment {
  id: number;
  text: string;
}

/** 笔记详情：作为覆盖层打开，带渐入过渡 */
export function NoteDetail() {
  const note = useFeedStore((s) => s.activeNote);
  const closeNote = useFeedStore((s) => s.closeNote);
  const toggleLike = useFeedStore((s) => s.toggleLike);
  const [comments, setComments] = useState<Comment[]>([]);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    if (!note) return;
    setComments([]);
    setDraft("");
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeNote();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [note?.id, closeNote]);

  if (!note) return null;

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/40 sm:items-center" onClick={closeNote}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={note.title}
        onClick={(e) => e.stopPropagation()}
        className="animate-fade-in flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white sm:max-w-lg sm:rounded-2xl"
      >
        <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-medium text-white" style={{ backgroundColor: note.avatarColor }}>
              {note.author.slice(0, 1)}
            </span>
            <span className="truncate text-sm font-medium">{note.author}</span>
          </div>
          <button type="button" onClick={closeNote} aria-label="关闭" className="rounded-full p-1 text-neutral-500 hover:bg-neutral-100">
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <LazyImage key={note.image} src={note.image} alt={note.title} aspect={note.aspect} />
          <div className="px-4 py-3">
            <h2 className="text-base font-semibold leading-6">{note.title}</h2>
            <p className="mt-2 text-sm leading-6 text-neutral-600">
              这是一条本地生成的示例笔记，用于演示瀑布流、图片懒加载与详情页过渡效果。图片为代码生成的 SVG，不依赖外部资源。
            </p>
            <div className="mt-4 space-y-2">
              {comments.map((c) => (
                <p key={c.id} className="rounded-lg bg-[#f5f5f5] px-3 py-2 text-sm">
                  <span className="mr-2 font-medium">我</span>
                  {c.text}
                </p>
              ))}
              {comments.length === 0 && <p className="text-xs text-neutral-400">还没有评论，来说点什么吧</p>}
            </div>
          </div>
        </div>
        <form
          className="flex items-center gap-2 border-t border-neutral-100 px-3 py-2"
          onSubmit={(e) => {
            e.preventDefault();
            const text = draft.trim();
            if (!text) return;
            setComments((list) => [...list, { id: Date.now(), text }]);
            setDraft("");
          }}
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="说点什么…"
            aria-label="评论"
            className="h-9 min-w-0 flex-1 rounded-full bg-[#f5f5f5] px-3 text-sm outline-none focus:ring-2 focus:ring-brand/30"
          />
          <button
            type="button"
            onClick={() => toggleLike(note.id)}
            aria-label={note.liked ? "取消点赞" : "点赞"}
            className={`flex h-9 items-center gap-1 rounded-full px-3 text-sm ${note.liked ? "text-brand" : "text-neutral-500"}`}
          >
            <HeartIcon liked={note.liked} className="h-5 w-5" />
            <span>{formatLikes(note.likes)}</span>
          </button>
          <button type="submit" className="h-9 shrink-0 rounded-full bg-brand px-4 text-sm font-medium text-white disabled:opacity-40" disabled={!draft.trim()}>
            发送
          </button>
        </form>
      </div>
    </div>
  );
}
