import { useState } from 'react';
import { commentsFor, ME } from '../data/mock';
import { useFeedStore } from '../store/useFeedStore';
import type { Comment, Note } from '../types';
import { clsx } from '../utils';
import { LazyImage } from './LazyImage';
import { LikeButton } from './LikeButton';
import { ChevronLeftIcon, MapPinIcon } from './icons';

interface Props {
  note: Note;
  onBack: () => void;
}

/** 详情页：进入时整页渐入 */
export function Detail({ note, onBack }: Props) {
  const liked = useFeedStore((s) => !!s.liked[note.id]);
  const toggleLike = useFeedStore((s) => s.toggleLike);
  const [followed, setFollowed] = useState(false);
  const [comments, setComments] = useState<Comment[]>(() => commentsFor(note));
  const [draft, setDraft] = useState('');

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setComments((list) => [{ id: `${note.id}-me-${Date.now()}`, author: ME, text, time: '刚刚' }, ...list]);
    setDraft('');
  };

  return (
    <div data-testid="detail" className="min-h-screen bg-white animate-fade-in pb-20">
      <header className="sticky top-0 z-30 h-12 px-2 flex items-center bg-white/95 backdrop-blur border-b border-black/5">
        <button
          type="button"
          onClick={onBack}
          aria-label="返回"
          className="w-9 h-9 rounded-full grid place-items-center hover:bg-black/5 active:bg-black/10"
        >
          <ChevronLeftIcon className="w-5 h-5" />
        </button>
        <span className="flex-1 text-center text-[15px] font-medium pr-9">笔记详情</span>
      </header>

      <div className="mx-auto max-w-[720px]">
        <LazyImage src={note.cover} alt={note.title} ratio={note.ratio} eager />

        <div className="px-4 pt-3">
          <div className="flex items-center gap-2.5">
            <img src={note.author.avatar} alt="" width={36} height={36} className="w-9 h-9 rounded-full" />
            <span className="flex-1 text-[14px] font-medium">{note.author.name}</span>
            <button
              type="button"
              onClick={() => setFollowed((v) => !v)}
              aria-pressed={followed}
              className={clsx(
                'h-8 px-4 rounded-full text-[13px] font-medium transition-colors',
                followed ? 'bg-[#f5f5f5] text-[#666]' : 'bg-brand text-white',
              )}
            >
              {followed ? '已关注' : '关注'}
            </button>
          </div>

          <h1 className="mt-3 text-[17px] leading-[26px] font-semibold">{note.title}</h1>
          <p className="mt-2 text-[15px] leading-[25px] text-[#333] whitespace-pre-line">{note.body}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {note.tags.map((tag) => (
              <span key={tag} className="text-[13px] text-[#13386c]">
                #{tag}
              </span>
            ))}
          </div>
          {note.location && (
            <p className="mt-2 flex items-center gap-1 text-[12px] text-[#999]">
              <MapPinIcon className="w-3.5 h-3.5" />
              {note.location}
            </p>
          )}
          <p className="mt-3 text-[12px] text-[#999]">编辑于 12-04</p>

          <hr className="my-4 border-black/5" />

          <h2 className="text-[14px] font-medium">共 {comments.length} 条评论</h2>
          <ul className="mt-3 space-y-3.5">
            {comments.map((comment) => (
              <li key={comment.id} className="flex gap-2.5">
                <img src={comment.author.avatar} alt="" width={32} height={32} className="w-8 h-8 rounded-full shrink-0" />
                <div className="min-w-0">
                  <p className="text-[12px] text-[#999]">{comment.author.name}</p>
                  <p className="text-[14px] leading-[21px] text-[#333]">{comment.text}</p>
                  <p className="text-[11px] text-[#bbb] mt-0.5">{comment.time}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <form
        onSubmit={send}
        className="fixed inset-x-0 bottom-0 z-30 bg-white border-t border-black/5 px-3 pt-2 safe-bottom flex items-center gap-2"
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="说点什么…"
          aria-label="评论"
          className="flex-1 min-w-0 h-9 rounded-full bg-[#f5f5f5] px-3.5 text-[14px] outline-none"
        />
        <button type="submit" disabled={!draft.trim()} className="h-9 px-2 text-[14px] font-medium text-brand disabled:text-[#ccc]">
          发送
        </button>
        <LikeButton liked={liked} count={note.likes + (liked ? 1 : 0)} onClick={() => toggleLike(note.id)} size="lg" />
      </form>
    </div>
  );
}
