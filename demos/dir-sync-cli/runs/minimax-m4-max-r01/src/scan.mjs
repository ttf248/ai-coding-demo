import fs from "node:fs/promises";
import { createReadStream } from "node:fs";
import { createHash } from "node:crypto";

/**
 * 流式计算文件的 SHA-256，避免大文件一次性读入内存。
 * @param {string} filePath
 * @returns {Promise<string>} 十六进制摘要
 */
export async function hashFile(filePath) {
  const hash = createHash("sha256");
  await new Promise((resolve, reject) => {
    const stream = createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", resolve);
  });
  return hash.digest("hex");
}

/**
 * 递归扫描目录，返回 相对路径 -> { sha256, size }。
 * 相对路径统一使用 "/" 分隔。只处理普通文件；符号链接等特殊条目跳过并告警。
 * 被忽略的目录在进入前剪枝。
 *
 * @param {string} root
 * @param {(relativePath: string, isDirectory: boolean) => boolean} isIgnored
 * @param {{ onWarning?: (message: string) => void }} [options]
 * @returns {Promise<Map<string, { sha256: string, size: number }>>}
 */
export async function scanDirectory(root, isIgnored, { onWarning } = {}) {
  const files = new Map();

  const walk = async (relativeDir) => {
    const absoluteDir = relativeDir ? `${root}/${relativeDir}` : root;
    const entries = await fs.readdir(absoluteDir, { withFileTypes: true });
    for (const entry of entries) {
      const relative = relativeDir ? `${relativeDir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (isIgnored(relative, true)) continue;
        await walk(relative);
      } else if (entry.isFile()) {
        if (isIgnored(relative, false)) continue;
        const absoluteFile = `${root}/${relative}`;
        const stat = await fs.stat(absoluteFile);
        files.set(relative, { sha256: await hashFile(absoluteFile), size: stat.size });
      } else {
        onWarning?.(`Skipping non-regular entry: ${relative}`);
      }
    }
  };

  await walk("");
  return files;
}
