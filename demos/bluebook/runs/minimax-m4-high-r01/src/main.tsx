import { createRoot } from "react-dom/client";
import App from "./App";
import { useFeedStore } from "./store/useFeedStore";
import "./index.css";

createRoot(document.getElementById("root")!).render(<App />);

// 供自动化验收读取状态
(window as unknown as { __bluebook: unknown }).__bluebook = {
  state: () => {
    const s = useFeedStore.getState();
    return {
      count: s.notes.length,
      loading: s.loading,
      refreshing: s.refreshing,
      hasMore: s.hasMore,
      query: s.query,
      activeNote: s.activeNote?.id ?? null,
      publishOpen: s.publishOpen,
      notes: s.notes.map((n) => ({ id: n.id, title: n.title, author: n.author, likes: n.likes, liked: n.liked, image: n.image, aspect: n.aspect })),
    };
  },
};
