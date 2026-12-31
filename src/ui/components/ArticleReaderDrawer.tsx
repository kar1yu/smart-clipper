import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  List,
  Scissors,
  Sparkles,
  Type,
  X,
} from 'lucide-react';
import { createClipItem } from '../../db/database';
import { buildHighlightUrl, formatDateTime } from '../../shared/markdown';
import type { ClipGroup, ClipItem, ExtensionSettings } from '../../shared/types';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ArticleReaderDrawerProps {
  clip: ClipItem;
  groups: ClipGroup[];
  settings: ExtensionSettings;
  onClose: () => void;
  onNotify: (msg: string) => void;
  onAiEnhance: (clip: ClipItem) => Promise<void>;
}

interface TocItem {
  id: string;
  level: number;
  text: string;
}

export const ArticleReaderDrawer: React.FC<ArticleReaderDrawerProps> = ({
  clip,
  groups,
  settings,
  onClose,
  onNotify,
  onAiEnhance,
}) => {
  const [fontSize, setFontSize] = useState<'sm' | 'md' | 'lg'>('md');
  const [showToc, setShowToc] = useState(true);
  const [selectedQuote, setSelectedQuote] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (clip.imageBlob) {
      const url = URL.createObjectURL(clip.imageBlob);
      setBlobUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    setBlobUrl(null);
  }, [clip.imageBlob]);

  const tocItems = useMemo<TocItem[]>(() => {
    const list: TocItem[] = [];
    const lines = (clip.contentMarkdown || '').split(/\r?\n/);
    let inFence = false;
    let headingIdx = 0;
    for (const line of lines) {
      if (/^\s*(```|~~~)/.test(line)) {
        inFence = !inFence;
        continue;
      }
      if (inFence) continue;
      const m = line.match(/^(#{1,3})\s+(.+?)\s*#*$/);
      if (m) {
        const cleanText = m[2]
          .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
          .replace(/[*_`~]/g, '')
          .trim();
        if (cleanText) {
          list.push({
            id: `reader-heading-${headingIdx}`,
            level: m[1].length,
            text: cleanText,
          });
          headingIdx++;
        }
      }
    }
    return list;
  }, [clip.contentMarkdown]);

  const handleMouseUpInReader = () => {
    const sel = window.getSelection();
    const text = sel ? sel.toString().trim() : '';
    if (text.length >= 2 && bodyRef.current?.contains(sel?.anchorNode || null)) {
      setSelectedQuote(text);
    } else {
      setSelectedQuote('');
    }
  };

  const handleClipSecondaryQuote = async () => {
    if (!selectedQuote) return;
    await createClipItem({
      type: 'text',
      captureMode: 'reader',
      contentMarkdown: selectedQuote,
      contentPlain: selectedQuote,
      groupId: clip.groupId,
      tags: clip.tags,
      sourceUrl: clip.sourceUrl,
      highlightUrl: buildHighlightUrl(clip.sourceUrl, selectedQuote),
      sourceTitle: clip.sourceTitle,
      faviconUrl: clip.faviconUrl,
    });
    setSelectedQuote('');
    window.getSelection()?.removeAllRanges();
    onNotify('已从离线正文二次摘出独立金句卡片');
  };

  const handleScrollToHeading = (id: string) => {
    const el = bodyRef.current?.querySelector(`#${CSS.escape(id)}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleRunAi = async () => {
    setAiLoading(true);
    try {
      await onAiEnhance(clip);
    } finally {
      setAiLoading(false);
    }
  };

  const groupName =
    clip.groupId === 'ungrouped'
      ? '未分组'
      : groups.find((g) => g.id === clip.groupId)?.name || '未分组';

  const fontClass =
    fontSize === 'lg'
      ? 'text-base leading-8'
      : fontSize === 'sm'
      ? 'text-xs leading-6'
      : 'text-sm leading-7';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Top Reader Header */}
        <header className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/80 dark:bg-slate-900/80">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-indigo-500 shrink-0" />
            <span className="text-xs font-bold text-slate-900 dark:text-white truncate max-w-md">
              {clip.title || clip.sourceTitle}
            </span>
            <span className="text-[11px] text-slate-400 shrink-0">
              · {clip.charCount.toLocaleString()} 字
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            {tocItems.length > 0 && (
              <button
                type="button"
                onClick={() => setShowToc((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border ${
                  showToc
                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <List className="w-3.5 h-3.5" /> 目录 ({tocItems.length})
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                setFontSize((prev) => (prev === 'sm' ? 'md' : prev === 'md' ? 'lg' : 'sm'))
              }
              title="切换阅读字号"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-400"
            >
              <Type className="w-3.5 h-3.5" />
              {fontSize === 'sm' ? '小字' : fontSize === 'lg' ? '大字' : '标准'}
            </button>

            <button
              type="button"
              disabled={aiLoading}
              onClick={handleRunAi}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 hover:bg-violet-100 disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {aiLoading ? 'AI 分析中...' : 'AI 摘要/标签'}
            </button>

            <a
              href={clip.highlightUrl || clip.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-indigo-600"
            >
              原文 <ExternalLink className="w-3 h-3" />
            </a>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800"
              title="关闭沉浸阅读"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Secondary Quote Floating Action Bar */}
        {selectedQuote && (
          <div className="px-5 py-2 bg-indigo-600 text-white text-xs flex items-center justify-between gap-3">
            <span className="truncate">
              已选中 {selectedQuote.length} 字：「{selectedQuote.slice(0, 60)}
              {selectedQuote.length > 60 ? '...' : ''}」
            </span>
            <button
              type="button"
              onClick={handleClipSecondaryQuote}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-white text-indigo-700 font-semibold hover:bg-indigo-50 shrink-0"
            >
              <Scissors className="w-3.5 h-3.5" /> 摘为独立金句
            </button>
          </div>
        )}

        {/* Body + Optional TOC Sidebar */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {showToc && tocItems.length > 0 && (
            <nav
              aria-label="文章大纲目录"
              className="hidden sm:block w-56 shrink-0 border-r border-slate-200 dark:border-slate-800 overflow-y-auto p-4 bg-slate-50/50 dark:bg-slate-950/40"
            >
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                大纲目录
              </div>
              <ul className="space-y-1 text-xs">
                {tocItems.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleScrollToHeading(item.id)}
                      style={{ paddingLeft: `${(item.level - 1) * 10}px` }}
                      className="w-full text-left py-1 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 truncate"
                    >
                      {item.text}
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          <div
            ref={bodyRef}
            onMouseUp={handleMouseUpInReader}
            className="flex-1 overflow-y-auto px-6 sm:px-10 py-6"
          >
            <div className="max-w-2xl mx-auto space-y-5">
              <div className="space-y-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">
                  {clip.title || clip.sourceTitle}
                </h1>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                  <span>分组：{groupName}</span>
                  <span>·</span>
                  <span>{formatDateTime(clip.createdAt)}</span>
                  {clip.author && (
                    <>
                      <span>·</span>
                      <span>作者：{clip.author}</span>
                    </>
                  )}
                  <span>·</span>
                  <span className="text-indigo-500">提示：在正文中划选任意句子可二次摘出金句</span>
                </div>
              </div>

              {clip.note && (
                <div className="rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 p-3.5 text-xs text-amber-900 dark:text-amber-200 whitespace-pre-wrap">
                  <span className="font-semibold">💡 备注 / 摘要：</span>
                  {clip.note}
                </div>
              )}

              {blobUrl && (
                <img
                  src={blobUrl}
                  alt={clip.title || '离线图片'}
                  className="max-w-full rounded-xl border border-slate-200 dark:border-slate-800"
                />
              )}

              <MarkdownRenderer
                markdown={clip.contentMarkdown}
                assignHeadingIds
                className={fontClass}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
