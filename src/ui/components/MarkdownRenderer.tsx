import React, { useMemo } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';

interface MarkdownRendererProps {
  markdown: string;
  className?: string;
  hidePrimaryImageUrl?: string;
  highlightQuery?: string;
  assignHeadingIds?: boolean;
}

function highlightTextNodes(root: HTMLElement, rawQuery: string): void {
  const query = rawQuery.trim();
  if (!query) return;
  const lowerQuery = query.toLowerCase();

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    const t = current as Text;
    if (t.nodeValue && t.nodeValue.toLowerCase().includes(lowerQuery)) {
      textNodes.push(t);
    }
    current = walker.nextNode();
  }

  for (const node of textNodes) {
    const text = node.nodeValue || '';
    const lower = text.toLowerCase();
    let idx = lower.indexOf(lowerQuery);
    if (idx === -1) continue;

    const frag = document.createDocumentFragment();
    let cursor = 0;
    while (idx !== -1) {
      if (idx > cursor) {
        frag.appendChild(document.createTextNode(text.slice(cursor, idx)));
      }
      const mark = document.createElement('mark');
      mark.className = 'bg-amber-200 dark:bg-amber-500/40 text-inherit rounded px-0.5';
      mark.textContent = text.slice(idx, idx + query.length);
      frag.appendChild(mark);
      cursor = idx + query.length;
      idx = lower.indexOf(lowerQuery, cursor);
    }
    if (cursor < text.length) {
      frag.appendChild(document.createTextNode(text.slice(cursor)));
    }
    node.parentNode?.replaceChild(frag, node);
  }
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  markdown,
  className = '',
  hidePrimaryImageUrl,
  highlightQuery,
  assignHeadingIds = false,
}) => {
  const sanitizedHtml = useMemo(() => {
    let source = markdown || '';
    if (hidePrimaryImageUrl) {
      const escaped = hidePrimaryImageUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      source = source.replace(new RegExp(`!\\[[^\\]]*\\]\\(${escaped}\\)`, 'g'), '').trim();
    }
    if (!source) return '';

    const rawHtml = marked.parse(source, {
      gfm: true,
      breaks: true,
      async: false,
    }) as string;

    const clean = DOMPurify.sanitize(rawHtml, {
      USE_PROFILES: { html: true },
    });

    const wrapper = document.createElement('div');
    wrapper.innerHTML = clean;
    wrapper.querySelectorAll('a[href]').forEach((a) => {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
    });

    if (assignHeadingIds) {
      wrapper.querySelectorAll('h1, h2, h3').forEach((heading, idx) => {
        heading.id = `reader-heading-${idx}`;
      });
    }

    if (highlightQuery?.trim()) {
      highlightTextNodes(wrapper, highlightQuery);
    }

    return wrapper.innerHTML;
  }, [markdown, hidePrimaryImageUrl, highlightQuery, assignHeadingIds]);

  if (!sanitizedHtml) return null;

  return (
    <div
      className={`clip-markdown ${className}`}
      dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
    />
  );
};
