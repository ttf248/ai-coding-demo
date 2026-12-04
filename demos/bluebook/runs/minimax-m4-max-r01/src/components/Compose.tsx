import { useState } from 'react';
import { COVER_STYLES, PALETTES, cover } from '../data/cover';
import { useFeedStore } from '../store/useFeedStore';
import { clsx } from '../utils';
import { CloseIcon } from './icons';

const STYLE_CHOICES = [0, 1, 6, 7, 4, 9];

/** 发布弹窗：填写标题和正文，选一个封面风格，发布后出现在瀑布流首位 */
export function Compose() {
  const composing = useFeedStore((s) => s.composing);
  const setComposing = useFeedStore((s) => s.setComposing);
  const publish = useFeedStore((s) => s.publish);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [style, setStyle] = useState(STYLE_CHOICES[0]);

  if (!composing) return null;

  const close = () => setComposing(false);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    publish(title.trim(), body, style);
    setTitle('');
    setBody('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center"
      onClick={close}
      role="dialog"
      aria-modal="true"
      aria-label="发布笔记"
    >
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl p-4 animate-fade-in safe-bottom"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[16px] font-semibold">发布笔记</h2>
          <button type="button" onClick={close} aria-label="关闭" className="w-8 h-8 rounded-full grid place-items-center hover:bg-black/5">
            <CloseIcon className="w-4 h-4 text-[#666]" />
          </button>
        </div>

        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="填写标题"
          maxLength={40}
          required
          autoFocus
          className="mt-3 w-full h-10 rounded-[8px] bg-[#f5f5f5] px-3 text-[14px] outline-none focus:ring-2 focus:ring-brand/30"
        />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="正文（可选）"
          rows={3}
          className="mt-2 w-full rounded-[8px] bg-[#f5f5f5] p-3 text-[14px] outline-none resize-none focus:ring-2 focus:ring-brand/30"
        />

        <p className="mt-3 text-[12px] text-[#999]">选择封面风格</p>
        <div className="mt-1.5 grid grid-cols-6 gap-2">
          {STYLE_CHOICES.map((id) => {
            const [a, b] = PALETTES[id % PALETTES.length];
            return (
              <button
                key={id}
                type="button"
                onClick={() => setStyle(id)}
                aria-pressed={style === id}
                aria-label={COVER_STYLES[id].name}
                className={clsx(
                  'aspect-[3/4] rounded-[6px] overflow-hidden ring-2 transition',
                  style === id ? 'ring-brand' : 'ring-transparent',
                )}
              >
                <img src={cover(id, 90, 120, a, b, 42)} alt="" className="w-full h-full object-cover" />
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex gap-2">
          <button type="button" onClick={close} className="flex-1 h-10 rounded-full bg-[#f5f5f5] text-[14px] text-[#666]">
            取消
          </button>
          <button
            type="submit"
            disabled={!title.trim()}
            className="flex-1 h-10 rounded-full bg-brand text-white text-[14px] font-medium disabled:opacity-40"
          >
            发布
          </button>
        </div>
      </form>
    </div>
  );
}
