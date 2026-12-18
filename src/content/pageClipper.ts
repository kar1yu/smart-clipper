import { Readability } from '@mozilla/readability';
import {
  htmlToMarkdown,
  normalizeDomUrlsAndLazyMedia,
  resolveAbsoluteUrl,
} from '../shared/markdown';
import type { NewClipPayload } from '../shared/types';

const NOISE_SELECTORS = [
  '#smart-clipper-root-host',
  'script',
  'style',
  'noscript',
  'iframe:not([src*="youtube"]):not([src*="bilibili"])',
  'form',
  'dialog',
  '[aria-modal="true"]',
  'nav',
  'footer',
  'aside',
  '.advertisement',
  '.ad-banner',
  '.ad-container',
  '.adsbox',
  '[id*="google_ads"]',
  '#comments',
  '.comments-area',
  '.comment-section',
  '.related-posts',
  '.recommend-box',
  '.cookie-banner',
  '#cookie-banner',
];

export function getPageFaviconUrl(): string {
  const iconLink =
    document.querySelector<HTMLLinkElement>('link[rel="icon"][href]') ||
    document.querySelector<HTMLLinkElement>('link[rel*="icon"][href]');
  if (iconLink?.href) {
    return resolveAbsoluteUrl(iconLink.href, document.baseURI);
  }
  try {
    const u = new URL(location.href);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return `${u.origin}/favicon.ico`;
    }
  } catch {
    // ignore
  }
  return '';
}

export function extractCleanPageArticle(): NewClipPayload {
  const baseUrl = document.baseURI || location.href;
  const clonedDoc = document.cloneNode(true) as Document;

  // Fix WeChat official account articles where #js_content can carry visibility:hidden
  const wxContent = clonedDoc.getElementById('js_content');
  if (wxContent) {
    wxContent.style.removeProperty('visibility');
    wxContent.style.removeProperty('opacity');
  }

  // Normalize lazy-loaded images & relative links before Readability parses DOM
  normalizeDomUrlsAndLazyMedia(clonedDoc, baseUrl);

  // Safely strip noise elements that do not wrap <article> or <main>
  for (const selector of NOISE_SELECTORS) {
    try {
      clonedDoc.querySelectorAll(selector).forEach((el) => {
        const tag = el.tagName.toUpperCase();
        if (tag === 'ARTICLE' || tag === 'MAIN' || tag === 'BODY') return;
        if (el.querySelector('article, main, [role="main"], #js_content')) return;
        el.remove();
      });
    } catch {
      // Ignore invalid selector edge cases
    }
  }

  let articleTitle = document.title || location.hostname;
  let contentHtml = '';
  let plainText = '';
  let author: string | undefined;
  let excerpt: string | undefined;

  try {
    const reader = new Readability(clonedDoc, {
      charThreshold: 100,
      keepClasses: true,
    });
    const parsed = reader.parse();
    if (parsed && parsed.content && parsed.textContent.trim().length >= 40) {
      articleTitle = parsed.title?.trim() || articleTitle;
      contentHtml = parsed.content;
      plainText = parsed.textContent.trim();
      author = parsed.byline?.trim() || undefined;
      excerpt = parsed.excerpt?.trim() || undefined;
    }
  } catch (err) {
    console.warn('[SmartClipper] Readability fallback triggered:', err);
  }

  // Fallback for SPAs or short pages where Readability returns null
  if (!contentHtml) {
    const fallbackRoot =
      clonedDoc.querySelector<HTMLElement>(
        'article, [role="main"], main, #js_content, .markdown-body, .article-content, .post-content, .entry-content'
      ) || clonedDoc.body;
    contentHtml = fallbackRoot?.innerHTML || '';
    plainText = (fallbackRoot?.innerText || fallbackRoot?.textContent || '').trim();
  }

  if (!author) {
    author =
      document.querySelector<HTMLMetaElement>('meta[name="author"]')?.content?.trim() ||
      undefined;
  }
  if (!excerpt) {
    excerpt =
      document
        .querySelector<HTMLMetaElement>('meta[name="description"], meta[property="og:description"]')
        ?.content?.trim() || undefined;
  }

  const markdownBody = htmlToMarkdown(contentHtml, baseUrl);

  // Extract first representative image or og:image
  const tempContainer = document.createElement('div');
  tempContainer.innerHTML = contentHtml;
  const firstArticleImg = tempContainer.querySelector<HTMLImageElement>('img[src]')?.src;
  const ogImg = document.querySelector<HTMLMetaElement>('meta[property="og:image"]')?.content;
  const coverImage = resolveAbsoluteUrl(firstArticleImg || ogImg || '', baseUrl) || undefined;

  return {
    type: 'article',
    title: articleTitle,
    contentMarkdown: markdownBody || plainText,
    contentPlain: plainText || markdownBody,
    imageUrl: coverImage,
    sourceUrl: location.href,
    sourceTitle: document.title || articleTitle,
    faviconUrl: getPageFaviconUrl(),
    author,
    excerpt,
  };
}
