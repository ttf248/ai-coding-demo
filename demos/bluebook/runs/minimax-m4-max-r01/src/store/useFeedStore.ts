import { create } from 'zustand';
import { createNote, createNotes } from '../data/mock';
import type { Note } from '../types';

/** 首次加载 20 条，之后每次滚动到底部再加载 10 条 */
export const FIRST_LOAD = 20;
export const PAGE_SIZE = 10;
const LOAD_DELAY = 600;
const REFRESH_DELAY = 900;

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/**
 * 过滤笔记：先按分类（只认 tags），再按搜索词。
 * 搜索词可以命中标题、作者、标签或地点。
 */
export function matches(note: Note, query: string, tag = ''): boolean {
  if (tag && !note.tags.includes(tag)) return false;
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    note.title.toLowerCase().includes(q) ||
    note.author.name.toLowerCase().includes(q) ||
    note.tags.some((t) => t.toLowerCase().includes(q)) ||
    (note.location?.toLowerCase().includes(q) ?? false)
  );
}

interface FeedState {
  /** 第几批数据，下拉刷新后递增 */
  seed: number;
  /** 全部 mock 笔记 */
  pool: Note[];
  /** 当前已加载的条数 */
  count: number;
  query: string;
  /** 当前选中的分类，空串表示全部 */
  tag: string;
  loading: boolean;
  refreshing: boolean;
  liked: Record<string, boolean>;
  /** 打开详情页的笔记 id，null 表示在列表页 */
  activeId: string | null;
  composing: boolean;
  publishCount: number;
  init: () => void;
  loadMore: () => void;
  refresh: () => Promise<void>;
  setQuery: (query: string) => void;
  setTag: (tag: string) => void;
  toggleLike: (id: string) => void;
  open: (id: string | null) => void;
  setComposing: (composing: boolean) => void;
  publish: (title: string, body: string, style: number) => void;
}

export const useFeedStore = create<FeedState>((set, get) => ({
  seed: 1,
  pool: createNotes(1),
  count: 0,
  query: '',
  tag: '',
  loading: false,
  refreshing: false,
  liked: {},
  activeId: null,
  composing: false,
  publishCount: 0,

  init() {
    const { count, loading } = get();
    if (count > 0 || loading) return;
    set({ loading: true });
    void wait(LOAD_DELAY).then(() => set({ count: FIRST_LOAD, loading: false }));
  },

  loadMore() {
    const { loading, count, pool, query, tag } = get();
    if (loading || count >= pool.filter((note) => matches(note, query, tag)).length) return;
    set({ loading: true });
    void wait(LOAD_DELAY).then(() => set((s) => ({ count: s.count + PAGE_SIZE, loading: false })));
  },

  async refresh() {
    if (get().refreshing) return;
    set({ refreshing: true });
    await wait(REFRESH_DELAY);
    set((s) => ({
      seed: s.seed + 1,
      pool: createNotes(s.seed + 1),
      count: FIRST_LOAD,
      loading: false,
      refreshing: false,
    }));
  },

  setQuery(query) {
    set({ query });
  },

  setTag(tag) {
    set({ tag });
  },

  toggleLike(id) {
    set((s) => ({ liked: { ...s.liked, [id]: !s.liked[id] } }));
  },

  open(id) {
    set({ activeId: id });
  },

  setComposing(composing) {
    set({ composing });
  },

  publish(title, body, style) {
    const s = get();
    const note = createNote(title, body, style, s.publishCount + 1);
    set({
      pool: [note, ...s.pool],
      query: '',
      tag: '',
      count: Math.max(s.count, FIRST_LOAD) + 1,
      composing: false,
      publishCount: s.publishCount + 1,
    });
  },
}));
