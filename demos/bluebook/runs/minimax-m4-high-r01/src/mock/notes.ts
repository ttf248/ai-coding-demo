import type { Note } from "../types";

// 全部数据在本地生成：图片是 public/images 下的 SVG，不依赖任何外部图片服务。
const BASE = import.meta.env.BASE_URL;
export const IMAGE_COUNT = 24;
// 不同的宽高比让瀑布流卡片高度各不相同
const ASPECTS = [3 / 4, 1, 4 / 5, 9 / 16, 2 / 3, 4 / 3];
export const imageUrl = (i: number) => `${BASE}images/note-${String((i % IMAGE_COUNT) + 1).padStart(2, "0")}.svg`;
export const DEFAULT_IMAGE = `${BASE}images/default.svg`;

const TITLES = [
  "周末在家做的三道快手菜，十分钟搞定",
  "换季收纳小技巧：衣柜瞬间多出一半空间",
  "城市漫步｜这条老街藏着五家宝藏小店",
  "新手也能拍好的日落参数分享",
  "猫咪领养日记：它来家里的第一天",
  "租房改造：三百块把卧室变温馨",
  "读完这一本，我重新理解了慢生活",
  "通勤路上的五分钟拉伸，肩颈舒服很多",
  "手冲咖啡入门：只需要这三件器具",
  "阳台小番茄种植记录，第 60 天",
  "极简衣橱：留下这十件就够了",
  "周末露营清单，新手不踩坑",
  "给房间换一盏暖光灯，氛围感拉满",
  "如何坚持早起：我的三个小习惯",
  "一家开了二十年的面馆，汤头绝了",
  "整理书桌之后，效率真的变高了",
  "适合夏天的清爽拌菜，开胃又解腻",
  "独自旅行第三天，我学会了享受安静",
  "小户型厨房布局，记住这四个原则",
  "用手机拍出胶片感：调色思路分享",
  "养绿植不踩雷：五种好养活的品种",
  "下班后的两小时，我用来做这件事",
  "给朋友的生日礼物清单，平价又有心意",
  "雨天在家看电影，这几部值得重温",
];
const AUTHORS = ["阿树", "小满", "林深见鹿", "七七", "北岛", "栗子", "阿宁", "晚风", "木木", "半夏", "橘子汽水", "山野"];
const COLORS = ["#fe2c55", "#ff8a00", "#00b578", "#3a7afe", "#8a5cf6", "#00b0c8", "#f5a623", "#e0457b"];

// 确定性伪随机，保证每次加载的数据一致、可复现
function seeded(i: number, salt: number) {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export const TOTAL_NOTES = 96;

export function buildNote(i: number): Note {
  // 第 i 条笔记使用第 i % 24 张图片，宽高比与图片文件一致
  const aspect = ASPECTS[i % ASPECTS.length];
  const title = TITLES[Math.floor(seeded(i, 2) * TITLES.length)];
  const author = AUTHORS[Math.floor(seeded(i, 3) * AUTHORS.length)];
  return {
    id: `note-${i + 1}`,
    title: `${title}`,
    author,
    avatarColor: COLORS[Math.floor(seeded(i, 4) * COLORS.length)],
    likes: 12 + Math.floor(seeded(i, 5) * 980),
    liked: false,
    image: imageUrl(i),
    aspect,
  };
}

/** 按关键词过滤的笔记池（标题或昵称命中） */
export function notePool(query: string): Note[] {
  const q = query.trim().toLowerCase();
  const all = Array.from({ length: TOTAL_NOTES }, (_, i) => buildNote(i));
  if (!q) return all;
  return all.filter((n) => n.title.toLowerCase().includes(q) || n.author.toLowerCase().includes(q));
}

/** 新发布的笔记使用一张随机本地图片 */
export function randomImage(): { image: string; aspect: number } {
  const i = Math.floor(Math.random() * IMAGE_COUNT);
  return { image: imageUrl(i), aspect: ASPECTS[i % ASPECTS.length] };
}
