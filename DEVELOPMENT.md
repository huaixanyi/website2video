# Website2Video 开发任务与验收流程

更新于 2026-12-17。T01 至 T05 已在本地实现。T05 已完成播放和信号检查，主观听音未确认。视觉模型按需开启。按当前安排暂缓远程部署，T09 和 T10 保留为最终交付任务。

## 1. 目标与约束

用户在浏览器输入公开网址，系统理解产品、组织故事、制作带音乐的发布视频，并提供预览和三个独立下载。评审会使用两个事先未知的网址，**每个任务从提交到可预览且三个文件均可下载必须少于 600 秒**，包括排队、重试与文件交付。

| 文件 | 必须满足 | 本项目默认值 |
|---|---|---|
| `video.mp4` | 1920×1080，20～30 秒，H.264，带音乐和动态画面 | 24 秒，30 fps，720 帧，AAC |
| `poster.png` | 1920×1080，能代表成片的静帧 | 优选有完整产品素材的稳定中间帧，必要时使用品牌帧 |
| `caption.txt` | 几句可直接用于社交平台的短文案 | UTF-8，产品介绍和网址 |

- 以 [README.md](README.md)、[AGENTS.md](AGENTS.md) 和 [CLAUDE.md](CLAUDE.md) 为准。保留规则文件，从本目录启动开发工具。
- 网站理解、叙事和合成逻辑自行实现。禁止搜索、参考、复制、安装或调用现成的网站、仓库或产品转宣传视频方案，包括模板、技能、提示词包、插件和托管服务。可使用通用库、通用模型 API 和 [随附音乐](assets/music/README.md)。
- 题目预计投入约 1.5 小时。持续记录实际时间、每次 API 用量和费用，总报销上限为 200 元人民币。优先保证完整交付和真实成片质量。
- 每完成一个可验证的改动就提交 Git，保留所有 AI 工具的完整协作记录。将关键决策、实际输出、发现的问题及修改结果写入 [NOTES.md](NOTES.md)。

## 2. 当前架构与数据流

```mermaid
flowchart LR
  Web[React 表单与播放器] --> API[Fastify]
  API --> DB[(SQLite 任务队列)]
  DB --> Worker[独立 Node 子进程]
  Worker --> Capture[Playwright 采集与 Sharp 取色]
  Capture --> Plan[内容筛选与音乐选择]
  Plan --> Canvas[Chromium Canvas 逐帧绘制]
  Canvas --> FF[FFmpeg 编码与混音]
  FF --> Probe[ffprobe 校验]
  Probe --> Files[任务输出目录]
  Canvas -->|PNG| Files
  Plan -->|TXT| Files
  Worker -->|进度与退出状态| API
  Files --> API
  API -->|轮询、预览与下载| Web
```

| 模块 | 入口 | 职责与边界 |
|---|---|---|
| Web | [main.tsx](apps/web/main.tsx)、[App.tsx](apps/web/App.tsx)、[components/Caption.tsx](apps/web/components/Caption.tsx)、[style.css](apps/web/style.css) | React、Vite、Tailwind、Motion。提交 URL，按地址栏 hash 恢复任务，轮询状态，播放与下载 |
| API 与队列 | [server.ts](apps/api/server.ts)、[routes.ts](apps/api/routes.ts)、[database.ts](apps/api/database.ts)、[queue.ts](apps/api/queue.ts) | Fastify 只监听本机，SQLite 保存状态，当前串行调度，每个子进程超时 540 秒 |
| 任务执行 | [worker.ts](apps/worker/worker.ts)、[pipeline.ts](apps/worker/pipeline.ts) | 串联采集和编码，向父进程发送帧进度 |
| 网站采集 | [capture.ts](packages/analyzer/capture.ts)、[interactions.ts](packages/analyzer/interactions.ts) | 校验 URL，提取可见标题、正文、链接、按钮和截图，计算色彩与明暗 |
| 产品理解与分镜 | [director.ts](packages/director/director.ts)、[timeline.ts](packages/director/timeline.ts)、[music.ts](packages/director/music.ts) | 按网页证据选择文案、素材、布局和音乐，验证镜头时间轴 |
| 场景与时间轴 | [film.ts](packages/renderer/film.ts)、[camera.ts](packages/renderer/camera.ts)、[transitions.ts](packages/renderer/transitions.ts)、[typography.ts](packages/renderer/typography.ts) | 根据帧号计算镜头、文字排版、缓动与节拍，绘制 Canvas |
| 输出 | [encode.ts](packages/encoder/encode.ts)、[delivery.ts](packages/encoder/delivery.ts) | 在本地渲染页加载素材，通过管道将 JPEG 帧送入 FFmpeg，输出 MP4、PNG、TXT，校验音视频流 |
| 文案与视觉分析 | [caption.ts](packages/intelligence/caption.ts)、[vision.ts](packages/intelligence/vision.ts) | 拼接社交文案，按配置调用视觉模型 |
| 公共定义 | [types.ts](packages/shared/types.ts)、[constants.ts](packages/shared/constants.ts) | 共享分镜、渲染类型及下载文件名 |
| 回归 | [smoke.mjs](scripts/smoke.mjs) | Chrome 提交任务、等待结果、点击下载、比对文件并实际播放 |

当前实现使用一个 TypeScript 工程。[vision.ts](packages/intelligence/vision.ts) 可在采集和分镜之间分析公开网页，默认走无密钥路径。远程存储尚未接入。

### API 与状态

| 请求 | 用途 |
|---|---|
| `POST /api/jobs` | JSON 请求体为 `{"url":"https://vuejs.org/"}`，成功返回 `id` |
| `GET /api/jobs/:id` | 返回 `id`、`url`、`state`、`progress` 和可空的 `error` |
| `GET /files/:id/:file` | 仅就绪任务可读取三个指定文件，视频同时用于预览 |

正常状态为 `queued → reading → rendering → ready`，运行失败进入 `failed`。服务重启会将中断任务重新排队。数据库位于 `out/jobs.sqlite`，前端构建位于 `out/web/`，结果位于 `out/<id>/`。保留任务数据时不要清空整个 `out/`。

## 3. 本地开发与复现

在仓库根目录执行。使用 Node.js 22.22、npm、支持 libx264 与 AAC 的 FFmpeg、ffprobe。采集使用 Playwright Chromium，回归脚本默认使用已安装的 Chrome。

```powershell
rtk proxy node --version
rtk proxy ffmpeg -version
rtk proxy ffprobe -version
rtk proxy npm.cmd ci
rtk proxy npx.cmd playwright install chromium
rtk proxy npm.cmd run build
rtk proxy npm.cmd start
```

打开 [本地应用](http://127.0.0.1:4173/)，输入公开网址，点击 Generate video。保留地址栏中的任务链接。前端或渲染代码改动后重新构建，服务端代码改动后重启服务。调试期间避免两个服务同时消费同一数据库。

在第二个终端运行浏览器回归。最后一条命令用已有任务 ID 替换占位符，可以跳过生成直接复测结果。

```powershell
rtk proxy npm.cmd test -- https://vuejs.org
rtk proxy npm.cmd test -- https://react.dev
rtk proxy node scripts/smoke.mjs "#<任务ID>"
```

## 4. 任务清单与依赖

勾选代表已具备对应基础能力，未勾选代表仍需实施或补测。P0 影响交付，P1 改善内容和体验，P2 为可选增强。每项完成后按第 5 节验证，更新本清单并提交。

### T01 · 本地闭环 · P0 · 已完成

- [x] 提交网址、持久化排队、异步执行、进度轮询及刷新恢复。
- [x] 提取真实页面内容和配色，按音乐节拍生成动画，输出三份文件。
- [x] 用 Vue 和 React 官网跑通 Chrome 播放、下载和文件检查。

验收依据见 [NOTES.md](NOTES.md)。已选样片分别耗时 58.17 秒和 107.06 秒，仅代表当前本机和测试站点。

### T02 · 采集与素材质量 · P0 · 依赖 T01 · 已完成

- [x] 过滤导航、部分弹窗、代码文件名、赞助商标题及含按钮的候选段落。
- [x] 在 `capture.ts` 建立素材清单。为每张图保存稳定 ID、截图范围、对应原文和页面位置，将每段文案关联到素材。
- [x] 对字体、图片、懒加载和布局稳定设置有上限的等待，检测空白截图、重复截图、遮挡及失效资源。
- [x] 将 Logo、主视觉、产品界面和功能局部分开排序。取色时考虑颜色出现频率与文字对比度。
- [x] 对登录墙、访问限制和无有效内容的页面提供明确失败原因，不绕过网站访问限制。

验收时检查深色、浅色、中文、长页和单屏页面的截图及原文对应关系。可用图片不足时简化分镜，禁止编造产品功能。

离线回归运行 `rtk proxy npm.cmd run test:capture`，需要本机 Playwright Chromium。页面检查见 [page-source.ts](packages/analyzer/page-source.ts)，像素分析见 [quality.ts](packages/analyzer/quality.ts)。任务内部素材在 `out/<id>/capture/manifest.json` 和同目录 JPEG 中，不对外提供下载。shots 通过 id 对应 assets。box 和 anchor 分别表示截图与原文在页面上的 CSS 像素坐标。rank 从 1 开始，按同类面积降序。frame 为真表示完整视口，局部裁图供后续分镜挑选。

### T03 · 产品理解与分镜 · P1 · 依赖 T02 · 已完成

- [x] 将内容选择从采集和绘制中抽出，建立 `director.ts`。输入素材清单，输出产品名、目标受众、核心价值、文案、音乐和有序镜头。
- [x] 每个镜头记录起止帧、画面类型、素材 ID、文案依据、裁切区域、运动和转场。校验时间连续、总帧数正确、素材存在、文字可读。
- [x] 根据网站决定叙事。工具类突出操作和收益，商品类突出外观与用途，内容类突出主题与阅读体验。结尾使用页面已有的行动号召或域名。
- [x] 文案只保留有依据的卖点，检查语言一致性和句子完整性，避免截断、重复标题或拼接按钮。

验收时对比两个不同类型的网站，逐镜说明为什么选择该画面和这句文案。移除品牌名称后仍能看出产品差异。

执行 `rtk proxy npm.cmd run test:director` 进行离线回归。每个新任务在编码前写入 `out/<id>/storyboard.json`。镜头采用左闭右开的帧区间，裁切坐标相对原始截图。通过 assetId 关联素材清单，evidence 保存文字出处，reason 记录选择依据。受众和站点类别为规则推断，仅用于规划。实测逐镜对比见 [NOTES.md](NOTES.md)。

### T04 · 可选多模态分析 · P2 · 依赖 T03 · 已完成

- [x] 在服务端封装通用模型接口，仅传必要的公开截图和文本。密钥放环境变量，仓库只保存变量名示例。
- [x] 将网页内容当作不可信数据。模型只能引用已有素材和原文，不执行网页指令，不接收模型生成的可执行代码。
- [x] 使用结构校验、调用超时、有限重试和费用记录。缺少密钥、超时、返回非法数据或费用超预算时回退到 T03 的规则结果。
- [x] 对同一网页比较两条路径的事实准确性、镜头相关性、耗时和成本，再决定是否默认启用。

验收时分别模拟无密钥、正常响应、错误素材 ID 和超时。模型不可用不能阻塞基础生成。

执行 `rtk proxy npm.cmd run test:vision` 可离线回归。参照 [.env.example](.env.example) 配置根目录 `.env`，每个新任务独立读取，进程环境优先。填写兼容 Chat Completions 的 `VISION_BASE_URL`（含 /v1）、`VISION_API_KEY` 和 `VISION_MODEL`。HTTP 仅在明确设置 `VISION_ALLOW_HTTP=true` 时可用，会明文传输请求。

| VISION_MODE | 是否调用模型 | 成片采用 |
|---|---|---|
| off（默认） | 否 | T03 |
| compare | 是 | T03，另存两份分镜供复核 |
| on | 是 | 校验通过的模型选择，异常时回退 T03 |

每次最多发送 4 张宽度不超过 768px 的 JPEG 和对应原文选项。默认单次超时 25 秒，仅对 429 和 5xx 重试一次。任务目录下的 `analysis.json` 记录路径选择和耗时，模型结果有效时写入 `comparison.json`。用量追加至 `out/vision-usage.jsonl`，默认累计 20 次请求含重试。网关未返回人民币费用且未填费率时，费用为 null。显式配置人民币预算时应同时提供每百万输入和输出 Token 的费率，否则回退。调用前估算和调用后检查不能代替供应商账户硬限额。

### T05 · 动画、音乐与封面 · P1 · 依赖 T03，可与 T04 并行

- [x] 在 `film.ts` 增加产品局部聚焦、真实素材裁切和文字揭示，按内容选择镜头，减少同一截图连续重复。
- [x] 给中英文、长单词和不同字体设置安全边距、断行和字号下限，无法容纳时缩短文案。
- [x] 核对 96、120、128 BPM 音轨的首个重拍偏移，检查切镜与节拍，验证淡出和尾帧。
- [x] 从稳定且信息完整的镜头选择封面，跳过转场和未加载画面。编码后检查三份文件均存在且有效再标记就绪。

验收时抽查片头、每个切点前后、封面帧和片尾，完整播放并听音，记录文字遮挡、黑帧、画面跳动及音量问题。

执行 `rtk proxy npm.cmd run test:film` 检查排版、音轨起拍和损坏输出。开启本地服务后用 `rtk proxy npm.cmd run review -- <任务ID>` 从已采集素材重新渲染到 out/review-任务ID。用 `rtk proxy npm.cmd run test:playback -- <结果目录名>` 在 Chrome 实时播放并记录每秒音频、播放终点和丢帧计数。任务的 validation.json 保存解码帧数、最低亮度范围和音频测量值。浏览器检测不代替主观听音。

### T06 · 基础稳定性 · 精简验收已完成

- [x] 保留串行队列和既有 URL 检查，验证非法协议和回环地址被拒绝，失败任务下载返回 404，后续任务依次完成。

以下为暂缓的扩展项。公开部署前需重新评估网络隔离和资源限制。

- [ ] 将排队、采集、分析、编码、验证和交付纳入同一计时预算。当前子进程 540 秒超时未覆盖排队，需用双任务实测决定并发与资源配置。
- [ ] 增加阶段耗时、错误码、有限重试、失败清理、任务过期策略。中止时回收 Chromium 和 FFmpeg，避免残留进程和半成品。
- [ ] 对出站请求、重定向及子资源实施网络层隔离，阻断内网、回环、云元数据与 DNS 重绑定。采集浏览器与本地渲染页分离权限。
- [ ] 限制请求频率、页面资源量、磁盘与队列长度。为结果文件设置访问边界，避免日志记录密钥和敏感 URL 参数。

验收时覆盖非法协议、私有地址、超时、编码失败、进程重启与两次连续提交。失败任务不得提供残缺文件，后续任务仍能完成。

### T07 · 前端体验 · 精简版已完成

- [x] 复用原有进度和重新提交入口，显示 caption.txt 原文并支持一键复制。Chrome 验证播放、刷新、下载及复制，375px 宽度下无横向溢出。

以下为暂缓的扩展项。

- [ ] 在 `main.tsx` 区分排队、采集、渲染和校验，显示真实阶段、已处理帧数及可恢复的错误。
- [ ] 增加重试、文案预览与复制，保留三个独立下载入口。处理刷新、前进后退、过期任务及网络中断。
- [ ] 检查窄屏布局、键盘操作、焦点、对比度和进度播报，避免重复提交。

验收时分别用桌面和移动视口完成提交、刷新、预览、下载和失败后重试。

### T08 · 本地发布候选验收 · P0 · 依赖 T02、T06 和本轮已启用功能

- [x] 按第 5 节执行自动化与抽帧检查，新增 VLC 与大都会艺术博物馆官网。主观听音仍未确认。
- [ ] 记录冷启动、连续生成及两个任务同时提交时的端到端耗时。出现超时先定位最慢阶段，再调整采集、渲染或排队策略。
- [x] 记录失败样本，修复后用原网址及一个新网址回归。新功能未通过时保留可用的基础路径。

### T09 · 远程部署 · P0 · 当前暂缓，恢复部署后依赖 T08

- [ ] 提供 Docker 构建与启动配置，安装 Chromium 系统依赖、中英文字体、FFmpeg 和 ffprobe，挂载持久化任务目录。
- [ ] 分离浏览器公开地址与 Worker 内部渲染地址，调整当前回环监听及 HTTP Origin 校验，配置 HTTPS、反向代理和健康检查。
- [ ] 在远端启用 T06 的隔离与资源限制，验证重启恢复、视频 Range 请求、文件下载及评审期间的保留策略。
- [ ] 关闭开发机服务，从独立浏览器通过公网入口提交两个新网址，全流程计时并下载验证。当前 `smoke.mjs` 固定连接本机且读取本地磁盘，远端验收需改为可配置入口并检查实际下载文件。

完成标准为评审无需开发机、手动触发 Worker 或人工补文件，即可独立生成和访问结果。

### T10 · 最终提交 · P0 · 依赖 T09

- [ ] 提供可持续访问的应用 URL、必要的测试账号和简短浏览器测试步骤。
- [ ] 提交包含开发历史的源代码，确认全新检出后可安装、构建和运行，保留规则文件。
- [ ] 更新 `NOTES.md` 中的总耗时、费用、关键决策、限制、样片检查和修改前后证据。
- [ ] 导出并随提交附上所有 AI 协作会话，包含从开始到结束的输入、输出和操作记录。优先使用原生导出，无法导出时提供完整可读日志，仅摘要不满足要求。
- [ ] 检查提交材料中是否包含密钥、个人凭据或无关隐私信息，确保评审期间服务可用。

## 5. 每轮验证与提交

### 自动化与媒体检查

运行第 3 节的构建和回归命令。将下面命令中的任务 ID 替换为结果页 hash 去掉井号后的值。抽帧图只供内部检查。

```powershell
rtk proxy ffprobe -v error -show_entries stream=codec_name,width,height,nb_frames,duration -of csv "out/<任务ID>/video.mp4"
rtk proxy ffprobe -v error -show_entries stream=codec_name,width,height -of csv "out/<任务ID>/poster.png"
rtk proxy ffmpeg -i "out/<任务ID>/video.mp4" -vn -af volumedetect -f null -
rtk proxy ffmpeg -y -i "out/<任务ID>/video.mp4" -vf "fps=1/4,scale=480:-2,tile=2x3" -frames:v 1 "out/<任务ID>/contact.jpg"
```

当前脚本断言视频时长约 24 秒。若后续引入可变时长，同步调整时间轴、编码、帧数断言和抽帧数量，仍须满足 README 的 20～30 秒范围。

### 人工验收矩阵

| 场景 | 重点检查 |
|---|---|
| Vue、React 基线 | 产品定位、代码标题过滤、截图与文案一致、播放下载 |
| 电商或生活方式品牌 | 商品主图、色彩、核心用途，避免无依据的价格或优惠 |
| 中文、深色、长标题 | 字体完整、断行合理、文字对比度、边缘无裁切 |
| 单屏、懒加载、慢站 | 素材降级、无空白画面、等待有上限 |
| 不可访问、登录墙、受限地址 | 明确错误、无残缺输出、队列可继续 |
| 刷新、重启、并发 | 任务不串号、文件可恢复、每次总耗时达标 |

每个样本记录网址、Git 提交、任务 ID、环境、耗时、费用、输出参数、人工观感、问题及复测结论。检查真实成片和 TXT 内容后再勾选对应任务。

### Git 收尾

```powershell
rtk git status -sb
rtk git diff --check
rtk git diff --stat
```

只暂存本次任务涉及的源码、测试与文档。复查暂存差异后提交。不要将 `.env`、依赖目录、任务数据库或生成媒体放入源码提交。
