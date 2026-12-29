import type { ProjectInfo } from "@/domain/projects";

export const palette = [
  "#6486d6",
  "#45aa85",
  "#9c7ad6",
  "#daa442",
  "#e99168",
  "#5ca7c3",
  "#d67e9e",
  "#cb564a",
  "#7f9d48",
  "#94715f",
  "#718196",
] as const;

// Keys are stable wire identifiers. Match distinctive subjects before broad
// terms, e.g. "genetic data" is more specific than "data".
const [
  blue,
  green,
  violet,
  gold,
  orange,
  cyan,
  pink,
  red,
  olive,
  brown,
  slate,
] = palette;
const suggestions = [
  [
    "dna",
    green,
    /\b(genetics?|genomics?|dna|evolutionary|mutators?)\b|遗传|遺傳|基因|进化|演化/,
  ],
  [
    "gamepad-2",
    cyan,
    /\b(games?|gaming|gameplay|esports?)\b|游戏|遊戲|电竞|電競/,
  ],
  [
    "clapperboard",
    violet,
    /\b(videos?|films?|movies?|cinema|animation|footage)\b|视频|影片|視訊|电影|電影|动画|動畫/,
  ],
  [
    "audio-lines",
    orange,
    /\b(audio|speech|voice|sound|music|podcasts?|asr|tts)\b|音频|音訊|语音|語音|音乐|音樂/,
  ],
  [
    "shield-check",
    pink,
    /\b(security|safety|privacy|defense|defence|(?:auto)?elicit(?:ation)?|red teaming)\b|安全|隐私|隱私|防护|防護/,
  ],
  [
    "blocks",
    gold,
    /\b(harness|plugins?|extensions?|modules?|frameworks?|sdk)\b|框架|模块|模組|插件|外掛/,
  ],
  [
    "database",
    blue,
    /\b(data|datasets?|databases?|sql|audit|etl|storage)\b|数据|資料|审计|審計|存储|儲存/,
  ],
  [
    "bot",
    cyan,
    /\b(robots?|robotics|bots?|agents?|embodied|vla)\b|机器人|機器人|智能体|智能體|具身/,
  ],
  [
    "cpu",
    slate,
    /\b(gpus?|cpus?|cuda|hardware|inference|latency|kernels?)\b|硬件|硬體|算力|推理|芯片|晶片/,
  ],
  [
    "network",
    cyan,
    /\b(networks?|infra|infrastructure|distributed|servers?|cloud|kubernetes)\b|网络|網路|分布式|分散式|集群|叢集/,
  ],
  [
    "flask-conical",
    green,
    /\b(experiments?|labs?|research|ablation|trials?)\b|实验|實驗|研究|消融/,
  ],
  [
    "chart-column",
    gold,
    /\b(metrics?|evals?|evaluation|analytics|benchmarks?|statistics)\b|评估|評估|评测|評測|分析|指标|指標/,
  ],
  [
    "file-text",
    blue,
    /\b(papers?|manuscripts?|thesis|reports?|writing|docs?|iclr|icml|neurips|cvpr)\b|论文|論文|报告|報告|文档|文件|投稿/,
  ],
  [
    "graduation-cap",
    violet,
    /\b(courses?|university|school|teaching|class)\b|课程|課程|教学|教學|毕业|畢業/,
  ],
  [
    "book-open",
    brown,
    /\b(reading|books?|notes?|literature|survey|wiki)\b|阅读|閱讀|笔记|筆記|文献|文獻|调研|調研/,
  ],
  [
    "palette",
    pink,
    /\b(design|art|ui|ux|visual|images?|photos?)\b|设计|設計|美术|美術|视觉|視覺|图像|影像/,
  ],
  [
    "pen-tool",
    violet,
    /\b(sketch|illustration|drawing|diagrams?)\b|插画|插畫|绘图|繪圖/,
  ],
  [
    "rocket",
    red,
    /\b(release|launch|deploy|deployment|startup)\b|发布|發佈|發布|上线|上線|部署/,
  ],
  [
    "globe",
    cyan,
    /\b(web|website|site|travel|international|i18n)\b|网站|網站|网页|網頁|旅行/,
  ],
  [
    "briefcase",
    brown,
    /\b(work|career|jobs?|business|clients?)\b|工作|职业|職涯|求职|求職|客户|客戶/,
  ],
  [
    "star",
    gold,
    /\b(favorites?|favourites?|starred|wishlist)\b|收藏|心愿|心願/,
  ],
  [
    "brain-circuit",
    violet,
    /\b(ai|ml|rl|llms?|models?|worldmodel|training|learning|transformers?)\b|模型|训练|訓練|学习|學習|神经|神經/,
  ],
  [
    "code-xml",
    olive,
    /\b(code|engineering|api|programming|development|tools?|backend|frontend|cli)\b|代码|程式|开发|開發|工程|工具/,
  ],
] as const;

export type IconKey = "folder" | (typeof suggestions)[number][0];
export const iconKeys: IconKey[] = [
  ...suggestions.map(([key]) => key),
  "folder",
];
type Appearance = Pick<ProjectInfo, "icon" | "color">;
export type ProjectLabel = Appearance & Pick<ProjectInfo, "name">;
export function isIcon(value: string): value is IconKey {
  return iconKeys.some((k) => k === value);
}
export function isColor(value: string) {
  return /^#[0-9a-f]{6}$/i.test(value);
}

export function resolveMark({ name, icon = "", color = "" }: ProjectLabel) {
  const text = name
    .normalize("NFKC")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  const matched = suggestions.find(([, , pattern]) => pattern.test(text));
  // New projects have no ID yet. Keep the preview stable after creation.
  let index = 0;
  if (!matched)
    for (const ch of text)
      index = (index * 31 + ch.codePointAt(0)!) % palette.length;
  const autoIcon: IconKey = matched?.[0] ?? "folder";
  const autoColor = matched?.[1] ?? palette[index] ?? slate;
  return {
    icon: isIcon(icon) ? icon : autoIcon,
    color: isColor(color) ? color : autoColor,
    autoIcon,
    autoColor,
  };
}
