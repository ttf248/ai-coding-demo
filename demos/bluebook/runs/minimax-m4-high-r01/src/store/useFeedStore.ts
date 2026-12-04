import { create } from "zustand";
import type { Note } from "../types";
import { notePool, randomImage } from "../mock/notes";

const PAGE_SIZE = 20;
const LATENCY = 450; // 模拟网络延迟（毫秒）

interface FeedState {
  notes: Note[];
  query: string;
  loading: boolean;
  refreshing: boolean;
  hasMore: boolean;
  activeNote: Note | null;
  publishOpen: boolean;
  /** 每次刷新递增，用于让列表重新播放渐入动画 */
  generation: number;
  loadInitial: () => void;
  loadMore: () => void;
  refresh: () => Promise<void>;
  setQuery: (q: string) => void;
  toggleLike: (id: string) => void;
  openNote: (id: string) => void;
  closeNote: () => void;
  setPublishOpen: (open: boolean) => void;
  addNote: (title: string) => void;
}

let requestId = 0;

export const useFeedStore = create<FeedState>((set, get) => ({
  notes: [],
  query: "",
  loading: false,
  refreshing: false,
  hasMore: true,
  activeNote: null,
  publishOpen: false,
  generation: 0,

  loadInitial: () => {
    const id = ++requestId;
    set({ loading: true, hasMore: true });
    window.setTimeout(() => {
      if (id !== requestId) return; // 已被更新的请求取代
      const pool = notePool(get().query);
      set({
        notes: pool.slice(0, PAGE_SIZE),
        loading: false,
        hasMore: pool.length > PAGE_SIZE,
        generation: get().generation + 1,
      });
    }, LATENCY);
  },

  loadMore: () => {
    const { loading, refreshing, hasMore, notes, query } = get();
    if (loading || refreshing || !hasMore) return;
    const id = ++requestId;
    set({ loading: true });
    window.setTimeout(() => {
      if (id !== requestId) return;
      const pool = notePool(query);
      const next = pool.slice(notes.length, notes.length + PAGE_SIZE);
      set({ notes: [...notes, ...next], loading: false, hasMore: notes.length + next.length < pool.length });
    }, LATENCY);
  },

  refresh: () =>
    new Promise((resolve) => {
      const id = ++requestId;
      set({ refreshing: true, loading: false });
      window.setTimeout(() => {
        if (id !== requestId) {
          resolve();
          return;
        }
        const pool = notePool(get().query);
        set({
          notes: pool.slice(0, PAGE_SIZE),
          refreshing: false,
          hasMore: pool.length > PAGE_SIZE,
          generation: get().generation + 1,
        });
        resolve();
      }, LATENCY + 250);
    }),

  setQuery: (q) => {
    if (q === get().query) return;
    set({ query: q, notes: [], activeNote: null });
    get().loadInitial();
  },

  toggleLike: (id) =>
    set((state) => {
      const notes = state.notes.map((n) =>
        n.id === id ? { ...n, liked: !n.liked, likes: n.likes + (n.liked ? -1 : 1) } : n,
      );
      const activeNote = state.activeNote && state.activeNote.id === id ? notes.find((n) => n.id === id) ?? null : state.activeNote;
      return { notes, activeNote };
    }),

  openNote: (id) => set({ activeNote: get().notes.find((n) => n.id === id) ?? null }),
  closeNote: () => set({ activeNote: null }),
  setPublishOpen: (open) => set({ publishOpen: open }),

  addNote: (title) => {
    const { image, aspect } = randomImage();
    const note: Note = {
      id: `note-local-${Date.now()}`,
      title,
      author: "我",
      avatarColor: "#fe2c55",
      likes: 0,
      liked: false,
      image,
      aspect,
    };
    set({ notes: [note, ...get().notes], publishOpen: false });
  },
}));
