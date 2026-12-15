import { useEffect, useState } from "react";
import Lazy from "react-lazyload";
import { FALLBACK_IMAGE } from "../data/mockData";
import type { FeedItem } from "../types";

interface NoteCardProps {
  item: FeedItem;
  liked: boolean;
  onToggleLike: (id: string) => void;
  onOpen: (item: FeedItem) => void;
}

export function formatLikes(value: number): string {
  return value.toLocaleString("en-US");
}

export function NoteCard({ item, liked, onToggleLike, onOpen }: NoteCardProps) {
  const [src, setSrc] = useState(item.image);

  useEffect(() => {
    setSrc(item.image);
  }, [item.image]);

  const aspectRatio = `${item.width} / ${item.height}`;
  const count = item.likes + (liked ? 1 : 0);

  return (
    <article
      data-note-id={item.id}
      onClick={() => onOpen(item)}
      className="group mb-3 break-inside-avoid cursor-pointer overflow-hidden rounded-lg bg-white shadow-[0_1px_4px_rgba(0,0,0,0.06)] transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_10px_24px_rgba(0,0,0,0.14)] active:scale-[0.98] active:shadow-md"
    >
      <Lazy
        height={200}
        offset={320}
        throttle={100}
        once
        placeholder={
          <div
            className="w-full animate-pulse bg-gray-100"
            style={{ aspectRatio }}
            aria-hidden="true"
          />
        }
      >
        <img
          src={src}
          alt={item.title}
          draggable={false}
          onError={() => {
            if (src !== FALLBACK_IMAGE) setSrc(FALLBACK_IMAGE);
          }}
          className="block h-auto w-full select-none bg-gray-100 object-cover"
          style={{ aspectRatio }}
        />
      </Lazy>
      <div className="p-2.5 sm:p-3">
        <h3 className="line-clamp-2 text-[14px] font-medium leading-[1.45] text-gray-900">
          {item.title}
        </h3>
        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
              style={{ backgroundColor: item.avatarColor }}
              aria-hidden="true"
            >
              {item.avatarText}
            </span>
            <span className="truncate text-xs text-gray-500">{item.author}</span>
          </div>
          <button
            type="button"
            aria-label={liked ? `取消点赞 ${item.title}` : `点赞 ${item.title}`}
            aria-pressed={liked}
            data-like-button={item.id}
            onClick={(event) => {
              event.stopPropagation();
              onToggleLike(item.id);
            }}
            className="flex shrink-0 items-center gap-0.5 rounded-full px-1 py-0.5 text-xs text-gray-500 transition active:scale-90"
          >
            <span
              key={liked ? "liked" : "unliked"}
              className={
                liked
                  ? "inline-flex animate-heart-pop text-brand"
                  : "inline-flex text-gray-400"
              }
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill={liked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2">
                <path d="M12 21s-6.7-4.35-9.33-7.02C.8 12.1 1.1 8.2 3.92 6.4 6 5.05 8.8 5.6 10.5 7.3L12 8.8l1.5-1.5c1.7-1.7 4.5-2.25 6.58-.9 2.82 1.8 3.12 5.7 1.25 7.58C18.7 16.65 12 21 12 21z" />
              </svg>
            </span>
            <span data-like-count={item.id}>{formatLikes(count)}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
