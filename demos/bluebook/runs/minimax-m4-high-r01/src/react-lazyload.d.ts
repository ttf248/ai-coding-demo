declare module "react-lazyload" {
  import type { ComponentType, ReactNode } from "react";
  interface LazyLoadProps {
    height?: number | string;
    offset?: number | [number, number];
    once?: boolean;
    placeholder?: ReactNode;
    debounce?: number | boolean;
    throttle?: number | boolean;
    className?: string;
    children?: ReactNode;
  }
  const LazyLoad: ComponentType<LazyLoadProps>;
  export default LazyLoad;
}
