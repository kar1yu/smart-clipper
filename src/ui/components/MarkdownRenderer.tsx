import React, { useMemo } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';

interface MarkdownRendererProps {
  markdown: string;
  className?: string;
  hidePrimaryImageUrl?: string;
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  markdown,
  className = '',
  hidePrimaryImageUrl,
}) => {
  const sanitizedHtml = useMemo(() => {
    let source = markdown || '';
    // Avoid showing duplicate image if card already renders dedicated offline image preview above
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

    // Make links open safely in new tab
    const wrapper = document.createElement('div');
    wrapper.innerHTML = clean;
    wrapper.querySelectorAll('a[href]').forEach((a) => {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
    });
    return wrapper.innerHTML;
  }, [markdown, hidePrimaryImageUrl]);

  if (!sanitizedHtml) return null;

  return (
    <div
      className={`clip-markdown ${className}`}
      dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
    />
  );
};
