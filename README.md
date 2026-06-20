# BOSS 岗位自动沟通助手 / BOSS Job Communication Assistant

[中文](#中文说明) | [English](#english-guide)

一个用于 BOSS 直聘网页端的 Chrome 扩展：在用户已登录并准备好职位搜索结果页后，按固定间隔逐个选择左侧岗位，点击“立即沟通”，再选择“留在此页”。

A Chrome extension for the BOSS Zhipin web app. After the user signs in and prepares a job search results page, it selects jobs one by one, clicks **立即沟通** (Communicate Now), and then chooses **留在此页** (Stay on This Page) at a fixed interval.

> 本工具会真实发起岗位沟通。请先用少量岗位测试，并遵守 BOSS 直聘的使用条款和适用法律。
>
> This tool initiates real communication with recruiters. Test with a small batch first and comply with BOSS Zhipin's terms and applicable laws.

## 中文说明

### 功能

- 默认处理 `100` 个岗位，默认沟通间隔为 `7` 秒。
- 自动识别当前搜索词和左侧岗位列表，并显示岗位预览。
- 逐个点击岗位，在右侧详情中点击“立即沟通”。
- 在弹出的提示中点击“留在此页”，然后继续下一个岗位。
- 跳过已经沟通过或没有“立即沟通”按钮的岗位。
- 支持手动停止，并在连续三次找不到新岗位时自动结束。

### 安装

1. 下载或克隆本仓库。
2. 在 Chrome 地址栏打开 `chrome://extensions/`。
3. 打开右上角“开发者模式”。
4. 点击“加载已解压的扩展程序”，选择本仓库目录。
5. 更新代码后，在扩展卡片上点击刷新，并刷新 BOSS 搜索结果页。

### 使用

1. 在正常 Chrome 窗口中登录 BOSS 直聘。
2. 手动打开职位搜索结果页并搜索目标关键词，例如 `AI讲师`。
3. 确认左侧岗位列表与右侧详情都已正常加载。
4. 打开扩展，检查搜索词、岗位数量和预览。
5. 首次建议把数量改为 `3`，确认流程无误后再增加数量。
6. 点击“开始沟通”。

### 边界与隐私

- 扩展不会填写账号、密码或验证码，也不会绕过登录、安全验证或平台限制。
- 扩展仅在 `https://www.zhipin.com/web/geek/jobs` 搜索结果页运行。
- 扩展数据只保存在 Chrome 本地存储中，不会上传到外部服务器。
- BOSS 页面结构变化后，页面选择器可能需要更新。

## English Guide

### Features

- Processes `100` jobs by default with a default interval of `7` seconds.
- Detects the current keyword and left-hand job list, then shows a preview.
- Selects each job and clicks **立即沟通** in the right-hand details panel.
- Clicks **留在此页** in the prompt before continuing to the next job.
- Skips jobs that already have a conversation or do not provide the communication button.
- Supports manual stop and ends automatically after three attempts with no new jobs.

### Installation

1. Download or clone this repository.
2. Open `chrome://extensions/` in Chrome.
3. Enable **Developer mode**.
4. Click **Load unpacked** and select this repository directory.
5. After updating the code, click the extension card's refresh button and reload the BOSS search page.

### Usage

1. Sign in to BOSS Zhipin in a normal Chrome window.
2. Open a job search results page and search for the target keyword, such as `AI讲师`.
3. Confirm that the left-hand job list and right-hand details panel are loaded.
4. Open the extension and review the keyword, job count, and preview.
5. For the first run, set the quantity to `3`; increase it only after confirming the flow works correctly.
6. Click **Start**.

### Boundaries and Privacy

- The extension does not enter account credentials or verification codes, and it does not bypass login, security checks, or platform restrictions.
- It runs only on `https://www.zhipin.com/web/geek/jobs` search results pages.
- Extension data stays in Chrome local storage and is not uploaded to an external server.
- Page selectors may need updates when BOSS changes its website structure.

## Development / 开发

The extension uses Chrome Manifest V3 and has no build step or third-party runtime dependencies.

本扩展使用 Chrome Manifest V3，无需构建步骤，也没有第三方运行时依赖。

Run `npm test` to validate JavaScript syntax and translation coverage. / 运行 `npm test` 可检查 JavaScript 语法与翻译键完整性。

```text
.
├── _locales/          Chrome 中英文语言包 / Chinese and English locale files
├── content-script.js  页面识别与点击流程 / Page detection and click workflow
├── service-worker.js  任务状态与定时器 / Task state and scheduling
├── popup.html         扩展界面 / Extension interface
├── popup.css
├── popup.js
└── manifest.json
```

## Disclaimer / 免责声明

本项目与 BOSS 直聘及其运营方无关联。使用者应自行判断自动化操作是否适用于其账号和场景，并承担由此产生的责任。

This project is not affiliated with BOSS Zhipin or its operator. Users are responsible for determining whether automation is appropriate for their account and use case.
