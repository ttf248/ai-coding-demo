/**
 * 忽略规则。
 *
 * 模式使用基础通配符：
 * - `*`  匹配除 "/" 之外的任意字符序列
 * - `?`  匹配单个非 "/" 字符
 * - `**` 匹配任意字符（可跨越 "/"）
 *
 * 匹配对象：
 * - 模式不含 "/" 时，匹配任意一级的文件名或目录名（目录命中后其下内容全部忽略）。
 * - 模式含 "/" 时，匹配相对根目录的完整路径。
 * - 模式以 "/" 结尾时只匹配目录。
 */
export function compileIgnore(patterns) {
  const rules = patterns.map((pattern) => {
    const directoryOnly = pattern.endsWith("/");
    const body = directoryOnly ? pattern.slice(0, -1) : pattern;
    let source = "";
    for (let index = 0; index < body.length; index++) {
      const character = body[index];
      if (character === "*") {
        if (body[index + 1] === "*") {
          source += ".*";
          index++;
        } else {
          source += "[^/]*";
        }
      } else if (character === "?") {
        source += "[^/]";
      } else {
        source += character.replace(/[.+^${}()|[\]\\]/g, "\\$&");
      }
    }
    return { regex: new RegExp(`^${source}$`), directoryOnly, hasSlash: body.includes("/") };
  });

  return function isIgnored(relativePath, isDirectory) {
    if (rules.length === 0) return false;
    const segments = relativePath.split("/");
    const basename = segments[segments.length - 1];
    return rules.some((rule) => {
      if (rule.directoryOnly && !isDirectory) return false;
      if (rule.hasSlash) return rule.regex.test(relativePath);
      return rule.regex.test(basename) || segments.some((segment) => rule.regex.test(segment));
    });
  };
}
