import type { NewClipPayload } from '../shared/types';
import { getPageFaviconUrl } from './pageClipper';

const CROP_HOST_ID = 'smart-clipper-area-crop';

const CROP_CSS = `
:host {
  all: initial;
  position: fixed;
  inset: 0;
  z-index: 2147483647;
  cursor: crosshair;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
}
.sc-crop-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.32);
  user-select: none;
}
.sc-crop-hud {
  position: fixed;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(15, 23, 42, 0.95);
  color: #f8fafc;
  border: 1px solid rgba(99, 102, 241, 0.55);
  border-radius: 11px;
  padding: 8px 14px;
  font-size: 12.5px;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.4);
  cursor: default;
}
.sc-crop-cancel {
  border: none;
  background: rgba(239, 68, 68, 0.24);
  color: #fecaca;
  border-radius: 6px;
  padding: 4px 9px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.sc-crop-rect {
  position: fixed;
  border: 2px solid #818cf8;
  background: rgba(99, 102, 241, 0.12);
  box-shadow: 0 0 0 9999px rgba(15, 23, 42, 0.45);
  pointer-events: none;
  display: none;
}
.sc-crop-size {
  position: absolute;
  bottom: -24px;
  right: 0;
  background: #4f46e5;
  color: #ffffff;
  font-size: 11px;
  padding: 2px 6px;
  border-radius: 4px;
  white-space: nowrap;
}
`;

export class AreaScreenshot {
  private active = false;
  private host: HTMLDivElement | null = null;
  private rectEl: HTMLDivElement | null = null;
  private sizeEl: HTMLDivElement | null = null;
  private startX = 0;
  private startY = 0;
  private dragging = false;
  private captureViewportFn: (() => Promise<string | null>) | null = null;
  private onCapturedFn: ((payload: NewClipPayload) => Promise<void>) | null = null;

  public start(
    captureViewport: () => Promise<string | null>,
    onCaptured: (payload: NewClipPayload) => Promise<void>
  ): void {
    if (this.active) this.stop();
    this.active = true;
    this.dragging = false;
    this.captureViewportFn = captureViewport;
    this.onCapturedFn = onCaptured;

    const existing = document.getElementById(CROP_HOST_ID);
    if (existing) existing.remove();

    this.host = document.createElement('div');
    this.host.id = CROP_HOST_ID;
    const shadow = this.host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = CROP_CSS;
    shadow.appendChild(style);

    const backdrop = document.createElement('div');
    backdrop.className = 'sc-crop-backdrop';

    const hud = document.createElement('div');
    hud.className = 'sc-crop-hud';
    hud.innerHTML = `<span>📸 按住鼠标左键拖拽框选网页区域截图 · Esc 取消</span>`;
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'sc-crop-cancel';
    cancelBtn.textContent = '取消';
    cancelBtn.addEventListener('mousedown', (e) => e.stopPropagation());
    cancelBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.stop();
    });
    hud.appendChild(cancelBtn);

    this.rectEl = document.createElement('div');
    this.rectEl.className = 'sc-crop-rect';
    this.sizeEl = document.createElement('div');
    this.sizeEl.className = 'sc-crop-size';
    this.rectEl.appendChild(this.sizeEl);

    backdrop.addEventListener('mousedown', this.handleMouseDown);
    backdrop.addEventListener('mousemove', this.handleMouseMove);
    backdrop.addEventListener('mouseup', this.handleMouseUp);

    shadow.append(backdrop, this.rectEl, hud);
    (document.documentElement || document.body).appendChild(this.host);

    document.addEventListener('keydown', this.handleKeyDown, true);
  }

  public stop(): void {
    this.active = false;
    this.dragging = false;
    document.removeEventListener('keydown', this.handleKeyDown, true);
    if (this.host) {
      this.host.remove();
      this.host = null;
    }
    this.rectEl = null;
    this.sizeEl = null;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.stop();
    }
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (e.button !== 0) return;
    this.dragging = true;
    this.startX = e.clientX;
    this.startY = e.clientY;
    if (this.rectEl) {
      this.rectEl.style.display = 'block';
      this.rectEl.style.left = `${e.clientX}px`;
      this.rectEl.style.top = `${e.clientY}px`;
      this.rectEl.style.width = '0px';
      this.rectEl.style.height = '0px';
    }
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (!this.dragging || !this.rectEl || !this.sizeEl) return;
    const left = Math.min(this.startX, e.clientX);
    const top = Math.min(this.startY, e.clientY);
    const width = Math.abs(e.clientX - this.startX);
    const height = Math.abs(e.clientY - this.startY);

    this.rectEl.style.left = `${Math.round(left)}px`;
    this.rectEl.style.top = `${Math.round(top)}px`;
    this.rectEl.style.width = `${Math.round(width)}px`;
    this.rectEl.style.height = `${Math.round(height)}px`;
    this.sizeEl.textContent = `${Math.round(width)} × ${Math.round(height)}`;
  };

  private handleMouseUp = async (e: MouseEvent): Promise<void> => {
    if (!this.dragging) return;
    this.dragging = false;

    const left = Math.min(this.startX, e.clientX);
    const top = Math.min(this.startY, e.clientY);
    const width = Math.abs(e.clientX - this.startX);
    const height = Math.abs(e.clientY - this.startY);

    const captureFn = this.captureViewportFn;
    const onCaptured = this.onCapturedFn;

    // Remove overlay cleanly before taking viewport screenshot
    this.stop();

    if (width < 16 || height < 16 || !captureFn || !onCaptured) {
      return;
    }

    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => setTimeout(resolve, 60))
    );

    const fullDataUrl = await captureFn();
    if (!fullDataUrl) return;

    const croppedDataUrl = await this.cropDataUrl(fullDataUrl, left, top, width, height);
    if (!croppedDataUrl) return;

    const title = `${document.title || location.hostname} - 区域截图`;
    await onCaptured({
      type: 'image',
      captureMode: 'crop',
      title,
      contentMarkdown: `![${title}](${croppedDataUrl})`,
      contentPlain: title,
      imageUrl: croppedDataUrl,
      inlineImageDataUrl: croppedDataUrl,
      sourceUrl: location.href,
      sourceTitle: document.title || location.hostname,
      faviconUrl: getPageFaviconUrl(),
    });
  };

  private cropDataUrl(
    dataUrl: string,
    left: number,
    top: number,
    width: number,
    height: number
  ): Promise<string | null> {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const scaleX = img.naturalWidth / window.innerWidth;
          const scaleY = img.naturalHeight / window.innerHeight;
          const sx = Math.max(0, Math.round(left * scaleX));
          const sy = Math.max(0, Math.round(top * scaleY));
          const sw = Math.min(img.naturalWidth - sx, Math.round(width * scaleX));
          const sh = Math.min(img.naturalHeight - sy, Math.round(height * scaleY));
          if (sw <= 0 || sh <= 0) {
            resolve(null);
            return;
          }
          const canvas = document.createElement('canvas');
          canvas.width = sw;
          canvas.height = sh;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  }
}
