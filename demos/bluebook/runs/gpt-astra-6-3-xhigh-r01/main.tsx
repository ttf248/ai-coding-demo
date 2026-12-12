import { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Search,
  Plus,
  LoaderCircle,
  X,
  ImagePlus,
  RefreshCw,
} from "lucide-react";
import { Note, useFeed, photo } from "./store";
import { Card, Byline, Picture } from "./Card";
import "./style.css";
function Composer({ save }: { save: (note: Note) => void }) {
  const [src, set] = useState(""),
    [ratio, measure] = useState(1);
  return (
    <form
      className="grid gap-4 p-5"
      onSubmit={(e) => {
        e.preventDefault();
        const title = String(new FormData(e.currentTarget).get("title")).trim();
        if (title && src)
          save({
            title,
            ratio,
            src,
            id: Date.now(),
            likes: 0,
            avatar: photo(22),
            name: "我",
            tag: "生活",
          });
      }}
    >
      <h2 className="text-xl font-bold">发布笔记</h2>
      <label className="cursor-pointer grid justify-items-center gap-2 rounded-xl bg-stone-100 p-5">
        {src ? (
          <img
            src={src}
            className="max-h-64"
            onLoad={(e) =>
              measure(
                e.currentTarget.naturalHeight / e.currentTarget.naturalWidth,
              )
            }
          />
        ) : (
          <ImagePlus />
        )}
        选择照片
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          required
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) set(URL.createObjectURL(f));
          }}
        />
      </label>
      <input
        className="border p-3 rounded-lg"
        name="title"
        placeholder="给照片写个标题"
        required
        pattern=".*\S.*"
        maxLength={80}
      />
      <button className="bg-brand text-white rounded-full py-3">
        发布到本页
      </button>
    </form>
  );
}
const columns = () => (innerWidth >= 1024 ? 4 : innerWidth >= 700 ? 3 : 2);
function App() {
  const { notes, publish, refresh } = useFeed();
  const [count, resize] = useState(columns),
    [query, search] = useState(""),
    [tag, choose] = useState("推荐"),
    [limit, more] = useState(20),
    [loading, wait] = useState(false),
    [pull, drag] = useState(0),
    [modal, open] = useState<Note | "new" | null>(null);
  const bottom = useRef<HTMLDivElement>(null),
    start = useRef<number | null>(null);
  const matches = notes.filter(
    (n) =>
      (tag === "推荐" || n.tag === tag) &&
      (n.title + n.name + n.tag)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const list = Array.from({ length: count }, () => [] as Note[]),
    heights = list.map(() => 0);
  for (const n of matches.slice(0, limit)) {
    const i = heights.indexOf(Math.min(...heights));
    list[i].push(n);
    heights[i] += n.ratio + 0.37;
  }
  useEffect(() => {
    const onresize = () => resize(columns()),
      key = (e: KeyboardEvent) => {
        if (e.key === "Escape") open(null);
      };
    addEventListener("resize", onresize);
    addEventListener("keydown", key);
    return () => {
      removeEventListener("resize", onresize);
      removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    if (limit >= matches.length || modal) return;
    let timer: number;
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !timer) {
        wait(true);
        timer = window.setTimeout(() => {
          more((n) => n + 20);
          wait(false);
        }, 550);
      }
    });
    obs.observe(bottom.current!);
    return () => {
      obs.disconnect();
      clearTimeout(timer);
      wait(false);
    };
  }, [limit, matches.length, modal, query, tag]);
  function reset(t = "推荐", q = "") {
    search(q);
    choose(t);
    more(20);
    scrollTo(0, 0);
  }
  function reload() {
    drag(0);
    refresh();
    reset(tag, query);
  }
  return (
    <div
      onTouchStart={(e) =>
        (start.current = !scrollY && !modal ? e.touches[0].clientY : null)
      }
      onTouchMove={(e) => {
        if (start.current !== null)
          drag(
            Math.max(
              0,
              Math.min(84, (e.touches[0].clientY - start.current) * 0.52),
            ),
          );
      }}
      onTouchCancel={() => drag(0)}
      onTouchEnd={() => (pull > 52 ? reload() : drag(0))}
    >
      <header className="sticky top-0 z-10 bg-white/95 border-b backdrop-blur">
        <div className="max-w-7xl mx-auto px-3 md:px-6 flex justify-between gap-3 items-center h-16 md:h-20">
          <button
            onClick={() => reset()}
            className="text-brand text-xl sm:text-3xl font-black italic tracking-tight shrink-0"
          >
            小蓝书
          </button>
          <label className="flex gap-2 items-center bg-zinc-100 rounded-full px-3 md:px-5 py-2.5 w-full max-w-xl text-zinc-400 min-w-0 focus-within:ring-1 ring-brand">
            <Search size={18} className="shrink-0" />
            <input
              type="search"
              className="bg-transparent outline-none min-w-0 w-full text-zinc-900 text-sm"
              placeholder="搜索你感兴趣的内容"
              value={query}
              onChange={(e) => reset("推荐", e.target.value)}
            />
          </label>
          <button
            className="flex items-center gap-1 rounded-full text-white font-semibold text-sm bg-brand py-2 px-3 md:px-6 shrink-0"
            onClick={() => open("new")}
          >
            <Plus size={18} />
            发布
          </button>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-3 md:px-6">
        <nav className="flex gap-1 sm:gap-3 items-center py-4 overflow-auto [scrollbar-width:none]">
          {["推荐", "旅行", "美食", "家居", "摄影", "萌宠", "穿搭"].map((t) => (
            <button
              key={t}
              className={
                "shrink-0 px-3 sm:px-5 py-2 rounded-full text-sm " +
                (tag === t
                  ? "bg-zinc-900 text-white font-bold"
                  : "text-zinc-600 hover:bg-white")
              }
              onClick={() => reset(t)}
            >
              {t}
            </button>
          ))}
          <button
            aria-label="换一批"
            onClick={reload}
            className="ml-auto p-2 text-zinc-500"
          >
            <RefreshCw size={17} />
          </button>
        </nav>
        <div
          className="text-center text-sm overflow-hidden"
          style={{ height: pull }}
        >
          {pull > 52 ? "松开刷新" : "下拉刷新"}
        </div>
        <section
          key={tag + query + notes[0].id}
          className="flex gap-3 md:gap-5 fade"
        >
          {list.map((col, i) => (
            <div key={i} className="flex-1 min-w-0 space-y-3 md:space-y-5">
              {col.map((note) => (
                <Card key={note.id} note={note} open={() => open(note)} />
              ))}
            </div>
          ))}
        </section>
        <div
          ref={bottom}
          className="grid justify-items-center text-zinc-500 py-10 text-sm"
        >
          {loading ? (
            <LoaderCircle className="animate-spin" />
          ) : !matches.length ? (
            <button onClick={() => reset()}>没找到相关笔记，返回推荐</button>
          ) : limit >= matches.length ? (
            "已经到底啦"
          ) : (
            ""
          )}
        </div>
      </main>
      {modal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-20 grid place-items-center bg-black/60 px-4 backdrop-blur-sm"
          onClick={() => open(null)}
        >
          <section
            className="fade relative max-w-md w-full bg-white rounded-2xl max-h-[90dvh] overflow-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="absolute right-3 top-3 rounded-full p-2 bg-white shadow"
              aria-label="关闭"
              onClick={() => open(null)}
            >
              <X size={18} />
            </button>
            {modal === "new" ? (
              <Composer
                save={(n) => {
                  publish(n);
                  reset();
                  open(null);
                }}
              />
            ) : (
              <>
                <Picture note={modal} />
                <div className="p-5">
                  <h2 className="font-bold text-lg break-words">
                    {modal.title}
                  </h2>
                  <Byline note={modal} />
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
