# Shuliu Workbench

[中文](README.md) | [English](README.en.md) | [日本語](README.ja.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português](README.pt.md) | [한국어](README.ko.md)

Shuliu Workbench is an open-source local data workflow editor and a Cordis plugin for DeepSeek Harness. Data sources, cleaning, aggregation, and charts are all represented as nodes on a canvas. You can drag, connect, and configure steps first, then run the entire workflow or a single node.

## Local startup

Requires Node.js 22.12+. From the source root, run:

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Open [Shuliu Workbench](http://127.0.0.1:4317). The first launch shows a built-in example that goes from sales orders to a regional comparison chart. Click "New" at the top to save a blank canvas.

The workbench listens only on `127.0.0.1`. Use `npm.cmd start -- --port 4320 --data C:\Data\shuliu` to specify a different port and data directory. Each running instance needs its own data directory.

In standalone mode, set `DEEPSEEK_API_KEY` through an environment variable or a `.env` file in the project root. `DEEPSEEK_MODEL` defaults to `deepseek-v4-flash`. Model calls send only the goal, step requirements, field names, and necessary upstream operation parameters. Data rows in files stay on your machine.

## Install into DeepSeek Harness

Installation uses the native `dsh` bundle format. From the directory containing the release package, run the following commands. You can replace `web` with the name of a compatible profile you use.

```powershell
dsh plugin --profile web add ./dsh-shuliu-workbench-0.1.2.tgz
dsh --profile web
```

If `dsh.cmd` from the Windows desktop edition is not on your PATH, you can call it directly. For example, in PowerShell:

```powershell
$dsh = Join-Path $env:LOCALAPPDATA 'Programs/DeepSeek Harness/resources/runtime/cli/bin/dsh.cmd'
& $dsh plugin --profile desktop add ./dsh-shuliu-workbench-0.1.2.tgz
```

Select "Shuliu Workbench" in the Harness sidebar. If the sidebar is crowded, look under "More". The `/shuliu` local command also returns the workbench URL. You can open [the workbench started by Harness](http://127.0.0.1:4318) directly. The model tool is named `shuliu_workbench`; passing `goal` generates a draft link for review.

The plugin uses configured model credentials through the Harness LLM service. The default adapter is `deepseek-official` and the default model is `deepseek-v4-flash`. Before startup you can set `SHULIU_HARNESS_PROVIDER`, `SHULIU_HARNESS_MODEL`, `SHULIU_PORT`, or `SHULIU_DATA_DIR`. In Harness mode the default data directory is `DSH_HOME/shuliu-workbench`.

Use `dsh --profile web --dump-config` to inspect the `shuliu-workbench` plugin layer. For framework details, see the [DeepSeek Harness plugin packaging documentation](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/develop/basic/publish.zh.md).

## Release packages and documentation

Download the installer from the [v0.1.2 Release](https://github.com/xiehong5742/dsh-shuliu-workbench/releases/tag/v0.1.2):

- `dsh-shuliu-workbench-0.1.2-portable.tgz` — **Recommended**. Includes the prebuilt UI and all production dependencies pinned to fixed versions; no UI build step and no extra plugin marketplace are needed.
- `dsh-shuliu-workbench-0.1.2.tgz` — Standard package.

For detailed installation steps, SHA-256 checksum verification, and compatibility notes, see [INSTALL.md](INSTALL.md). License terms are in [LICENSE](LICENSE), and the version history is in [CHANGELOG.md](CHANGELOG.md).

## How to use

1. In the node library, click "Add data source" and choose a local UTF-8 CSV, TSV, JSON, or XLSX file, or enter a public HTTPS data URL. For XLSX you can select a worksheet; the first sheet is used by default. JSON supports arrays of objects and objects wrapped in `rows` or `data`. Each input is limited to 10 MB, 50,000 rows, and 200 columns.
2. Drag nodes on the canvas. Drag the output dot on the right of a node to the input dot on the left of another node. Each input port accepts one connection; join nodes with two inputs use separate ports for the left and right tables. Click a connection to remove it.
3. Add business steps from the node library. You can first write a requirement and save it, then connect data and configure code. You can also enter an ultimate goal, choose "AI breakdown", review the draft, and click "Apply to canvas". A full orchestration creates a new workflow version. Nodes not referenced by a draft remain visible in the original version.
4. Click a node to see its business description, original requirement, implementation code, and versions. The code panel shows an executable JSON program. The execution engine interprets validated operations and parameters. A business node with empty code can remain a draft; the runtime will prompt you to configure it.
5. Use "Run this node" to execute the selected step and its upstream steps, or "Run workflow" to execute the whole canvas. Each successful node can preview a table or chart and export the full CSV. Table previews show the first 200 rows; charts plot at most 50 valid records.

## Versions and data traceability

- **Workflow versions** record the goal, node positions, step version references, and connections. Use "Version history" to preview past canvases and their runs; restoring creates a new workflow version. Versions whose changes do not affect execution (such as layout moves) can show the original run, and the results panel keeps the original workflow version number.
- **Step versions** keep each node's original requirement and every saved change. Each version contains the requirement, business description, implementation program, source, applied version, and timestamp. You can restore a version as a new step version. The workbench does not persist model chats or unapplied drafts.
- **Run records** bind the workflow version, step versions, execution engine version, and SHA-256. Each node records its implementation, upstream inputs, and result checksums. Importing a data source saves an immutable snapshot; re-importing or replacing it creates a new node version. Original run results can be queried by historical version or run number.
- **Application releases** are marked by `package.json`, `CHANGELOG.md`, and Git `vX.Y.Z` tags. Installer filenames contain the same version. After acceptance, use `npm version patch|minor|major` to bump the version and create a release tag. The source repository can return to the initial release with `git switch --detach v0.1.0`; archiving the matching `.tgz` lets you roll back the Harness plugin. Back up the data directory and check `release.format` before rolling back. Version snapshot data does not include historical application binaries. Runtime always uses the currently installed version.

The local data directory contains `project.json`, `data/`, and `results/`. After stopping the workbench, you can copy the whole directory as a backup. This version uses a single project and a locally running model. Data sources must be imported as table snapshots. Databases and continuously refreshed connectors can be added through the data source layer.

## Development and release

```powershell
npm.cmd run build
npm.cmd test
npm.cmd pack
```

For development, first run `npm.cmd start`, then `npm.cmd run dev` to start a Vite server with a local API proxy. The implementation entry points are `src/main.jsx`, `lib/operations.mjs`, `lib/store.mjs`, `lib/planner.mjs`, and `plugin.mjs`.

The workflow model, operation nodes, and editor design reference [KNIME core](https://github.com/knime-oss/knime-core), [KNIME base](https://github.com/knime-oss/knime-base), and [KNIME workbench](https://github.com/knime-oss/knime-workbench). The implementation is independently written and released under the Apache-2.0 license.
