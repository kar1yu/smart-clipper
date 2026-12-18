(function () {
  // 1. Theme Toggle
  const htmlEl = document.documentElement;
  const themeBtn = document.getElementById('theme-toggle');
  const savedTheme = localStorage.getItem('sc_website_theme');
  if (savedTheme === 'light' || savedTheme === 'dark') {
    htmlEl.setAttribute('data-theme', savedTheme);
  }
  function syncThemeIcon() {
    const isLight = htmlEl.getAttribute('data-theme') === 'light';
    themeBtn.textContent = isLight ? '🌙' : '☀️';
  }
  syncThemeIcon();

  themeBtn.addEventListener('click', () => {
    const next = htmlEl.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    htmlEl.setAttribute('data-theme', next);
    localStorage.setItem('sc_website_theme', next);
    syncThemeIcon();
  });

  // Toast Helper
  const toastEl = document.getElementById('site-toast');
  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = '✨ ' + msg;
    toastEl.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add('hidden');
    }, 2600);
  }

  // Copy chrome://extensions/ helper
  const copyExtBtn = document.getElementById('copy-ext-url');
  copyExtBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText('chrome://extensions/');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = 'chrome://extensions/';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    copyExtBtn.textContent = '✓ 已复制';
    showToast('已复制 chrome://extensions/，可直接在浏览器地址栏粘贴打开');
    setTimeout(() => {
      copyExtBtn.textContent = '复制地址';
    }, 1800);
  });

  // 2. Interactive Screenshot Showcase Tabs
  const galleryTabs = document.querySelectorAll('.gallery-tab');
  const activeImg = document.getElementById('gallery-active-img');
  const activeDesc = document.getElementById('gallery-active-desc');

  galleryTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      galleryTabs.forEach((t) => t.classList.remove('active'));
      btn.classList.add('active');
      activeImg.src = btn.getAttribute('data-img');
      activeDesc.textContent = btn.getAttribute('data-desc');
    });
  });

  // 3. Live Interactive Clipper Playground
  let demoClips = [
    {
      id: 'c1',
      type: '划词',
      text: 'Smart Clipper 在划词与摘图瞬间即将富文本链接、代码块以及图片的二进制 Blob 持久化至浏览器本地 IndexedDB 中。',
      note: '核心优势：断网或原网页失效依然可用',
      isFavorite: true,
      createdAt: Date.now() - 120000,
    },
    {
      id: 'c2',
      type: '划词',
      text: '一切都在毫秒级响应中完成。',
      note: '',
      isFavorite: false,
      createdAt: Date.now() - 60000,
    },
  ];

  let currentFilter = 'all';
  let currentSort = 'time-desc';
  let pendingSelectionText = '';

  const clipsContainer = document.getElementById('demo-clips-container');
  const countBadge = document.getElementById('demo-count-badge');
  const sortSelect = document.getElementById('demo-sort-select');
  const filterBtns = document.querySelectorAll('.filter-tab');
  const floatingPill = document.getElementById('demo-floating-pill');
  const articleArea = document.getElementById('demo-article-area');

  function formatClipMarkdown(item) {
    const quote = item.type === '整页正文' ? item.text : '> ' + item.text.replace(/\n/g, '\n> ');
    const notePart = item.note ? `\n\n💡 **备注**：${item.note}` : '';
    return `${quote}${notePart}\n\n🔗 来源：[现代知识工作流周刊](https://smart-clipper.demo/article#:~:text=${encodeURIComponent(
      item.text.slice(0, 18)
    )})`;
  }

  function renderDemoClips() {
    countBadge.textContent = `${demoClips.length} 条`;

    const list = demoClips
      .filter((c) => (currentFilter === 'fav' ? c.isFavorite : true))
      .sort((a, b) => {
        if (currentSort === 'time-desc') return b.createdAt - a.createdAt;
        if (currentSort === 'time-asc') return a.createdAt - b.createdAt;
        if (currentSort === 'length-desc') return b.text.length - a.text.length;
        if (currentSort === 'length-asc') return a.text.length - b.text.length;
        return 0;
      });

    if (list.length === 0) {
      clipsContainer.innerHTML = `<div style="text-align:center;padding:36px 12px;color:var(--text-muted);font-size:0.84rem;">暂无符合条件的摘录，去左侧划选一段文字试试吧！</div>`;
      return;
    }

    clipsContainer.innerHTML = '';
    list.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'demo-clip-card';

      const head = document.createElement('div');
      head.className = 'demo-clip-head';
      head.innerHTML = `
        <span><span class="demo-badge">${item.type}</span> · ${item.text.length} 字</span>
        <button type="button" class="demo-action-btn" data-star="${item.id}" title="切换收藏">
          ${item.isFavorite ? '⭐ 已收藏' : '☆ 收藏'}
        </button>
      `;

      const body = document.createElement('div');
      body.className = 'demo-clip-text';
      body.textContent = item.text.length > 160 ? item.text.slice(0, 160) + '...' : item.text;

      card.appendChild(head);
      card.appendChild(body);

      if (item.note) {
        const noteEl = document.createElement('div');
        noteEl.className = 'demo-clip-note';
        noteEl.textContent = '💡 备注：' + item.note;
        card.appendChild(noteEl);
      }

      const actions = document.createElement('div');
      actions.className = 'demo-clip-actions';
      actions.innerHTML = `
        <button type="button" class="demo-action-btn" data-copy="${item.id}">📋 复制 MD</button>
        <div>
          <button type="button" class="demo-action-btn" data-editnote="${item.id}">💬 备注</button>
          <button type="button" class="demo-action-btn" data-del="${item.id}">🗑️ 删除</button>
        </div>
      `;
      card.appendChild(actions);
      clipsContainer.appendChild(card);
    });
  }

  clipsContainer.addEventListener('click', async (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;

    const starId = btn.getAttribute('data-star');
    if (starId) {
      const target = demoClips.find((c) => c.id === starId);
      if (target) {
        target.isFavorite = !target.isFavorite;
        renderDemoClips();
      }
      return;
    }

    const copyId = btn.getAttribute('data-copy');
    if (copyId) {
      const target = demoClips.find((c) => c.id === copyId);
      if (target) {
        const md = formatClipMarkdown(target);
        try {
          await navigator.clipboard.writeText(md);
        } catch {
          // ignore
        }
        btn.textContent = '✓ 已复制 MD';
        showToast('已按 Markdown 格式复制摘录内容与来源定位链接');
        setTimeout(() => {
          btn.textContent = '📋 复制 MD';
        }, 1500);
      }
      return;
    }

    const noteId = btn.getAttribute('data-editnote');
    if (noteId) {
      const target = demoClips.find((c) => c.id === noteId);
      if (target) {
        const input = window.prompt('为这条摘录添加/修改备注：', target.note || '');
        if (input !== null) {
          target.note = input.trim();
          renderDemoClips();
          showToast('备注已更新');
        }
      }
      return;
    }

    const delId = btn.getAttribute('data-del');
    if (delId) {
      demoClips = demoClips.filter((c) => c.id !== delId);
      renderDemoClips();
      showToast('已移除该条演示摘录');
    }
  });

  filterBtns.forEach((b) => {
    b.addEventListener('click', () => {
      filterBtns.forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      currentFilter = b.getAttribute('data-filter');
      renderDemoClips();
    });
  });

  sortSelect.addEventListener('change', () => {
    currentSort = sortSelect.value;
    renderDemoClips();
  });

  // Text selection inside simulated webpage
  articleArea.addEventListener('mouseup', () => {
    setTimeout(() => {
      const sel = window.getSelection();
      const text = sel ? sel.toString().trim() : '';
      if (!text || text.length < 2 || !articleArea.contains(sel.anchorNode)) {
        floatingPill.classList.add('hidden');
        return;
      }
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      pendingSelectionText = text;
      floatingPill.classList.remove('hidden');

      const pillWidth = floatingPill.offsetWidth || 240;
      const left = Math.max(12, Math.min(window.innerWidth - pillWidth - 12, rect.left + rect.width / 2 - pillWidth / 2));
      const top = Math.max(12, rect.top - 48);
      floatingPill.style.left = `${Math.round(left)}px`;
      floatingPill.style.top = `${Math.round(top)}px`;
    }, 30);
  });

  document.addEventListener('mousedown', (e) => {
    if (!floatingPill.contains(e.target)) {
      floatingPill.classList.add('hidden');
    }
  });

  function addDemoClip(type, text, opts = {}) {
    demoClips.unshift({
      id: 'c-' + Date.now() + Math.random().toString(16).slice(2, 5),
      type,
      text,
      note: opts.note || '',
      isFavorite: Boolean(opts.isFavorite),
      createdAt: Date.now(),
    });
    renderDemoClips();
  }

  document.getElementById('demo-btn-clip').addEventListener('click', () => {
    if (!pendingSelectionText) return;
    addDemoClip('划词', pendingSelectionText);
    floatingPill.classList.add('hidden');
    window.getSelection()?.removeAllRanges();
    showToast(`已摘录选中文字（${pendingSelectionText.length} 字）`);
  });

  document.getElementById('demo-btn-star').addEventListener('click', () => {
    if (!pendingSelectionText) return;
    addDemoClip('划词', pendingSelectionText, { isFavorite: true });
    floatingPill.classList.add('hidden');
    window.getSelection()?.removeAllRanges();
    showToast('已摘录并加入星标收藏');
  });

  document.getElementById('demo-btn-note').addEventListener('click', () => {
    if (!pendingSelectionText) return;
    const textToSave = pendingSelectionText;
    floatingPill.classList.add('hidden');
    const note = window.prompt('输入对这段文字的批注或想法：', '值得收藏的设计思路') || '';
    addDemoClip('划词', textToSave, { note: note.trim(), isFavorite: true });
    window.getSelection()?.removeAllRanges();
    showToast('已保存摘录与备注');
  });

  // Simulated Image Hover Clip
  document.getElementById('demo-clip-image-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    addDemoClip(
      '图片',
      '![图 1：Shadow DOM 划词 → Readability 正文净化 → IndexedDB 架构图](offline-blob://architecture-diagram.png)',
      { note: '已自动缓存离线图片 Blob' }
    );
    showToast('图片已摘录至右侧侧边栏');
  });

  // Simulated One-Click Full Page Clean Extraction
  document.getElementById('demo-clip-fullpage').addEventListener('click', () => {
    const adTop = document.getElementById('demo-ad-top');
    const adBottom = document.getElementById('demo-ad-bottom');
    adTop.classList.add('mock-noisy-hidden');
    adBottom.classList.add('mock-noisy-hidden');

    const cleanEl = document.getElementById('demo-clean-target');
    const cleanText =
      '# 为什么网页摘录工具应当坚持「离线优先」？\n\n' +
      Array.from(cleanEl.querySelectorAll('p'))
        .map((p) => p.textContent.replace(/\s+/g, ' ').trim())
        .join('\n\n');

    addDemoClip('整页正文', cleanText, {
      note: '已自动过滤顶部促销广告与底部灌水评论区',
    });
    showToast('已剥离广告与评论噪音，成功提取纯净正文！');

    setTimeout(() => {
      adTop.classList.remove('mock-noisy-hidden');
      adBottom.classList.remove('mock-noisy-hidden');
    }, 2800);
  });

  // Simulated Export Markdown
  document.getElementById('demo-export-btn').addEventListener('click', () => {
    const mdDoc =
      `# Smart Clipper 在线试玩导出 (${demoClips.length} 条)\n\n` +
      demoClips.map((c, idx) => `## ${idx + 1}. [${c.type}] (${c.text.length} 字)\n\n${formatClipMarkdown(c)}`).join('\n\n---\n\n');
    const blob = new Blob([mdDoc], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'smart-clipper-demo-export.md';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    showToast(`已将 ${demoClips.length} 条试玩摘录导出为 .md 文件`);
  });

  renderDemoClips();
})();
