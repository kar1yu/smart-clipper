import {
  createClipItem,
  db,
  ensureDefaultGroups,
  updateClipItem,
} from '../db/database';
import { buildHighlightUrl } from '../shared/markdown';
import {
  extractDomain,
  getSettings,
  isDomainDisabled,
  updateSettings,
} from '../shared/settings';
import type { NewClipPayload, RuntimeMessage } from '../shared/types';

const MENU_IDS = {
  SELECTION: 'sc-menu-clip-selection',
  IMAGE: 'sc-menu-clip-image',
  FULL_PAGE: 'sc-menu-clip-full-page',
  OPEN_PANEL: 'sc-menu-open-sidepanel',
} as const;

const MAX_OFFLINE_IMAGE_BYTES = 12 * 1024 * 1024; // 12 MB safety cap per image

async function setupContextMenus(): Promise<void> {
  try {
    await chrome.contextMenus.removeAll();
    chrome.contextMenus.create({
      id: MENU_IDS.SELECTION,
      title: '✂️ 摘录选中内容到 Smart Clipper',
      contexts: ['selection'],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.IMAGE,
      title: '🖼️ 摘录此图片到 Smart Clipper',
      contexts: ['image'],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.FULL_PAGE,
      title: '📄 一键摘录整页正文（去头尾/广告）',
      contexts: ['page', 'frame'],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.OPEN_PANEL,
      title: '📚 打开 Smart Clipper 侧边栏',
      contexts: ['all'],
    });
  } catch (err) {
    console.warn('[SmartClipper] Context menu setup error:', err);
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  await ensureDefaultGroups();
  await setupContextMenus();
});

chrome.runtime.onStartup.addListener(async () => {
  await ensureDefaultGroups();
});

async function fetchImageBlobSafe(
  imageUrl?: string
): Promise<{ blob: Blob; mimeType: string } | undefined> {
  if (!imageUrl) return undefined;
  if (!imageUrl.startsWith('http://') && !imageUrl.startsWith('https://') && !imageUrl.startsWith('data:')) {
    return undefined;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(imageUrl, {
      signal: controller.signal,
      credentials: 'omit',
    });
    if (!resp.ok) return undefined;
    const blob = await resp.blob();
    if (!blob.type.startsWith('image/') || blob.size === 0 || blob.size > MAX_OFFLINE_IMAGE_BYTES) {
      return undefined;
    }
    return { blob, mimeType: blob.type || 'image/png' };
  } catch {
    return undefined;
  } finally {
    clearTimeout(timeout);
  }
}

async function handleSaveClip(payload: NewClipPayload) {
  await ensureDefaultGroups();
  const settings = await getSettings();

  let imageData: { blob: Blob; mimeType: string } | undefined;
  // Cache offline Blob for image clips (and cover images when enabled)
  if (
    settings.cacheImagesOffline &&
    payload.imageUrl &&
    (payload.type === 'image' || payload.type === 'text')
  ) {
    imageData = await fetchImageBlobSafe(payload.imageUrl);
  }

  const created = await createClipItem(payload, imageData);
  return created;
}

async function sendMessageWithAutoInject<T = unknown>(
  tabId: number,
  message: RuntimeMessage
): Promise<T> {
  try {
    return (await chrome.tabs.sendMessage(tabId, message)) as T;
  } catch {
    // Content script wasn't loaded on pre-existing tab: inject content.js and retry
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content.js'],
    });
    return (await chrome.tabs.sendMessage(tabId, message)) as T;
  }
}

async function openSidePanelOrDashboard(windowId?: number): Promise<void> {
  try {
    let targetWindowId = windowId;
    if (!targetWindowId) {
      const currentWin = await chrome.windows.getLastFocused();
      targetWindowId = currentWin?.id;
    }
    if (targetWindowId && chrome.sidePanel?.open) {
      await chrome.sidePanel.open({ windowId: targetWindowId });
      return;
    }
  } catch (err) {
    console.warn('[SmartClipper] SidePanel open fallback to dashboard:', err);
  }
  await chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') });
}

// Context menu actions
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === MENU_IDS.OPEN_PANEL) {
    await openSidePanelOrDashboard(tab?.windowId);
    return;
  }

  const tabId = tab?.id;
  const pageUrl = tab?.url || info.pageUrl || '';

  if (info.menuItemId === MENU_IDS.SELECTION) {
    if (tabId) {
      try {
        const res = await sendMessageWithAutoInject<{ ok: boolean }>(tabId, {
          type: 'CONTENT_CLIP_SELECTION',
        });
        if (res?.ok) return;
      } catch {
        // Fallback below if restricted frame
      }
    }
    if (info.selectionText?.trim()) {
      const text = info.selectionText.trim();
      await handleSaveClip({
        type: 'text',
        contentMarkdown: text,
        contentPlain: text,
        sourceUrl: pageUrl,
        highlightUrl: buildHighlightUrl(pageUrl, text),
        sourceTitle: tab?.title || extractDomain(pageUrl),
        faviconUrl: tab?.favIconUrl,
      });
    }
    return;
  }

  if (info.menuItemId === MENU_IDS.IMAGE && info.srcUrl) {
    if (tabId) {
      try {
        const res = await sendMessageWithAutoInject<{ ok: boolean }>(tabId, {
          type: 'CONTENT_CLIP_IMAGE',
          srcUrl: info.srcUrl,
        });
        if (res?.ok) return;
      } catch {
        // Direct save fallback if content script cannot run
      }
    }
    const title = tab?.title || '网页图片';
    await handleSaveClip({
      type: 'image',
      title,
      contentMarkdown: `![${title}](${info.srcUrl})`,
      contentPlain: title,
      imageUrl: info.srcUrl,
      sourceUrl: pageUrl,
      sourceTitle: title,
      faviconUrl: tab?.favIconUrl,
    });
    return;
  }

  if (info.menuItemId === MENU_IDS.FULL_PAGE && tabId) {
    try {
      await sendMessageWithAutoInject(tabId, { type: 'CONTENT_CLIP_FULL_PAGE' });
    } catch (err) {
      console.warn('[SmartClipper] Cannot clip restricted system page:', err);
    }
  }
});

// Global keyboard shortcuts
chrome.commands.onCommand.addListener(async (command) => {
  const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });

  if (command === 'open-side-panel') {
    await openSidePanelOrDashboard(activeTab?.windowId);
    return;
  }

  if (!activeTab?.id) return;

  if (command === 'clip-selection') {
    try {
      await sendMessageWithAutoInject(activeTab.id, { type: 'CONTENT_CLIP_SELECTION' });
    } catch (err) {
      console.warn('[SmartClipper] Shortcut clip-selection failed:', err);
    }
  } else if (command === 'clip-full-page') {
    try {
      await sendMessageWithAutoInject(activeTab.id, { type: 'CONTENT_CLIP_FULL_PAGE' });
    } catch (err) {
      console.warn('[SmartClipper] Shortcut clip-full-page failed:', err);
    }
  }
});

// Runtime message router
chrome.runtime.onMessage.addListener((msg: RuntimeMessage, sender, sendResponse) => {
  (async () => {
    switch (msg.type) {
      case 'SAVE_CLIP': {
        const item = await handleSaveClip(msg.payload);
        sendResponse({ ok: true, id: item.id });
        return;
      }

      case 'UPDATE_CLIP_QUICK': {
        const { id, ...patch } = msg.payload;
        await updateClipItem(id, patch);
        sendResponse({ ok: true });
        return;
      }

      case 'GET_FLOATING_CONTEXT': {
        await ensureDefaultGroups();
        const [settings, groups] = await Promise.all([
          getSettings(),
          db.groups.orderBy('sortOrder').toArray(),
        ]);
        sendResponse({ settings, groups });
        return;
      }

      case 'TOGGLE_DOMAIN_BLACKLIST': {
        const settings = await getSettings();
        const domain = msg.domain.trim().toLowerCase();
        const currentlyDisabled = isDomainDisabled(domain, settings.disabledDomains);
        const shouldDisable = msg.disabled ?? !currentlyDisabled;

        let nextList = settings.disabledDomains.filter(
          (d) => d.trim().toLowerCase() !== domain
        );
        if (shouldDisable && domain) {
          nextList = [...nextList, domain];
        }
        const updated = await updateSettings({ disabledDomains: nextList });
        sendResponse({ ok: true, disabledDomains: updated.disabledDomains });
        return;
      }

      case 'CLIP_ACTIVE_TAB_FULL_PAGE': {
        const isClipCapableUrl = (u?: string) => Boolean(u && /^(https?|file):\/\//i.test(u));
        let targetTabId = msg.tabId;
        if (targetTabId) {
          try {
            const explicitTab = await chrome.tabs.get(targetTabId);
            if (!isClipCapableUrl(explicitTab.url)) {
              targetTabId = undefined;
            }
          } catch {
            targetTabId = undefined;
          }
        }
        if (!targetTabId) {
          const [activeTab] = await chrome.tabs.query({
            active: true,
            lastFocusedWindow: true,
          });
          if (activeTab?.id && isClipCapableUrl(activeTab.url)) {
            targetTabId = activeTab.id;
          } else {
            // Fallback to most recently accessed http(s)/file tab when triggered from Dashboard/Popup tab
            const allTabs = await chrome.tabs.query({ currentWindow: true });
            const webTabs = allTabs
              .filter((t) => t.id && isClipCapableUrl(t.url))
              .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
            targetTabId = webTabs[0]?.id;
          }
        }
        if (!targetTabId) {
          sendResponse({ ok: false, error: '未找到可摘录的网页标签页' });
          return;
        }
        try {
          const result = await sendMessageWithAutoInject<{
            ok: boolean;
            id?: string;
            charCount?: number;
            error?: string;
          }>(targetTabId, { type: 'CONTENT_CLIP_FULL_PAGE' });
          sendResponse(result);
        } catch {
          sendResponse({
            ok: false,
            error: '当前页面（如浏览器内置页面或应用商店）不支持脚本摘录',
          });
        }
        return;
      }

      case 'OPEN_SIDE_PANEL': {
        await openSidePanelOrDashboard(msg.windowId || sender.tab?.windowId);
        sendResponse({ ok: true });
        return;
      }

      case 'OPEN_DASHBOARD': {
        await chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') });
        sendResponse({ ok: true });
        return;
      }

      default:
        sendResponse({ ok: false, error: 'UNKNOWN_MESSAGE' });
    }
  })().catch((err) => {
    console.error('[SmartClipper] Message handler error:', err);
    sendResponse({ ok: false, error: String(err) });
  });

  return true;
});
