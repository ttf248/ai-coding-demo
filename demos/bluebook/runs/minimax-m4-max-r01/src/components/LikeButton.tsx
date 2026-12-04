import { useState } from 'react';
import { clsx, formatCount } from '../utils';
import { HeartIcon } from './icons';

interface Props {
  liked: boolean;
  count: number;
  onClick: () => void;
  size?: 'sm' | 'lg';
}

/** 点赞按钮：点击后红心放大再缩小（每次点击都重新播放动画） */
export function LikeButton({ liked, count, onClick, size = 'sm' }: Props) {
  const [burst, setBurst] = useState(0);
  const large = size === 'lg';
  return (
    <button
      type="button"
      data-testid="like-button"
      aria-pressed={liked}
      aria-label={liked ? '取消点赞' : '点赞'}
      onClick={() => {
        setBurst((n) => n + 1);
        onClick();
      }}
      className={clsx(
        'flex items-center gap-1 rounded-full transition-colors',
        large ? 'px-2 h-9 text-[14px]' : 'h-6 text-[12px]',
        liked ? 'text-brand' : 'text-[#666] hover:text-brand',
      )}
    >
      {/* key 变化会让元素重新挂载，动画随之重播 */}
      <span key={burst} data-testid="like-heart" className={clsx('inline-flex', burst > 0 && 'animate-heart-pop')}>
        <HeartIcon filled={liked} className={large ? 'w-6 h-6' : 'w-4 h-4'} />
      </span>
      <span data-testid="like-count">{formatCount(count)}</span>
    </button>
  );
}
