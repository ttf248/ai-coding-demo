import { create } from "zustand";
const titles = [
  "住进多洛米蒂山脚下的明信片里 🏔",
  "一杯热拿铁，开启不赶时间的清晨",
  "把客厅留给阳光，自然系的家越住越喜欢",
  "今天也是全世界最可爱的小狗！",
  "关于巷口那间有咖啡香的小店",
  "银河落在了雪山的肩上",
  "15 分钟搞定高颜值能量碗",
  "周末逛街指南｜衣橱里缺的那一件",
  "离开城市，去森林里呼吸",
  "好喜欢这个通透的工作空间",
  "谁家的小猫这么会看镜头？",
  "把路上的光存进相册",
  "刚出炉的披萨，趁热分给最好的朋友",
  "日常穿搭 01 · 不费力的搭配灵感",
  "在山谷里等到一场日落",
  "小空间的收纳与留白",
  "猫咪今天也在认真发呆",
  "沙漠色调，来自大地的调色盘",
  "早餐也可以有满满的仪式感",
  "街头穿搭手记｜今天穿什么",
];
const heights = [
  427, 960, 480, 853, 427, 427, 427, 427, 442, 427, 440, 960, 427, 427, 427,
  429, 427, 960, 960, 960,
];
const tags =
  "旅行 美食 家居 萌宠 美食 旅行 美食 穿搭 旅行 家居 萌宠 摄影 美食 穿搭 摄影 家居 萌宠 旅行 美食 穿搭".split(
    " ",
  );
const authors = [
  "林间见",
  "拾光Leo",
  "半个柠檬",
  "南山小麦",
  "栗子日记",
  "阿优同学",
];
export const photo = (i: number) => "./photos/" + i + ".jpg";
export type Note = {
  id: number;
  title: string;
  tag: string;
  src: string;
  avatar: string;
  name: string;
  likes: number;
  ratio: number;
};
export const data: Note[] = Array.from({ length: 120 }, (_, id) => {
  const i = id % 20,
    n = (i + Math.floor(id / 20)) % 6;
  return {
    id,
    title: titles[i],
    name: authors[n],
    avatar: photo(20 + n),
    src: photo(i),
    ratio: heights[i] / 640,
    tag: tags[i],
    likes: 37 + ((id * 239 + 65) % 997),
  };
});
interface State {
  notes: Note[];
  liked: Set<number>;
  toggle: (id: number) => void;
  publish: (n: Note) => void;
  refresh: () => void;
}
export const useFeed = create<State>((set) => ({
  notes: data,
  liked: new Set(),
  toggle: (id) =>
    set((s) => {
      const liked = new Set(s.liked);
      if (liked.has(id)) liked.delete(id);
      else liked.add(id);
      return { liked };
    }),
  publish: (note) => set((s) => ({ notes: [note, ...s.notes] })),
  refresh: () =>
    set((s) => ({
      notes: s.notes
        .map((n) => ({ n, r: Math.random() }))
        .sort((a, b) => a.r - b.r)
        .map((x) => x.n),
    })),
}));
