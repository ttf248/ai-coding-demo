import { useState } from "react";
import { DEFAULT_IMAGE } from "../mock/notes";

interface Props {
  src: string;
  alt: string;
  /** 宽 / 高，用于在图片加载前预留位置，避免瀑布流跳动 */
  aspect: number;
}

/** 图片加载失败时回退到默认图 */
export function LazyImage({ src, alt, aspect }: Props) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  return (
    <div className="relative w-full overflow-hidden bg-neutral-100" style={{ aspectRatio: String(aspect) }}>
      <img
        src={failed ? DEFAULT_IMAGE : src}
        alt={alt}
        loading="lazy"
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => {
          setFailed(true);
          setLoaded(true);
        }}
        className={`h-full w-full object-cover transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"}`}
      />
      {!loaded && <span className="absolute inset-0 animate-pulse bg-neutral-200/60" aria-hidden="true" />}
    </div>
  );
}
