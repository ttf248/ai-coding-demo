export interface Note {
  id: string;
  title: string;
  author: string;
  /** 文字头像底色 */
  avatarColor: string;
  likes: number;
  liked: boolean;
  /** 图片地址 */
  image: string;
  /** 图片宽高比（宽 / 高），用于瀑布流预留高度 */
  aspect: number;
}
