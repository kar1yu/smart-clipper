import { FloatingToolbar } from './FloatingToolbar';
import { extractCleanPageArticle, getPageFaviconUrl } from './pageClipper';
import {
  buildHighlightUrl,
  htmlToMarkdown,
  resolveAbsoluteUrl,
} from '../shared/markdown';
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  isDomainDisabled,
} from '../shared/settings';
import type {
  ClipGroup,
  ExtensionSettings,
  NewClipPayload,
  QuickUpdateClipPayload,
  RuntimeMessage,
} from '../shared/types';

declare global {
  interface Window {
    __SMART_CLIPPER_INITIALIZED__?: boolean;
  }
}

if (!window.__SMART_CLIPPER_INITIALIZED__) {
  window.__SMART_CLIPPER_INITIALIZED__ = true;
  initSmartClipperContent();
}

function initSmartClipperContent(): void {
  let settings: ExtensionSettings = { ...DEFAULT_SETTINGS };
  let groups: ClipGroup[] = [];
  let cachedSelectionPayload: NewClipPayload | null = null;
  let selectionDebounceTimer: number | null = null;

  const toolbar = new FloatingToolbar({
    onClipSelection: async (opts) => {
      const payload = cachedSelectionPayload || captureCurrentSelectionPayload();
      if (!payload) return null;
      const merged: NewClipPayload = {
        ...payload,
        isFavorite: opts?.isFavorite ?? payload.isFavorite,
        note: opts?.note ?? payload.note,
        groupId: opts?.groupId ?? payload.groupId,
        tags: opts?.tags ?? payload.tags,
      };
      return sendSaveClip(merged);
    },
    onQuickUpdateClip: async (payload: QuickUpdateClipPayload) => {
      await sendRuntimeMessage({ type: 'UPDATE_CLIP_QUICK', payload });
    },
    onClipImage: async (img, opts) => {
      const rawSrc = img.currentSrc || img.src || img.getAttribute('data-src') || '';
      const imageUrl = resolveAbsoluteUrl(rawSrc, document.baseURI);
      if (!imageUrl) return null;
      const altText = (img.alt || img.title || document.title || '网页图片')
        .replace(/[\r\n[\]]+/g, ' ')
        .trim();

      const payload: NewClipPayload = {
        type: 'image',
        title: altText,
        contentMarkdown: `![${altText}](${imageUrl})`,
        contentPlain: altText,
        imageUrl,
        isFavorite: opts?.isFavorite,
        note: opts?.note,
        groupId: opts?.groupId,
        sourceUrl: location.href,
        sourceTitle: document.title || location.hostname,
        faviconUrl: getPageFaviconUrl(),
      };
      return sendSaveClip(payload);
    },
    onDisableCurrentDomain: async () => {
      const domain = location.hostname;
      if (!domain) return;
      await sendRuntimeMessage({
        type: 'TOGGLE_DOMAIN_BLACKLIST',
        domain,
        disabled: true,
      });
    },
    onOpenSidePanel: () => {
      sendRuntimeMessage({ type: 'OPEN_SIDE_PANEL' });
    },
  });

  async function sendRuntimeMessage<T = unknown>(msg: RuntimeMessage): Promise<T | null> {
    try {
      return (await chrome.runtime.sendMessage(msg)) as T;
    } catch (err) {
      console.warn('[SmartClipper] Runtime message error:', err);
      return null;
    }
  }

  async function sendSaveClip(payload: NewClipPayload): Promise<string | null> {
    const res = await sendRuntimeMessage<{ ok: boolean; id?: string }>({
      type: 'SAVE_CLIP',
      payload,
    });
    return res?.ok && res.id ? res.id : null;
  }

  async function refreshFloatingContext(): Promise<void> {
    const res = await sendRuntimeMessage<{
      settings?: ExtensionSettings;
      groups?: ClipGroup[];
    }>({ type: 'GET_FLOATING_CONTEXT' });
    if (res?.settings) {
      settings = { ...DEFAULT_SETTINGS, ...res.settings };
    }
    if (res?.groups) {
      groups = res.groups;
      toolbar.setGroups(groups);
    }
  }

  refreshFloatingContext();

  // Live sync settings updates across tabs immediately
  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes[SETTINGS_STORAGE_KEY]?.newValue) {
        settings = {
          ...DEFAULT_SETTINGS,
          ...changes[SETTINGS_STORAGE_KEY].newValue,
        };
        if (isDomainDisabled(location.hostname, settings.disabledDomains)) {
          toolbar.hideSelectionPill();
          toolbar.hideImageOverlay(true);
        }
      }
    });
  }

  function isEditableElement(node: Node | null): boolean {
    if (!node) return false;
    const el =
      node.nodeType === Node.ELEMENT_NODE
        ? (node as HTMLElement)
        : node.parentElement;
    if (!el) return false;

    if (
      el.closest(
        'input, textarea, select, [contenteditable="true"], [contenteditable=""], [role="textbox"], .monaco-editor, .CodeMirror, .cm-editor'
      )
    ) {
      return true;
    }
    return el.isContentEditable;
  }

  function captureCurrentSelectionPayload(): NewClipPayload | null {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;

    const plainText = sel.toString().trim();
    const wrapper = document.createElement('div');
    for (let i = 0; i < sel.rangeCount; i++) {
      wrapper.appendChild(sel.getRangeAt(i).cloneContents());
    }

    const firstImg = wrapper.querySelector<HTMLImageElement>('img[src], img[data-src]');
    const firstImgUrl = firstImg
      ? resolveAbsoluteUrl(
          firstImg.getAttribute('src') || firstImg.getAttribute('data-src'),
          document.baseURI
        )
      : undefined;

    if (!plainText && !firstImgUrl) return null;

    const markdown = htmlToMarkdown(wrapper, document.baseURI) || plainText;
    if (!markdown.trim()) return null;

    const isPureImage = !plainText && Boolean(firstImgUrl);

    return {
      type: isPureImage ? 'image' : 'text',
      contentMarkdown: markdown,
      contentPlain: plainText || firstImg?.alt || '图片摘录',
      imageUrl: firstImgUrl,
      sourceUrl: location.href,
      highlightUrl: plainText ? buildHighlightUrl(location.href, plainText) : undefined,
      sourceTitle: document.title || location.hostname,
      faviconUrl: getPageFaviconUrl(),
    };
  }

  function getSelectionRect(sel: Selection): DOMRect | null {
    if (sel.rangeCount === 0) return null;
    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) return rect;
    const rects = range.getClientRects();
    return rects.length > 0 ? rects[0] : null;
  }

  function handleSelectionCheck(target: EventTarget | null): void {
    if (toolbar.isEventInsideToolbar(target)) return;

    if (
      !settings.enableTextPopup ||
      isDomainDisabled(location.hostname, settings.disabledDomains)
    ) {
      toolbar.hideSelectionPill();
      return;
    }

    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || (!sel.toString().trim() && sel.rangeCount === 0)) {
      if (!toolbar.isDrawerCurrentlyOpen()) {
        toolbar.hideSelectionPill();
        cachedSelectionPayload = null;
      }
      return;
    }

    if (
      settings.ignoreEditableFields &&
      (isEditableElement(target instanceof Node ? target : null) ||
        isEditableElement(sel.anchorNode) ||
        isEditableElement(sel.focusNode))
    ) {
      toolbar.hideSelectionPill();
      return;
    }

    const payload = captureCurrentSelectionPayload();
    if (!payload) {
      toolbar.hideSelectionPill();
      return;
    }

    const rect = getSelectionRect(sel);
    if (!rect) return;

    cachedSelectionPayload = payload;
    // Refresh group options quietly in background so new groups appear in dropdown
    refreshFloatingContext();
    toolbar.showSelectionPill(rect);
  }

  document.addEventListener(
    'mouseup',
    (e) => {
      if (toolbar.isEventInsideToolbar(e.target)) return;
      if (selectionDebounceTimer) window.clearTimeout(selectionDebounceTimer);
      selectionDebounceTimer = window.setTimeout(() => {
        handleSelectionCheck(e.target);
      }, 45);
    },
    true
  );

  document.addEventListener(
    'keyup',
    (e) => {
      if (toolbar.isEventInsideToolbar(e.target)) return;
      if (e.key === 'Escape') {
        toolbar.hideSelectionPill();
        toolbar.hideImageOverlay(true);
        return;
      }
      if (e.shiftKey || ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        if (selectionDebounceTimer) window.clearTimeout(selectionDebounceTimer);
        selectionDebounceTimer = window.setTimeout(() => {
          handleSelectionCheck(e.target);
        }, 80);
      }
    },
    true
  );

  document.addEventListener(
    'mousedown',
    (e) => {
      if (toolbar.isEventInsideToolbar(e.target)) return;
      if (!toolbar.isDrawerCurrentlyOpen()) {
        toolbar.hideSelectionPill();
      } else {
        // Clicking outside drawer closes it
        toolbar.hideSelectionPill();
      }
    },
    true
  );

  // Image hover recognition
  document.addEventListener(
    'mouseover',
    (e) => {
      if (
        !settings.enableImageHover ||
        isDomainDisabled(location.hostname, settings.disabledDomains)
      ) {
        return;
      }
      if (toolbar.isEventInsideToolbar(e.target)) return;

      const target = e.target as HTMLElement | null;
      if (!target || target.tagName !== 'IMG') return;

      const img = target as HTMLImageElement;
      const rect = img.getBoundingClientRect();
      const minSize = Math.max(48, settings.minImageSize || 120);
      if (rect.width < minSize || rect.height < minSize) return;

      const src = img.currentSrc || img.src || img.getAttribute('data-src') || '';
      if (!src || src.startsWith('data:image/svg+xml')) return;

      toolbar.showImageOverlay(img);
    },
    true
  );

  document.addEventListener(
    'mouseout',
    (e) => {
      const target = e.target as HTMLElement | null;
      if (target && target.tagName === 'IMG') {
        toolbar.scheduleHideImageOverlay();
      }
    },
    true
  );

  window.addEventListener(
    'scroll',
    () => {
      toolbar.repositionImageOverlay();
      if (!toolbar.isDrawerCurrentlyOpen()) {
        toolbar.hideSelectionPill();
      }
    },
    { passive: true }
  );

  // Handle commands from Background / Popup / SidePanel / ContextMenu / Shortcuts
  chrome.runtime.onMessage.addListener((msg: RuntimeMessage, _sender, sendResponse) => {
    if (msg.type === 'CONTENT_CLIP_SELECTION') {
      const payload = captureCurrentSelectionPayload() || cachedSelectionPayload;
      if (!payload) {
        toolbar.showToast('请先在页面上划选需要摘录的文字');
        sendResponse({ ok: false, error: 'NO_SELECTION' });
        return false;
      }
      sendSaveClip(payload).then((id) => {
        if (id) {
          toolbar.hideSelectionPill();
          toolbar.showToast(`已摘录选中文字（${payload.contentPlain.length} 字）`, true);
          sendResponse({ ok: true, id });
        } else {
          sendResponse({ ok: false });
        }
      });
      return true;
    }

    if (msg.type === 'CONTENT_CLIP_FULL_PAGE') {
      toolbar.showToast('正在净化网页并提取正文...');
      try {
        const articlePayload = extractCleanPageArticle();
        sendSaveClip(articlePayload).then((id) => {
          if (id) {
            const len = articlePayload.contentPlain.replace(/\s+/g, ' ').trim().length;
            toolbar.showToast(`整页正文已摘录（${len.toLocaleString()} 字）`, true);
            sendResponse({ ok: true, id, charCount: len });
          } else {
            toolbar.showToast('保存正文失败，请重试');
            sendResponse({ ok: false });
          }
        });
      } catch (err) {
        console.error('[SmartClipper] Full page extraction failed:', err);
        toolbar.showToast('提取本页正文失败');
        sendResponse({ ok: false, error: String(err) });
      }
      return true;
    }

    if (msg.type === 'CONTENT_CLIP_IMAGE') {
      const imageUrl = resolveAbsoluteUrl(msg.srcUrl, document.baseURI);
      const matchingImg = Array.from(document.images).find(
        (i) => i.currentSrc === msg.srcUrl || i.src === msg.srcUrl
      );
      const altText = (matchingImg?.alt || matchingImg?.title || document.title || '网页图片')
        .replace(/[\r\n[\]]+/g, ' ')
        .trim();

      const payload: NewClipPayload = {
        type: 'image',
        title: altText,
        contentMarkdown: `![${altText}](${imageUrl})`,
        contentPlain: altText,
        imageUrl,
        sourceUrl: location.href,
        sourceTitle: document.title || location.hostname,
        faviconUrl: getPageFaviconUrl(),
      };
      sendSaveClip(payload).then((id) => {
        if (id) {
          toolbar.showToast('图片已摘录并离线保存', true);
          sendResponse({ ok: true, id });
        } else {
          sendResponse({ ok: false });
        }
      });
      return true;
    }

    return false;
  });
}
