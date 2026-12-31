import { AreaScreenshot } from './AreaScreenshot';
import { BlockPicker } from './BlockPicker';
import { FloatingToolbar } from './FloatingToolbar';
import { PageHighlighter } from './PageHighlighter';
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
  ClipItem,
  ExtensionSettings,
  NewClipPayload,
  QuickUpdateClipPayload,
  RuntimeMessage,
  TextAnchor,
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

function captureImageElementDataUrl(img: HTMLImageElement): string | undefined {
  try {
    if (!img.complete || img.naturalWidth === 0 || img.naturalHeight === 0) {
      return undefined;
    }
    const maxDim = 2400;
    let w = img.naturalWidth;
    let h = img.naturalHeight;
    if (w > maxDim || h > maxDim) {
      const ratio = Math.min(maxDim / w, maxDim / h);
      w = Math.round(w * ratio);
      h = Math.round(h * ratio);
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/webp', 0.9);
  } catch {
    // Cross-origin tainted canvas: cleanly fall back to Background Service Worker fetch
    return undefined;
  }
}

function buildTextAnchor(sel: Selection, plainText: string): TextAnchor | undefined {
  const exact = plainText.trim();
  if (!exact || exact.length < 4 || exact.length > 1500) return undefined;
  try {
    const range = sel.getRangeAt(0);
    const container =
      range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
        ? (range.commonAncestorContainer as HTMLElement)
        : range.commonAncestorContainer.parentElement;
    const full = container?.textContent || '';
    const idx = full.indexOf(exact);
    if (idx >= 0) {
      return {
        exact,
        prefix: full.slice(Math.max(0, idx - 32), idx).trim(),
        suffix: full.slice(idx + exact.length, idx + exact.length + 32).trim(),
      };
    }
  } catch {
    // ignore
  }
  return { exact, prefix: '', suffix: '' };
}

function initSmartClipperContent(): void {
  let settings: ExtensionSettings = { ...DEFAULT_SETTINGS };
  let groups: ClipGroup[] = [];
  let cachedSelectionPayload: NewClipPayload | null = null;
  let selectionDebounceTimer: number | null = null;
  let altKeyDown = false;

  const blockPicker = new BlockPicker();
  const areaScreenshot = new AreaScreenshot();

  const toolbar = new FloatingToolbar({
    onClipSelection: async (opts) => {
      const payload = cachedSelectionPayload || captureCurrentSelectionPayload();
      if (!payload) return null;
      const merged: NewClipPayload = {
        ...payload,
        captureMode: 'selection',
        isFavorite: opts?.isFavorite ?? payload.isFavorite,
        note: opts?.note ?? payload.note,
        groupId: opts?.groupId ?? payload.groupId,
        tags: opts?.tags ?? payload.tags,
        highlightColor: opts?.highlightColor ?? payload.highlightColor ?? 'yellow',
      };
      const id = await sendSaveClip(merged);
      if (id) refreshPageHighlights();
      return id;
    },
    onClipAndTranslate: async (opts) => {
      const payload = cachedSelectionPayload || captureCurrentSelectionPayload();
      if (!payload) return { ok: false, error: '未检测到选中文本' };

      const aiRes = await sendRuntimeMessage<{
        ok: boolean;
        translation?: string;
        error?: string;
      }>({ type: 'AI_TRANSLATE_TEXT', text: payload.contentPlain });

      const translated = Boolean(aiRes?.ok && aiRes.translation);
      const merged: NewClipPayload = {
        ...payload,
        captureMode: 'selection',
        groupId: opts?.groupId ?? payload.groupId,
        highlightColor: opts?.highlightColor ?? 'yellow',
        contentMarkdown: translated
          ? `${payload.contentMarkdown}\n\n**🌐 译文**：\n${aiRes!.translation}`
          : payload.contentMarkdown,
        note: translated ? `🌐 AI 译文：${aiRes!.translation}` : payload.note,
      };
      const id = await sendSaveClip(merged);
      if (id) refreshPageHighlights();
      return {
        ok: Boolean(id),
        id: id || undefined,
        translated,
        error: aiRes?.error,
      };
    },
    onQuickUpdateClip: async (payload: QuickUpdateClipPayload) => {
      await sendRuntimeMessage({ type: 'UPDATE_CLIP_QUICK', payload });
      refreshPageHighlights();
    },
    onClipImage: async (img, opts) => {
      const rawSrc = img.currentSrc || img.src || img.getAttribute('data-src') || '';
      const imageUrl = resolveAbsoluteUrl(rawSrc, document.baseURI);
      if (!imageUrl) return null;
      const altText = (img.alt || img.title || document.title || '网页图片')
        .replace(/[\r\n[\]]+/g, ' ')
        .trim();
      const inlineImageDataUrl = settings.cacheImagesOffline
        ? captureImageElementDataUrl(img)
        : undefined;

      const payload: NewClipPayload = {
        type: 'image',
        title: altText,
        contentMarkdown: `![${altText}](${imageUrl})`,
        contentPlain: altText,
        imageUrl,
        inlineImageDataUrl,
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
    onChangeHighlightColor: async (clipId, color) => {
      pageHighlighter.updateClipColorInDom(clipId, color);
      await sendRuntimeMessage({
        type: 'UPDATE_CLIP_QUICK',
        payload: { id: clipId, highlightColor: color },
      });
    },
  });

  const pageHighlighter = new PageHighlighter(
    (rect, clip) => {
      if (settings.enablePageHighlights) {
        toolbar.showHighlightTooltip(rect, clip);
      }
    },
    () => {
      toolbar.scheduleHideHighlightTooltip();
    }
  );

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

  async function refreshPageHighlights(): Promise<void> {
    if (!settings.enablePageHighlights) {
      pageHighlighter.clearHighlights();
      return;
    }
    const res = await sendRuntimeMessage<{ ok?: boolean; clips?: ClipItem[] }>({
      type: 'GET_PAGE_CLIPS',
      url: location.href,
    });
    if (res?.ok && Array.isArray(res.clips)) {
      pageHighlighter.applyHighlights(res.clips);
    }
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

  refreshFloatingContext().then(() => {
    refreshPageHighlights();
  });

  // Live sync settings updates across tabs immediately
  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes[SETTINGS_STORAGE_KEY]?.newValue) {
        const prevHighlights = settings.enablePageHighlights;
        settings = {
          ...DEFAULT_SETTINGS,
          ...changes[SETTINGS_STORAGE_KEY].newValue,
        };
        if (isDomainDisabled(location.hostname, settings.disabledDomains)) {
          toolbar.hideSelectionPill();
          toolbar.hideImageOverlay(true);
        }
        if (prevHighlights !== settings.enablePageHighlights) {
          refreshPageHighlights();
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
      captureMode: 'selection',
      contentMarkdown: markdown,
      contentPlain: plainText || firstImg?.alt || '图片摘录',
      imageUrl: firstImgUrl,
      sourceUrl: location.href,
      highlightUrl: plainText ? buildHighlightUrl(location.href, plainText) : undefined,
      textAnchor: plainText ? buildTextAnchor(sel, plainText) : undefined,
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
    if (blockPicker.isActive()) return;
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
    refreshFloatingContext();
    toolbar.showSelectionPill(rect);
  }

  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Alt') altKeyDown = true;
    },
    true
  );

  document.addEventListener(
    'keyup',
    (e) => {
      if (e.key === 'Alt') altKeyDown = false;
      if (toolbar.isEventInsideToolbar(e.target)) return;
      if (e.key === 'Escape') {
        toolbar.hideSelectionPill();
        toolbar.hideImageOverlay(true);
        toolbar.hideHighlightTooltip(true);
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
    'mousedown',
    (e) => {
      if (toolbar.isEventInsideToolbar(e.target)) return;
      toolbar.hideSelectionPill();
      toolbar.hideHighlightTooltip(true);
    },
    true
  );

  // Image hover recognition
  document.addEventListener(
    'mouseover',
    (e) => {
      if (
        blockPicker.isActive() ||
        !settings.enableImageHover ||
        isDomainDisabled(location.hostname, settings.disabledDomains)
      ) {
        return;
      }
      if (settings.imageHoverRequireAlt && !e.altKey && !altKeyDown) {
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

      toolbar.showImageOverlay(img, settings.imageHoverPosition || 'top-right');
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
      toolbar.hideHighlightTooltip(true);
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
          refreshPageHighlights();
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
      const inlineImageDataUrl =
        settings.cacheImagesOffline && matchingImg
          ? captureImageElementDataUrl(matchingImg)
          : undefined;

      const payload: NewClipPayload = {
        type: 'image',
        title: altText,
        contentMarkdown: `![${altText}](${imageUrl})`,
        contentPlain: altText,
        imageUrl,
        inlineImageDataUrl,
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

    if (msg.type === 'CONTENT_START_BLOCK_PICKER') {
      toolbar.hideSelectionPill();
      toolbar.hideImageOverlay(true);
      blockPicker.start(async (payload) => {
        const id = await sendSaveClip(payload);
        if (id) {
          toolbar.showToast(`区块内容已摘录（${payload.contentPlain.length} 字）`, true);
        }
      });
      sendResponse({ ok: true });
      return false;
    }

    if (msg.type === 'CONTENT_START_AREA_SCREENSHOT') {
      toolbar.hideSelectionPill();
      toolbar.hideImageOverlay(true);
      areaScreenshot.start(
        async () => {
          const res = await sendRuntimeMessage<{ ok?: boolean; dataUrl?: string }>({
            type: 'CAPTURE_VISIBLE_TAB',
          });
          return res?.ok && res.dataUrl ? res.dataUrl : null;
        },
        async (payload) => {
          const id = await sendSaveClip(payload);
          if (id) {
            toolbar.showToast('区域截图已保存至摘录库', true);
          }
        }
      );
      sendResponse({ ok: true });
      return false;
    }

    if (msg.type === 'CONTENT_REFRESH_HIGHLIGHTS') {
      refreshPageHighlights();
      sendResponse({ ok: true });
      return false;
    }

    return false;
  });
}
