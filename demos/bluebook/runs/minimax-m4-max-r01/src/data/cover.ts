// 本地生成的 SVG 封面与头像：不依赖外网，离线也能完整预览。
// 每张封面由风格、尺寸、配色和随机种子决定，mock 数据因此拥有不同高度的图片。

type RGB = [number, number, number];

const parse = (hex: string): RGB => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

const toHex = (rgb: RGB): string =>
  `#${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;

/** 在两个颜色之间插值，t 为 0 时返回 a，1 时返回 b */
export function mix(a: string, b: string, t: number): string {
  const from = parse(a);
  const to = parse(b);
  return toHex([0, 1, 2].map((i) => from[i] + (to[i] - from[i]) * t) as RGB);
}

const r1 = (n: number): number => Math.round(n * 10) / 10;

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

export const PALETTES: Array<[string, string]> = [
  ['#ffd9c7', '#ff9a8b'],
  ['#c9e7ff', '#8fc3ff'],
  ['#d8f5d0', '#8fd694'],
  ['#fff1b8', '#ffc66b'],
  ['#e6dcff', '#b39dff'],
  ['#ffd6e8', '#ff8fb8'],
  ['#d5f5f5', '#7fd6d6'],
  ['#ffe5d0', '#ffb07a'],
  ['#e8ecf5', '#a9b8d6'],
  ['#fdf0d5', '#f4a261'],
];

export const AVATAR_COLORS = [
  '#ff8a80',
  '#4fc3f7',
  '#81c784',
  '#ffb74d',
  '#9575cd',
  '#f06292',
  '#4db6ac',
  '#ff8a65',
];

const svgUri = (svg: string): string =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace(/\s+/g, ' ').trim())}`;

function sun(w: number, h: number, R: () => number, opacity = 0.85): string {
  return `<circle cx="${r1(w * (0.22 + R() * 0.56))}" cy="${r1(h * (0.2 + R() * 0.12))}" r="${r1(w * 0.1)}" fill="#fff" opacity="${opacity}"/>`;
}

/** 十种封面风格 */
function draw(style: number, w: number, h: number, a: string, b: string, R: () => number): string {
  switch (style % 10) {
    case 0: {
      // 群山
      const layers = [0.55, 0.7, 0.85].map((base, i) => {
        const peaks = 4 + Math.floor(R() * 3);
        let d = `M0,${h} L0,${r1(h * base)}`;
        for (let k = 1; k <= peaks; k++) d += ` L${r1((w * k) / peaks)},${r1(h * (base - R() * 0.16 + 0.05))}`;
        d += ` L${w},${h} Z`;
        return `<path d="${d}" fill="${mix(b, '#2b3a55', 0.2 + i * 0.22)}" opacity="${0.6 + i * 0.18}"/>`;
      });
      return sun(w, h, R) + layers.join('');
    }
    case 1: {
      // 海浪
      const waves = [0.5, 0.62, 0.74, 0.86].map((base, i) => {
        const y = h * base;
        const amp = h * 0.035;
        const seg = 4;
        let d = `M0,${r1(y)}`;
        for (let k = 0; k < seg; k++) {
          const x0 = (w * k) / seg;
          const x1 = (w * (k + 1)) / seg;
          d += ` C${r1(x0 + (w / seg) * 0.3)},${r1(y - amp)} ${r1(x0 + (w / seg) * 0.7)},${r1(y + amp)} ${r1(x1)},${r1(y)}`;
        }
        d += ` L${w},${h} L0,${h} Z`;
        return `<path d="${d}" fill="${mix(b, '#1f6f8b', 0.18 + i * 0.18)}" opacity="${0.62 + i * 0.12}"/>`;
      });
      return sun(w, h, R) + waves.join('');
    }
    case 2: {
      // 城市天际线
      const parts: string[] = [
        `<circle cx="${r1(w * 0.76)}" cy="${r1(h * 0.2)}" r="${r1(w * 0.07)}" fill="#fff" opacity=".9"/>`,
      ];
      let x = -w * 0.02;
      while (x < w) {
        const bw = w * (0.07 + R() * 0.09);
        const bh = h * (0.2 + R() * 0.4);
        parts.push(
          `<rect x="${r1(x)}" y="${r1(h - bh)}" width="${r1(bw)}" height="${r1(bh)}" fill="${mix(b, '#1b2a41', 0.35 + R() * 0.45)}"/>`,
        );
        for (let wy = h - bh + 10; wy < h - 12; wy += 18) {
          for (let wx = x + 6; wx < x + bw - 8; wx += 14) {
            if (R() > 0.55) parts.push(`<rect x="${r1(wx)}" y="${r1(wy)}" width="6" height="8" fill="#fff" opacity=".7"/>`);
          }
        }
        x += bw + w * 0.008;
      }
      return parts.join('');
    }
    case 3: {
      // 渐变圆斑
      return [0, 1, 2, 3]
        .map(
          (i) =>
            `<circle cx="${r1(w * R())}" cy="${r1(h * R())}" r="${r1(w * (0.14 + R() * 0.2))}" fill="${i % 2 ? '#fff' : mix(a, '#fe2c55', 0.18)}" opacity="${r1(0.35 + R() * 0.3)}"/>`,
        )
        .join('');
    }
    case 4: {
      // 森林
      const parts: string[] = [`<rect y="${r1(h * 0.78)}" width="${w}" height="${r1(h * 0.22)}" fill="${mix(b, '#2f5d3a', 0.45)}"/>`];
      for (let i = 0; i < 9; i++) {
        const tx = w * (0.05 + i * 0.105 + R() * 0.04);
        const th = h * (0.2 + R() * 0.22);
        const tw = w * 0.09;
        const base = h * 0.8;
        parts.push(
          `<rect x="${r1(tx - 2)}" y="${r1(base - 8)}" width="4" height="12" fill="#6b4f3a"/>`,
          `<path d="M${r1(tx)},${r1(base - th)} L${r1(tx + tw / 2)},${r1(base)} L${r1(tx - tw / 2)},${r1(base)} Z" fill="${mix(b, '#2f5d3a', 0.25 + R() * 0.4)}"/>`,
        );
      }
      return sun(w, h, R, 0.7) + parts.join('');
    }
    case 5: {
      // 沙丘
      return [0.55, 0.68, 0.82]
        .map((base, i) => {
          const y = h * base;
          return `<path d="M0,${r1(y)} C${r1(w * 0.3)},${r1(y - h * 0.12)} ${r1(w * 0.6)},${r1(y + h * 0.08)} ${w},${r1(y - h * 0.04)} L${w},${h} L0,${h} Z" fill="${mix(b, '#c97b3a', 0.2 + i * 0.2)}" opacity="${r1(0.7 + i * 0.15)}"/>`;
        })
        .join('');
    }
    case 6: {
      // 餐盘
      const cx = w / 2;
      const cy = h / 2;
      const pr = Math.min(w, h) * 0.34;
      const food = ['#ff9f43', '#ee5253', '#48dbfb', '#1dd1a1', '#feca57', '#ff6b81'];
      const parts: string[] = [
        `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(pr)}" fill="#fff" opacity=".92"/>`,
        `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(pr * 0.8)}" fill="${mix(a, '#fff', 0.4)}"/>`,
      ];
      for (let i = 0; i < 8; i++) {
        const ang = R() * Math.PI * 2;
        const dist = pr * 0.5 * R();
        parts.push(
          `<circle cx="${r1(cx + Math.cos(ang) * dist)}" cy="${r1(cy + Math.sin(ang) * dist)}" r="${r1(pr * (0.1 + R() * 0.1))}" fill="${food[Math.floor(R() * food.length)]}" opacity=".9"/>`,
        );
      }
      return parts.join('');
    }
    case 7: {
      // 星空
      const parts: string[] = [];
      for (let i = 0; i < 46; i++) {
        parts.push(
          `<circle cx="${r1(w * R())}" cy="${r1(h * 0.8 * R())}" r="${r1(0.8 + R() * 2.2)}" fill="#fff" opacity="${r1(0.4 + R() * 0.6)}"/>`,
        );
      }
      parts.push(
        `<circle cx="${r1(w * 0.72)}" cy="${r1(h * 0.24)}" r="${r1(w * 0.11)}" fill="#fdf3c7"/>`,
        `<circle cx="${r1(w * 0.765)}" cy="${r1(h * 0.215)}" r="${r1(w * 0.1)}" fill="#252a57"/>`,
        `<path d="M0,${h} L0,${r1(h * 0.8)} L${r1(w * 0.25)},${r1(h * 0.62)} L${r1(w * 0.5)},${r1(h * 0.78)} L${r1(w * 0.75)},${r1(h * 0.58)} L${w},${r1(h * 0.74)} L${w},${h} Z" fill="#12142e"/>`,
      );
      return parts.join('');
    }
    case 8: {
      // 网格
      const parts: string[] = [];
      for (let x = 0; x <= w; x += w / 8) parts.push(`<line x1="${r1(x)}" y1="0" x2="${r1(x)}" y2="${h}" stroke="#fff" stroke-opacity=".35"/>`);
      for (let y = 0; y <= h; y += w / 8) parts.push(`<line x1="0" y1="${r1(y)}" x2="${w}" y2="${r1(y)}" stroke="#fff" stroke-opacity=".35"/>`);
      const fills = ['#fe2c55', '#fff', '#333', '#fe2c55', '#fff'];
      for (let i = 0; i < 5; i++) {
        const size = w * (0.12 + R() * 0.16);
        const x = w * (0.08 + R() * 0.7);
        const y = h * (0.08 + R() * 0.7);
        parts.push(
          i % 2
            ? `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(size / 2)}" fill="${fills[i]}" opacity=".8"/>`
            : `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(size)}" height="${r1(size)}" rx="${r1(size * 0.18)}" fill="${fills[i]}" opacity=".8"/>`,
        );
      }
      return parts.join('');
    }
    default: {
      // 花瓣
      const colors = ['#ff8fb8', '#fff', '#ffd166', '#c4a7ff'];
      const parts: string[] = [];
      for (let i = 0; i < 6; i++) {
        const fx = w * (0.12 + R() * 0.76);
        const fy = h * (0.12 + R() * 0.76);
        const r = w * (0.06 + R() * 0.05);
        const color = colors[Math.floor(R() * colors.length)];
        for (let k = 0; k < 5; k++) {
          parts.push(
            `<ellipse cx="0" cy="${r1(-r * 0.55)}" rx="${r1(r * 0.32)}" ry="${r1(r * 0.5)}" fill="${color}" opacity=".9" transform="translate(${r1(fx)} ${r1(fy)}) rotate(${k * 72})"/>`,
          );
        }
        parts.push(`<circle cx="${r1(fx)}" cy="${r1(fy)}" r="${r1(r * 0.22)}" fill="#ffb300"/>`);
      }
      return parts.join('');
    }
  }
}

export const COVER_STYLES = [
  { id: 0, name: '群山' },
  { id: 1, name: '海浪' },
  { id: 2, name: '城市' },
  { id: 3, name: '圆斑' },
  { id: 4, name: '森林' },
  { id: 5, name: '沙丘' },
  { id: 6, name: '餐盘' },
  { id: 7, name: '星空' },
  { id: 8, name: '网格' },
  { id: 9, name: '花瓣' },
];

/** 生成一张封面，返回可直接用于 <img src> 的 data URI */
export function cover(style: number, w: number, h: number, a: string, b: string, seed: number): string {
  const night = style % 10 === 7;
  const from = night ? '#1b1f4b' : a;
  const to = night ? '#4b2d73' : b;
  const bg = `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/>`;
  const body = draw(style, w, h, a, b, seeded(seed));
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${bg}${body}</svg>`);
}

/** 圆形文字头像 */
export function avatar(name: string, color: string): string {
  return svgUri(
    `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48"><rect width="48" height="48" rx="24" fill="${color}"/><text x="24" y="24" dy=".36em" text-anchor="middle" font-size="22" font-family="sans-serif" fill="#fff">${name.slice(0, 1)}</text></svg>`,
  );
}

/** 图片加载失败时显示的默认图 */
export const DEFAULT_IMAGE = svgUri(
  `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><rect width="600" height="600" fill="#f0f0f0"/><g fill="none" stroke="#c0c0c0" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"><rect x="190" y="170" width="220" height="170" rx="18"/><circle cx="255" cy="225" r="20"/><path d="M200 320l60-60 50 45 40-35 50 50"/></g><text x="300" y="410" text-anchor="middle" font-size="30" font-family="sans-serif" fill="#999">图片加载失败</text></svg>`,
);

/** 故意损坏的图片地址：解码失败会触发 <img> 的 error 事件，用来验证默认图 */
export const BROKEN_IMAGE = 'data:image/png;base64,broken';
