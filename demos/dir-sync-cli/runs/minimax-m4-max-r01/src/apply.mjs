import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { saveBaseline } from "./state.mjs";

const resolve = (root, relative) => path.join(root, ...relative.split("/"));

/**
 * 执行计划并写入新的基线。
 *
 * - 复制：先写到目标目录内的临时文件再 rename，读者永远看不到半截文件；
 *   目标父目录自动创建。
 * - 删除：只删除文件，不删除目录。
 * - 所有动作完成后一次性原子写入基线。若中途失败，基线保持旧值，
 *   下次运行会把已复制的文件再次视为单侧变更（至多重做一次复制，不会丢数据）。
 *
 * @param {object} plan createPlan 的返回值
 * @param {{ leftDir: string, rightDir: string, stateFile: string }} options
 */
export async function applyPlan(plan, { leftDir, rightDir, stateFile }) {
  for (const action of plan.actions) {
    if (action.type === "copy") {
      const source = resolve(action.from === "left" ? leftDir : rightDir, action.source ?? action.path);
      const target = resolve(action.to === "left" ? leftDir : rightDir, action.path);
      await fs.mkdir(path.dirname(target), { recursive: true });
      const temporary = `${target}.${process.pid}.${randomUUID()}.tmp`;
      try {
        await fs.copyFile(source, temporary);
        await fs.rename(temporary, target);
      } catch (error) {
        await fs.rm(temporary, { force: true });
        throw error;
      }
    } else if (action.type === "delete") {
      const target = resolve(action.side === "left" ? leftDir : rightDir, action.path);
      await fs.rm(target, { force: true });
    }
  }
  await saveBaseline(stateFile, plan.nextBaseline);
}
