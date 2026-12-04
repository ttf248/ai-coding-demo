import { useFeedStore } from '../store/useFeedStore';
import type { Note } from '../types';
import { LazyImage } from './LazyImage';
import { LikeButton } from './LikeButton';

interface Props {
  note: Note;
  onOpen: (id: string) => void;
}

/** 瀑布流卡片：图片、两行标题、作者头像昵称、点赞数 */
export function Card({ note, onOpen }: Props) {
  const liked = useFeedStore((s) => !!s.liked[note.id]);
  const toggleLike = useFeedStore((s) => s.toggleLike);

  return (
    <article
      data-testid="card"
      data-note-id={note.id}
      className="group bg-white rounded-[8px] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_10px_24px_rgba(0,0,0,0.12)] active:scale-[0.98]"
    >
      <button
        type="button"
        onClick={() => onOpen(note.id)}
        aria-label={`查看笔记：${note.title}`}
        className="block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <LazyImage src={note.cover} alt={note.title} ratio={note.ratio} />
        <h3 className="px-2 pt-2 text-[14px] leading-[20px] font-medium text-[#333] line-clamp-2">{note.title}</h3>
      </button>
      <div className="px-2 pb-2 pt-1.5 flex items-center gap-1.5">
        <img src={note.author.avatar} alt="" width={24} height={24} data-testid="avatar" className="w-6 h-6 rounded-full shrink-0" />
        <span data-testid="author" className="flex-1 min-w-0 truncate text-[12px] text-[#666]">{note.author.name}</span>
        <LikeButton liked={liked} count={note.likes + (liked ? 1 : 0)} onClick={() => toggleLike(note.id)} />
      </div>
    </article>
  );
}
