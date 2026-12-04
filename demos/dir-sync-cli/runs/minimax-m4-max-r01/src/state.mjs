import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

/**
 * 读取基线清单。文件不存在表示首次同步，返回 null。
 * 文件存在但无法解析时抛出错误：宁可停下，也不把损坏的基线当成"首次同步"而覆盖用户文件。
 *
 * @param {string} stateFile
 * @returns {Promise<Map<string, { sha256: string, size?: number }>|null>}
 */
export async function loadBaseline(stateFile) {
  let text;
  try {
    text = await fs.readFile(stateFile, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw new Error(`Cannot read state file '${stateFile}': ${error.message}`);
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch (error) {
    throw new Error(`State file '${stateFile}' is not valid JSON: ${error.message}`);
  }
  if (!data || data.version !== 1 || typeof data.files !== "object" || data.files === null) {
    throw new Error(`State file '${stateFile}' has an unsupported format`);
  }

  const files = new Map();
  for (const [relative, entry] of Object.entries(data.files)) {
    if (typeof entry === "string") files.set(relative, { sha256: entry });
    else if (entry && typeof entry.sha256 === "string") files.set(relative, { sha256: entry.sha256, size: entry.size });
    else throw new Error(`State file '${stateFile}' has an invalid entry for '${relative}'`);
  }
  return files;
}

/**
 * 原子写入基线清单：自动创建父目录，临时文件 + rename 替换。
 * @param {string} stateFile
 * @param {Map<string, { sha256: string, size?: number }>} files
 */
export async function saveBaseline(stateFile, files) {
  await fs.mkdir(path.dirname(path.resolve(stateFile)), { recursive: true });
  const sorted = [...files.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const data = {
    version: 1,
    algorithm: "sha256",
    updatedAt: new Date().toISOString(),
    files: Object.fromEntries(sorted.map(([relative, entry]) => [relative, { sha256: entry.sha256, size: entry.size }])),
  };
  const temporary = `${stateFile}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(temporary, `${JSON.stringify(data, null, 2)}\n`, "utf8");
    await fs.rename(temporary, stateFile);
  } catch (error) {
    await fs.rm(temporary, { force: true });
    throw error;
  }
}
