import { memo, useState } from "react";
import LazyLoad from "react-lazyload";
import type { Note } from "../types";
import { useFeedStore } from "../store/useFeedStore";
import { LazyImage } from "./LazyImage";

export function formatLikes(n: number) {
  return n >= 10000 ? `${(n / 10000).toFixed(1)}万` : String(n);
}

export function HeartIcon({ liked, className = "" }: { liked: boolean; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill={liked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 7.7 3.4 4.5 6.6 4.5c2 0 3.6 1 5.4 3 1.8-2 3.4-3 5.4-3 3.2 0 5.2 3.2 3.9 6.8-1.8 4.6-9.3 9.2-9.3 9.2Z" strokeLinejoin="round" />
    </svg>
  );
}

function NoteCardInner({ note }: { note: Note }) {
  const toggleLike = useFeedStore((s) => s.toggleLike);
  const openNote = useFeedStore((s) => s.openNote);
  // 每次点赞自增 key，让红心重新播放放大再缩小的动画
  const [popKey, setPopKey] = useState(0);

  return (
    <article
      onClick={() => openNote(note.id)}
      className="group cursor-pointer overflow-hidden rounded-[8px] bg-white shadow-card transition-all duration-200 hover:-translate-y-1 hover:shadow-card-hover active:scale-[0.98]"
    >
      <LazyLoad
        once
        offset={320}
        placeholder={<div className="w-full bg-neutral-100" style={{ aspectRatio: String(note.aspect) }} />}
      >
        <LazyImage key={note.image} src={note.image} alt={note.title} aspect={note.aspect} />
      </LazyLoad>
      <div className="px-2.5 pb-2.5 pt-2">
        <h3 className="line-clamp-2 text-sm leading-5 text-neutral-900">{note.title}</h3>
        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-medium text-white"
              style={{ backgroundColor: note.avatarColor }}
              aria-hidden="true"
            >
              {note.author.slice(0, 1)}
            </span>
            <span className="truncate text-xs text-neutral-500">{note.author}</span>
          </div>
          <button
            type="button"
            aria-label={note.liked ? "取消点赞" : "点赞"}
            aria-pressed={note.liked}
            onClick={(e) => {
              e.stopPropagation();
              setPopKey((k) => k + 1);
              toggleLike(note.id);
            }}
            className={`flex shrink-0 items-center gap-1 text-xs transition active:scale-90 ${note.liked ? "text-brand" : "text-neutral-400 hover:text-neutral-600"}`}
          >
            <HeartIcon key={popKey} liked={note.liked} className={`h-4 w-4 ${popKey > 0 ? "animate-heart" : ""}`} />
            <span>{formatLikes(note.likes)}</span>
          </button>
        </div>
      </div>
    </article>
  );
}

export const NoteCard = memo(NoteCardInner);
