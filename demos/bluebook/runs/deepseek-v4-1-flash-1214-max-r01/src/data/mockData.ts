import type { FeedItem, ImageOption } from "../types";

const imageModules = import.meta.glob("../../images/*.svg", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

function urlFor(file: string): string {
  const entry = Object.entries(imageModules).find(([key]) => key.endsWith(`/${file}`));
  if (!entry) throw new Error(`Missing local image: ${file}`);
  return entry[1];
}

interface ImageSpec {
  file: string;
  width: number;
  height: number;
  theme: string;
}

const IMAGE_SPECS: ImageSpec[] = [
  { file: "look-01.svg", width: 600, height: 760, theme: "穿搭" },
  { file: "food-01.svg", width: 600, height: 540, theme: "美食" },
  { file: "travel-01.svg", width: 600, height: 880, theme: "旅行" },
  { file: "home-01.svg", width: 600, height: 640, theme: "家居" },
  { file: "art-01.svg", width: 600, height: 940, theme: "绘画" },
  { file: "coffee-01.svg", width: 600, height: 680, theme: "美食" },
  { file: "style-02.svg", width: 600, height: 820, theme: "穿搭" },
  { file: "sea-01.svg", width: 600, height: 700, theme: "旅行" },
  { file: "dessert-01.svg", width: 600, height: 500, theme: "美食" },
  { file: "cat-01.svg", width: 600, height: 860, theme: "萌宠" },
  { file: "interior-02.svg", width: 600, height: 580, theme: "家居" },
  { file: "night-01.svg", width: 600, height: 780, theme: "摄影" },
  { file: "grad-01.svg", width: 600, height: 520, theme: "绘画" },
  { file: "street-01.svg", width: 600, height: 700, theme: "摄影" },
  { file: "brunch-01.svg", width: 600, height: 620, theme: "美食" },
  { file: "sketch-01.svg", width: 600, height: 900, theme: "绘画" },
];

export const FALLBACK_IMAGE = urlFor("fallback.svg");

export const IMAGE_OPTIONS: ImageOption[] = IMAGE_SPECS.map((spec) => ({
  ...spec,
  url: urlFor(spec.file),
}));

export const CATEGORIES = ["全部", "穿搭", "美食", "旅行", "家居", "绘画", "摄影", "萌宠"] as const;

const TITLES: Record<string, string[]> = {
  穿搭: [
    "早秋通勤穿搭公式，简单又高级",
    "小个子显高 5cm 的裤装搭配",
    "奶油色系叠穿灵感",
    "周末约会温柔风穿搭",
    "一件西装的三种穿法",
    "法式复古碎花裙分享",
    "运动风也能很精致",
    "通勤包袋搭配笔记",
    "针织开衫的层次感",
    "极简黑白配的日常",
  ],
  美食: [
    "巷子里的手冲咖啡店探店",
    "在家复刻焦糖布丁",
    "周末早午餐摆盘灵感",
    "低卡牛油果吐司做法",
    "甜品店草莓蛋糕测评",
    "十分钟快手番茄意面",
    "一口爆汁的小笼包",
    "冬日暖胃奶油浓汤",
    "夏日水果气泡水配方",
    "街角面包房的治愈时刻",
  ],
  旅行: [
    "海岛慢旅行四天三晚",
    "雪山脚下的日出时刻",
    "海边公路自驾路线",
    "古城小巷漫步地图",
    "秋日森林徒步记录",
    "周末露营装备清单",
    "坐火车去看海",
    "灯塔与晚霞的合影",
    "小众海湾浮潜攻略",
    "城市周边两天一夜",
  ],
  家居: [
    "出租屋改造：奶油风客厅",
    "阳台小花园布置指南",
    "极简书桌收纳分享",
    "中古风落地灯推荐",
    "卧室换季软装清单",
    "小户型厨房收纳术",
    "一束花点亮餐桌",
    "原木色家居搭配灵感",
    "租房也能拥有的阅读角",
    "香薰蜡烛氛围感布置",
  ],
  绘画: [
    "水彩渐变练习打卡",
    "厚涂风景步骤分享",
    "线稿到上色的过程",
    "速写本里的小世界",
    "插画配色灵感板",
    "丙烯抽象画初体验",
    "手绘植物图鉴计划",
    "马克笔人物练习",
    "色粉温柔夕阳",
    "周末画画治愈时间",
  ],
  摄影: [
    "胶片感街头扫拍",
    "蓝调时刻的城市剪影",
    "雨后倒影的浪漫",
    "构图三分法实拍笔记",
    "逆光人像拍摄思路",
    "旅行随拍滤镜参数",
    "清晨薄雾的记录",
    "夜色霓虹摄影练习",
    "静物光影练习",
    "海边人像自然光",
  ],
  萌宠: [
    "橘猫的午睡时光",
    "猫咪日常迷惑行为",
    "带狗狗去草地撒欢",
    "小猫第一次看窗外",
    "毛孩子的可爱瞬间",
    "猫爬架搭建分享",
    "给猫咪做的小零食",
    "雨天窗边的猫",
    "毛绒绒的治愈日常",
    "宠物出行准备清单",
  ],
};

const AUTHORS = [
  "栗子同学",
  "阿柚",
  "小鹿酱",
  "北岸的风",
  "Momo",
  "橘子汽水",
  "林间日记",
  "一只猫饼",
  "星河漫游",
  "半糖去冰",
];

const AVATAR_COLORS = [
  "#fe2c55",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#14b8a6",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
  "#6366f1",
  "#0ea5e9",
];

function stableHash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function createMockItems(total = 72): FeedItem[] {
  const items: FeedItem[] = [];
  for (let i = 0; i < total; i++) {
    const spec = IMAGE_SPECS[(i * 7 + 3) % IMAGE_SPECS.length];
    const themes = TITLES[spec.theme] ?? TITLES["旅行"];
    const title = themes[Math.floor(i / IMAGE_SPECS.length) % themes.length];
    const author = AUTHORS[(i * 3) % AUTHORS.length];
    const h = stableHash(`${spec.file}-${i}`);
    const likes = 80 + ((h % 9200) + (i % 5) * 37);
    items.push({
      id: `note-${String(i + 1).padStart(3, "0")}`,
      title: `${title}`,
      image: urlFor(spec.file),
      width: spec.width,
      height: spec.height,
      category: spec.theme,
      author,
      avatarText: author.slice(0, 1).toUpperCase(),
      avatarColor: AVATAR_COLORS[h % AVATAR_COLORS.length],
      likes,
    });
  }
  return items;
}

export function filterItems(items: FeedItem[], category: string, query: string): FeedItem[] {
  const q = query.trim().toLowerCase();
  return items.filter((item) => {
    if (category !== "全部" && item.category !== category) return false;
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.author.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  });
}
