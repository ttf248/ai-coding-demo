export interface Author {
  name: string;
  avatar: string;
}

export interface Note {
  id: string;
  title: string;
  body: string;
  /** 封面图片地址 */
  cover: string;
  /** 宽高比（宽 / 高），用于瀑布流分配列和占位 */
  ratio: number;
  author: Author;
  likes: number;
  tags: string[];
  location?: string;
}

export interface Comment {
  id: string;
  author: Author;
  text: string;
  time: string;
}
