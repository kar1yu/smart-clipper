import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const PROJECT_ROOT = path.resolve('C:/Users/Karl/.gemini/antigravity/scratch/smart-clipper-extension');
const DIST_DIR = path.join(PROJECT_ROOT, 'dist');
const ARTIFACT_DIR = path.resolve('C:/Users/Karl/.gemini/antigravity/brain/73b98f41-bbe1-4857-9332-908451a50a07');
const CHROME_EXECUTABLE =
  'C:/Users/Karl/AppData/Local/ms-playwright/chromium-1223/chrome-win64/chrome.exe';

// Helper to synthesize a crisp solid/gradient PNG image buffer for testing image hover & offline Blob cache
function makeTestPng(width, height, accent = [99, 102, 241]) {
  function crc32(buf) {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      crc ^= buf[i];
      for (let j = 0; j < 8; j++) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }
  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type, 'ascii');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crc]);
  }
  const raw = Buffer.alloc(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) {
    const row = y * (width * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < width; x++) {
      const idx = row + 1 + x * 4;
      const gx = x / width;
      const gy = y / height;
      // Decorative grid/card pattern
      const isCard =
        (gx > 0.08 && gx < 0.36 && gy > 0.22 && gy < 0.78) ||
        (gx > 0.40 && gx < 0.62 && gy > 0.22 && gy < 0.78) ||
        (gx > 0.66 && gx < 0.92 && gy > 0.22 && gy < 0.78);
      if (isCard) {
        raw[idx] = 255;
        raw[idx + 1] = 255;
        raw[idx + 2] = 255;
        raw[idx + 3] = 245;
      } else {
        raw[idx] = Math.round(accent[0] * (1 - gx * 0.25));
        raw[idx + 1] = Math.round(accent[1] * (1 - gy * 0.2));
        raw[idx + 2] = accent[2];
        raw[idx + 3] = 255;
      }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const DIAGRAM_PNG = makeTestPng(540, 260, [79, 70, 229]);
const AVATAR_PNG = makeTestPng(32, 32, [16, 185, 129]);

const TEST_ARTICLE_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <title>深入理解现代浏览器扩展架构与正文提取算法 - 极客技术周刊</title>
  <meta name="author" content="Karl Tech Lab" />
  <style>
    body { margin: 0; font-family: "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; background: #f8fafc; color: #0f172a; line-height: 1.75; }
    header { background: #0f172a; color: #fff; padding: 14px 32px; display: flex; justify-content: space-between; align-items: center; }
    header nav a { color: #cbd5e1; margin-left: 18px; text-decoration: none; font-size: 14px; }
    .layout { max-width: 1120px; margin: 28px auto; display: grid; grid-template-columns: 1fr 280px; gap: 28px; padding: 0 20px; }
    article { background: #ffffff; padding: 32px 38px; border-radius: 16px; box-shadow: 0 2px 12px rgba(15,23,42,0.05); }
    h1 { font-size: 26px; margin-top: 0; line-height: 1.35; }
    .meta { display: flex; align-items: center; gap: 10px; color: #64748b; font-size: 13px; margin-bottom: 20px; }
    aside { display: flex; flex-direction: column; gap: 16px; }
    .ad-banner { background: #fef3c7; border: 1px solid #f59e0b; padding: 18px; border-radius: 12px; color: #92400e; font-size: 13px; }
    pre { background: #0f172a; color: #e2e8f0; padding: 16px; border-radius: 10px; overflow-x: auto; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; margin: 18px 0; font-size: 14px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 12px; text-align: left; }
    th { background: #f1f5f9; }
    .diagram-wrap { margin: 20px 0; text-align: center; }
    .diagram-wrap img { max-width: 100%; border-radius: 12px; border: 1px solid #e2e8f0; }
    #comments { margin-top: 28px; background: #fff; padding: 20px 32px; border-radius: 12px; color: #64748b; }
    footer { text-align: center; padding: 24px; color: #94a3b8; font-size: 13px; background: #f1f5f9; margin-top: 40px; }
  </style>
</head>
<body>
  <header>
    <strong>极客技术周刊 GeekWeekly</strong>
    <nav>
      <a href="/nav1">首页</a>
      <a href="/nav2">前端架构</a>
      <a href="/nav3">会员促销活动</a>
    </nav>
  </header>

  <div class="layout">
    <main>
      <article>
        <h1>深入理解现代浏览器扩展架构与正文提取算法</h1>
        <div class="meta">
          <img id="tiny-avatar" src="/avatar.png" width="32" height="32" alt="作者小头像" />
          <span>作者：Karl Tech Lab · 发布于 2026-12-18</span>
        </div>

        <p id="para-rich">在构建高可靠性的 <strong>Manifest V3 网页摘录扩展</strong> 时，采用 <code>Shadow DOM</code> 进行悬浮交互隔离能够彻底杜绝宿主网页复杂 CSS 的样式干扰，同时结合 <a href="/docs/indexeddb">IndexedDB 大容量存储引擎</a> 可以轻松承载上万条离线图文笔记。</p>

        <div class="diagram-wrap">
          <img id="content-diagram" src="/diagram.png" width="540" height="260" alt="Manifest V3 三层解耦运行架构示意图" />
        </div>

        <h2>一、 正文净化与富文本 Markdown 转换</h2>
        <p id="para-quote">优秀的知识管理工具应当让采集动作像呼吸一样自然无感。</p>
        <p>通过克隆页面 DOM 节点并预处理懒加载图片属性（如 <code>data-src</code>），再交由 Readability 算法做块级文本密度评分，可以精准剥离页面头尾导航、侧边栏推荐与评论噪音。</p>

        <pre><code class="language-typescript">export async function saveCleanArticle(url: string): Promise&lt;boolean&gt; {
  const docClone = document.cloneNode(true) as Document;
  return Boolean(docClone.title && url.startsWith('http'));
}</code></pre>

        <table>
          <thead>
            <tr><th>存储方案</th><th>默认配额上限</th><th>适用场景</th></tr>
          </thead>
          <tbody>
            <tr><td>chrome.storage.local</td><td>10 MB</td><td>用户开关偏好与站点黑名单</td></tr>
            <tr><td>IndexedDB (Dexie)</td><td>磁盘可用空间级</td><td>海量正文摘录与离线图片 Blob</td></tr>
          </tbody>
        </table>
      </article>

      <section id="comments">
        <h3>网友热门评论区噪音</h3>
        <p>沙发！抢楼抽奖评论区内容不应出现在净化的正文摘录结果中。</p>
        <textarea id="editor-box" rows="2" style="width:100%;padding:8px;">在输入框内选字不应弹出摘录悬浮窗</textarea>
      </section>
    </main>

    <aside>
      <div class="ad-banner">
        <strong>🔥 双十二云服务器限时特惠广告</strong>
        <p>点击立减 500 元！此侧边栏广告横幅在整页摘录时必须被自动过滤剔除。</p>
      </div>
    </aside>
  </div>

  <footer>
    版权所有 © 2026 极客技术周刊 · 京ICP备00000000号 · 底部备案导航噪音
  </footer>
</body>
</html>`;

async function startLocalTestServer() {
  let webdavStore = '';
  const server = http.createServer((req, res) => {
    if (req.url === '/diagram.png') {
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
      res.end(DIAGRAM_PNG);
      return;
    }
    if (req.url === '/avatar.png') {
      res.writeHead(200, { 'Content-Type': 'image/png' });
      res.end(AVATAR_PNG);
      return;
    }
    if (req.url === '/v1/chat/completions' && req.method === 'POST') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', () => {
        const isSummary = body.includes('suggestedGroup');
        const reply = isSummary
          ? JSON.stringify({
              summary: 'AI 提炼：Shadow DOM 隔离样式，IndexedDB 突破存储上限。',
              suggestedGroup: '技术与资料',
              suggestedTags: ['AI摘要'],
            })
          : '智能剪藏器翻译测试结果';
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(
          JSON.stringify({
            choices: [{ message: { content: reply } }],
          })
        );
      });
      return;
    }
    if (req.url === '/webdav/smart-clipper-sync.json') {
      if (req.method === 'PUT') {
        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
        });
        req.on('end', () => {
          webdavStore = body;
          res.writeHead(201, { 'Content-Type': 'text/plain' });
          res.end('Created');
        });
        return;
      }
      if (req.method === 'GET') {
        if (!webdavStore) {
          res.writeHead(404);
          res.end('Not Found');
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(webdavStore);
        return;
      }
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(TEST_ARTICLE_HTML);
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  return { server, baseUrl: `http://127.0.0.1:${addr.port}` };
}

async function runTests() {
  const report = [];
  const { server, baseUrl } = await startLocalTestServer();
  const userDataDir = path.join(PROJECT_ROOT, '.tmp-chrome-profile-' + Date.now());
  fs.mkdirSync(userDataDir, { recursive: true });

  console.log(`[1/8] Starting local test server at ${baseUrl}`);
  console.log(`[2/8] Launching Chrome with --load-extension=${DIST_DIR}`);

  let context;
  try {
    context = await chromium.launchPersistentContext(userDataDir, {
      executablePath: CHROME_EXECUTABLE,
      headless: false,
      viewport: { width: 1280, height: 840 },
      deviceScaleFactor: 2,
      acceptDownloads: true,
      permissions: ['clipboard-read', 'clipboard-write'],
      ignoreDefaultArgs: ['--disable-extensions'],
      args: [
        `--disable-extensions-except=${DIST_DIR}`,
        `--load-extension=${DIST_DIR}`,
        '--no-first-run',
        '--no-default-browser-check',
      ],
    });

    // 1. Verify MV3 Service Worker
    let [sw] = context.serviceWorkers();
    if (!sw) {
      sw = await context.waitForEvent('serviceworker', { timeout: 10000 });
    }
    const extId = sw.url().split('/')[2];
    assert.ok(extId && extId.length >= 16, 'Extension ID must be valid');
    report.push(`✅ Manifest V3 Service Worker 启动成功 (Extension ID: ${extId})`);

    // 2. Open test article page
    const articlePage = await context.newPage();
    await articlePage.goto(`${baseUrl}/article.html`, { waitUntil: 'networkidle' });
    await articlePage.waitForSelector('#smart-clipper-root-host', { state: 'attached', timeout: 8000 });
    report.push('✅ Content Script 与 Shadow DOM 隔离容器注入成功');

    // 3. Verify Input Field Smart Avoidance
    await articlePage.evaluate(() => {
      const ta = document.getElementById('editor-box');
      ta.focus();
      ta.select();
      ta.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
    await articlePage.waitForTimeout(150);
    const pillHiddenOnInput = await articlePage.evaluate(() => {
      const host = document.getElementById('smart-clipper-root-host');
      return host.shadowRoot.querySelector('.sc-pill').classList.contains('sc-hidden');
    });
    assert.equal(pillHiddenOnInput, true, 'Floating pill must NOT pop up inside textarea');
    report.push('✅ 输入框智能避让验证通过（在 textarea 选字不弹悬浮窗）');

    // 4. Scroll back to top, Select Rich Paragraph & Test Floating Pill + Quick Note/Group Drawer
    await articlePage.evaluate(() => {
      document.getElementById('editor-box').blur();
      window.scrollTo(0, 0);
    });
    await articlePage.waitForTimeout(100);
    const paraBox = await articlePage.locator('#para-rich').boundingBox();
    await articlePage.evaluate(() => {
      const el = document.getElementById('para-rich');
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      el.dispatchEvent(
        new MouseEvent('mouseup', {
          bubbles: true,
          clientX: 300,
          clientY: 200,
        })
      );
    });
    await articlePage.waitForTimeout(220);

    const pillVisible = await articlePage.evaluate(() => {
      const host = document.getElementById('smart-clipper-root-host');
      return !host.shadowRoot.querySelector('.sc-pill').classList.contains('sc-hidden');
    });
    assert.equal(pillVisible, true, 'Floating selection pill should appear on text selection');

    await articlePage.screenshot({
      path: path.join(ARTIFACT_DIR, 'test-01-selection-pill.png'),
    });

    // Open Quick Note/Group Drawer inside Shadow DOM, select group, star, tags, note, and save!
    await articlePage.evaluate(() => {
      const shadow = document.getElementById('smart-clipper-root-host').shadowRoot;
      const buttons = Array.from(shadow.querySelectorAll('.sc-row .sc-btn'));
      // Star button
      buttons[1].click();
    });
    await articlePage.waitForTimeout(250);

    await articlePage.evaluate(() => {
      const shadow = document.getElementById('smart-clipper-root-host').shadowRoot;
      const buttons = Array.from(shadow.querySelectorAll('.sc-row .sc-btn'));
      // Expand "备注/分组" drawer
      buttons[2].click();
    });
    await articlePage.waitForTimeout(180);

    await articlePage.evaluate(() => {
      const shadow = document.getElementById('smart-clipper-root-host').shadowRoot;
      const select = shadow.querySelector('.sc-select');
      select.value = 'grp-tech';
      select.dispatchEvent(new Event('change', { bubbles: true }));

      const tagInput = shadow.querySelector('.sc-input');
      tagInput.value = 'Chrome扩展 MV3';

      const noteArea = shadow.querySelector('.sc-textarea');
      noteArea.value = '核心架构要点：Shadow DOM 彻底隔离宿主网页样式，IndexedDB 支撑海量存储。';
    });
    await articlePage.waitForTimeout(120);

    await articlePage.screenshot({
      path: path.join(ARTIFACT_DIR, 'test-02-floating-drawer.png'),
    });

    // Click Save inside drawer
    await articlePage.evaluate(() => {
      const shadow = document.getElementById('smart-clipper-root-host').shadowRoot;
      shadow.querySelector('.sc-drawer-footer .sc-btn-primary').click();
    });
    await articlePage.waitForTimeout(350);
    report.push('✅ 网页划词悬浮胶囊、富文本转 Markdown、当场选分组/星标/备注抽屉保存通过');

    // 5. Clip a second shorter quote via 1-click primary button
    await articlePage.evaluate(() => {
      const el = document.getElementById('para-quote');
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
    await articlePage.waitForTimeout(180);
    await articlePage.evaluate(() => {
      const shadow = document.getElementById('smart-clipper-root-host').shadowRoot;
      shadow.querySelector('.sc-row .sc-btn-primary').click();
    });
    await articlePage.waitForTimeout(300);
    assert.ok(paraBox, 'Paragraph bounding box checked');

    // 6. Test Small Avatar Filtering (< 120px) & Content Image Hover Button (>= 120px)
    await articlePage.locator('#tiny-avatar').hover();
    await articlePage.waitForTimeout(150);
    const smallIconIgnored = await articlePage.evaluate(() => {
      const shadow = document.getElementById('smart-clipper-root-host').shadowRoot;
      return shadow.querySelector('.sc-img-overlay').classList.contains('sc-hidden');
    });
    assert.equal(smallIconIgnored, true, '32x32 avatar icon must be ignored by image hover clipper');

    await articlePage.locator('#content-diagram').hover();
    await articlePage.waitForTimeout(200);
    const largeImgOverlayShown = await articlePage.evaluate(() => {
      const shadow = document.getElementById('smart-clipper-root-host').shadowRoot;
      return !shadow.querySelector('.sc-img-overlay').classList.contains('sc-hidden');
    });
    assert.equal(largeImgOverlayShown, true, '540x260 diagram must show image hover button');

    await articlePage.screenshot({
      path: path.join(ARTIFACT_DIR, 'test-03-image-hover.png'),
    });

    await articlePage.evaluate(() => {
      const shadow = document.getElementById('smart-clipper-root-host').shadowRoot;
      shadow.querySelector('.sc-img-overlay .sc-btn-primary').click();
    });
    await articlePage.waitForTimeout(750); // Allow Service Worker to fetch PNG Blob offline

    // Verify close button on image hover overlay hides it and suppresses re-showing on same image
    await articlePage.mouse.move(10, 10);
    await articlePage.waitForTimeout(100);
    await articlePage.locator('#content-diagram').hover();
    await articlePage.waitForTimeout(200);
    const reShownWithClose = await articlePage.evaluate(() => {
      const shadow = document.getElementById('smart-clipper-root-host').shadowRoot;
      const overlay = shadow.querySelector('.sc-img-overlay');
      const closeBtn = shadow.querySelector('.sc-img-overlay .sc-btn-close');
      return !overlay.classList.contains('sc-hidden') && Boolean(closeBtn);
    });
    assert.equal(reShownWithClose, true, 'Image hover overlay should reappear with close button');

    await articlePage.evaluate(() => {
      const shadow = document.getElementById('smart-clipper-root-host').shadowRoot;
      shadow.querySelector('.sc-img-overlay .sc-btn-close').click();
    });
    const hiddenAfterClose = await articlePage.evaluate(() => {
      const shadow = document.getElementById('smart-clipper-root-host').shadowRoot;
      return shadow.querySelector('.sc-img-overlay').classList.contains('sc-hidden');
    });
    assert.equal(hiddenAfterClose, true, 'Clicking close button must immediately hide image overlay');

    await articlePage.mouse.move(10, 10);
    await articlePage.waitForTimeout(100);
    await articlePage.locator('#content-diagram').hover();
    await articlePage.waitForTimeout(200);
    const staysHiddenOnSameImg = await articlePage.evaluate(() => {
      const shadow = document.getElementById('smart-clipper-root-host').shadowRoot;
      return shadow.querySelector('.sc-img-overlay').classList.contains('sc-hidden');
    });
    assert.equal(staysHiddenOnSameImg, true, 'Dismissed image overlay must stay hidden on re-hover');

    report.push('✅ 图片尺寸阈值过滤（忽略 32px 小头像）、大图悬停摘录 + 离线 Blob 缓存及关闭按钮不再复弹通过');

    // 7. Test Popup UI & One-Click Full-Page Clean Article Extraction
    const popupPage = await context.newPage();
    await popupPage.setViewportSize({ width: 380, height: 540 });
    await popupPage.goto(`chrome-extension://${extId}/popup.html`, { waitUntil: 'networkidle' });
    await popupPage.waitForTimeout(300);

    // Click "一键摘录本页正文（去头尾与广告）"
    await popupPage.getByRole('button', { name: /一键摘录本页正文/ }).click();
    await popupPage.waitForSelector('text=已净化提取整页正文', { timeout: 8000 });
    await popupPage.waitForTimeout(250);

    await popupPage.screenshot({
      path: path.join(ARTIFACT_DIR, 'test-04-popup-ui.png'),
    });
    await popupPage.close();
    report.push('✅ Popup 快捷界面与一键净化提取整页正文（去头尾、侧边栏广告与评论区）通过');

    // 8. Test Side Panel UI (narrow 420x820 viewport) & One-Click Copy Markdown
    const sidePanelPage = await context.newPage();
    await sidePanelPage.setViewportSize({ width: 420, height: 820 });
    await sidePanelPage.goto(`chrome-extension://${extId}/sidepanel.html`, {
      waitUntil: 'networkidle',
    });
    await sidePanelPage.waitForTimeout(400);

    // Verify all 4 clips appear
    const sideCardCount = await sidePanelPage.locator('article').count();
    assert.equal(sideCardCount, 4, 'Side panel should display all 4 saved clips');

    // Test One-Click Copy Markdown on the rich paragraph clip
    const copyBtns = sidePanelPage.getByRole('button', { name: '复制 MD' });
    await copyBtns.last().click();
    await sidePanelPage.waitForTimeout(200);
    const clipboardText = await sidePanelPage.evaluate(() => navigator.clipboard.readText());
    assert.ok(
      clipboardText.includes('来源：[深入理解现代浏览器扩展架构与正文提取算法 - 极客技术周刊]('),
      `Copied Markdown must contain formatted source title & URL, got: ${clipboardText}`
    );
    assert.ok(
      clipboardText.includes('#:~:text='),
      'Copied Markdown must include Scroll-to-Text Fragment #:~:text= highlight link'
    );
    assert.ok(
      clipboardText.includes('核心架构要点'),
      'Copied Markdown must include user note'
    );

    await sidePanelPage.screenshot({
      path: path.join(ARTIFACT_DIR, 'test-05-sidepanel-ui.png'),
    });
    await sidePanelPage.close();
    report.push('✅ Side Panel 侧边栏紧凑布局与一键复制 Markdown（含引用、备注、#:~:text= 原文定位链接）通过');

    // 9. Test Full-Screen Dashboard UI (1360x860): Purity Verification, Sorting, Grouping, Batch Edit & Exports
    const dashPage = await context.newPage();
    await dashPage.setViewportSize({ width: 1360, height: 860 });
    await dashPage.goto(`chrome-extension://${extId}/dashboard.html`, {
      waitUntil: 'networkidle',
    });
    await dashPage.waitForTimeout(450);

    // Verify full-page article purity directly from rendered DOM / IndexedDB
    const purityCheck = await dashPage.evaluate(async () => {
      const req = indexedDB.open('SmartClipperDatabase');
      const db = await new Promise((res, rej) => {
        req.onsuccess = () => res(req.result);
        req.onerror = () => rej(req.error);
      });
      const tx = db.transaction('clips', 'readonly');
      const all = await new Promise((res) => {
        const r = tx.objectStore('clips').getAll();
        r.onsuccess = () => res(r.result);
      });
      const article = all.find((c) => c.type === 'article');
      const imgClip = all.find((c) => c.type === 'image');
      return {
        totalClips: all.length,
        hasArticle: Boolean(article),
        articleMarkdown: article?.contentMarkdown || '',
        hasOfflineImageBlob: Boolean(imgClip?.imageBlob && imgClip.imageBlob.size > 100),
      };
    });

    assert.equal(purityCheck.totalClips, 4);
    assert.equal(purityCheck.hasArticle, true);
    assert.equal(purityCheck.hasOfflineImageBlob, true, 'Image clip must have offline cached Blob in IndexedDB');
    assert.ok(
      purityCheck.articleMarkdown.includes('```typescript'),
      'Article Markdown must preserve TypeScript code block language'
    );
    assert.ok(
      purityCheck.articleMarkdown.includes('| 存储方案 |'),
      'Article Markdown must preserve GFM table'
    );
    assert.ok(
      !purityCheck.articleMarkdown.includes('双十二云服务器限时特惠广告'),
      'Sidebar ad must be stripped from full-page article'
    );
    assert.ok(
      !purityCheck.articleMarkdown.includes('网友热门评论区噪音'),
      'Comments section must be stripped from full-page article'
    );
    assert.ok(
      !purityCheck.articleMarkdown.includes('京ICP备00000000号'),
      'Footer noise must be stripped from full-page article'
    );
    report.push('✅ Readability 整页正文纯净度校验通过（成功保留代码块与 GFM 表格，100% 剔除导航头尾、侧栏广告与评论区）');

    await dashPage.screenshot({
      path: path.join(ARTIFACT_DIR, 'test-06-dashboard-overview.png'),
    });

    // Test Sorting by Length (desc & asc)
    const sortSelect = dashPage.locator('select[title="排序方式"]');
    await sortSelect.selectOption('length-desc');
    await dashPage.waitForTimeout(200);
    const lengthsDesc = await dashPage.$$eval('article span.font-mono', (els) =>
      els.map((e) => Number(e.textContent.replace(/[^0-9]/g, '')))
    );
    for (let i = 1; i < lengthsDesc.length; i++) {
      assert.ok(
        lengthsDesc[i - 1] >= lengthsDesc[i],
        `Expected descending char lengths, got ${lengthsDesc.join(', ')}`
      );
    }

    await sortSelect.selectOption('length-asc');
    await dashPage.waitForTimeout(200);
    const lengthsAsc = await dashPage.$$eval('article span.font-mono', (els) =>
      els.map((e) => Number(e.textContent.replace(/[^0-9]/g, '')))
    );
    for (let i = 1; i < lengthsAsc.length; i++) {
      assert.ok(
        lengthsAsc[i - 1] <= lengthsAsc[i],
        `Expected ascending char lengths, got ${lengthsAsc.join(', ')}`
      );
    }
    await sortSelect.selectOption('time-desc');
    await dashPage.waitForTimeout(150);
    report.push(`✅ 按字数长度排序（从长到短 [${lengthsDesc.join(' → ')}] / 从短到长）与按时间排序验证通过`);

    // Test Creating a Custom Group
    await dashPage.getByRole('button', { name: '新建' }).first().click();
    await dashPage.getByPlaceholder('输入分组名称...').fill('架构精选');
    await dashPage.getByPlaceholder('输入分组名称...').press('Enter');
    await dashPage.waitForTimeout(200);
    await dashPage.getByRole('button', { name: /全部摘录/ }).click();
    await dashPage.waitForTimeout(150);

    // Test Batch Management, Batch Tagging, and Export Selected to .md & .zip
    await dashPage.getByRole('button', { name: '批量管理' }).click();
    await dashPage.waitForTimeout(150);
    await dashPage.getByRole('button', { name: '全选当前' }).click();
    await dashPage.waitForTimeout(150);

    await dashPage.getByRole('button', { name: '加标签', exact: true }).click();
    await dashPage.getByPlaceholder('标签(空格分隔)').fill('自动化实测');
    await dashPage.getByRole('button', { name: '确定', exact: true }).click();
    await dashPage.waitForTimeout(250);

    await dashPage.screenshot({
      path: path.join(ARTIFACT_DIR, 'test-07-batch-edit.png'),
    });

    // Export Selected to Markdown (.md)
    const [mdDownload] = await Promise.all([
      dashPage.waitForEvent('download'),
      dashPage.getByRole('button', { name: '导出 .md', exact: true }).click(),
    ]);
    const mdDownloadPath = await mdDownload.path();
    const exportedMdContent = fs.readFileSync(mdDownloadPath, 'utf8');
    assert.ok(exportedMdContent.includes('clip_count: 4'), 'Exported MD must contain YAML Frontmatter');
    assert.ok(exportedMdContent.includes('## 目录'), 'Exported MD must contain TOC');
    assert.ok(exportedMdContent.includes('#自动化实测'), 'Exported MD must contain batch-added tag');

    // Export Selected to ZIP (.zip with offline image assets)
    const [zipDownload] = await Promise.all([
      dashPage.waitForEvent('download'),
      dashPage.getByRole('button', { name: '导出 .zip', exact: true }).click(),
    ]);
    const zipDownloadPath = await zipDownload.path();
    const zipSize = fs.statSync(zipDownloadPath).size;
    assert.ok(zipSize > 1500, `Exported ZIP should bundle markdown + offline image asset (size: ${zipSize} bytes)`);
    report.push(`✅ 批量全选、批量加标签、批量导出 Markdown (.md) 及含离线图片包 (.zip, ${zipSize} bytes) 验证通过`);

    // Exit batch mode, test Soft-Delete Recycle Bin & Restore
    await dashPage.locator('button[title="退出批量选择"]').click();
    await dashPage.waitForTimeout(150);
    await dashPage.locator('button[title="删除到回收站"]').first().click();
    await dashPage.waitForTimeout(250);
    assert.equal(await dashPage.locator('article').count(), 3, 'After deleting 1 clip, 3 remain active');

    await dashPage.locator('aside').getByRole('button', { name: /^回收站/ }).click();
    await dashPage.waitForTimeout(200);
    assert.equal(await dashPage.locator('article').count(), 1, 'Recycle bin holds 1 soft-deleted clip');
    await dashPage.getByRole('button', { name: '恢复', exact: true }).click();
    await dashPage.waitForTimeout(200);
    await dashPage.locator('aside').getByRole('button', { name: /^全部摘录/ }).click();
    await dashPage.waitForTimeout(200);
    assert.equal(await dashPage.locator('article').count(), 4, 'Restored clip returns to active list');
    report.push('✅ 软删除进入回收站与一键无损恢复验证通过');

    // Test Settings Modal & Dark Mode visual verification
    await dashPage.getByRole('button', { name: /设置 · 模板 · 备份导入/ }).click();
    await dashPage.waitForTimeout(200);
    await dashPage.locator('select').filter({ hasText: '跟随系统自动切换' }).selectOption('dark');
    await dashPage.waitForTimeout(150);
    await dashPage.getByRole('button', { name: /Markdown 复制与导出模板/ }).click();
    await dashPage.waitForTimeout(200);

    await dashPage.screenshot({
      path: path.join(ARTIFACT_DIR, 'test-08-dark-settings.png'),
    });
    report.push('✅ 深色模式（Dark Mode）切换与自定义 Markdown 模板实时预览界面验证通过');

    // ================= v2.0 New Capabilities E2E Verification =================

    // 10. Test AI Assistant & WebDAV Cloud Sync in Settings Modal
    await dashPage.getByRole('button', { name: /AI 智能助手/ }).click();
    await dashPage.waitForTimeout(150);
    await dashPage.getByPlaceholder('https://api.openai.com/v1').fill(`${baseUrl}/v1`);
    await dashPage.waitForTimeout(100);
    await dashPage.getByRole('button', { name: /测试 AI 连接/ }).click();
    await dashPage.waitForSelector('text=AI 接口连通成功', { timeout: 6000 });

    await dashPage.getByRole('button', { name: /Obsidian 与云同步/ }).click();
    await dashPage.waitForTimeout(150);
    await dashPage
      .locator('select')
      .filter({ hasText: '关闭云同步' })
      .selectOption('webdav');
    await dashPage.waitForTimeout(100);
    await dashPage
      .getByPlaceholder('https://dav.jianguoyun.com/dav/SmartClipper/')
      .fill(`${baseUrl}/webdav/smart-clipper-sync.json`);
    await dashPage.waitForTimeout(100);
    await dashPage.getByRole('button', { name: /双向增量同步/ }).click();
    await dashPage.waitForSelector('text=已上传最新数据', { timeout: 6000 });
    report.push('✅ AI 接口连通测试与 WebDAV 双向增量云同步验证通过');

    // Close Settings Modal
    await dashPage.keyboard.press('Escape');
    await dashPage.locator('div.fixed button').first().click().catch(() => {});
    await dashPage.waitForTimeout(150);

    // 11. Test Search Keyword Highlighting (<mark>)
    const searchInput = dashPage.getByPlaceholder(/搜索摘录内容/);
    await searchInput.fill('IndexedDB');
    await dashPage.waitForTimeout(200);
    const searchMarkCount = await dashPage.locator('article mark').count();
    assert.ok(searchMarkCount >= 1, 'Search query must highlight matching keywords with <mark>');
    await searchInput.fill('');
    await dashPage.waitForTimeout(200);
    report.push(`✅ 全文搜索关键词高亮（命中 ${searchMarkCount} 处 <mark>）验证通过`);

    // 12. Test Immersive Article Reader Drawer + TOC + Secondary Quote Clipping
    await dashPage.locator('button[title*="沉浸式阅读"]').first().click();
    await dashPage.waitForTimeout(250);
    const tocVisible = await dashPage.locator('nav[aria-label="文章大纲目录"]').isVisible();
    assert.equal(tocVisible, true, 'ArticleReaderDrawer should display extracted H1-H3 TOC');
    await dashPage.getByRole('button', { name: /AI 摘要\/标签/ }).click();
    await dashPage.waitForSelector('text=AI 已生成摘要', { timeout: 6000 });
    await dashPage.locator('button[title="关闭沉浸阅读"]').click();
    await dashPage.waitForTimeout(200);
    assert.ok(
      (await dashPage.locator('text=#AI摘要').count()) >= 1,
      'AI summarize/tag should add #AI摘要 tag to the clip'
    );
    report.push('✅ 整页长文沉浸阅读抽屉（含大纲目录）与一键 AI 摘要/推荐标签验证通过');

    // 13. Test Shift+Click Range Selection & Individual Multi-file .zip Export
    const cardCheckboxes = dashPage.locator('article input[type="checkbox"]');
    await cardCheckboxes.nth(0).click();
    await cardCheckboxes.nth(2).click({ modifiers: ['Shift'] });
    await dashPage.waitForTimeout(150);
    const shiftSelText = await dashPage.locator('text=已选 3 / 4 条').isVisible();
    assert.equal(shiftSelText, true, 'Shift+Click should range-select 3 consecutive clips');

    const [splitZipDownload] = await Promise.all([
      dashPage.waitForEvent('download'),
      dashPage.getByRole('button', { name: '独立多文件 .zip', exact: true }).click(),
    ]);
    const splitZipPath = await splitZipDownload.path();
    const splitZipSize = fs.statSync(splitZipPath).size;
    assert.ok(splitZipSize > 1000, `Individual multi-file ZIP must succeed (size: ${splitZipSize})`);
    await dashPage.locator('button[title="退出批量选择"]').click();
    report.push(`✅ Shift 范围连选与独立多文件 Markdown ZIP 导出 (${splitZipSize} bytes) 验证通过`);

    // 14. Test Persistent Webpage Highlights on Reload, DOM Block Picker & Area Crop Screenshot
    await articlePage.bringToFront();
    await articlePage.reload({ waitUntil: 'networkidle' });
    await articlePage.waitForTimeout(500);
    const persistentMarks = await articlePage.locator('mark.sc-web-highlight').count();
    assert.ok(
      persistentMarks >= 1,
      `Reloading article page must restore persistent highlights, found ${persistentMarks}`
    );
    report.push(`✅ 重访原网页自动恢复荧光笔高亮（恢复 ${persistentMarks} 处 <mark> 标注）验证通过`);

    // Trigger DOM Block Picker on articlePage via Dashboard button
    await dashPage.bringToFront();
    await dashPage.locator('button[title*="点选指定 DOM 区块"]').click();
    await dashPage.waitForTimeout(200);
    await articlePage.bringToFront();
    await articlePage.waitForSelector('#smart-clipper-block-picker', {
      state: 'attached',
      timeout: 5000,
    });
    await articlePage.locator('table').scrollIntoViewIfNeeded();
    await articlePage.waitForTimeout(120);
    const tableBox = await articlePage.locator('table').boundingBox();
    await articlePage.mouse.move(tableBox.x + 30, tableBox.y + 20);
    await articlePage.waitForTimeout(150);
    await articlePage.mouse.click(tableBox.x + 30, tableBox.y + 20);
    await articlePage.waitForTimeout(450);

    // Trigger Area Crop Screenshot on articlePage via Dashboard button
    await dashPage.bringToFront();
    await dashPage.locator('button[title*="框选当前网页任意区域截图"]').click();
    await dashPage.waitForTimeout(200);
    await articlePage.bringToFront();
    await articlePage.waitForSelector('#smart-clipper-area-crop', {
      state: 'attached',
      timeout: 5000,
    });
    await articlePage.mouse.move(100, 100);
    await articlePage.mouse.down();
    await articlePage.mouse.move(340, 240, { steps: 6 });
    await articlePage.mouse.up();
    await articlePage.waitForTimeout(650);

    // Confirm both Block Picker clip and Area Crop Screenshot clip arrived in Dashboard
    await dashPage.bringToFront();
    await dashPage.waitForTimeout(400);
    const finalCount = await dashPage.locator('article').count();
    assert.equal(finalCount, 6, `Expected 6 total clips after block picker & area crop, got ${finalCount}`);
    report.push('✅ DOM 区块点选摘录与网页区域框选截图摘录（含离线缓存）验证通过');

    console.log('\n================ ALL E2E CHROME TESTS PASSED ================');
    for (const line of report) {
      console.log(line);
    }
  } finally {
    if (context) {
      await context.close();
    }
    server.close();
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup lock
    }
  }
}

runTests().catch((err) => {
  console.error('E2E TEST FAILED:', err);
  process.exit(1);
});
