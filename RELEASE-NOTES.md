# 数流工坊 0.1.2 · 可移植发行

本次公开分发作者正在使用的 dsh-shuliu-workbench 0.1.2，不改动现有 UI、节点、执行引擎、版本与运行记录逻辑。

- 原版包：`dsh-shuliu-workbench-0.1.2.tgz`，与此前安装的包逐字节相同。
- 推荐包：`dsh-shuliu-workbench-0.1.2-portable.tgz`，相同 runtime 和前端，加上固定版本的生产依赖；可直接交给 Harness 插件管理器安装。
- `SHA256SUMS.txt`：推荐包的整包 SHA-256。
- `release-manifest.json`：runtime 文件 SHA-256 和内置生产依赖版本。
- 不含个人凭据、用户工作流、数据结果、浏览器资料、开发 node_modules 或系统路径。

安装、兼容性和“一致”的准确范围请看仓库根目录 INSTALL.md。AI 输出和用户私有项目不会复制，跨平台真实 Harness 安装尚未全部实测。
