import LazyLoad from "react-lazyload";
import { Heart } from "lucide-react";
import { useFeed, Note } from "./store";
function fallback(e: React.SyntheticEvent<HTMLImageElement>) {
  e.currentTarget.src =
    "data:image/svg+xml," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="420" height="320"><rect width="100%" height="100%" fill="#f4e8e7"/><text x="50%" y="50%" text-anchor="middle" fill="#966769">小蓝书 · 图片暂不可用</text></svg>',
    );
}
export function Byline({ note }: { note: Note }) {
  const liked = useFeed((s) => s.liked.has(note.id)),
    toggle = useFeed((s) => s.toggle);
  return (
    <div className="flex items-center gap-1.5 text-xs text-zinc-500 mt-2">
      <img
        alt=""
        className="rounded-full object-cover w-6 h-6"
        src={note.avatar}
        onError={fallback}
      />
      <span className="truncate">{note.name}</span>
      <button
        aria-label="点赞"
        aria-pressed={liked}
        className="ml-auto flex items-center gap-1 py-1"
        onClick={() => toggle(note.id)}
      >
        <Heart
          key={String(liked)}
          size={17}
          className={liked ? "pop text-brand fill-brand" : "text-brand"}
        />
        {note.likes + Number(liked)}
      </button>
    </div>
  );
}
export function Picture({ note }: { note: Note }) {
  return (
    <img
      src={note.src}
      alt={note.title}
      className="w-full h-auto object-cover max-h-[65vh]"
      onError={fallback}
    />
  );
}
export function Card({ note, open }: { note: Note; open: () => void }) {
  return (
    <article className="bg-white overflow-hidden rounded-lg shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-lg active:scale-[.97]">
      <button className="block w-full text-left" onClick={open}>
        <div style={{ aspectRatio: 1 / note.ratio }} className="bg-stone-200">
          <LazyLoad once offset={400}>
            <Picture note={note} />
          </LazyLoad>
        </div>
        <span className="line-clamp-2 mx-3 mt-3 text-sm sm:text-base font-semibold break-words">
          {note.title}
        </span>
      </button>
      <div className="px-3 pb-2">
        <Byline note={note} />
      </div>
    </article>
  );
}
