# AllFeats 同步与发布

`Moyf/orca:all-feats` 是个人整合分支，上游是 `stablyai/orca:main`。同步时保留 fork 和本地已经集成的功能；给上游提 PR 时仍从 `upstream/main` 切独立分支。

## 同步上游

1. 检查本地工作树和远端是否各有新提交。先 `git fetch origin all-feats`、`git fetch upstream main`，再用 `git rev-list --left-right --count HEAD...origin/all-feats` 查看本地与 fork 的差异。用 `git merge-base --is-ancestor upstream/main HEAD` 判断本地是否已包含当前上游；把 `HEAD` 换成 `origin/all-feats` 可以单独判断 fork 的状态。
2. 在独立工作树从本地 `all-feats` 建整合分支，纳入 `origin/all-feats` 和 `upstream/main`。不要丢掉只在本地的已提交功能，也不要强推。自动同步报冲突时，从 [AllFeats Sync](.github/workflows/allfeats-sync.yml) 的失败日志和现有 `[allfeats-sync]` issue 找冲突清单；反复重跑不会替代手动解决。
3. 按功能解决冲突。v1.4.290 的主要重叠在 Bots 侧栏：需要同时保留 AllFeats 的文件夹和紧凑视图，以及上游的休眠 Bot 筛选和嵌套群聊。合并后检查调用方、设置及持久化字段；必要时验证实际界面，避免代码能编译但某一侧行为消失。
4. 按 [仓库检查规范](AGENTS.md#checks) 运行 `pnpm check:changed --base=upstream/main`。Windows 上先确认 `node --version`、`pnpm --version`、`bun --version`，以当前 `package.json` 和 `config/.bun-version` 为准。出现 `spawn …\bun ENOENT` 时，先用仓库固定版本的 Bun 修复测试环境，再重跑原失败的测试。若检查疑似来自上游，在同工具链下对上游基线复现，记录通过项、失败项和限制。
5. 确认整合提交同时包含两边的目标提交，且远端没有新的同步任务抢先推送，再将整合提交正常推到 `all-feats`。原本地工作树只做快进；遇到用户改动或分支再次分叉，先保留现场。

## 打包与确认下载

- [AllFeats Release Follow](.github/workflows/allfeats-release-follow.yml) 跟随上游稳定桌面版本，合并、对齐 `package.json` 并推送 `allfeats-v<版本>` 标签。[AllFeats Sync](.github/workflows/allfeats-sync.yml) 只同步分支。普通分支推送不会触发 [AllFeats Build](.github/workflows/allfeats-build.yml)。
- 手动发布时，先检查远端标签、Release 和正在运行的构建。对新版本，从已验证的提交推送 `allfeats-v<版本>` 标签，或在已推送的 `all-feats` 上手动运行 AllFeats Build；二选一。仅验证打包可手动运行并设 `publish_release=false`。对已有版本，不要顺手重发：构建流程会覆盖同名 Release 资产，旧标签仍指向原提交。
- macOS 报 `Missing Orca Menu Bar helper app` 时，检查 workflow 是否在 `electron-builder` 之前执行了 `pnpm run build:menu-bar-macos`，并对照上游打包步骤。如果失败只是 GitHub 托管 runner 容量不足，重跑失败 job 即可，无需改代码。
- 用 `gh run watch <run-id> -R Moyf/orca --compact --exit-status` 等待构建，再用 `gh release view <tag> -R Moyf/orca --json url,assets` 核对发布资产。确认 run 的 `headSha` 是要发布的提交，Windows `.exe` 和 macOS arm64 `.dmg` 已出现在 Release 上，再发下载链接。

可参考已成功的 [v1.4.290 打包](https://github.com/Moyf/orca/actions/runs/47405746755) 和 [发布页](https://github.com/Moyf/orca/releases/tag/allfeats-v1.4.290)。

## 接手追更速查

- 先核对 fork 远端分支、上一个发布标签、上游最新稳定版和目标标签的提交。上游出现更高版本或有设计取舍时请 Moy 决定。旧会话显示 `done` 只反映当时状态，接手前核查续跑和并发写入。原目录有在途合并时，在独立仓库从已确认的 fork 提交继续，并在推送前复核远端。
- 在独立仓库用 `git merge-tree --write-tree --name-only --messages HEAD <上游标签提交>` 预演，再与上次发布提交比较实际增量。两条发布线可以分叉，部分上游改动可能已通过先前的 main 合并纳入。只处理确认的差异，并逐项验证 AllFeats 功能。
- 先核对仓库固定的 Node、Bun 和 pnpm 版本。禁止安装时直接调用现有 TypeScript、Oxfmt 和 Oxlint，定向测试用 `bun --no-install --bun node_modules/vitest/vitest.mjs`。pnpm 12 的 `pnpm exec` 也可能触发依赖安装和生命周期脚本。完整 gate 涉及包管理器和原生依赖时，记录实际验证范围及缺口。
- 独立盲审后用 Emy 身份提交，仅为当次命令设置 author 和 committer，保留正常 Git hooks。发布新版本前再次核对稳定版、分支、标签、Release 和在跑的构建。分支和新标签可一次正常原子推送，之后核对构建 SHA、Windows `.exe` 和 macOS arm64 `.dmg`。

### 2026-12-07

- 1.4.293 从原来的 34 个冲突接手，隔离复用时还剩 12 个。盲审和定向测试补齐了团队共享 RPC 分类、Bot 文件夹和侧聊连接，macOS 构建补齐了 `orca-socket-owner`。四端类型检查和 37 项定向测试通过。本地 `pnpm exec` 曾意外下载依赖并写入共享 store，后续改用已有二进制。发布提交为 `dd04b0278a`。 [构建及发布](https://github.com/Moyf/orca/releases/tag/allfeats-v1.4.293)
- 1.4.294 从 `dd04b0278a` 合并固定标签提交 `da592e06dd`。4 个上游补丁已在上次合并中纳入，实际增量是插件目录的更新流程与版本号，唯一冲突为 `package.json`。插件定向测试 7 项、Web 类型检查、格式和 lint 通过。完整 `pnpm check:changed` 和桌面实机验证留作缺口。 [发布页](https://github.com/Moyf/orca/releases/tag/allfeats-v1.4.294)

### 2026-12-19

- 从 v1.4.310 同步 v1.4.314 时，两条发布线的共同祖先早于 310。先用上一版的发行父提交区分 fork 定制与旧发行线差异，再对照新标签检查自动合并结果。尤其要核对拆出的 Bots 列表、主侧栏入口、主机行类型、主题令牌和模型选项，避免修改只留在旧入口。
- Windows 下同时设置 `npm_config_devdir` 和 `npm_package_config_node_gyp_devdir`，用仓库安装的 `node-gyp list --verbose` 核实实际目录。等安装结束后再跑 pnpm 脚本，避免自动安装与正在执行的原生编译争用同一输出。
- v1.4.314 的 Windows 干净基线复现了 `daemon-idle-cleanup-handover.test.ts` 的两个失败。系统拒绝转交仍持有 Windows job 的 daemon，测试期望的启动失败事件与中止导出请求未发生。后续版本仍要实跑核对。
