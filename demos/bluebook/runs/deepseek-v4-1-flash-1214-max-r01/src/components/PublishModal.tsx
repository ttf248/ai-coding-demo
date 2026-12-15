import { useEffect, useState } from "react";
import { IMAGE_OPTIONS } from "../data/mockData";
import { useFeedStore } from "../store/useFeedStore";

interface PublishModalProps {
  onClose: () => void;
}

const PUBLISH_CATEGORIES = ["穿搭", "美食", "旅行", "家居", "绘画", "摄影", "萌宠"];

export function PublishModal({ onClose }: PublishModalProps) {
  const publish = useFeedStore((s) => s.publish);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(PUBLISH_CATEGORIES[0]);
  const [imageFile, setImageFile] = useState(IMAGE_OPTIONS[0].file);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setError("请填写笔记标题");
      return;
    }
    const ok = publish({ title, category, imageFile });
    if (ok) {
      onClose();
    } else {
      setError("发布失败，请检查标题");
    }
  };

  return (
    <div
      data-modal="publish"
      className="fixed inset-0 z-50 flex animate-fade-in items-center justify-center bg-black/55 p-3 sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="发布笔记"
    >
      <form
        onSubmit={submit}
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-lg animate-modal-in overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <h2 className="text-base font-semibold text-gray-900">发布笔记</h2>
          <button
            type="button"
            aria-label="关闭发布"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 text-lg text-gray-500 hover:bg-gray-200"
          >
            ×
          </button>
        </div>
        <div className="grid gap-4 px-5 py-4">
          <label className="grid gap-1.5 text-sm text-gray-600">
            标题
            <input
              id="publish-title"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setError("");
              }}
              maxLength={40}
              placeholder="写一个吸引人的标题…"
              className="h-10 rounded-lg border border-gray-200 px-3 text-sm text-gray-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
          </label>
          <label className="grid gap-1.5 text-sm text-gray-600">
            分类
            <select
              id="publish-category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="h-10 rounded-lg border border-gray-200 px-3 text-sm text-gray-900 outline-none focus:border-brand"
            >
              {PUBLISH_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-2 text-sm text-gray-600">
            选择本地图片
            <div className="grid grid-cols-4 gap-2">
              {IMAGE_OPTIONS.slice(0, 8).map((option) => (
                <button
                  key={option.file}
                  type="button"
                  onClick={() => setImageFile(option.file)}
                  aria-label={`选择图片 ${option.file}`}
                  aria-pressed={imageFile === option.file}
                  className={
                    imageFile === option.file
                      ? "overflow-hidden rounded-lg border-2 border-brand"
                      : "overflow-hidden rounded-lg border-2 border-transparent opacity-80 hover:opacity-100"
                  }
                >
                  <img src={option.url} alt="" className="block h-16 w-full object-cover" />
                </button>
              ))}
            </div>
          </div>
          {error && <p className="text-xs text-brand">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-gray-100 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-gray-100 px-4 py-2 text-sm text-gray-600 hover:bg-gray-200"
          >
            取消
          </button>
          <button
            type="submit"
            id="publish-submit"
            className="rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#e6254c] active:scale-95"
          >
            发布
          </button>
        </div>
      </form>
    </div>
  );
}
