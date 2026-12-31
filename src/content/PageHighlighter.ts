import type { ClipItem, HighlightColor } from '../shared/types';

const STYLE_ID = 'smart-clipper-highlight-style';

const HIGHLIGHT_CSS = `
mark.sc-web-highlight {
  color: inherit;
  border-radius: 3px;
  padding: 0 1px;
  cursor: pointer;
  transition: filter 0.12s ease;
}
mark.sc-web-highlight:hover {
  filter: brightness(0.95);
}
mark.sc-web-highlight[data-sc-color="yellow"] {
  background-color: rgba(253, 224, 71, 0.45);
}
mark.sc-web-highlight[data-sc-color="green"] {
  background-color: rgba(110, 231, 183, 0.45);
}
mark.sc-web-highlight[data-sc-color="blue"] {
  background-color: rgba(147, 197, 253, 0.45);
}
mark.sc-web-highlight[data-sc-color="pink"] {
  background-color: rgba(249, 168, 212, 0.45);
}
mark.sc-web-highlight[data-has-note="true"] {
  border-bottom: 2px dashed rgba(99, 102, 241, 0.78);
}
`;

const SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'TEXTAREA',
  'INPUT',
  'SELECT',
  'OPTION',
  'SVG',
  'CANVAS',
  'IFRAME',
]);

interface TextSegment {
  node: Text;
  start: number;
  end: number;
}

export class PageHighlighter {
  private clipMap = new Map<string, ClipItem>();
  private onHoverHighlight: (rect: DOMRect, clip: ClipItem) => void;
  private onLeaveHighlight: () => void;

  constructor(
    onHoverHighlight: (rect: DOMRect, clip: ClipItem) => void,
    onLeaveHighlight: () => void
  ) {
    this.onHoverHighlight = onHoverHighlight;
    this.onLeaveHighlight = onLeaveHighlight;
    this.ensureStyleInjected();
    this.bindEvents();
  }

  private ensureStyleInjected(): void {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = HIGHLIGHT_CSS;
    (document.head || document.documentElement).appendChild(style);
  }

  private bindEvents(): void {
    document.addEventListener(
      'mouseover',
      (e) => {
        const target = e.target as HTMLElement | null;
        const mark = target?.closest?.('mark.sc-web-highlight') as HTMLElement | null;
        if (!mark) return;
        const clipId = mark.getAttribute('data-sc-clip-id');
        if (!clipId) return;
        const clip = this.clipMap.get(clipId);
        if (!clip) return;
        this.onHoverHighlight(mark.getBoundingClientRect(), clip);
      },
      true
    );

    document.addEventListener(
      'mouseout',
      (e) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest?.('mark.sc-web-highlight')) {
          this.onLeaveHighlight();
        }
      },
      true
    );
  }

  public clearHighlights(): void {
    document.querySelectorAll('mark.sc-web-highlight').forEach((mark) => {
      try {
        const parent = mark.parentNode;
        if (!parent) return;
        while (mark.firstChild) {
          parent.insertBefore(mark.firstChild, mark);
        }
        parent.removeChild(mark);
        parent.normalize();
      } catch {
        // Ignore detached nodes
      }
    });
  }

  public updateClipColorInDom(clipId: string, color: HighlightColor): void {
    const clip = this.clipMap.get(clipId);
    if (clip) {
      clip.highlightColor = color;
    }
    document
      .querySelectorAll<HTMLElement>(`mark.sc-web-highlight[data-sc-clip-id="${clipId}"]`)
      .forEach((el) => {
        el.setAttribute('data-sc-color', color);
      });
  }

  public applyHighlights(clips: ClipItem[]): void {
    if (!document.body) return;
    this.ensureStyleInjected();
    this.clipMap.clear();
    this.clearHighlights();

    const textClips = clips.filter(
      (c) =>
        !c.isDeleted &&
        c.type === 'text' &&
        (c.textAnchor?.exact || c.contentPlain).trim().length >= 4 &&
        (c.textAnchor?.exact || c.contentPlain).trim().length <= 1500
    );

    for (const clip of textClips) {
      this.clipMap.set(clip.id, clip);
      this.highlightSingleClip(clip);
    }
  }

  private collectTextSegments(): { fullText: string; segments: TextSegment[] } {
    const segments: TextSegment[] = [];
    let fullText = '';

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => {
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (SKIP_TAGS.has(parent.tagName.toUpperCase())) return NodeFilter.FILTER_REJECT;
        if (parent.isContentEditable) return NodeFilter.FILTER_REJECT;
        if (parent.closest('#smart-clipper-root-host, #smart-clipper-block-picker, #smart-clipper-area-crop, mark.sc-web-highlight')) {
          return NodeFilter.FILTER_REJECT;
        }
        if (!node.nodeValue || node.nodeValue.length === 0) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });

    let current = walker.nextNode();
    while (current) {
      const textNode = current as Text;
      const val = textNode.nodeValue || '';
      const start = fullText.length;
      fullText += val;
      segments.push({ node: textNode, start, end: fullText.length });
      current = walker.nextNode();
    }

    return { fullText, segments };
  }

  private highlightSingleClip(clip: ClipItem): void {
    const exact = (clip.textAnchor?.exact || clip.contentPlain).trim();
    if (!exact || exact.length < 4) return;

    const { fullText, segments } = this.collectTextSegments();
    if (!fullText) return;

    // Try exact match first; if multiple hits, score by prefix & suffix
    let matchIndex = -1;
    let searchNeedle = exact;
    const positions: number[] = [];
    let pos = fullText.indexOf(searchNeedle);
    while (pos !== -1 && positions.length < 20) {
      positions.push(pos);
      pos = fullText.indexOf(searchNeedle, pos + 1);
    }

    // Fallback to first clean line if multi-line selection had whitespace differences
    if (positions.length === 0 && exact.includes('\n')) {
      const firstLine = exact
        .split(/\r?\n+/)
        .map((l) => l.trim())
        .find((l) => l.length >= 6);
      if (firstLine) {
        searchNeedle = firstLine;
        const idx = fullText.indexOf(firstLine);
        if (idx !== -1) positions.push(idx);
      }
    }

    if (positions.length === 0) return;

    if (positions.length === 1) {
      matchIndex = positions[0];
    } else {
      const prefix = clip.textAnchor?.prefix || '';
      const suffix = clip.textAnchor?.suffix || '';
      let bestScore = -1;
      for (const candidate of positions) {
        let score = 0;
        if (prefix) {
          const before = fullText.slice(Math.max(0, candidate - prefix.length - 8), candidate);
          if (before.includes(prefix.slice(-12))) score += 2;
        }
        if (suffix) {
          const after = fullText.slice(
            candidate + searchNeedle.length,
            candidate + searchNeedle.length + suffix.length + 8
          );
          if (after.includes(suffix.slice(0, 12))) score += 2;
        }
        if (score > bestScore) {
          bestScore = score;
          matchIndex = candidate;
        }
      }
    }

    if (matchIndex < 0) return;
    const matchEnd = matchIndex + searchNeedle.length;
    const color: HighlightColor = clip.highlightColor || 'yellow';
    const hasNote = Boolean(clip.note?.trim());

    // Wrap intersecting text node slices from end to start so earlier offsets remain intact
    const affected = segments.filter((s) => s.end > matchIndex && s.start < matchEnd);
    for (let i = affected.length - 1; i >= 0; i--) {
      const seg = affected[i];
      const localStart = Math.max(0, matchIndex - seg.start);
      const localEnd = Math.min(seg.node.length, matchEnd - seg.start);
      if (localEnd <= localStart) continue;

      try {
        let targetNode = seg.node;
        if (localEnd < targetNode.length) {
          targetNode.splitText(localEnd);
        }
        if (localStart > 0) {
          targetNode = targetNode.splitText(localStart);
        }
        const mark = document.createElement('mark');
        mark.className = 'sc-web-highlight';
        mark.setAttribute('data-sc-clip-id', clip.id);
        mark.setAttribute('data-sc-color', color);
        if (hasNote) {
          mark.setAttribute('data-has-note', 'true');
        }
        targetNode.parentNode?.insertBefore(mark, targetNode);
        mark.appendChild(targetNode);
      } catch {
        // Skip safely on unusual DOM nodes
      }
    }
  }
}
