import { create } from "zustand";
import { IMAGE_OPTIONS, createMockItems, filterItems } from "../data/mockData";
import type { FeedItem } from "../types";

export const INITIAL_COUNT = 20;
export const PAGE_SIZE = 12;

interface PublishInput {
  title: string;
  category: string;
  imageFile: string;
}

interface FeedState {
  items: FeedItem[];
  visibleCount: number;
  category: string;
  query: string;
  likedIds: Record<string, boolean>;
  loading: boolean;
  refreshing: boolean;
  refreshCount: number;
  setQuery: (query: string) => void;
  setCategory: (category: string) => void;
  loadMore: () => void;
  refresh: () => void;
  toggleLike: (id: string) => void;
  publish: (input: PublishInput) => boolean;
}

const initialItems = createMockItems(72);

export const useFeedStore = create<FeedState>((set, get) => ({
  items: initialItems,
  visibleCount: INITIAL_COUNT,
  category: "全部",
  query: "",
  likedIds: {},
  loading: false,
  refreshing: false,
  refreshCount: 0,

  setQuery: (query) => set({ query, visibleCount: INITIAL_COUNT }),

  setCategory: (category) => set({ category, visibleCount: INITIAL_COUNT }),

  loadMore: () => {
    const state = get();
    if (state.loading || state.refreshing) return;
    const filtered = filterItems(state.items, state.category, state.query);
    if (state.visibleCount >= filtered.length) return;
    set({ loading: true });
    window.setTimeout(() => {
      const current = get();
      const currentFiltered = filterItems(current.items, current.category, current.query);
      set({
        visibleCount: Math.min(current.visibleCount + PAGE_SIZE, currentFiltered.length),
        loading: false,
      });
    }, 420);
  },

  refresh: () => {
    const state = get();
    if (state.refreshing) return;
    set({ refreshing: true });
    window.setTimeout(() => {
      const current = get();
      const rotated = [...current.items];
      const shift = 4;
      for (let i = 0; i < shift; i++) {
        const first = rotated.shift();
        if (first) rotated.push(first);
      }
      set({
        items: rotated,
        visibleCount: INITIAL_COUNT,
        loading: false,
        refreshing: false,
        refreshCount: current.refreshCount + 1,
      });
    }, 700);
  },

  toggleLike: (id) =>
    set((state) => {
      const likedIds = { ...state.likedIds };
      if (likedIds[id]) delete likedIds[id];
      else likedIds[id] = true;
      return { likedIds };
    }),

  publish: ({ title, category, imageFile }) => {
    const trimmed = title.trim();
    if (!trimmed) return false;
    const option = IMAGE_OPTIONS.find((item) => item.file === imageFile) ?? IMAGE_OPTIONS[0];
    const newItem: FeedItem = {
      id: `user-${Date.now()}`,
      title: trimmed,
      image: option.url,
      width: option.width,
      height: option.height,
      category,
      author: "我",
      avatarText: "我",
      avatarColor: "#fe2c55",
      likes: 0,
    };
    set((state) => ({
      items: [newItem, ...state.items],
      category: "全部",
      query: "",
      visibleCount: Math.max(INITIAL_COUNT, state.visibleCount + 1),
    }));
    return true;
  },
}));

export function selectFilteredItems(state: FeedState): FeedItem[] {
  return filterItems(state.items, state.category, state.query);
}
