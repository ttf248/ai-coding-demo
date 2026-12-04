import type { Author, Comment, Note } from '../types';
import { AVATAR_COLORS, BROKEN_IMAGE, PALETTES, avatar, cover } from './cover';

export const TAGS = ['旅行', '美食', '穿搭', '家居', '摄影', '健身', '数码', '宠物', '露营', '咖啡'] as const;
type Tag = (typeof TAGS)[number];

// [分类, 标题]：标题长度不一，用来验证两行截断。
const SEED_TITLES: Array<[Tag, string]> = [
  ['旅行', '城市漫步｜老街区里藏着的十个小店'],
  ['旅行', '三天两夜山谷徒步，附完整路线'],
  ['旅行', '海边小镇的清晨：从日出逛到早市'],
  ['旅行', '一个人的环岛骑行日记'],
  ['旅行', '秋天去哪儿？八个值得收藏的小城'],
  ['旅行', '坐上慢火车，去看沿途的风景'],
  ['旅行', '古镇雨天指南：青石板与茶馆'],
  ['旅行', '雪山脚下的木屋民宿'],
  ['旅行', '博物馆奇妙日：看展路线规划'],
  ['旅行', '机票省钱小技巧整理'],
  ['美食', '十分钟做出一锅番茄牛腩'],
  ['美食', '周末家宴：六道菜的时间表'],
  ['美食', '低卡减脂餐｜一周午餐便当'],
  ['美食', '空气炸锅食谱合集（附温度时间）'],
  ['美食', '抹茶控必试：巴斯克芝士蛋糕'],
  ['美食', '深夜食堂：一碗葱油拌面'],
  ['美食', '面包新手的第一炉吐司'],
  ['美食', '火锅蘸料配方大公开'],
  ['美食', '夏天就要吃冰：三种水果冰沙'],
  ['美食', '饺子馅的黄金比例'],
  ['美食', '早餐仪式感：十分钟三明治'],
  ['穿搭', '通勤穿搭｜一周不重样的五套'],
  ['穿搭', '春季衣橱断舍离：只留这十二件'],
  ['穿搭', '小个子显高法则（附身高体重）'],
  ['穿搭', '牛仔单品怎么选不踩雷'],
  ['穿搭', '雨天也要好看：防水外套测评'],
  ['穿搭', '极简风配色公式：三个颜色搞定'],
  ['穿搭', '运动鞋选购避坑指南'],
  ['穿搭', '配饰点睛：一条丝巾的七种系法'],
  ['家居', '租房改造｜五百块布置一个角落'],
  ['家居', '收纳思路：先扔掉这十样东西'],
  ['家居', '阳台小花园：好养活的五种植物'],
  ['家居', '灯光布置：让房间变温馨的三个细节'],
  ['家居', '小户型厨房收纳实录'],
  ['家居', '周末大扫除顺序表'],
  ['家居', '床品挑选指南：材质与支数'],
  ['家居', '桌面改造：打造高效工作区'],
  ['摄影', '夜景拍摄入门：参数与构图'],
  ['摄影', '手机也能拍大片：五个构图技巧'],
  ['摄影', '极光季实拍：零下二十度的等待'],
  ['摄影', '胶片扫街：城市里的光影'],
  ['摄影', '人像逆光拍摄小技巧'],
  ['摄影', '延时摄影：从日落拍到星空'],
  ['摄影', '雨天拍照：玻璃上的城市'],
  ['摄影', '旅行摄影｜如何避开人群'],
  ['健身', '晨跑十公里：我的训练计划'],
  ['健身', '居家 HIIT｜二十分钟全身燃脂'],
  ['健身', '瑜伽入门：改善体态的六个动作'],
  ['健身', '力量训练新手常见错误'],
  ['健身', '拉伸放松｜久坐族的肩颈练习'],
  ['健身', '徒步前的体能准备'],
  ['数码', '轻薄本续航实测对比'],
  ['数码', '桌面搭建：显示器与支架选择'],
  ['数码', '效率工具｜我每天都在用的五个应用'],
  ['数码', '手机摄影配件横评'],
  ['数码', '机械键盘入门：轴体怎么选'],
  ['数码', '家庭 NAS 搭建笔记'],
  ['宠物', '猫咪换粮过渡指南'],
  ['宠物', '带狗子出门露营清单'],
  ['宠物', '猫咪行为解读：它为什么蹭你'],
  ['宠物', '宠物摄影：抓拍奔跑的瞬间'],
  ['宠物', '领养代替购买｜准备清单'],
  ['宠物', '仓鼠造景入门'],
  ['露营', '第一次露营带什么（清单）'],
  ['露营', '营地选址：避风、排水与平整'],
  ['露营', '篝火料理：铸铁锅的一锅到底'],
  ['露营', '天幕搭建方法图解'],
  ['露营', '冬季露营保暖装备'],
  ['露营', '亲子露营注意事项'],
  ['咖啡', '手冲咖啡入门：三个参数就够了'],
  ['咖啡', '咖啡豆保存的三个误区'],
  ['咖啡', '家用咖啡机怎么选'],
  ['咖啡', '冰拿铁在家做：比例与步骤'],
  ['咖啡', '咖啡与甜点的搭配笔记'],
  ['咖啡', '城市咖啡馆探店：五家小店'],
];

const STYLE_BY_TAG: Record<Tag, number[]> = {
  旅行: [0, 1, 2, 5],
  美食: [6, 6, 3],
  穿搭: [3, 9, 8],
  家居: [8, 3, 4],
  摄影: [7, 2, 0],
  健身: [3, 5],
  数码: [8, 8, 3],
  宠物: [9, 3],
  露营: [4, 0, 7],
  咖啡: [6, 3, 9],
};

// 宽高比（宽 / 高）：以竖图为主，夹杂方图和横图，瀑布流因此高低错落。
const RATIOS = [3 / 4, 1, 4 / 5, 3 / 5, 2 / 3, 5 / 7, 4 / 3, 3 / 2, 1, 3 / 4, 4 / 5, 2 / 3];

const AUTHORS = ['林夏', '阿澈', '周舟', 'Momo', '北岛', '小满', '阿梨', '团子', '乔安', '柚子', '老K', '七月', '麦子', '阿树', '鲸落', '可乐'];
const CITIES = ['成都', '杭州', '大理', '青岛', '厦门', '西安', '重庆', '苏州', '长沙', '桂林'];
const WITH_LOCATION: Tag[] = ['旅行', '美食', '露营', '咖啡'];

const BODY: Record<Tag, string[]> = {
  旅行: [
    '路线和时间都整理在图里了，出发前记得再看一眼天气。\n全程公共交通可达，不用租车。',
    '这次一共待了三天，节奏放得很慢。\n建议住在老城区，早起出门人少。',
    '拍照点标在最后一张，傍晚的光线最好。\n门票提前一天预约可以省排队时间。',
  ],
  美食: [
    '步骤写得很细，跟着做不会翻车。\n食材用量按两人份计算。',
    '关键是火候，别着急开大火。\n配菜可以按冰箱里现有的替换。',
    '一次多做一点，冷藏后第二天热一下更入味。',
  ],
  穿搭: [
    '身高体重写在评论区，方便参考。\n基础款优先，质感比款式更重要。',
    '配色控制在三个以内，整体会干净很多。\n鞋子和包呼应一下就够了。',
  ],
  家居: [
    '改造前后对比在图二。\n总花费不到预算的一半，周末一个下午就能完成。',
    '先量尺寸再下单，这点很重要。\n收纳的核心是少买，而不是多买盒子。',
  ],
  摄影: [
    '参数仅供参考，现场多试几组。\n拍摄时尽量让画面里有前景。',
    '器材不重要，光线和时机才是。\n出门前查一下日落时间。',
  ],
  健身: [
    '动作宁慢勿快，感受目标肌肉发力。\n每组之间休息 45 秒左右。',
    '新手先练动作标准，再加重量。\n练完记得拉伸。',
  ],
  数码: [
    '测试条件写在图里，数据仅供参考。\n购买前建议去线下实际体验一下。',
    '用了半年后的真实感受，优缺点都写了。\n同价位还有几个备选。',
  ],
  宠物: [
    '换粮至少用一周时间过渡。\n观察便便和食欲，有异常先停。',
    '出门前先让它熟悉装备。\n回来后及时擦脚和梳毛。',
  ],
  露营: [
    '清单按重要程度排序，第一次不必带齐。\n天幕和地布一定要带。',
    '营地选择避风、平整、排水好的地方。\n垃圾全部带走。',
  ],
  咖啡: [
    '三个参数：研磨度、水温、注水时间。\n先固定两个，再调一个。',
    '豆子买回来两周内喝完风味最好。\n开封后密封避光保存。',
  ],
};

const COMMENT_TEXTS = ['已经收藏，周末就去！', '图二的配色太好看了。', '求链接～', '写得很实用，码住。', '同款经历，握手。'];
const COMMENT_TIMES = ['刚刚', '2 小时前', '昨天', '3 天前'];

export const ME: Author = { name: '我', avatar: avatar('我', '#fe2c55') };

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T,>(list: T[], R: () => number): T => list[Math.floor(R() * list.length)];

function authorAt(index: number): Author {
  const name = AUTHORS[index % AUTHORS.length];
  return { name, avatar: avatar(name, AVATAR_COLORS[index % AVATAR_COLORS.length]) };
}

/**
 * 生成整池 mock 笔记。seed 变化时顺序、封面配色和图片比例都会变化，
 * 下拉刷新因此能换一批内容。
 */
export function createNotes(seed: number): Note[] {
  const R = seeded(seed);
  const order = SEED_TITLES.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(R() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order.map((idx, position) => {
    const [tag, title] = SEED_TITLES[idx];
    const [a, b] = pick(PALETTES, R);
    const ratio = pick(RATIOS, R);
    const w = 600;
    const h = Math.round(w / ratio);
    // 前 20 条里固定放两张损坏的图片，用来验证默认图。
    const broken = position === 6 || position === 15;
    const authorIndex = Math.floor(R() * AUTHORS.length);
    return {
      id: `n${seed}-${idx}`,
      title,
      body: pick(BODY[tag], R),
      cover: broken ? BROKEN_IMAGE : cover(pick(STYLE_BY_TAG[tag], R), w, h, a, b, seed * 1000 + idx),
      ratio,
      author: authorAt(authorIndex),
      likes: 20 + Math.floor(R() * 9980),
      tags: [tag],
      location: WITH_LOCATION.includes(tag) ? pick(CITIES, R) : undefined,
    };
  });
}

/** 用户在发布弹窗里新建的笔记 */
export function createNote(title: string, body: string, style: number, serial: number): Note {
  const [a, b] = PALETTES[serial % PALETTES.length];
  return {
    id: `u${serial}`,
    title,
    body: body.trim() || '记录一下此刻的心情。',
    cover: cover(style, 600, 800, a, b, 9000 + serial),
    ratio: 3 / 4,
    author: ME,
    likes: 0,
    tags: ['我的'],
  };
}

/** 详情页的 mock 评论 */
export function commentsFor(note: Note): Comment[] {
  const R = seeded(note.title.length * 31 + note.likes);
  const count = 3 + Math.floor(R() * 3);
  return Array.from({ length: count }, (_, i) => ({
    id: `${note.id}-c${i}`,
    author: authorAt(Math.floor(R() * AUTHORS.length) + i),
    text: COMMENT_TEXTS[(i + Math.floor(R() * COMMENT_TEXTS.length)) % COMMENT_TEXTS.length],
    time: COMMENT_TIMES[i % COMMENT_TIMES.length],
  }));
}
