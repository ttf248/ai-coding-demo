import fs from "node:fs";
import { parseArgs } from "node:util";
import {
  readJSON,
  writeJSON,
  write,
  resolveLocal,
  hash,
  loadCatalog,
} from "./lib.mjs";
const { values } = parseArgs({
  options: {
    "allow-archived": { type: "boolean" },
    ...Object.fromEntries(
      ["topic", "title", "model", "effort", "type", "prompt"].map((k) => [
        k,
        { type: "string" },
      ]),
    ),
  },
});
const {
  topic,
  title,
  model = "unknown",
  effort = "unknown",
  type = "single-html",
  prompt,
} = values;
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
if (
  !slug.test(topic || "") ||
  !title ||
  !slug.test(model) ||
  !slug.test(effort)
)
  throw Error(
    'Usage: npm run new:demo -- --topic topic-slug --title "Title" [--model model-slug --effort high --type single-html --prompt v1]',
  );
if (
  ![
    "single-html",
    "prototype",
    "app",
    "fullstack",
    "backend",
    "cli",
    "library",
    "refactor",
    "prompt",
    "other",
  ].includes(type)
)
  throw Error("Unknown type");
const catalog = loadCatalog();
if (
  catalog.topics.find((t) => t.id === topic)?.testingStatus === "archived" &&
  !values["allow-archived"]
)
  throw Error(
    "This topic is archived and excluded from future testing. Restore it first, or explicitly use --allow-archived for a one-off run.",
  );
if (!catalog.models.some((m) => m.id === model))
  throw Error("Register model in catalog/models.json first.");
const base = `demos/${topic}`;
if (
  prompt &&
  !catalog.prompts.some((p) => p.topicId === topic && p.id === prompt)
)
  throw Error("Requested prompt does not exist");
if (!fs.existsSync(resolveLocal(`${base}/topic.json`)))
  writeJSON(`${base}/topic.json`, {
    schemaVersion: 1,
    id: topic,
    title,
    description: "待补充",
    category:
      type === "fullstack"
        ? "fullstack"
        : type === "backend"
          ? "backend"
          : type === "cli"
            ? "cli"
            : type === "library"
              ? "systems"
              : type === "refactor"
                ? "debug-refactor"
                : type === "prompt"
                  ? "prompt"
                  : "frontend",
    tags: [],
  });
let n = 1;
while (
  fs.existsSync(
    resolveLocal(
      `${base}/runs/${model}-${effort}-r${String(n).padStart(2, "0")}`,
    ),
  )
)
  n++;
const runId = `${model}-${effort}-r${String(n).padStart(2, "0")}`,
  dir = `${base}/runs/${runId}`,
  id = `${topic}--${runId}`;
let pId = prompt;
if (!pId) {
  let v = 1;
  while (fs.existsSync(resolveLocal(`${base}/prompts/v${v}`))) v++;
  pId = `v${v}`;
  write(`${base}/prompts/${pId}/prompt.md`, "待填写任务正文");
  writeJSON(`${base}/prompts/${pId}/prompt.json`, {
    schemaVersion: 1,
    id: pId,
    topicId: topic,
    title: `任务正文 ${pId}`,
    previousId: null,
    source: `${dir}/prompt.md`,
    extraction: "待记录正文与原始输入的关系",
    hash: hash("待填写任务正文"),
  });
}
write(`${dir}/prompt.md`, "待填写完整原始输入");
write(
  `${dir}/Readme.md`,
  `# ${title}\n\n## 原始提示词\n\n见 [完整原始输入](prompt.md)。\n\n## 运行与复盘\n\n待补充运行方式、入口和验证记录。\n`,
);
writeJSON(`${dir}/run.json`, {
  schemaVersion: 1,
  id,
  runId,
  topicId: topic,
  promptId: pId,
  title,
  modelId: model,
  effort,
  date: new Date().toISOString().slice(0, 10),
  description: "待补充",
  type,
  status: "draft",
  stack: [],
  tags: [],
  input: {
    file: "prompt.md",
    hash: hash("待填写完整原始输入"),
    completeness: "unknown",
    notes: "待补充",
  },
  environment: { tool: null, notes: "未记录" },
  changes:
    values["allow-archived"] &&
    catalog.topics.find((t) => t.id === topic)?.testingStatus === "archived"
      ? ["显式追加已归档主题实验；主题归档状态保持不变。"]
      : [],
  preview: {
    kind: "none",
    pages: [],
    defaultPage: null,
    network: "unknown",
    embed: false,
    externalUrl: null,
  },
  build: null,
  links: [],
});
const existingTopic = catalog.topics.find((t) => t.id === topic);
if (existingTopic?.harness?.starter) {
  const starterSource = resolveLocal(existingTopic.harness.starter);
  const starterDest = resolveLocal(`${dir}/workspace`);
  if (fs.existsSync(starterSource) && !fs.existsSync(starterDest)) {
    fs.cpSync(starterSource, starterDest, { recursive: true });
    console.log(`Copied starter repository to ${dir}/workspace.`);
  }
}
console.log(
  existingTopic?.evaluationLocation === "main"
    ? `Created ${dir}. Save the complete input and server.mjs as a draft, update the input hash, generate and validate. Evaluation runs only on main.`
    : existingTopic?.evaluationTrack === "engineering"
    ? `Created ${dir} (engineering track). Fill prompt and implementation, then run npm run eval:demo -- ${id} --write-run, generate and validate.`
    : `Created ${dir}. Fill prompt and metadata, calculate input hash with node, then generate and validate. Drafts have no preview by default.`,
);
