import type {
  ClipGroup,
  ClipItem,
  HighlightColor,
  ImageHoverCorner,
  QuickUpdateClipPayload,
} from '../shared/types';

export interface FloatingToolbarCallbacks {
  onClipSelection: (options?: {
    isFavorite?: boolean;
    note?: string;
    groupId?: string;
    tags?: string[];
    highlightColor?: HighlightColor;
  }) => Promise<string | null>;
  onClipAndTranslate: (options?: {
    groupId?: string;
    highlightColor?: HighlightColor;
  }) => Promise<{ ok: boolean; id?: string; translated?: boolean; error?: string }>;
  onQuickUpdateClip: (payload: QuickUpdateClipPayload) => Promise<void>;
  onClipImage: (
    img: HTMLImageElement,
    options?: { note?: string; groupId?: string; isFavorite?: boolean }
  ) => Promise<string | null>;
  onDisableCurrentDomain: () => Promise<void>;
  onOpenSidePanel: () => void;
  onChangeHighlightColor?: (clipId: string, color: HighlightColor) => Promise<void>;
}

const HIGHLIGHT_COLORS: Array<{ key: HighlightColor; hex: string; label: string }> = [
  { key: 'yellow', hex: '#fde047', label: '明黄高亮' },
  { key: 'green', hex: '#6ee7b7', label: '薄荷绿高亮' },
  { key: 'blue', hex: '#93c5fd', label: '天蓝高亮' },
  { key: 'pink', hex: '#f9a8d4', label: '樱花粉高亮' },
];

const SHADOW_CSS = `
:host {
  all: initial;
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 2147483646;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
}
* {
  box-sizing: border-box;
}
.sc-hidden {
  display: none !important;
}
.sc-pill {
  position: fixed;
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  background: rgba(15, 23, 42, 0.96);
  color: #f8fafc;
  border: 1px solid rgba(148, 163, 184, 0.24);
  border-radius: 12px;
  padding: 5px;
  box-shadow: 0 12px 30px -6px rgba(0, 0, 0, 0.42), 0 4px 10px -2px rgba(0, 0, 0, 0.25);
  backdrop-filter: blur(10px);
  animation: scFadeIn 0.14s cubic-bezier(0.16, 1, 0.3, 1);
  max-width: 360px;
}
@keyframes scFadeIn {
  from { opacity: 0; transform: translateY(4px) scale(0.97); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
.sc-row {
  display: flex;
  align-items: center;
  gap: 3px;
}
.sc-btn {
  appearance: none;
  border: none;
  background: transparent;
  color: #f1f5f9;
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1;
  padding: 6px 9px;
  border-radius: 8px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
  transition: background 0.15s ease, color 0.15s ease, transform 0.1s ease;
}
.sc-btn:hover {
  background: rgba(255, 255, 255, 0.12);
}
.sc-btn:active {
  transform: scale(0.97);
}
.sc-btn-primary {
  background: linear-gradient(135deg, #6366f1, #4f46e5);
  color: #ffffff;
  font-weight: 600;
}
.sc-btn-primary:hover {
  background: linear-gradient(135deg, #818cf8, #6366f1);
}
.sc-btn-success {
  background: rgba(16, 185, 129, 0.22);
  color: #6ee7b7;
}
.sc-btn-icon {
  padding: 6px 7px;
  color: #cbd5e1;
}
.sc-btn-icon.active {
  color: #fbbf24;
}
.sc-btn-close {
  padding: 6px 7px;
  color: #94a3b8;
  font-size: 12px;
}
.sc-btn-close:hover {
  background: rgba(239, 68, 68, 0.22);
  color: #fecaca;
}
.sc-divider {
  width: 1px;
  height: 16px;
  background: rgba(148, 163, 184, 0.25);
  margin: 0 2px;
}
.sc-drawer {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 6px 4px 3px;
  border-top: 1px solid rgba(148, 163, 184, 0.18);
  width: 286px;
}
.sc-field-row {
  display: flex;
  gap: 6px;
  align-items: center;
}
.sc-color-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: #94a3b8;
}
.sc-color-dot {
  width: 15px;
  height: 15px;
  border-radius: 50%;
  border: 2px solid transparent;
  cursor: pointer;
  padding: 0;
  transition: transform 0.12s ease, border-color 0.12s ease;
}
.sc-color-dot:hover {
  transform: scale(1.15);
}
.sc-color-dot.selected {
  border-color: #ffffff;
  transform: scale(1.18);
}
.sc-select, .sc-input, .sc-textarea {
  width: 100%;
  background: rgba(30, 41, 59, 0.9);
  border: 1px solid rgba(148, 163, 184, 0.28);
  color: #f8fafc;
  border-radius: 7px;
  font-size: 12px;
  padding: 5px 8px;
  outline: none;
  font-family: inherit;
}
.sc-select:focus, .sc-input:focus, .sc-textarea:focus {
  border-color: #818cf8;
}
.sc-textarea {
  resize: vertical;
  min-height: 52px;
  max-height: 130px;
  line-height: 1.45;
}
.sc-drawer-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
}
.sc-hint {
  font-size: 11px;
  color: #94a3b8;
}

/* Image hover button */
.sc-img-overlay {
  position: fixed;
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  background: rgba(15, 23, 42, 0.88);
  color: #ffffff;
  border: 1px solid rgba(255, 255, 255, 0.18);
  padding: 4px;
  border-radius: 9px;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.32);
  backdrop-filter: blur(8px);
  animation: scFadeIn 0.12s ease;
}

/* Highlight hover tooltip */
.sc-hl-tooltip {
  position: fixed;
  pointer-events: auto;
  background: rgba(15, 23, 42, 0.96);
  color: #f8fafc;
  border: 1px solid rgba(99, 102, 241, 0.45);
  border-radius: 11px;
  padding: 9px 12px;
  font-size: 12px;
  max-width: 300px;
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.4);
  backdrop-filter: blur(10px);
  display: flex;
  flex-direction: column;
  gap: 7px;
  animation: scFadeIn 0.12s ease;
}
.sc-hl-note {
  color: #fde68a;
  line-height: 1.45;
  white-space: pre-wrap;
  word-break: break-word;
}
.sc-hl-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

/* Bottom-right Toast */
.sc-toast {
  position: fixed;
  right: 20px;
  bottom: 20px;
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 10px;
  background: rgba(15, 23, 42, 0.95);
  color: #f8fafc;
  border: 1px solid rgba(99, 102, 241, 0.45);
  border-radius: 11px;
  padding: 10px 14px;
  font-size: 13px;
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.35);
  backdrop-filter: blur(10px);
  animation: scFadeIn 0.18s ease;
  max-width: 380px;
}
.sc-toast-link {
  background: rgba(99, 102, 241, 0.25);
  color: #c7d2fe;
  border: none;
  border-radius: 6px;
  padding: 4px 8px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.sc-toast-link:hover {
  background: rgba(99, 102, 241, 0.4);
  color: #ffffff;
}
`;

export class FloatingToolbar {
  private host: HTMLDivElement;
  private shadow: ShadowRoot;
  private pillEl: HTMLDivElement;
  private imgBtnEl: HTMLDivElement;
  private hlTooltipEl: HTMLDivElement;
  private toastEl: HTMLDivElement;

  private callbacks: FloatingToolbarCallbacks;
  private groups: ClipGroup[] = [];

  private activeClipId: string | null = null;
  private isFavoriteDraft = false;
  private selectedColor: HighlightColor = 'yellow';
  private isDrawerOpen = false;
  private currentHoveredImage: HTMLImageElement | null = null;
  private currentImageCorner: ImageHoverCorner = 'top-right';
  private dismissedImages = new WeakSet<HTMLImageElement>();
  private hideImgTimer: number | null = null;
  private hideHlTimer: number | null = null;
  private toastTimer: number | null = null;

  // Sub-elements inside selection pill
  private mainSaveBtn!: HTMLButtonElement;
  private translateBtn!: HTMLButtonElement;
  private starBtn!: HTMLButtonElement;
  private expandBtn!: HTMLButtonElement;
  private muteBtn!: HTMLButtonElement;
  private drawerEl!: HTMLDivElement;
  private groupSelectEl!: HTMLSelectElement;
  private tagsInputEl!: HTMLInputElement;
  private noteInputEl!: HTMLTextAreaElement;
  private drawerSaveBtn!: HTMLButtonElement;
  private colorDotBtns: HTMLButtonElement[] = [];

  constructor(callbacks: FloatingToolbarCallbacks) {
    this.callbacks = callbacks;

    const existing = document.getElementById('smart-clipper-root-host');
    if (existing) existing.remove();

    this.host = document.createElement('div');
    this.host.id = 'smart-clipper-root-host';
    this.shadow = this.host.attachShadow({ mode: 'open' });

    const styleEl = document.createElement('style');
    styleEl.textContent = SHADOW_CSS;
    this.shadow.appendChild(styleEl);

    this.pillEl = this.buildSelectionPill();
    this.imgBtnEl = this.buildImageHoverOverlay();
    this.hlTooltipEl = this.buildHighlightTooltip();
    this.toastEl = this.buildToast();

    this.shadow.appendChild(this.pillEl);
    this.shadow.appendChild(this.imgBtnEl);
    this.shadow.appendChild(this.hlTooltipEl);
    this.shadow.appendChild(this.toastEl);

    (document.documentElement || document.body).appendChild(this.host);
  }

  public setGroups(groups: ClipGroup[]): void {
    this.groups = groups;
    this.renderGroupOptions();
  }

  public isEventInsideToolbar(target: EventTarget | null): boolean {
    if (!target || !(target instanceof Node)) return false;
    return target === this.host || this.shadow.contains(target);
  }

  private buildSelectionPill(): HTMLDivElement {
    const pill = document.createElement('div');
    pill.className = 'sc-pill sc-hidden';

    // Prevent clearing webpage text selection when clicking toolbar buttons
    pill.addEventListener('mousedown', (e) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        e.preventDefault();
      }
      e.stopPropagation();
    });
    pill.addEventListener('mouseup', (e) => e.stopPropagation());

    const row = document.createElement('div');
    row.className = 'sc-row';

    this.mainSaveBtn = document.createElement('button');
    this.mainSaveBtn.className = 'sc-btn sc-btn-primary';
    this.mainSaveBtn.innerHTML = `<span>✂️</span><span>摘录</span>`;
    this.mainSaveBtn.title = '保存选中内容 (Alt+S)';
    this.mainSaveBtn.addEventListener('click', () => this.handlePrimaryClip());

    this.starBtn = document.createElement('button');
    this.starBtn.className = 'sc-btn sc-btn-icon';
    this.starBtn.textContent = '☆';
    this.starBtn.title = '摘录并加入收藏';
    this.starBtn.addEventListener('click', () => this.handleToggleStar());

    this.expandBtn = document.createElement('button');
    this.expandBtn.className = 'sc-btn';
    this.expandBtn.innerHTML = `<span>📝</span><span>备注/分组</span>`;
    this.expandBtn.title = '选择分组、高亮颜色并添加备注';
    this.expandBtn.addEventListener('click', () => this.toggleDrawer());

    this.translateBtn = document.createElement('button');
    this.translateBtn.className = 'sc-btn';
    this.translateBtn.innerHTML = `<span>🌐</span><span>译文</span>`;
    this.translateBtn.title = 'AI 双语翻译对照摘录';
    this.translateBtn.addEventListener('click', () => this.handleTranslateClip());

    const divider = document.createElement('div');
    divider.className = 'sc-divider';

    this.muteBtn = document.createElement('button');
    this.muteBtn.className = 'sc-btn sc-btn-icon';
    this.muteBtn.textContent = '🚫';
    this.muteBtn.title = '在此网站隐藏悬浮摘录按钮';
    this.muteBtn.addEventListener('click', async () => {
      this.hideSelectionPill();
      this.hideImageOverlay(true);
      await this.callbacks.onDisableCurrentDomain();
      this.showToast('已在此网站隐藏悬浮按钮（可在扩展图标中重新开启）');
    });

    row.append(
      this.mainSaveBtn,
      this.starBtn,
      this.expandBtn,
      this.translateBtn,
      divider,
      this.muteBtn
    );

    // Expandable quick drawer
    this.drawerEl = document.createElement('div');
    this.drawerEl.className = 'sc-drawer sc-hidden';

    const fieldRow = document.createElement('div');
    fieldRow.className = 'sc-field-row';

    this.groupSelectEl = document.createElement('select');
    this.groupSelectEl.className = 'sc-select';
    this.renderGroupOptions();

    this.tagsInputEl = document.createElement('input');
    this.tagsInputEl.type = 'text';
    this.tagsInputEl.className = 'sc-input';
    this.tagsInputEl.placeholder = '标签 (空格分隔)';

    fieldRow.append(this.groupSelectEl, this.tagsInputEl);

    // Highlight Color Picker Row
    const colorRow = document.createElement('div');
    colorRow.className = 'sc-color-row';
    const colorLabel = document.createElement('span');
    colorLabel.textContent = '荧光笔颜色：';
    colorRow.appendChild(colorLabel);

    this.colorDotBtns = HIGHLIGHT_COLORS.map((c) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = `sc-color-dot${c.key === this.selectedColor ? ' selected' : ''}`;
      dot.style.backgroundColor = c.hex;
      dot.title = c.label;
      dot.addEventListener('click', () => {
        this.selectedColor = c.key;
        this.colorDotBtns.forEach((b, idx) => {
          b.classList.toggle('selected', HIGHLIGHT_COLORS[idx].key === c.key);
        });
      });
      colorRow.appendChild(dot);
      return dot;
    });

    this.noteInputEl = document.createElement('textarea');
    this.noteInputEl.className = 'sc-textarea';
    this.noteInputEl.placeholder = '写点想法或备注... (Ctrl+Enter 保存)';
    this.noteInputEl.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        this.handleDrawerSave();
      }
    });

    const footer = document.createElement('div');
    footer.className = 'sc-drawer-footer';

    const hint = document.createElement('span');
    hint.className = 'sc-hint';
    hint.textContent = '支持富文本链接转 Markdown';

    this.drawerSaveBtn = document.createElement('button');
    this.drawerSaveBtn.className = 'sc-btn sc-btn-primary';
    this.drawerSaveBtn.textContent = '保存摘录与备注';
    this.drawerSaveBtn.addEventListener('click', () => this.handleDrawerSave());

    footer.append(hint, this.drawerSaveBtn);
    this.drawerEl.append(fieldRow, colorRow, this.noteInputEl, footer);

    pill.append(row, this.drawerEl);
    return pill;
  }

  private renderGroupOptions(): void {
    if (!this.groupSelectEl) return;
    const prev = this.groupSelectEl.value || 'ungrouped';
    this.groupSelectEl.innerHTML = '';

    const defaultOpt = document.createElement('option');
    defaultOpt.value = 'ungrouped';
    defaultOpt.textContent = '📥 未分组';
    this.groupSelectEl.appendChild(defaultOpt);

    for (const g of this.groups) {
      const opt = document.createElement('option');
      opt.value = g.id;
      opt.textContent = `📁 ${g.name}`;
      this.groupSelectEl.appendChild(opt);
    }

    if ([...this.groupSelectEl.options].some((o) => o.value === prev)) {
      this.groupSelectEl.value = prev;
    }
  }

  private buildImageHoverOverlay(): HTMLDivElement {
    const overlay = document.createElement('div');
    overlay.className = 'sc-img-overlay sc-hidden';

    overlay.addEventListener('mouseenter', () => {
      if (this.hideImgTimer) {
        window.clearTimeout(this.hideImgTimer);
        this.hideImgTimer = null;
      }
    });
    overlay.addEventListener('mouseleave', () => {
      this.scheduleHideImageOverlay();
    });
    overlay.addEventListener('mousedown', (e) => {
      e.stopPropagation();
    });

    const clipImgBtn = document.createElement('button');
    clipImgBtn.className = 'sc-btn sc-btn-primary';
    clipImgBtn.innerHTML = `<span>🖼️</span><span>摘录图片</span>`;
    clipImgBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!this.currentHoveredImage) return;
      const targetImg = this.currentHoveredImage;
      clipImgBtn.textContent = '✓ 已摘录';
      const id = await this.callbacks.onClipImage(targetImg);
      if (id) {
        this.showToast('图片已摘录并离线缓存', true);
      }
      setTimeout(() => {
        clipImgBtn.innerHTML = `<span>🖼️</span><span>摘录图片</span>`;
        this.hideImageOverlay(true);
      }, 650);
    });

    const starImgBtn = document.createElement('button');
    starImgBtn.className = 'sc-btn sc-btn-icon';
    starImgBtn.textContent = '⭐';
    starImgBtn.title = '摘录图片并收藏';
    starImgBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!this.currentHoveredImage) return;
      const id = await this.callbacks.onClipImage(this.currentHoveredImage, {
        isFavorite: true,
      });
      if (id) {
        this.showToast('图片已摘录并加入收藏', true);
      }
      this.hideImageOverlay(true);
    });

    const closeImgBtn = document.createElement('button');
    closeImgBtn.type = 'button';
    closeImgBtn.className = 'sc-btn sc-btn-icon sc-btn-close';
    closeImgBtn.textContent = '✕';
    closeImgBtn.title = '关闭此图片的悬浮按钮';
    closeImgBtn.setAttribute('aria-label', '关闭此图片的悬浮按钮');
    closeImgBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.currentHoveredImage) {
        this.dismissedImages.add(this.currentHoveredImage);
      }
      this.hideImageOverlay(true);
    });

    overlay.append(clipImgBtn, starImgBtn, closeImgBtn);
    return overlay;
  }

  private buildHighlightTooltip(): HTMLDivElement {
    const tip = document.createElement('div');
    tip.className = 'sc-hl-tooltip sc-hidden';
    tip.addEventListener('mouseenter', () => {
      if (this.hideHlTimer) {
        window.clearTimeout(this.hideHlTimer);
        this.hideHlTimer = null;
      }
    });
    tip.addEventListener('mouseleave', () => {
      this.scheduleHideHighlightTooltip();
    });
    tip.addEventListener('mousedown', (e) => e.stopPropagation());
    return tip;
  }

  private buildToast(): HTMLDivElement {
    const toast = document.createElement('div');
    toast.className = 'sc-toast sc-hidden';
    return toast;
  }

  public showHighlightTooltip(rect: DOMRect, clip: ClipItem): void {
    if (this.hideHlTimer) {
      window.clearTimeout(this.hideHlTimer);
      this.hideHlTimer = null;
    }

    this.hlTooltipEl.innerHTML = '';

    const noteEl = document.createElement('div');
    noteEl.className = 'sc-hl-note';
    noteEl.textContent = clip.note?.trim()
      ? `💡 备注：${clip.note.trim()}`
      : '📌 已摘录此句（可在侧边栏添加备注）';
    this.hlTooltipEl.appendChild(noteEl);

    const footer = document.createElement('div');
    footer.className = 'sc-hl-footer';

    const dotsWrap = document.createElement('div');
    dotsWrap.className = 'sc-color-row';
    HIGHLIGHT_COLORS.forEach((c) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = `sc-color-dot${(clip.highlightColor || 'yellow') === c.key ? ' selected' : ''}`;
      dot.style.backgroundColor = c.hex;
      dot.title = c.label;
      dot.addEventListener('click', async (e) => {
        e.stopPropagation();
        await this.callbacks.onChangeHighlightColor?.(clip.id, c.key);
        this.hideHighlightTooltip(true);
      });
      dotsWrap.appendChild(dot);
    });

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'sc-toast-link';
    openBtn.textContent = '侧边栏查看';
    openBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.hideHighlightTooltip(true);
      this.callbacks.onOpenSidePanel();
    });

    footer.append(dotsWrap, openBtn);
    this.hlTooltipEl.appendChild(footer);

    this.hlTooltipEl.classList.remove('sc-hidden');
    const tipRect = this.hlTooltipEl.getBoundingClientRect();
    const width = tipRect.width || 240;
    const height = tipRect.height || 72;

    const left = Math.max(12, Math.min(window.innerWidth - width - 12, rect.left));
    let top = rect.top - height - 8;
    if (top < 10) {
      top = Math.min(window.innerHeight - height - 12, rect.bottom + 8);
    }

    this.hlTooltipEl.style.left = `${Math.round(left)}px`;
    this.hlTooltipEl.style.top = `${Math.round(top)}px`;
  }

  public scheduleHideHighlightTooltip(): void {
    if (this.hideHlTimer) window.clearTimeout(this.hideHlTimer);
    this.hideHlTimer = window.setTimeout(() => {
      this.hideHighlightTooltip(true);
    }, 220);
  }

  public hideHighlightTooltip(immediate = false): void {
    if (immediate) {
      if (this.hideHlTimer) {
        window.clearTimeout(this.hideHlTimer);
        this.hideHlTimer = null;
      }
      this.hlTooltipEl.classList.add('sc-hidden');
    } else {
      this.scheduleHideHighlightTooltip();
    }
  }

  public showSelectionPill(rect: DOMRect): void {
    this.activeClipId = null;
    this.isFavoriteDraft = false;
    this.isDrawerOpen = false;
    this.drawerEl.classList.add('sc-hidden');
    this.noteInputEl.value = '';
    this.tagsInputEl.value = '';

    this.mainSaveBtn.className = 'sc-btn sc-btn-primary';
    this.mainSaveBtn.innerHTML = `<span>✂️</span><span>摘录</span>`;
    this.translateBtn.innerHTML = `<span>🌐</span><span>译文</span>`;
    this.translateBtn.disabled = false;
    this.starBtn.textContent = '☆';
    this.starBtn.classList.remove('active');

    this.pillEl.classList.remove('sc-hidden');

    const pillRect = this.pillEl.getBoundingClientRect();
    const width = pillRect.width || 295;
    const height = pillRect.height || 40;

    let left = rect.left + rect.width / 2 - width / 2;
    left = Math.max(12, Math.min(window.innerWidth - width - 12, left));

    let top = rect.top - height - 10;
    if (top < 10) {
      top = Math.min(window.innerHeight - height - 12, rect.bottom + 10);
    }

    this.pillEl.style.left = `${Math.round(left)}px`;
    this.pillEl.style.top = `${Math.round(top)}px`;
  }

  public hideSelectionPill(): void {
    this.pillEl.classList.add('sc-hidden');
    this.isDrawerOpen = false;
    this.activeClipId = null;
  }

  public isDrawerCurrentlyOpen(): boolean {
    return !this.pillEl.classList.contains('sc-hidden') && this.isDrawerOpen;
  }

  private async handlePrimaryClip(): Promise<void> {
    if (this.activeClipId) {
      this.callbacks.onOpenSidePanel();
      this.hideSelectionPill();
      return;
    }
    const savedId = await this.callbacks.onClipSelection({
      isFavorite: this.isFavoriteDraft,
      groupId: this.groupSelectEl.value,
      highlightColor: this.selectedColor,
    });
    if (savedId) {
      this.activeClipId = savedId;
      this.mainSaveBtn.className = 'sc-btn sc-btn-success';
      this.mainSaveBtn.innerHTML = `<span>✓</span><span>已保存 · 查看</span>`;
      this.drawerSaveBtn.textContent = '更新备注与分组';
      if (!this.isDrawerOpen) {
        this.showToast('已保存选中摘录', true);
      }
    }
  }

  private async handleTranslateClip(): Promise<void> {
    this.translateBtn.disabled = true;
    this.translateBtn.innerHTML = `<span>⏳</span><span>翻译中</span>`;
    try {
      const res = await this.callbacks.onClipAndTranslate({
        groupId: this.groupSelectEl.value,
        highlightColor: this.selectedColor,
      });
      if (res.ok && res.id) {
        this.activeClipId = res.id;
        this.mainSaveBtn.className = 'sc-btn sc-btn-success';
        this.mainSaveBtn.innerHTML = `<span>✓</span><span>已保存 · 查看</span>`;
        if (res.translated) {
          this.showToast('已保存原文 + 双语译文对照摘录', true);
        } else {
          this.showToast(res.error || '已保存原文（可在设置中配置 AI 开启自动翻译）', true);
        }
        this.hideSelectionPill();
      } else {
        this.showToast(res.error || '翻译摘录失败');
      }
    } finally {
      this.translateBtn.disabled = false;
      this.translateBtn.innerHTML = `<span>🌐</span><span>译文</span>`;
    }
  }

  private async handleToggleStar(): Promise<void> {
    this.isFavoriteDraft = !this.isFavoriteDraft;
    this.starBtn.textContent = this.isFavoriteDraft ? '★' : '☆';
    this.starBtn.classList.toggle('active', this.isFavoriteDraft);

    if (!this.activeClipId) {
      const savedId = await this.callbacks.onClipSelection({
        isFavorite: this.isFavoriteDraft,
        groupId: this.groupSelectEl.value,
        highlightColor: this.selectedColor,
      });
      if (savedId) {
        this.activeClipId = savedId;
        this.mainSaveBtn.className = 'sc-btn sc-btn-success';
        this.mainSaveBtn.innerHTML = `<span>✓</span><span>已收藏 · 查看</span>`;
      }
    } else {
      await this.callbacks.onQuickUpdateClip({
        id: this.activeClipId,
        isFavorite: this.isFavoriteDraft,
      });
    }
  }

  private toggleDrawer(): void {
    this.isDrawerOpen = !this.isDrawerOpen;
    this.drawerEl.classList.toggle('sc-hidden', !this.isDrawerOpen);
    if (this.isDrawerOpen) {
      this.drawerSaveBtn.textContent = this.activeClipId ? '更新备注与分组' : '保存摘录与备注';
      const rect = this.pillEl.getBoundingClientRect();
      if (rect.right > window.innerWidth - 12) {
        this.pillEl.style.left = `${Math.max(12, window.innerWidth - rect.width - 12)}px`;
      }
      if (rect.bottom > window.innerHeight - 12) {
        this.pillEl.style.top = `${Math.max(12, window.innerHeight - rect.height - 12)}px`;
      }
      setTimeout(() => this.noteInputEl.focus(), 30);
    }
  }

  private async handleDrawerSave(): Promise<void> {
    const groupId = this.groupSelectEl.value || 'ungrouped';
    const note = this.noteInputEl.value.trim();
    const tags = this.tagsInputEl.value
      .split(/[\s,，]+/)
      .map((t) => t.replace(/^#+/, '').trim())
      .filter(Boolean);

    if (!this.activeClipId) {
      const id = await this.callbacks.onClipSelection({
        isFavorite: this.isFavoriteDraft,
        groupId,
        note,
        tags,
        highlightColor: this.selectedColor,
      });
      if (id) {
        this.showToast('已保存摘录与备注', true);
      }
    } else {
      await this.callbacks.onQuickUpdateClip({
        id: this.activeClipId,
        groupId,
        note,
        tags,
        isFavorite: this.isFavoriteDraft,
        highlightColor: this.selectedColor,
      });
      this.showToast('备注与分组已更新', true);
    }
    this.hideSelectionPill();
  }

  public showImageOverlay(
    img: HTMLImageElement,
    corner: ImageHoverCorner = 'top-right'
  ): void {
    if (this.dismissedImages.has(img)) {
      return;
    }
    if (this.hideImgTimer) {
      window.clearTimeout(this.hideImgTimer);
      this.hideImgTimer = null;
    }
    const rect = img.getBoundingClientRect();
    if (
      rect.bottom < 20 ||
      rect.top > window.innerHeight - 20 ||
      rect.right < 40 ||
      rect.left > window.innerWidth - 40
    ) {
      return;
    }

    this.currentHoveredImage = img;
    this.currentImageCorner = corner;
    this.imgBtnEl.classList.remove('sc-hidden');

    const overlayRect = this.imgBtnEl.getBoundingClientRect();
    const btnWidth = overlayRect.width || 152;
    const btnHeight = overlayRect.height || 36;

    const isBottom = corner === 'bottom-left' || corner === 'bottom-right';
    const isLeft = corner === 'top-left' || corner === 'bottom-left';

    const rawTop = isBottom ? rect.bottom - btnHeight - 8 : rect.top + 8;
    const rawLeft = isLeft ? rect.left + 8 : rect.right - btnWidth - 8;

    const top = Math.min(window.innerHeight - btnHeight - 8, Math.max(8, rawTop));
    const left = Math.min(window.innerWidth - btnWidth - 10, Math.max(8, rawLeft));

    this.imgBtnEl.style.top = `${Math.round(top)}px`;
    this.imgBtnEl.style.left = `${Math.round(left)}px`;
  }

  public scheduleHideImageOverlay(): void {
    if (this.hideImgTimer) window.clearTimeout(this.hideImgTimer);
    this.hideImgTimer = window.setTimeout(() => {
      this.hideImageOverlay(true);
    }, 200);
  }

  public hideImageOverlay(immediate = false): void {
    if (immediate) {
      if (this.hideImgTimer) {
        window.clearTimeout(this.hideImgTimer);
        this.hideImgTimer = null;
      }
      this.imgBtnEl.classList.add('sc-hidden');
      this.currentHoveredImage = null;
    } else {
      this.scheduleHideImageOverlay();
    }
  }

  public repositionImageOverlay(): void {
    if (this.currentHoveredImage && !this.imgBtnEl.classList.contains('sc-hidden')) {
      this.showImageOverlay(this.currentHoveredImage, this.currentImageCorner);
    }
  }

  public showToast(message: string, showOpenAction = false): void {
    if (this.toastTimer) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastEl.innerHTML = '';
    const span = document.createElement('span');
    span.textContent = `✨ ${message}`;
    this.toastEl.appendChild(span);

    if (showOpenAction) {
      const btn = document.createElement('button');
      btn.className = 'sc-toast-link';
      btn.textContent = '打开侧边栏';
      btn.addEventListener('click', () => {
        this.toastEl.classList.add('sc-hidden');
        this.callbacks.onOpenSidePanel();
      });
      this.toastEl.appendChild(btn);
    }

    this.toastEl.classList.remove('sc-hidden');
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.add('sc-hidden');
    }, 3200);
  }
}
