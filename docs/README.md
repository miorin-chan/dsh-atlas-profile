# 项目文档

- [使用指南](../README.zh.md)介绍独立安装、体验预设、共享草稿与万物联动。
- [产品设计](../DESIGN.md)定义独立 Profile 的体验预设、共享草稿、应用边界与成功标准。
- [配置档与外部数据导入导出](../DESIGN.md#导入导出-dsh-配置档与外部数据)说明存储归属和冲突处理。
  参见[归档说明](#配置档与档外数据)和[离线命令](#离线导入导出)。
- [设置内容由谁维护](../DESIGN.md#设置内容由谁维护)说明各插件怎样接入，以及缺包、停用和运行时的用户体验。
- [实现说明](IMPLEMENTATION.md)记录标题链接的去向，以及依赖 DSH 内部细节的部分和失效时的回退。
- [项目约定](../AGENTS.md)记录开发、构建与检查规则。
- [第三方声明](../THIRD-PARTY-NOTICES.md)记录 DSH 设置接口与主题样式来源。

## 独立插件架构与实现

[Host 入口](../src/host/index.ts)提供进程内服务 `atlasSettings`（`list`、`open`、`openCollection`、
`openInbox`、`snapshot`、`apply`）及设置页路由 `GET/POST /api/dsh-atlas-profile` 与 `GET /api/dsh-atlas-profile/asset`。

- **通用声明解析**（[contract.ts](../src/lib/contract.ts) 与 [declaration.ts](../src/lib/declaration.ts)）：
  无需启用插件，直接按有界只读方式从 DSH 已安装清单读取各包内的 `atlas/settings.json`（`version: 1`）。
  顶层 `flags` 是包级标志，解析为包内每个设置项的 `cautions`：`workflowImpact` 是「留意」及其说明，
  `experimental` 是「实验性」。
  标志中有未知字段或无效值时舍弃整个包的声明。
  设置项也支持可选的条目级 `flags`（`workflowImpact` 覆盖包级文案、`experimental` 取或、
  `platforms` 覆盖包级平台）与包内子行绑定 `row`（`"."` 对应根行 `owner`，
  `"./<localId>"` 对应 `${owner}/<localId>`）：未声明 `row` 的 `switch` / `choice` 仍要求单行包；
  多行包首次从 `unselected` 选中时会自动静默未请求的默认启用同包兄弟行，同一包内跨行相反开关不报冲突，
  同包 `requires` / `affected` 依赖同样受控，单个条目的 `row` 或 `flags` 无效时仅隔离该条目。
  支持 `switch`、`choice`（任意已声明的 `profile` / `device` 作用域枚举或布尔偏好，
  校验选项 `target` 两两可区分）与 `detail`（单行或多行包均适用），支持可选 `description`、
  `keywords`、`group`、`image`（SVG 禁脚本与外链，PNG/WebP 校验魔数与大小，
  并由独立资产路由附带 `sandbox` CSP 下发）、`joins`、`requires` 与 `conflicts`。
  没有声明的包留在原生插件管理器；同包内单个偏好或条目损坏只隔离受影响项，重复设置 ID 冲突会标记并禁止写入。
- **随包默认预设、独立工具与共享草稿**（[presets.ts](../src/lib/presets.ts)、
  [catalog-data.ts](../src/lib/catalog-data.ts) 与 [planner.ts](../src/lib/planner.ts)）：
  随 Profile 提供与万物共用的 9 个用途分组（新增「语音与文字处理」）、侧栏待办开放组合元数据、
  13 个默认固定预设（含 `reading`、`notes`、`voice`；`COMMON_PRESETS` 保留 6 个彼此兼顾的常用组合）、
  归入「只看小改动」的 33 个轻量微调插件、7 个独立工具（`standalone: true`，可单独安装与开关并计入标题已开数，
  但跳过整组三态开关），以及共 60 个随包项目（20 core + 33 tweaks + 7 standalone）的八语离线资料。
  这份目录快照由工作区发布流程扫描各插件的 `atlas/settings.json`、
  语言文件与图标后生成（`node tools/dsh-release/cli.mts catalog`，加 `--check` 核对是否过期），
  [catalog.json](../catalog.json) 只记录本版本选入的 `core`、`tweaks` 与 `standalone` 清单，插件元数据仍在各自仓库维护。
  全新配置档只装 Profile 即可离线浏览、搜索、试选并核对缺失包与预计安装源；
  已安装包优先读取本机 `atlas/settings.json`，旧版包尚无该文件时对随包已知项回退内置声明。
  共享草稿按操作顺序合并显式目标，改选同一控件会撤下上次附带的隐含依赖；手动预装缺包后返回可按实际声明重算而不重复补装。
  `requires` 递归展开去重并检测环、悬空与冲突（含多行包如 `dsh-mermaid-render` 的子行依赖根行 `.`），
  `conflicts` 做顺序无关检测；启用时按拓扑序先依赖后消费方，停用时反向执行。
- **平台过滤**（[platform.ts](../src/lib/platform.ts)）：包级或条目级的可选 `flags.platforms`（`mobile`、`macos`、
  `windows`、`linux`）由 [contract.ts](../src/lib/contract.ts) 严格解析后写到对应设置项的 `platforms`，
  非法值只撤下受影响的包或条目；没有声明即适用于所有设备，不从包名推断。
  已安装的旧版包缺少该标志时，Host 用 `fallbackFlagsOf` 沿用随包声明中同一插件的平台；
  预设取全部成员共有的平台（`presetPlatforms`）。
  平台图标由 [`@miorin/dsh-client-micro-ui/platform-icon`](../../../packages/dsh-client-micro-ui/src/platform-icon.tsx)
  统一提供，与万物共用同一实现。
  `devicePlatform` 在设置页加载时读取 `navigator` 判断本设备（手机、macOS、Windows、Linux；平板与未知设备为无），
  客户端通过 `suits(platforms, device)` 在导览、「直接用常用组合」、「你的工作区」、用途分组、需要先了解的设置、
  搜索、DSH 地图计数、双向定位（[locate.ts](../src/client/locate.ts) `entriesOf`）和万物推荐（`suggestable`）中统
  一隐藏不适合当前设备的条目，不设底部折叠分区；适合本设备的平台项直接留在对应分组内并标出平台图标。
- **需要先了解的设置**（[planner.ts](../src/lib/planner.ts) 与 [standalone.tsx](../src/client/standalone.tsx)）：
  `evaluatePlan` 为每个设置项和预设算出 `cautioned`，即打开它会一并打开的、
  带 `cautions` 的设置，沿 `requires` 递归，每个包取一项。
  页面据此把适合本设备的条目移进 `data-atlas-cautions`，导览的问题、
  整组开关和 `commonPresets` 据此跳过它们；不适合本设备的条目直接隐藏。
  步骤表和常用预设名单不必随标志增减：`openSteps` 算出本设备上有内容可选的步骤，其余步骤不显示。
  已安装的旧版包没有 `flags` 时，Host 用 `fallbackFlagsOf` 沿用随包声明。
- **核对兼容版本、逐包安装并应用偏好**（[client-preferences.ts](../src/lib/client-preferences.ts)
  与 [standalone-store.ts](../src/lib/standalone-store.ts)）：点按「核对安装项」后，
  通过 `preview-installs` 按当前 DSH 发布线查询兼容版本并签发按包核销的确认票据，
  在原生确认框中展示用途、包名、版本与预计来源（默认聚焦取消）。
  确认后客户端按依赖顺序逐包提交应用并实时更新进度（避免大批安装触发单请求超时）；Host 安装后检查包内声明，
  若无未确认的新增依赖则立即执行原生启停（含默认停用组件行如 `dsh-reduce-motion`）与 `profile` 偏好写入回读，
  旧版尚无 `atlas/settings.json` 的已知包沿用内置声明直接启用。
  草稿中的纯偏好项紧跟同一行的启用操作，启用失败时跳过，改选停用时撤下同一行的偏好草稿。
  客户端等待 `ctx.inject(['atlas:<itemId>'])` 就绪后在同一轮写入预选的 `device` 作用域偏好，
  并执行写前比较、10 秒超时保护与写后显式回读；未确认结果锁定重试，须取消并重新核对。
  重入设置页刷新期间置 `refreshing` 锁，避免基于旧快照触发应用。
- **列表默认视图**（[panel-chunk.tsx](../src/client/panel-chunk.tsx) 与
  [standalone-store.ts](../src/lib/standalone-store.ts)）由 `dsh-session-list-toggle` 和
  `dsh-watched-sessions` 分别提供。
  两者的 `#default-view` 在 Host 的 `atlas:<itemId>` 服务上读写 `view`。
  只有该项返回 `applied` 时，发起页才调用本页同名可选服务的 `view.applied(value)`。
  本页服务未加载时由插件启动读取默认值，切换失败时单独提示，已保存的值仍有效。
  打开设置页期间，这两个命名空间的 `settings/document-updated` 通知触发快照重读。
  提交期间收到的通知合并到提交后处理。重读只更新已保存值并复核草稿，保留各页的临时视图。
  若重读时发现原来可读的偏好因插件停用或服务中断变得不可用，该项草稿就会过期。
  即使插件重启后读到相同的保存值，也要还原该项或取消草稿后再选择。
  旧版插件声明 `view` 为 `device` 时，仍由原设备服务读写，直到插件升级到 `profile` 声明。
  若草稿创建后或安装时发现作用域变化，保留该项草稿并提示重新核对，避免跨作用域写入。
- **独立设置页**（[index.tsx](../src/client/index.tsx) 与 [standalone.tsx](../src/client/standalone.tsx)）：
  注册 `settings.section` 与 `settings.section.icon`，[首次显示时才执行页面代码](IMPLEMENTATION.md#设置页按需加载)，
  统一渲染搜索框（支持 `Escape` 清空及「布局示意」定位）、固定预设卡片、
  开放组合三态开关（[composite-switch.tsx](../src/client/composite-switch.tsx)，
  部分开启时使用 `@miorin/dsh-plugin-knobs-ui` 的 `KnobTriSwitch`，构建时内联）、
  保留用户手动开合状态的分组与组合、分组内 `switch` / `choice` / `detail`、万物提供的兼容提示、
  插件提醒与建议（[universe.ts](../src/client/universe.ts) 与 [suggestions.tsx](../src/client/suggestions.tsx)），
  以及吸底变更栏、逐项应用结果展示与逐项还原。
  仅在核对安装项的弹窗中按完整包名调用万物的可选 `workflowBadge`，同一插件的「留意」与「实验性」各显示一次。
  在「外观与布局」分组顶部通过 [StandaloneLayoutPreview](../src/client/preview.tsx) 的内联 SVG 渲染启动时
  与打开右栏后的两幅跨插件联动布局图，直接根据共享草稿与当前生效配置（含 `inherited` 默认偏好）实时更新，
  并随 DSH 主题 token 同步深浅配色。

- **导览与小贴士**（[guide.tsx](../src/client/guide.tsx)、
  [guide-state.ts](../src/client/guide-state.ts) 与 [tips.tsx](../src/client/tips.tsx)）：导览的步骤是一张静态表，
  包含 6 个 `question` 步（`projects`、`waiting`、`writing`、`wrap-up`、`agents`、`window`），列出预设、
  设置 ID 和小贴士；三个 `boost` 步没有名单，`choicesOf` 从草稿规划里取出适合本设备的「留意」设置，
  按侧栏（`boost-sidebar`）、窗口与操作（`boost-window`）、整体主题与动效（`boost-appearance`）分到三页。
  `label` 相同的步骤在步骤条里合为一格。各步沿用「全部设置」的渲染函数、草稿与操作栏。
  视图、步骤和当前小贴士保存在客户端实例中，「设置」与万物里的两份页面共用。
  写入本机的有三项：以后直接打开全部设置（`dsh.atlas-profile.view.v1`）、不再提示安装万物
  （`dsh.atlas-profile.dismiss-universe.v1`）和收起「你的工作区」（`dsh.atlas-profile.fold-presets.v1`）。
  读写失败时只在本次页面有效。增加小贴士时，在 `TIPS` 添加一项并补齐八种语言的主张与理由。

```ts
const view = await atlasSettings.open('@miorin/dsh-session-draft#enabled', 'zh-CN')
view.select('on')
await view.apply()

const inbox = await atlasSettings.openCollection('@miorin/dsh-activity-hub#inbox', 'zh-CN')
const changes = inbox.select('on')
await inbox.apply()
```

导览的真实页面检查在工作区 `tools/atlas-leaf-pilot/guide.mts`，覆盖深浅色、1440 与 390 宽度、键盘移动、
预填草稿、核对应用和刷新后的默认视图。

参见[契约测试](../test/contract.test.mts)、[草稿规划测试](../test/planner.test.mts)、
[开关与开放组合测试](../test/switches.test.mts)、
[右栏与通用配置偏好测试](../test/right-panel.test.mts)、[独立路由测试](../test/default-view.test.mts)、
[安装即启用与小配置测试](../test/direct-enable-and-tweaks.test.mts)、[设备偏好测试](../test/device-editor.test.mts)、
[平台归类测试](../test/platform.test.mts)与[客户端界面测试](../test/client.test.mts)。

## 配置档与档外数据

[面板](../src/client/transfer.tsx)和[离线命令](../src/lib/transfer-cli.ts)共用[归档读写](../src/lib/transfer.ts)。
整份归档和单独传输的浮鲸素材都使用[标准 ZIP](../src/lib/transfer-zip.ts)，可直接解压查看。
[文件布局](../src/lib/transfer-files.ts)保留原始目录和文件内容，不需要额外的清单。

| ZIP 中的位置 | 内容 |
| --- | --- |
| `profiles/<名称>/` | 原生 `package.json`、`cordis.patch.yml`，以及存在的 `pnpm-lock.yaml` 和 `pnpm-workspace.yaml`。 |
| `cordis.patch.yml` | 全局补丁，与配置档补丁分开保存。 |
| `storages/` | 便笺和听写偏好的原始 JSON，以及 `dsh-sideby-note-attachments/` 下按内容标识命名的二进制附件。 |
| `glossaries/1/`、`glossaries/2/` 等 | 每个所选词库的 `.dsh/glossary-extract/plan.json`，编号从 1 开始。 |
| `client/whale-post/` | 浏览器原图 `image.*`、原文件名 `name.txt`，以及选用自定义皮肤时的 `skin.txt`。单独传输素材时只包含这一组。 |

包管理工作区文件只保留根包、依赖布局与同伴依赖设置，排除构建授权。
[配置检查](../src/lib/transfer-config.ts)发现常见凭证字段或权限声明时拒绝整次操作，具体位置随报错给出。
自由文本和附件仍可能含私人内容。仅在确认来源和配置安全后启动恢复的 DSH。

[存储域](../src/lib/transfer-domains.ts)支持默认 `storages` 下的 `sideby_note` 与 `qwen3_asr` 单文件 JSON。
仅收集便笺引用的附件，按内容标识去重并核对长度和 SHA-256。
请先完成旧版便笺迁移。自定义后端、旧副本、已安装代码、会话、项目数据和模型文件不在范围内。
个人词库按选定目录的顺序编号，归档中的绝对路径不会用作写入目标。
[Host 导出接口](../src/host/transfer.ts)通过 DSH 的所有者专用精确路由读取 `profileContext.home`。
打开导出页时，GET 读取实际主目录和配置档列表，POST 只接受配置档名称。
Host 与命令行共用[目录适配器](../src/lib/transfer-directory.ts)及归档检查，返回只读来源的 ZIP，不接受客户端提供的路径。
[浏览器](../src/client/transfer-host.ts)把该 ZIP 当作只读目录，与本机浮鲸素材和所选词库一起生成最终预览。
更换来源、添加词库和选择导入目标时，使用[浏览器目录授权](../src/client/transfer-target.ts)。
导入没有默认目标，Host 不提供写入接口。

入口为整行 `Button`。全屏 `Modal` 在操作栏下使用 DSH 的 `SegmentedTabs`，按插件详情页样式显示下划线。
标签组件处理方向键、Home 和 End，页面保留两份选择，处理文件时暂停切换。
选目录、选文件和添加词库都在对应行。配置档使用通用设置同款 `Menu`，导入时可用 `Input` 改名。
`PathLabel` 显示目录，`DisclosureRow` 展开单独迁移浮鲸素材的说明，`FailureNotice` 承载错误与重试。
双栏布局、分组和归档摘要按设置页的主题变量排版。
ZIP 文件输入隐藏在原生按钮后，文件和目录授权由浏览器处理。

[全屏预览](../src/client/transfer-preview.ts)将导出摘要绑定到本次生成的 ZIP，切换选择后不能下载之前的内容。
读取归档时先按允许的位置和连续词库编号验证内容，无需访问目标。
目标确定后，预检只比较内容。用户确认后再次校验归档并比对所有目标。
已有相同内容可直接复用，遇到不同内容时在写入前报错。
开始写入后逐项回读，中途失败时列出已确认和待处理位置。
执行期间请勿同时修改目标。归档在内存中处理，大量附件会增加内存占用。
单个文件最多 64 MiB，解压后合计最多 256 MiB。ZIP 最多 272 MiB、4096 个条目。
导入接受常规 DEFLATE 或不压缩的 ZIP，拒绝加密、符号链接、路径冲突和校验失败的文件。

### 离线导入导出

在已构建的插件目录使用 Node.js 22.18 或更新版本。预先创建目标主目录，导入前停止目标实例。
下面的 `source` 和 `destination` 分别为源和目标 `DSH_HOME`。
导出省略 `--home` 时使用 `DSH_HOME`，未设置则使用 `~/.dsh`。
导入必须指定目标。输出文件需使用新名称。

```sh
node lib/transfer-cli.js export --home ./source --profile web --file profile.zip
node lib/transfer-cli.js import --home ./destination --profile web --file profile.zip
```

- 每个个人词库追加一次 `--glossary 目录`，导入时按相同顺序指定已存在的目标根目录。
- 在「导入与导出」中展开「单独迁移浮鲸素材」，选择「只迁移浮鲸素材」。
  浏览器不支持选目录时默认采用此方式。导出命令追加 `--client atlas-client.zip` 读入该文件。
  导入命令追加 `--client restored-client.zip`，再在目标浏览器用相同模式导入生成的文件。
  命令不会自行读取浏览器。
- 目标中的安装依赖、缺失的本地链接和跨机器变化的路径需自行检查。
  工具不运行安装脚本或补丁表达式。

[往返测试](../test/transfer.test.mts)覆盖空白目标、冲突、损坏附件和中断。
浏览器验收运行 `node tools/atlas-leaf-pilot/profile-transfer.mts`，可在末尾指定隔离构建目录。

## 构建产物

`node scripts/build.mjs --check` 只核对产物，发现 `lib/` 中多余的 JavaScript 文件时失败。
构建时先检查整个目录，只清理带有本包生成标记且已无对应源码的 JavaScript 文件。
如遇未知文件或符号链接，先核实并移走这些文件，再重新构建。

## 设置页的原生控件与排版

选择方式与分组的理由见[产品设计](../DESIGN.md#让选择方式一目了然)。
通过宿主模块表复用 `@deepseek-ai/dsh-client-ui-primitives` 提供的 `Checkbox`、
`Switch`、`Button`、`Modal`、`StateDot` 和图标。
开发依赖与本机 DSH 对齐，客户端构建把这些组件留给宿主加载。
升级时要在真实设置页核对组件导出、焦点移动、开关标签点击和深浅色显示。

通用设置的组标题和组内留白是本页的排版基准。
组内左右各留 16 像素，容器宽度不超过 300 像素时各留 12 像素。
开关占据最右一列，通往插件详情或万物列表的按钮放在开关左侧，独立于切换区域。
预设卡片在任何宽度下都排成一列。搜索框获得焦点时，页面量出它是否与视图切换同处一行，只有同行时才收起视图切换。
收起后的视图切换仍可用键盘聚焦，聚焦时恢复显示。
两幅布局示意始终并排，便于比较。

操作栏沿用设置面板底色和内容宽度。
有操作栏时，用同一个偏移量抵消宿主滚动区的 24 像素底部留白，让吸底位置和滚动终点一致。
按钮下方留 10 像素，设备安全区更大时按安全区留白。
升级 DSH 时需复核滚动区的留白与设置弹窗标记。

## 2026-12-22 DSH 小配置分区、导览快捷全选与安装即启用实测

在全新一次性 DSH Web 配置档（仅预装 `@miorin/dsh-atlas-profile`）配本机回环测试源完成端到端验证：

- **离线零请求与布局适配**：断网首开进入导览第 1 步，零注册表请求、零预选；
  在 1280 与 390 宽度及浅/深色主题下验证导览与「全部设置」（含 6 个折叠的「DSH 小配置」分组、
  与核心分组零重复条目）均无横向溢出。
- **导览快捷全选与一轮安装生效**：点「全选常用体验」一键写入 6 个核心预设草稿，切至第 4 步「会话列表默认视图」立即解锁；
  同轮选定「全部」与右栏「保留左栏」，在「核对安装项」通过 `preview-installs` 动态查版（默认聚焦取消），
  确认后逐包安装并直接启用全部 16 个包（含人为剥离 `atlas/settings.json` 的模拟旧版
  `@miorin/dsh-session-title-history`）并在同一轮写入本机设备偏好 `all`（共 17 项全部 `applied`）。
- **「DSH 小配置」整组安装与默认停用行激活**：
  在「全部设置」点选「插件页增强」分组开关（5 包）与「减少动态效果」（`cordis.patch.yml` 含 `disabled: true`），
  一次确认全部安装并直接变为 `active`；刷新页面后全部预设、旧版包、默认停用行及设备偏好均读回正确，零控制台或日志错误。

在一次性 DSH `0.3.0-rc.4`（Cordis `4.2.1`）Web 环境中使用真实 `npm pack` 压缩包与本机回环测试源完成两场端到端实测：

- **独立安装与补装闭环**（工作区 `tools/atlas-leaf-pilot/standalone-delivery.mts`）：
  空配置档仅离线安装独立 `@miorin/dsh-atlas-profile` `.tgz` 后验证断网首开（零预选、零写入、零源请求、
  离线搜索与布局图联动取消）；试选「在侧栏集中处理待办」在确认弹窗核对默认取消焦点、诚实预计来源与本地化理由，
  取消后零请求/零写入；经原生插件管理器先装 1 个包返回设置页后自动按实际状态重算且不重复安装；
  阻断单包触发部分失败后核对逐项应用结果，解除阻断重试仅装剩余 1 包（中控台全程下载 1 次）；
  重启全新 DSH Web 进程读回开启状态，零浏览器或网络错误。
- **老配置迁移、万物联动与无痕退出**（工作区 `tools/atlas-leaf-pilot/migration-acceptance.mts`）：
  在预置旧总管理卡与 4 类混装独立包（手动停用包、兼容新版 `0.2.0` + `profile` 偏好、本地 `link:` 包 + `device` 偏好、
  未请求停用包）及旧账本（含手动移除项）的配置档里在线移除总管理卡并装启独立 Profile；
  验证旧窗口 POST `/api/dsh-atlas-requests` 返回 404、旧账本零改动、设置页仅保留单一入口、
  所有独立包来源/版本/开关与偏好零变化；验证启用/停用/重启用 `@miorin/dsh-atlas-universe` 期间未应用草稿始终保留；
  最后卸载 Profile 与 Universe 并重启全新进程，确认入口消失且全部独立插件与偏好原样保留，零报错。
- **设备偏好与全量宿主回归**：工作区 `tools/atlas-leaf-pilot/client-preferences.mts`（浅/深主题、1280/390 视口，
  覆盖 3 项设备偏好与联动布局图）与 `tools/atlas-leaf-pilot/right-panel.mts --all`（全部 65 个独立叶子插件）均通过。
  总管理卡退役后已移除本包内旧 `managed` 兼容路径与请求协议依赖。
