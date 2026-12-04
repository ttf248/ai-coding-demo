import { useEffect, useState } from 'react';
import LazyLoad from 'react-lazyload';
import { DEFAULT_IMAGE } from '../data/cover';
import { clsx } from '../utils';

interface Props {
  src: string;
  alt: string;
  /** 宽高比（宽 / 高），图片加载前就按这个比例占位，避免瀑布流跳动 */
  ratio: number;
  /** 详情页的大图直接加载，不走懒加载 */
  eager?: boolean;
}

export function LazyImage({ src, alt, ratio, eager = false }: Props) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [src]);

  const img = (
    <img
      src={failed ? DEFAULT_IMAGE : src}
      alt={alt}
      decoding="async"
      onLoad={() => setLoaded(true)}
      onError={() => setFailed(true)}
      data-testid={failed ? 'image-fallback' : 'image'}
      className={clsx('w-full h-full object-cover transition-opacity duration-300', loaded ? 'opacity-100' : 'opacity-0')}
    />
  );

  return (
    <div className="relative w-full overflow-hidden bg-[#f0f0f0]" style={{ aspectRatio: String(ratio) }}>
      {eager ? (
        img
      ) : (
        <LazyLoad offset={300} once placeholder={<div className="absolute inset-0 animate-pulse bg-[#ececec]" />}>
          {img}
        </LazyLoad>
      )}
    </div>
  );
}
