# 安装当前数流工坊（0.1.2）

本仓库发布的是 **dsh-shuliu-workbench 0.1.2**，即作者当前启用的数流工坊；不是已停用的旧插件 dsh-plugin-dataflow-workshop 2.0.0。现有画布、节点、代码解释执行、历史版本、侧栏、/shuliu 和 shuliu_workbench 模型工具保持不变。

## 推荐：固定的 portable 发行包

从本仓库 Releases 下载 `dsh-shuliu-workbench-0.1.2-portable.tgz` 和 `SHA256SUMS.txt`。portable 包已经包含编译后的界面和固定版本的全部生产依赖；无需编译界面，也不需要额外插件市场。

在 DeepSeek Harness 的「插件」页面选择「添加插件」，输入下载后的 `.tgz` **绝对路径**。也可以请 Harness 中的 Agent 安装：

> 安装这个本地插件包（把路径换成下载后的实际路径）：`/absolute/path/dsh-shuliu-workbench-0.1.2-portable.tgz`。

安装工具应调用 `plugin_manager` 的 `install_bundle`。如果报告 `restart-required`，重启 Harness 并刷新页面。不要修改 profile 的配置文件来绕过插件管理器。

有 dsh CLI 的环境也可以运行：

```sh
dsh plugin --profile web add /absolute/path/dsh-shuliu-workbench-0.1.2-portable.tgz
```

Windows 桌面版：

```powershell
$dsh = Join-Path $env:LOCALAPPDATA 'Programs/DeepSeek Harness/resources/runtime/cli/bin/dsh.cmd'
& $dsh plugin --profile desktop add 'C:\Downloads\dsh-shuliu-workbench-0.1.2-portable.tgz'
```

将 profile 和路径替换为实际值。不要同时启动原插件与另一份相同工作台：默认端口 4318，同一数据目录也不能被多个进程同时写入。

## 安装后

- 侧栏「数流工坊」；侧栏拥挤时在「更多」中查找。
- `/shuliu` 返回本地工作台地址；模型工具 `shuliu_workbench` 可创建待审阅草稿，不自动执行节点。
- AI 需要安装者自己的 Harness 模型凭证。默认 provider 为 `deepseek-official`、model 为 `deepseek-v4-flash`；可以设置 `SHULIU_HARNESS_PROVIDER` 和 `SHULIU_HARNESS_MODEL`。
- 默认工作台端口 4318；可设置 `SHULIU_PORT`。默认数据目录 `DSH_HOME/shuliu-workbench`（通常为 `~/.dsh/shuliu-workbench`）；可设置 `SHULIU_DATA_DIR`。

## “完全一致”的范围

- portable 包的 `plugin.mjs`、`client.js`、`serve.mjs`、`cordis.patch.yml`、`lib/` 和 `dist/` 与当前安装的 0.1.2 逐文件 SHA-256 校验一致。
- 生产依赖全部内置并锁定；前端使用相同编译产物。portable 仅变更包装元数据（固定依赖、声明 bundledDependencies、移除开发生命周期脚本），不改变应用代码。
- 不分发作者的 API 密钥、导入文件、工作流历史、结果和浏览器资料。新用户看到同一内置销售示例，不会看到作者的私人项目。
- AI 的具体输出受安装者选择的模型与输入影响，不能保证逐字一致；不同操作系统/浏览器/字体也不能保证像素级一致。
- 原版 0.1.2 已在 DeepSeek Harness Desktop 0.2.2-rc.5（Windows）启用；portable 包已分别完成干净目录离线 npm 与 pnpm 11.28.5 安装，两份安装的 5 项功能测试均通过，但尚未通过真实 Harness 插件管理器重新安装验证（不替换作者正在使用的安装）。要求 Node.js >=22.12，以及 Harness 的 tools、llm、webServer 和侧栏模块。macOS/Linux 使用相同纯 JavaScript 包，但本次尚未在它们的真实 Harness 上实测。
- 不承诺任意过去或未来版本、无 Web UI 的 headless profile、缺少相应 API 的自定义 profile 均可使用；这些限制不能靠发布包消除。

## 校验

```powershell
Get-FileHash './dsh-shuliu-workbench-0.1.2-portable.tgz' -Algorithm SHA256
```

macOS/Linux：

```sh
shasum -a 256 dsh-shuliu-workbench-0.1.2-portable.tgz
```

对照 `SHA256SUMS.txt`；逐文件代码与依赖信息见 `release-manifest.json`。

## 源码与可复现构建

源码保留初始 v0.1.0、v0.1.1、v0.1.2 标签及其历史。开发用 `npm ci`、`npm test`、`npm run build`。发布脚本 `node scripts/release.mjs` 对现有 `dist/` 打包并内置锁文件指定的生产依赖。Windows 若系统临时目录的权限阻止 esbuild 删除临时文件，可给构建进程设置工作区内的 `TEMP`/`TMP`，无需改系统文件权限。

`dist/` 在原始源码历史中未跟踪，发布分支会保留用于分发的预编译产物。**追求与当前版本一致时，请用 Releases 的 portable 包，不要直接安装浮动的 GitHub 默认分支。**

## 数据与许可

升级或回退前停止工作台并整体备份数据目录。个人项目不在本仓库。程序代码是 Apache-2.0；前端与内置依赖保留各自许可证，不能把第三方全部视为 Apache-2.0。
