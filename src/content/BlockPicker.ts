import { htmlToMarkdown, resolveAbsoluteUrl } from '../shared/markdown';
import type { NewClipPayload } from '../shared/types';
import { getPageFaviconUrl } from './pageClipper';

const PICKER_HOST_ID = 'smart-clipper-block-picker';

const PICKER_CSS = `
:host {
  all: initial;
  position: fixed;
  inset: 0;
  z-index: 2147483647;
  pointer-events: none;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
}
.sc-bp-hud {
  position: fixed;
  top: 14px;
  left: 50%;
  transform: translateX(-50%);
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  background: rgba(15, 23, 42, 0.96);
  color: #f8fafc;
  border: 1px solid rgba(99, 102, 241, 0.55);
  border-radius: 12px;
  padding: 8px 14px;
  font-size: 12.5px;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.42);
  backdrop-filter: blur(10px);
}
.sc-bp-cancel {
  border: none;
  background: rgba(239, 68, 68, 0.22);
  color: #fecaca;
  border-radius: 7px;
  padding: 4px 10px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.sc-bp-cancel:hover {
  background: rgba(239, 68, 68, 0.4);
  color: #ffffff;
}
.sc-bp-box {
  position: fixed;
  pointer-events: none;
  border: 2px solid #6366f1;
  background: rgba(99, 102, 241, 0.12);
  border-radius: 6px;
  transition: all 0.06s ease-out;
  display: none;
}
.sc-bp-tag {
  position: absolute;
  top: -24px;
  left: -2px;
  background: #4f46e5;
  color: #ffffff;
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 5px;
  white-space: nowrap;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.25);
}
`;

export class BlockPicker {
  private active = false;
  private host: HTMLDivElement | null = null;
  private boxEl: HTMLDivElement | null = null;
  private tagEl: HTMLDivElement | null = null;
  private currentEl: HTMLElement | null = null;
  private childStack: HTMLElement[] = [];
  private onPickedCallback: ((payload: NewClipPayload) => Promise<void>) | null = null;

  public isActive(): boolean {
    return this.active;
  }

  public start(onPicked: (payload: NewClipPayload) => Promise<void>): void {
    if (this.active) this.stop();
    this.active = true;
    this.onPickedCallback = onPicked;
    this.currentEl = null;
    this.childStack = [];

    const existing = document.getElementById(PICKER_HOST_ID);
    if (existing) existing.remove();

    this.host = document.createElement('div');
    this.host.id = PICKER_HOST_ID;
    const shadow = this.host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = PICKER_CSS;
    shadow.appendChild(style);

    const hud = document.createElement('div');
    hud.className = 'sc-bp-hud';
    hud.innerHTML = `<span>🎯 点选区块模式：移动鼠标高亮区块 · 滚轮 / ↑↓ 扩大或缩小层级 · 点击确认摘录 · Esc 退出</span>`;
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'sc-bp-cancel';
    cancelBtn.textContent = '退出';
    cancelBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.stop();
    });
    hud.appendChild(cancelBtn);

    this.boxEl = document.createElement('div');
    this.boxEl.className = 'sc-bp-box';
    this.tagEl = document.createElement('div');
    this.tagEl.className = 'sc-bp-tag';
    this.boxEl.appendChild(this.tagEl);

    shadow.append(hud, this.boxEl);
    (document.documentElement || document.body).appendChild(this.host);

    document.addEventListener('mousemove', this.handleMouseMove, true);
    document.addEventListener('click', this.handleClick, true);
    document.addEventListener('wheel', this.handleWheel, { capture: true, passive: false });
    document.addEventListener('keydown', this.handleKeyDown, true);
  }

  public stop(): void {
    this.active = false;
    this.currentEl = null;
    this.childStack = [];
    this.onPickedCallback = null;

    document.removeEventListener('mousemove', this.handleMouseMove, true);
    document.removeEventListener('click', this.handleClick, true);
    document.removeEventListener('wheel', this.handleWheel, true);
    document.removeEventListener('keydown', this.handleKeyDown, true);

    if (this.host) {
      this.host.remove();
      this.host = null;
    }
    this.boxEl = null;
    this.tagEl = null;
  }

  private updateHighlight(el: HTMLElement | null): void {
    this.currentEl = el;
    if (!this.boxEl || !this.tagEl) return;
    if (!el) {
      this.boxEl.style.display = 'none';
      return;
    }

    const rect = el.getBoundingClientRect();
    this.boxEl.style.display = 'block';
    this.boxEl.style.left = `${Math.round(rect.left)}px`;
    this.boxEl.style.top = `${Math.round(rect.top)}px`;
    this.boxEl.style.width = `${Math.round(rect.width)}px`;
    this.boxEl.style.height = `${Math.round(rect.height)}px`;

    const tag = el.tagName.toLowerCase();
    const idPart = el.id ? `#${el.id}` : '';
    const chars = (el.innerText || el.textContent || '').trim().length;
    this.tagEl.textContent = `<${tag}${idPart}> · ${Math.round(rect.width)}×${Math.round(
      rect.height
    )} · ${chars} 字`;
    this.tagEl.style.top = rect.top < 28 ? '4px' : '-24px';
  }

  private handleMouseMove = (e: MouseEvent): void => {
    if (!this.active) return;
    const elements = document.elementsFromPoint(e.clientX, e.clientY);
    const candidate = elements.find((el) => {
      if (!(el instanceof HTMLElement)) return false;
      if (el.id === PICKER_HOST_ID || el.id === 'smart-clipper-root-host') return false;
      if (el.tagName === 'HTML' || el.tagName === 'BODY') return false;
      return true;
    }) as HTMLElement | undefined;

    if (candidate && candidate !== this.currentEl) {
      this.childStack = [];
      this.updateHighlight(candidate);
    }
  };

  private expandParent(): void {
    if (!this.currentEl) return;
    const parent = this.currentEl.parentElement;
    if (parent && parent.tagName !== 'BODY' && parent.tagName !== 'HTML') {
      this.childStack.push(this.currentEl);
      this.updateHighlight(parent);
    }
  }

  private shrinkChild(): void {
    const prev = this.childStack.pop();
    if (prev) {
      this.updateHighlight(prev);
    }
  }

  private handleWheel = (e: WheelEvent): void => {
    if (!this.active || !this.currentEl) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.deltaY < 0) {
      this.expandParent();
    } else if (e.deltaY > 0) {
      this.shrinkChild();
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (!this.active) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.stop();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      this.expandParent();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      this.shrinkChild();
    } else if (e.key === 'Enter' && this.currentEl) {
      e.preventDefault();
      e.stopPropagation();
      this.commitSelection(this.currentEl);
    }
  };

  private handleClick = (e: MouseEvent): void => {
    if (!this.active) return;
    if (this.host && e.composedPath().includes(this.host)) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();

    if (this.currentEl) {
      this.commitSelection(this.currentEl);
    }
  };

  private async commitSelection(el: HTMLElement): Promise<void> {
    const cb = this.onPickedCallback;
    const clone = el.cloneNode(true) as HTMLElement;
    const plain = (clone.innerText || clone.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
    const md = htmlToMarkdown(clone, document.baseURI) || plain;

    const firstImg = clone.querySelector<HTMLImageElement>('img[src], img[data-src]');
    const firstImgUrl = firstImg
      ? resolveAbsoluteUrl(
          firstImg.getAttribute('src') || firstImg.getAttribute('data-src'),
          document.baseURI
        )
      : undefined;

    const headingEl = clone.querySelector<HTMLElement>('h1, h2, h3, h4');
    const title = headingEl?.textContent?.trim() || undefined;

    this.stop();

    if (!md.trim() && !firstImgUrl) return;

    const payload: NewClipPayload = {
      type: !plain && firstImgUrl ? 'image' : plain.length > 450 ? 'article' : 'text',
      captureMode: 'block',
      title,
      contentMarkdown: md || `![区块图片](${firstImgUrl})`,
      contentPlain: plain || firstImg?.alt || '区块摘录',
      imageUrl: firstImgUrl,
      sourceUrl: location.href,
      sourceTitle: document.title || location.hostname,
      faviconUrl: getPageFaviconUrl(),
    };

    if (cb) {
      await cb(payload);
    }
  }
}
