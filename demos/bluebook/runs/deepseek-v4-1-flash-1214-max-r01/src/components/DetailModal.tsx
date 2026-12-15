import { useEffect, useState } from "react";
import { FALLBACK_IMAGE } from "../data/mockData";
import type { FeedItem } from "../types";
import { formatLikes } from "./NoteCard";

interface DetailModalProps {
  item: FeedItem;
  liked: boolean;
  onToggleLike: (id: string) => void;
  onClose: () => void;
}

export function DetailModal({ item, liked, onToggleLike, onClose }: DetailModalProps) {
  const [src, setSrc] = useState(item.image);

  useEffect(() => {
    setSrc(item.image);
  }, [item.image]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const count = item.likes + (liked ? 1 : 0);

  return (
    <div
      data-modal="detail"
      className="fixed inset-0 z-50 flex animate-fade-in items-center justify-center bg-black/55 p-3 sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
    >
      <div
        className="relative grid max-h-[88vh] w-full max-w-3xl animate-modal-in overflow-hidden rounded-2xl bg-white shadow-2xl md:grid-cols-2"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          aria-label="关闭详情"
          onClick={onClose}
          className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-lg text-white transition hover:bg-black/65"
        >
          ×
        </button>
        <div className="flex items-center justify-center bg-gray-100 md:max-h-[88vh]">
          <img
            src={src}
            alt={item.title}
            onError={() => {
              if (src !== FALLBACK_IMAGE) setSrc(FALLBACK_IMAGE);
            }}
            className="max-h-[45vh] w-full object-contain md:max-h-[88vh]"
          />
        </div>
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-5 sm:p-6">
          <div>
            <span className="inline-block rounded-full bg-brand/10 px-2.5 py-0.5 text-xs font-medium text-brand">
              {item.category}
            </span>
            <h2 className="mt-2 text-lg font-semibold leading-snug text-gray-900">{item.title}</h2>
          </div>
          <div className="flex items-center gap-2">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold text-white"
              style={{ backgroundColor: item.avatarColor }}
              aria-hidden="true"
            >
              {item.avatarText}
            </span>
            <div>
              <div className="text-sm font-medium text-gray-800">{item.author}</div>
              <div className="text-xs text-gray-400">分享自本机 mock 数据</div>
            </div>
          </div>
          <p className="text-sm leading-relaxed text-gray-600">
            这是小蓝书瀑布流社区中的一条演示笔记。数据与图片均来自本地 mock 资源，点击下方爱心可以为这条内容点赞。
          </p>
          <div className="mt-auto flex items-center justify-between border-t border-gray-100 pt-4">
            <button
              type="button"
              onClick={() => onToggleLike(item.id)}
              aria-pressed={liked}
              className={
                liked
                  ? "flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-sm font-medium text-white transition active:scale-95"
                  : "flex items-center gap-1.5 rounded-full border border-gray-200 px-4 py-2 text-sm text-gray-600 transition hover:border-brand hover:text-brand active:scale-95"
              }
            >
              <span className={liked ? "inline-flex animate-heart-pop" : "inline-flex"}>
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill={liked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2">
                  <path d="M12 21s-6.7-4.35-9.33-7.02C.8 12.1 1.1 8.2 3.92 6.4 6 5.05 8.8 5.6 10.5 7.3L12 8.8l1.5-1.5c1.7-1.7 4.5-2.25 6.58-.9 2.82 1.8 3.12 5.7 1.25 7.58C18.7 16.65 12 21 12 21z" />
                </svg>
              </span>
              {liked ? "已点赞" : "点赞"} · {formatLikes(count)}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-gray-100 px-4 py-2 text-sm text-gray-600 transition hover:bg-gray-200"
            >
              返回瀑布流
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
