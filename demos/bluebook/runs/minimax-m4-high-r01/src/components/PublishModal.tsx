import { useState } from "react";
import { useFeedStore } from "../store/useFeedStore";
import { imageUrl } from "../mock/notes";

const PRESETS = [0, 3, 6, 9, 12, 15];

/** 发布面板：填写标题并选择一张本地图片，发布后插入列表首位 */
export function PublishModal() {
  const open = useFeedStore((s) => s.publishOpen);
  const setOpen = useFeedStore((s) => s.setPublishOpen);
  const addNote = useFeedStore((s) => s.addNote);
  const [title, setTitle] = useState("");
  const [preset, setPreset] = useState(0);

  if (!open) return null;

  const publish = () => {
    const text = title.trim();
    if (!text) return;
    addNote(text);
    setTitle("");
  };

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/40 sm:items-center" onClick={() => setOpen(false)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="发布笔记"
        onClick={(e) => e.stopPropagation()}
        className="animate-fade-in w-full rounded-t-2xl bg-white p-4 sm:max-w-md sm:rounded-2xl"
      >
        <h2 className="text-base font-semibold">发布笔记</h2>
        <textarea
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          rows={3}
          maxLength={60}
          placeholder="写一个吸引人的标题…"
          aria-label="笔记标题"
          className="mt-3 w-full resize-none rounded-lg bg-[#f5f5f5] p-3 text-sm outline-none focus:ring-2 focus:ring-brand/30"
        />
        <p className="mt-3 text-xs text-neutral-500">选择配图</p>
        <div className="mt-2 grid grid-cols-6 gap-2">
          {PRESETS.map((i) => (
            <button
              key={i}
              type="button"
              onClick={() => setPreset(i)}
              aria-label={`配图 ${i + 1}`}
              aria-pressed={preset === i}
              className={`overflow-hidden rounded-md border-2 ${preset === i ? "border-brand" : "border-transparent"}`}
            >
              <img src={imageUrl(i)} alt="" className="aspect-square w-full object-cover" />
            </button>
          ))}
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={() => setOpen(false)} className="h-9 rounded-full px-4 text-sm text-neutral-500 hover:bg-neutral-100">
            取消
          </button>
          <button type="button" onClick={publish} disabled={!title.trim()} className="h-9 rounded-full bg-brand px-5 text-sm font-medium text-white disabled:opacity-40">
            发布
          </button>
        </div>
      </div>
    </div>
  );
}
