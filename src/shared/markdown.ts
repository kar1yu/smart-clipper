import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';
import JSZip from 'jszip';
import type { ClipGroup, ClipItem, ExtensionSettings } from './types';

const LAZY_IMG_ATTRS = [
  'data-src',
  'data-original',
  'data-actualsrc',
  'data-lazy-src',
  'data-orig-file',
  'data-url',
];

export function resolveAbsoluteUrl(rawUrl: string | null | undefined, baseUrl: string): string {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('javascript:')) return '';
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return trimmed;
  try {
    return new URL(trimmed, baseUrl).href;
  } catch {
    return trimmed;
  }
}

export function normalizeDomUrlsAndLazyMedia(root: ParentNode, baseUrl: string): void {
  // Normalize images & lazy-load attributes
  root.querySelectorAll('img').forEach((img) => {
    let realSrc = img.getAttribute('src') || '';
    for (const attr of LAZY_IMG_ATTRS) {
      const candidate = img.getAttribute(attr);
      if (candidate && !candidate.startsWith('data:image/svg+xml')) {
        realSrc = candidate;
        break;
      }
    }
    if ((!realSrc || realSrc.startsWith('data:image/svg')) && img.getAttribute('srcset')) {
      const firstSrcset = img
        .getAttribute('srcset')!
        .split(',')[0]
        ?.trim()
        .split(/\s+/)[0];
      if (firstSrcset) realSrc = firstSrcset;
    }
    const abs = resolveAbsoluteUrl(realSrc, baseUrl);
    if (abs) {
      img.setAttribute('src', abs);
    }
    img.removeAttribute('srcset');
  });

  // Normalize links
  root.querySelectorAll('a[href]').forEach((a) => {
    const href = a.getAttribute('href');
    const abs = resolveAbsoluteUrl(href, baseUrl);
    if (abs) {
      a.setAttribute('href', abs);
    }
  });
}

export function createConfiguredTurndown(): TurndownService {
  const service = new TurndownService({
    headingStyle: 'atx',
    hr: '---',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    emDelimiter: '*',
    strongDelimiter: '**',
  });

  service.use(gfm);

  service.remove((node) =>
    ['SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'BUTTON', 'FORM'].includes(
      node.nodeName.toUpperCase()
    )
  );

  // Enhanced code block rule preserving language identifiers
  service.addRule('enhancedFencedCode', {
    filter: (node) => {
      return node.nodeName === 'PRE';
    },
    replacement: (_content, node) => {
      const el = node as HTMLElement;
      const codeEl = el.querySelector('code') || el;
      const classAttr = `${el.className || ''} ${codeEl.className || ''}`;
      const langMatch =
        classAttr.match(/(?:language-|lang-|highlight-source-)([a-zA-Z0-9_+-]+)/i) ||
        [null, el.getAttribute('data-lang') || codeEl.getAttribute('data-lang') || ''];
      const lang = (langMatch[1] || '').toLowerCase();

      // Remove common line-number gutter nodes if cloned
      const clone = codeEl.cloneNode(true) as HTMLElement;
      clone
        .querySelectorAll('.line-numbers-rows, .gutter, [data-line-number]')
        .forEach((n) => n.remove());

      const rawCode = (clone.textContent || '').replace(/\n+$/, '');
      const fence = rawCode.includes('```') ? '~~~~' : '```';
      return `\n\n${fence}${lang}\n${rawCode}\n${fence}\n\n`;
    },
  });

  // Clean image alt without linebreaks
  service.addRule('cleanImages', {
    filter: 'img',
    replacement: (_content, node) => {
      const img = node as HTMLImageElement;
      const src = img.getAttribute('src') || '';
      if (!src || src.startsWith('data:image/gif;base64,R0lGOD')) return '';
      const alt = (img.getAttribute('alt') || img.getAttribute('title') || '图片')
        .replace(/[\r\n[\]]+/g, ' ')
        .trim();
      return `![${alt}](${src})`;
    },
  });

  return service;
}

export function htmlToMarkdown(htmlOrContainer: string | HTMLElement, baseUrl: string): string {
  const container =
    typeof htmlOrContainer === 'string'
      ? (() => {
          const div = document.createElement('div');
          div.innerHTML = htmlOrContainer;
          return div;
        })()
      : (htmlOrContainer.cloneNode(true) as HTMLElement);

  normalizeDomUrlsAndLazyMedia(container, baseUrl);
  const turndown = createConfiguredTurndown();
  const md = turndown.turndown(container);
  return md
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

function encodeTextFragmentPart(str: string): string {
  return encodeURIComponent(str.trim())
    .replace(/-/g, '%2D')
    .replace(/,/g, '%2C')
    .replace(/&/g, '%26');
}

/**
 * Build Chrome native Scroll-to-Text Fragment link (#:~:text=...)
 * Allows jumping back to the exact highlighted quote on the original webpage.
 */
export function buildHighlightUrl(pageUrl: string, plainText: string): string {
  const cleaned = plainText.replace(/\s+/g, ' ').trim();
  if (!cleaned || cleaned.length < 4) return pageUrl;

  try {
    const url = new URL(pageUrl);
    if (!['http:', 'https:'].includes(url.protocol)) return pageUrl;

    // Split on newline/sentence boundaries for cleaner matching
    const paragraphs = plainText
      .split(/\r?\n+/)
      .map((line) => line.replace(/\s+/g, ' ').trim())
      .filter((line) => line.length >= 3);

    let fragmentDirective = '';
    if (cleaned.length <= 110 && paragraphs.length <= 1) {
      fragmentDirective = `text=${encodeTextFragmentPart(cleaned)}`;
    } else {
      const firstSeg = (paragraphs[0] || cleaned).slice(0, 48).trim();
      const lastPara = paragraphs[paragraphs.length - 1] || cleaned;
      const lastSeg = lastPara.slice(Math.max(0, lastPara.length - 48)).trim();
      if (firstSeg && lastSeg && firstSeg !== lastSeg) {
        fragmentDirective = `text=${encodeTextFragmentPart(firstSeg)},${encodeTextFragmentPart(lastSeg)}`;
      } else {
        fragmentDirective = `text=${encodeTextFragmentPart(firstSeg)}`;
      }
    }

    // Preserve hash-router paths (#/...) while stripping regular anchor fragments
    if (url.hash && (url.hash.startsWith('#/') || url.hash.startsWith('#!'))) {
      const baseHash = url.hash.split(':~:')[0];
      return `${url.origin}${url.pathname}${url.search}${baseHash}:~:${fragmentDirective}`;
    }

    url.hash = `:~:${fragmentDirective}`;
    return url.toString();
  } catch {
    return pageUrl;
  }
}

export function formatDateTime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function toBlockquote(md: string): string {
  return md
    .split('\n')
    .map((line) => (line.trim() ? `> ${line}` : '>'))
    .join('\n');
}

export function formatClipForCopy(
  clip: ClipItem,
  groupName: string,
  settings: ExtensionSettings
): string {
  const targetUrl =
    settings.useHighlightUrlInCopy && clip.highlightUrl ? clip.highlightUrl : clip.sourceUrl;
  const content = clip.contentMarkdown.trim();
  const isLongOrArticle = clip.type === 'article' || clip.type === 'image' || content.length > 600;
  const quoteOrContent = isLongOrArticle ? content : toBlockquote(content);
  const blockquoteContent = toBlockquote(content);

  const noteTrimmed = clip.note?.trim() || '';
  const noteBlock = noteTrimmed ? `💡 **备注**：${noteTrimmed}\n\n` : '';
  const tagsBlock =
    clip.tags && clip.tags.length > 0
      ? `🏷️ **标签**：${clip.tags.map((t) => `#${t}`).join(' ')}\n`
      : '';

  const template = settings.copyTemplate || `{{quoteOrContent}}\n\n{{noteBlock}}🔗 来源：[{{title}}]({{url}})`;

  const output = template
    .replace(/\{\{quoteOrContent\}\}/g, quoteOrContent)
    .replace(/\{\{blockquoteContent\}\}/g, blockquoteContent)
    .replace(/\{\{content\}\}/g, content)
    .replace(/\{\{title\}\}/g, clip.title || clip.sourceTitle || clip.sourceDomain)
    .replace(/\{\{url\}\}/g, targetUrl)
    .replace(/\{\{rawUrl\}\}/g, clip.sourceUrl)
    .replace(/\{\{highlightUrl\}\}/g, clip.highlightUrl || clip.sourceUrl)
    .replace(/\{\{domain\}\}/g, clip.sourceDomain)
    .replace(/\{\{note\}\}/g, noteTrimmed)
    .replace(/\{\{noteBlock\}\}/g, noteBlock)
    .replace(/\{\{tags\}\}/g, clip.tags.map((t) => `#${t}`).join(' '))
    .replace(/\{\{tagsBlock\}\}/g, tagsBlock)
    .replace(/\{\{group\}\}/g, groupName)
    .replace(/\{\{date\}\}/g, formatDateTime(clip.createdAt))
    .replace(/\{\{charCount\}\}/g, String(clip.charCount));

  return output.replace(/\n{3,}/g, '\n\n').trim();
}

export function exportClipsToMarkdownDocument(
  clips: ClipItem[],
  groupsMap: Map<string, ClipGroup>,
  settings: ExtensionSettings,
  imagePathOverrides?: Map<string, string>
): string {
  const nowStr = formatDateTime(Date.now());
  const totalChars = clips.reduce((acc, c) => acc + (c.charCount || 0), 0);
  const allTags = Array.from(new Set(clips.flatMap((c) => c.tags)));

  const lines: string[] = [];

  if (settings.exportIncludeFrontmatter) {
    lines.push('---');
    lines.push(`title: "Smart Clipper 摘录导出 (${nowStr})"`);
    lines.push(`exported_at: "${new Date().toISOString()}"`);
    lines.push(`clip_count: ${clips.length}`);
    lines.push(`total_chars: ${totalChars}`);
    if (allTags.length > 0) {
      lines.push(`tags: [${allTags.map((t) => `"${t.replace(/"/g, '\\"')}"`).join(', ')}]`);
    }
    lines.push('---', '');
  }

  lines.push(`# 网页摘录汇总（共 ${clips.length} 条）`, '');
  lines.push(
    `> 导出时间：${nowStr} ｜ 累计字数：${totalChars.toLocaleString()} 字`,
    ''
  );

  if (settings.exportIncludeToc && clips.length > 1) {
    lines.push('## 目录', '');
    clips.forEach((clip, idx) => {
      const label = (clip.title || clip.sourceTitle || clip.contentPlain.slice(0, 32) || '未命名摘录')
        .replace(/[\r\n[\]]+/g, ' ')
        .trim();
      const typeLabel =
        clip.type === 'article' ? '[正文]' : clip.type === 'image' ? '[图片]' : '[摘录]';
      lines.push(`${idx + 1}. ${typeLabel} ${label} *(${clip.charCount} 字)*`);
    });
    lines.push('', '---', '');
  }

  clips.forEach((clip, idx) => {
    const groupName =
      clip.groupId === 'ungrouped'
        ? '未分组'
        : groupsMap.get(clip.groupId)?.name || '未分组';
    const heading = (clip.title || clip.sourceTitle || `摘录 #${idx + 1}`)
      .replace(/[\r\n]+/g, ' ')
      .trim();
    const linkUrl =
      settings.useHighlightUrlInCopy && clip.highlightUrl ? clip.highlightUrl : clip.sourceUrl;
    const starBadge = clip.isFavorite ? ' ⭐' : '';

    lines.push(`## ${idx + 1}. ${heading}${starBadge}`, '');
    lines.push(
      `- **来源**：[${clip.sourceTitle || clip.sourceDomain}](${linkUrl})`,
      `- **分组**：${groupName} ｜ **时间**：${formatDateTime(clip.createdAt)} ｜ **长度**：${clip.charCount} 字`
    );
    if (clip.tags.length > 0) {
      lines.push(`- **标签**：${clip.tags.map((t) => `\`#${t}\``).join(' ')}`);
    }
    lines.push('');

    let mdBody = clip.contentMarkdown.trim();
    const localImgPath = imagePathOverrides?.get(clip.id);
    if (localImgPath && clip.imageUrl) {
      mdBody = mdBody.split(clip.imageUrl).join(localImgPath);
      if (!mdBody.includes(localImgPath)) {
        mdBody = `![摘录图片](${localImgPath})\n\n${mdBody}`.trim();
      }
    }

    if (clip.type === 'text' && mdBody.length <= 800) {
      lines.push(toBlockquote(mdBody), '');
    } else {
      lines.push(mdBody, '');
    }

    if (clip.note?.trim()) {
      lines.push(`> 💡 **我的备注**：${clip.note.trim().replace(/\n/g, '\n> ')}`, '');
    }

    lines.push('---', '');
  });

  return lines.join('\n').trim() + '\n';
}

function guessImageExt(mimeType?: string, url?: string): string {
  if (mimeType) {
    if (mimeType.includes('png')) return 'png';
    if (mimeType.includes('webp')) return 'webp';
    if (mimeType.includes('gif')) return 'gif';
    if (mimeType.includes('svg')) return 'svg';
    if (mimeType.includes('jpeg') || mimeType.includes('jpg')) return 'jpg';
  }
  if (url) {
    const match = url.match(/\.(png|jpe?g|webp|gif|svg)(?:[?#]|$)/i);
    if (match) return match[1].toLowerCase();
  }
  return 'png';
}

export async function exportClipsToZipBlob(
  clips: ClipItem[],
  groupsMap: Map<string, ClipGroup>,
  settings: ExtensionSettings
): Promise<Blob> {
  const zip = new JSZip();
  const assetsFolder = zip.folder('assets');
  const overrides = new Map<string, string>();

  clips.forEach((clip, idx) => {
    if (clip.imageBlob && assetsFolder) {
      const ext = guessImageExt(clip.imageMimeType || clip.imageBlob.type, clip.imageUrl);
      const filename = `clip-${idx + 1}-${clip.id.slice(0, 6)}.${ext}`;
      assetsFolder.file(filename, clip.imageBlob);
      overrides.set(clip.id, `./assets/${filename}`);
    }
  });

  const markdownDoc = exportClipsToMarkdownDocument(clips, groupsMap, settings, overrides);
  const dateTag = new Date().toISOString().slice(0, 10);
  zip.file(`smart-clipper-export-${dateTag}.md`, markdownDoc);

  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

export function sanitizeFilename(name: string): string {
  const cleaned = (name || '')
    .replace(/[\\/:*?"<>|\r\n]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
    .replace(/[-.\s]+$/, '');
  return cleaned || 'clip';
}

export function formatSingleClipStandaloneMarkdown(
  clip: ClipItem,
  groupName: string,
  settings: ExtensionSettings,
  localAssetPath?: string
): string {
  const title = (clip.title || clip.sourceTitle || clip.contentPlain.slice(0, 32) || '未命名摘录')
    .replace(/[\r\n]+/g, ' ')
    .trim();
  const linkUrl =
    settings.useHighlightUrlInCopy && clip.highlightUrl ? clip.highlightUrl : clip.sourceUrl;

  const lines: string[] = [];
  if (settings.exportIncludeFrontmatter) {
    lines.push('---');
    lines.push(`title: "${title.replace(/"/g, '\\"')}"`);
    lines.push(`source: "${linkUrl}"`);
    lines.push(`domain: "${clip.sourceDomain}"`);
    lines.push(`group: "${groupName.replace(/"/g, '\\"')}"`);
    lines.push(`favorite: ${clip.isFavorite}`);
    lines.push(`char_count: ${clip.charCount}`);
    lines.push(`created_at: "${new Date(clip.createdAt).toISOString()}"`);
    if (clip.tags.length > 0) {
      lines.push(`tags: [${clip.tags.map((t) => `"${t.replace(/"/g, '\\"')}"`).join(', ')}]`);
    }
    lines.push('---', '');
  }

  lines.push(`# ${title}`, '');
  lines.push(
    `> 来源：[${clip.sourceTitle || clip.sourceDomain}](${linkUrl}) ｜ 分组：${groupName} ｜ 摘录于 ${formatDateTime(clip.createdAt)}`,
    ''
  );

  let mdBody = clip.contentMarkdown.trim();
  if (localAssetPath && clip.imageUrl) {
    mdBody = mdBody.split(clip.imageUrl).join(localAssetPath);
    if (!mdBody.includes(localAssetPath)) {
      mdBody = `![${title}](${localAssetPath})\n\n${mdBody}`.trim();
    }
  } else if (localAssetPath && !mdBody.includes(localAssetPath)) {
    mdBody = `![${title}](${localAssetPath})\n\n${mdBody}`.trim();
  }

  lines.push(mdBody, '');

  if (clip.note?.trim()) {
    lines.push('## 我的备注', '', clip.note.trim(), '');
  }

  return lines.join('\n').trim() + '\n';
}

export async function exportIndividualClipsToZipBlob(
  clips: ClipItem[],
  groupsMap: Map<string, ClipGroup>,
  settings: ExtensionSettings
): Promise<Blob> {
  const zip = new JSZip();
  const assetsFolder = zip.folder('assets');

  clips.forEach((clip, idx) => {
    const groupName =
      clip.groupId === 'ungrouped'
        ? '未分组'
        : groupsMap.get(clip.groupId)?.name || '未分组';
    let localAssetPath: string | undefined;

    if (clip.imageBlob && assetsFolder) {
      const ext = guessImageExt(clip.imageMimeType || clip.imageBlob.type, clip.imageUrl);
      const assetName = `clip-${idx + 1}-${clip.id.slice(0, 6)}.${ext}`;
      assetsFolder.file(assetName, clip.imageBlob);
      localAssetPath = `./assets/${assetName}`;
    }

    const baseName = sanitizeFilename(
      clip.title || clip.sourceTitle || clip.contentPlain.slice(0, 28)
    );
    const mdFilename = `${String(idx + 1).padStart(2, '0')}-${baseName}-${clip.id.slice(0, 6)}.md`;
    const mdContent = formatSingleClipStandaloneMarkdown(
      clip,
      groupName,
      settings,
      localAssetPath
    );
    zip.file(mdFilename, mdContent);
  });

  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
