---
title: 03 · 调试工作流
description: GDB 调试面板：断点、单步、变量与寄存器、条件断点与观察点。
---

# 03 · 调试工作流

> BreadESP 的调试链路：QEMU 以 `-S` 冻结启动并暴露 GDB stub，Bridge 的
> `GdbBridge` 用 GDB/MI 附着，UI 调试面板经 `dbg:*` IPC 驱动（架构见
> [architecture.md §4](../architecture.md)）。本教程用 `blink.elf` 演示完整流程。

## 0. 前置条件

- 安装 **esp-gdb 17.x**（ESP-IDF 工具链自带 `xtensa-esp-elf-gdb`），并把路径设给
  环境变量 `BREADESP_GDB_BIN`。
- 无需手工配置寄存器布局：esp-gdb 17.x 的内建 Xtensa 布局与 espressif QEMU 的
  stub 不匹配（典型报错 `Remote 'g' packet reply is too long`），GdbBridge 会按芯片
  自动指向 `<gdb>/lib/xtensa_<chip>.so`（`XTENSA_GNU_CONFIG`；你显式设置的值优先）。

## 1. 附着调试器

1. 打开 [上一篇](02-first-project.md) 的工程（`blink.elf` 已导入），点顶栏 **运行**
   （或在仿真加载后暂停）。
2. 在右侧面板顶部切到 **调试** 分段（**属性 | 调试**），点 **附加**（`dbg:connect`
   惰性附着——stub 端口与固件路径由主进程记忆，渲染进程无需关心）。
3. 状态机：未连接 → 连接中 → 已暂停 ⇄ 运行中；异步停止经 `dbg:stopped` 推送到面板，
   停止时面板上方会显示一条「已停止：原因 @ 函数」提示。点 **分离** 断开调试器。

## 2. 断点与单步

调试面板自上而下按一次调试会话的顺序排布：连接 → 运行控制 → 断点 → 观察点 →
监视 / 变量 / 寄存器。

- **函数断点**：在 **断点** 区的输入框里填 `app_main`（默认值）并点 **设置**——
  GDB/MI `-break-insert` 会解析符号并落到函数入口地址。
- **地址断点**：输入 `*0x4008....` 形式的地址同样支持。
- **单步**：**继续**（`-exec-continue`）、**单步进入**（指令级
  `-exec-step-instruction`）、**单步跳过**。停在断点上时面板显示停止帧（函数名/地址）。
- 每条断点右侧的垃圾桶按钮删除单个断点，**清除** 清空全部；断点列表内联显示
  `if (...)` 与 `watch` 标记。

> `blink.elf` 自带手工构建的 DWARF4 调试信息：`app_main` 的局部变量在寄存器里，
> 全局变量 `led_state` 在内存里——两类位置都能真实读到。

## 3. 变量与寄存器

停止时面板自动刷新：

- **变量**：`-stack-list-variables --simple-values` 的当前帧局部变量与参数；
- **寄存器**：`-data-list-register-names/values` 配对的完整寄存器组；
- **监视（全局/表达式）**：输入任意表达式（如 `led_state`）经
  `-data-evaluate-expression` 求值，结果显示在输入框下方的列表里。

## 4. 条件断点与观察点（P4.4）

- **条件断点**：在 **断点** 区第二个输入框（占位提示「条件（如 remaining == 0）」）填
  **条件** 表达式（如 `led_state == 1`），点 **条件** 或按回车——它会以第一个输入框
  中的位置（符号或地址）创建一个带条件的断点（GDB/MI `-break-insert -c` /
  `-break-condition`）。
- **观察点**：在 **观察点** 区输入表达式（如 `led_state`），在下拉里选 `write`（默认）/
  `read`/`access` 模式（`-break-watch [-r|-a]`），点 **添加**。数据变化命中时以
  `watchpoint-trigger` 停止，经同一条 `dbg:stopped` 推送到达面板。
- 观察点与断点共用同一个断点列表，`watch` 标记区分二者。

## 5. 与仿真控制的关系

- 执行控制归 GDB：**继续** 是 `-exec-continue`（stub 恢复 vCPU），不是 QMP `cont`。
- 单步由调试面板的 **单步进入** / **单步跳过** 驱动（`dbg:*` IPC）；未附着调试器时这些
  按钮不可用。底层的 `sim:step` 通道同样要求先附加调试器（否则报 `[BB-105]`，
  PRD §F-SIM-1）。
- 不要对同一 VM 同时用 UI 调速/暂停与 DAP 调试（停走状态会撕裂，见
  [DAP 适配器指南](../dap.md)）。

## 下一步

- 用 VS Code 调试同一仿真：[06 · VS Code 调试（DAP）](06-vscode-dap.md)。
- 契约细节：[PRD §F-DBG](../../PRD.md) 与 [architecture.md §4](../architecture.md)。
