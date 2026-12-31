# Smart Clipper — 网页图文与整页正文摘录 Chrome 扩展

<p align="left">
  <img src="public/icons/icon-128.png" width="72" alt="Smart Clipper Logo" />
</p>

一款基于 **Chrome Manifest V3** 的本地离线优先网页摘录与知识沉淀扩展：支持**划词与图片悬浮摘录、一键剥离头尾/广告提取整页正文、分组批注收藏、按长度与时间双向排序、批量编辑**以及**导出为 Markdown / 离线图片 ZIP 包 / 全量 JSON 备份**。

- 🌐 **官方主页（含免安装在线划词交互试玩）**：[https://kar1yu.github.io/smart-clipper/](https://kar1yu.github.io/smart-clipper/)
- 📦 **GitHub Releases 下载预编译扩展包 (.zip)**：[v2.0.0 Release · smart-clipper-v2.0.0.zip](https://github.com/kar1yu/smart-clipper/releases/latest/download/smart-clipper-v2.0.0.zip)

---

## ✨ 界面预览

| 网页划词与就地分组备注 | 全屏工作台与批量编辑导出 |
| :---: | :---: |
| ![划词与就地备注](website/screenshots/floating-drawer.png) | ![全屏工作台与批量编辑](website/screenshots/batch-edit.png) |

| Side Panel 对照侧边栏 | 深色模式与自定义 Markdown 模板 |
| :---: | :---: |
| ![Side Panel 侧边栏](website/screenshots/sidepanel-ui.png) | ![深色模式与模板定制](website/screenshots/dark-settings.png) |

---

## 🚀 快速安装到 Chrome / Edge

1. 前往 [GitHub Releases](https://github.com/kar1yu/smart-clipper/releases) 下载最新 [smart-clipper-v2.0.0.zip](https://github.com/kar1yu/smart-clipper/releases/latest/download/smart-clipper-v2.0.0.zip) 并解压到本地文件夹（或克隆本仓库执行 `npm install && npm run build` 生成 `dist/` 目录）。
2. 在浏览器地址栏访问 `chrome://extensions/` 并打开右上角 **开发者模式（Developer mode）**。
3. 点击左上角 **加载已解压的扩展程序（Load unpacked）**，选择解压后的目录（或源码下的 `dist` 目录）即可使用。

---

## 🧩 核心功能

- **网页划词 & 图片悬浮摘录**：Shadow DOM 独立样式隔离，保留超链接、加粗、行内代码与混排图片转 Markdown；支持在网页悬浮抽屉中当场选择分组、收藏、加标签与写备注；支持大图悬停摘录并将图片 `Blob` 离线缓存至本地 IndexedDB 防盗链裂图。
- **一键净化提取整页正文**：内置 `@mozilla/readability` + 懒加载图片 `data-src` 还原 + `Turndown` (GFM)，自动剥离顶部导航、页脚、侧边栏广告与评论区噪音，保留代码块语言与表格。
- **原文高亮精准回溯 (`#:~:text=`)**：保存划词时自动生成浏览器原生 Text Fragment 锚点链接，点击来源网址自动滚动并高亮定位到原网页摘录位置。
- **多维整理与批量导出**：Side Panel 侧边栏 + 全屏工作台双形态；支持分组、星标收藏、`#多标签`、来源站点筛选、全文搜索，按**摘录时间**与**内容字数长度**双向排序；支持批量改组/加标签/收藏/软删除回收站，一键复制 Markdown（含 Obsidian Callout 预设）或批量导出 `.md` / `.zip` / JSON 全量备份。
- **全局快捷键**：`Alt + S`（摘录选中内容）、`Alt + P`（一键净化摘录整页正文）、`Alt + B`（打开摘录侧边栏）。
- **v2.0 全新进阶能力**：DOM 区块点选摘录、网页区域框选截图、图片悬浮栏独立 `✕` 关闭键/四角停靠/`Alt` 零遮挡模式与登录态图片 Canvas 兜底、重访原网页自动恢复 4 色荧光笔高亮与悬停看备注、长文沉浸式阅读抽屉（含大纲目录与二次划词）、大列表增量滚动与搜索词高亮、`Shift` 范围连选与拖拽归组、独立多文件 `.zip` 导出、Obsidian 本地文件夹直写 & WebDAV/Gist 跨设备双向同步，以及可选 AI 摘要/推荐标签与划词双语译文摘录。

---

## 🛠️ 本地开发与构建

```bash
npm install
npm run build
```
