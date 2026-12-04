/** 拼接 className，过滤掉 false / null / undefined */
export const clsx = (...parts: Array<string | false | null | undefined>): string => parts.filter(Boolean).join(' ');

/** 1234 → "1234"，12345 → "1.2万" */
export function formatCount(n: number): string {
  return n >= 10000 ? `${(n / 10000).toFixed(1).replace(/\.0$/, '')}万` : String(n);
}
