export interface FeedItem {
  id: string;
  title: string;
  image: string;
  width: number;
  height: number;
  category: string;
  author: string;
  avatarText: string;
  avatarColor: string;
  likes: number;
}

export interface ImageOption {
  file: string;
  url: string;
  width: number;
  height: number;
  theme: string;
}
