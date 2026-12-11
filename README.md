# 数流工坊

[中文](README.md) | [English](README.en.md) | [日本語](README.ja.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português](README.pt.md) | [한국어](README.ko.md)

数流工坊是一款开源的本地数据工作流编辑器，也是 DeepSeek Harness 的 Cordis 插件。数据源、清洗、汇总和图表都用画布节点表示。用户可以先拖动、连接和配置步骤，再运行整个流程或某一个节点。

## 本地启动

需要 Node.js 22.12+。进入源码根目录后执行。

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd start
```

打开 [数流工坊](http://127.0.0.1:4317)。首次启动会显示一份从销售订单到区域对比图的示例。可点击顶部「新建」保存一张空白画布。

工作台仅监听 `127.0.0.1`。使用 `npm.cmd start -- --port 4320 --data C:\Data\shuliu` 可指定端口和数据目录。每个运行实例需使用独立的数据目录。

独立模式下可通过环境变量或项目根目录 `.env` 设置 `DEEPSEEK_API_KEY`。`DEEPSEEK_MODEL` 默认使用 `deepseek-v4-flash`。模型调用只发送目标、步骤需求、字段名及必要的上游操作参数。文件中的数据行留在本地。

## 安装到 DeepSeek Harness

安装使用原生 `dsh` 组合包格式。在包含发布包的目录中运行下列命令。可将 `web` 替换为自己使用的兼容 profile 名称。

```powershell
dsh plugin --profile web add ./dsh-shuliu-workbench-0.1.2.tgz
dsh --profile web
```

Windows 桌面版附带的 `dsh.cmd` 如未加入 PATH，可以直接调用。例如 PowerShell 中执行下列命令。

```powershell
$dsh = Join-Path $env:LOCALAPPDATA 'Programs/DeepSeek Harness/resources/runtime/cli/bin/dsh.cmd'
& $dsh plugin --profile desktop add ./dsh-shuliu-workbench-0.1.2.tgz
```

在 Harness 侧边栏选择「数流工坊」。侧边栏空间不足时，可通过「更多」进入。`/shuliu` 本地指令也能返回工作台地址。可以直接打开 [Harness 启动的工作台](http://127.0.0.1:4318)。模型工具名为 `shuliu_workbench`，传入 `goal` 时会生成可审阅的草稿链接。

插件通过 Harness LLM 服务使用已配置的模型凭证。默认适配器为 `deepseek-official`，模型为 `deepseek-v4-flash`。可在启动前设置 `SHULIU_HARNESS_PROVIDER`、`SHULIU_HARNESS_MODEL`、`SHULIU_PORT` 或 `SHULIU_DATA_DIR`。Harness 模式默认数据目录为 `DSH_HOME/shuliu-workbench`。

使用 `dsh --profile web --dump-config` 可检查 `shuliu-workbench` 插件层。框架参考：[DeepSeek Harness 插件打包文档](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/develop/basic/publish.zh.md)。

## 发布包与文档

从 [v0.1.2 Release](https://github.com/xiehong5742/dsh-shuliu-workbench/releases/tag/v0.1.2) 下载安装包：

- `dsh-shuliu-workbench-0.1.2-portable.tgz` — **推荐版**。内置预编译界面与固定版本的全部生产依赖，无需编译界面，也不需要额外插件市场。
- `dsh-shuliu-workbench-0.1.2.tgz` — 标准版。

详细安装步骤、SHA-256 校验方法与兼容性说明见 [INSTALL.md](INSTALL.md)。许可条款见 [LICENSE](LICENSE)，版本变更历史见 [CHANGELOG.md](CHANGELOG.md)。

## 操作方式

1. 在节点库点击「添加数据源」，可选择四种接入方式：本地 UTF-8 CSV、TSV、JSON、XLSX 文件；公开 HTTPS 数据网址；本地主流数据库（SQL Server、MySQL、Oracle，填写连接信息并执行 SELECT 查询）；API 接口（GET/POST、请求头、Bearer 令牌、JSON 数据路径）。XLSX 可选择工作表，默认读取第一张。JSON 支持对象数组，以及 `rows` 或 `data` 包装的对象数组。每份输入上限为 10 MB、50,000 行、200 列。数据库与 API 导入后会保存数据快照，后续运行无需数据库或接口在线；数据库驱动需在运行环境中预先安装（`mysql2` / `mssql` / `oracledb`）。
2. 在画布上拖动节点。将右侧输出圆点拖到另一个节点左侧的输入圆点。每个输入端口接一条线，双输入的关联节点用两个端口分别接左右表。点击连线可断开。
3. 从节点库添加业务步骤。可以先写需求并保存，随后连接数据和配置代码。也可输入终极目标，选择「AI 拆解目标」，审阅草稿后「应用到画布」。完整编排会形成新的工作流版本。未被草稿引用的节点可在原版本查看。
4. 点击节点查看业务说明、原始需求、实现代码及版本。代码面板展示可执行 JSON 程序。执行引擎解释经过校验的操作及参数。空代码的业务节点可以保留为草稿，运行时会提示待配置。
5. 使用「运行此节点」执行选中步骤及其上游，或「运行工作流」执行完整画布。每个成功节点可预览表格或图表，并导出完整 CSV。表格预览前 200 行，图表绘制最多 50 条有效记录。

## 版本和数据追溯

- **工作流版本**记录目标、节点位置、步骤版本引用和连线。点击标题栏的 `vN` 版本按钮可预览历史画布及对应运行，恢复会生成新的工作流版本。布局移动等不影响执行的版本可查看原运行，结果区保留原工作流版本号。
- **插件升级**由 `updates.json` 列出各版本及简要变更说明。仅当存在高于当前版本的版本时，标题栏才显示「升级」按钮；点击后可选择目标版本升级。升级优先下载发布包并替换本地运行文件，下载不可用时打开发布页供手动安装；完成后需重启 Harness 或刷新工作台。可用 `SHULIU_UPDATES_URL` 指向远程目录以合并发布的版本信息。
- **步骤版本**保留该节点的原始需求和每次已保存的修改。每个版本包含需求、业务说明、实现程序、来源、应用版本和时间。可以单独恢复为新的步骤版本。工作台不落盘保存模型聊天或未应用的草稿。
- **运行记录**绑定工作流版本、步骤版本、执行引擎版本和 SHA-256。每个节点记录实现、上游输入和结果校验值。数据源导入时保存不可变快照，重新导入或替换产生新的节点版本。原运行结果可按历史版本或运行编号查询。
- **应用发布**以 `package.json`、`CHANGELOG.md` 和 Git `vX.Y.Z` 标签标记。安装包文件名包含同一版本。验收后用 `npm version patch|minor|major` 更新版本并创建发布标签。源码仓库可用 `git switch --detach v0.1.0` 回到初始发布，使用已归档的对应 `.tgz` 可回退 Harness 插件。回退前先备份数据目录并检查 `release.format`。版本快照数据不包含历史应用二进制。运行时使用当前安装版本执行。

本地数据目录包含 `project.json`、`data/`、`results/`，升级暂存位于 `updates/`。停止工作台后可整体复制进行备份。当前版本使用单项目、本地运行模型。数据源需导入为表格快照。

## 开发与发布

```powershell
npm.cmd run build
npm.cmd test
npm.cmd pack
```

开发时先运行 `npm.cmd start`，再用 `npm.cmd run dev` 启动带本地 API 代理的 Vite 服务。实现入口为 `src/main.jsx`、`lib/operations.mjs`、`lib/store.mjs`、`lib/planner.mjs` 和 `plugin.mjs`。

工作流模型、运算节点和编辑器的设计分别参考了 [KNIME core](https://github.com/knime-oss/knime-core)、[KNIME base](https://github.com/knime-oss/knime-base) 和 [KNIME workbench](https://github.com/knime-oss/knime-workbench)。实现独立编写，以 Apache-2.0 许可发布。
