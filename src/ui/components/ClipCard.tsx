import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  ExternalLink,
  FileText,
  Folder,
  Image as ImageIcon,
  Loader2,
  MessageSquarePlus,
  RotateCcw,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Wand2,
  ZoomIn,
} from 'lucide-react';
import type { ClipGroup, ClipItem, ExtensionSettings } from '../../shared/types';
import { formatClipForCopy, formatDateTime } from '../../shared/markdown';
import { openClipInObsidianUri } from '../../shared/vaultSync';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ClipCardProps {
  clip: ClipItem;
  groups: ClipGroup[];
  settings: ExtensionSettings;
  isSelected: boolean;
  selectedIds?: Set<string>;
  batchMode: boolean;
  compact?: boolean;
  highlightQuery?: string;
  onToggleSelect: (id: string, shiftKey?: boolean) => void;
  onToggleFavorite: (clip: ClipItem) => void;
  onChangeGroup: (clipId: string, groupId: string) => void;
  onSaveNote: (clipId: string, note: string) => void;
  onAddTag: (clip: ClipItem, tag: string) => void;
  onRemoveTag: (clip: ClipItem, tag: string) => void;
  onEditFull: (clip: ClipItem) => void;
  onOpenReader: (clip: ClipItem) => void;
  onAiEnhance: (clip: ClipItem) => Promise<void>;
  onDelete: (clip: ClipItem) => void;
  onRestore?: (clip: ClipItem) => void;
  onHardDelete?: (clip: ClipItem) => void;
  onPreviewImage: (src: string, title?: string) => void;
  onFilterByTag?: (tag: string) => void;
}

function renderHighlightedInline(text: string, query?: string): React.ReactNode {
  const q = query?.trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return parts.map((part, i) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark key={i} className="bg-amber-200 dark:bg-amber-500/40 text-inherit rounded px-0.5">
        {part}
      </mark>
    ) : (
      part
    )
  );
}

export const ClipCard: React.FC<ClipCardProps> = ({
  clip,
  groups,
  settings,
  isSelected,
  selectedIds,
  batchMode,
  compact = false,
  highlightQuery,
  onToggleSelect,
  onToggleFavorite,
  onChangeGroup,
  onSaveNote,
  onAddTag,
  onRemoveTag,
  onEditFull,
  onOpenReader,
  onAiEnhance,
  onDelete,
  onRestore,
  onHardDelete,
  onPreviewImage,
  onFilterByTag,
}) => {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState(clip.note || '');
  const [addingTag, setAddingTag] = useState(false);
  const [tagDraft, setTagDraft] = useState('');
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);

  useEffect(() => {
    setNoteDraft(clip.note || '');
  }, [clip.note]);

  useEffect(() => {
    if (clip.imageBlob) {
      const url = URL.createObjectURL(clip.imageBlob);
      setBlobUrl(url);
      setImgError(false);
      return () => URL.revokeObjectURL(url);
    } else {
      setBlobUrl(null);
      setImgError(false);
    }
  }, [clip.imageBlob]);

  const currentGroup = groups.find((g) => g.id === clip.groupId);
  const groupName = currentGroup ? currentGroup.name : '未分组';
  const groupColor = currentGroup ? currentGroup.color : '#94a3b8';

  const displayImageSrc = blobUrl || (!imgError ? clip.imageUrl : undefined);
  const isLongContent =
    clip.contentPlain.length > (compact ? 200 : 340) ||
    clip.contentMarkdown.split('\n').length > (compact ? 6 : 9);

  const handleCopyMarkdown = async () => {
    const mdText = formatClipForCopy(clip, groupName, settings);
    try {
      await navigator.clipboard.writeText(mdText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = mdText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleCommitNote = () => {
    onSaveNote(clip.id, noteDraft.trim());
    setEditingNote(false);
  };

  const handleCommitTag = () => {
    const cleaned = tagDraft.replace(/^#+/, '').trim();
    if (cleaned) {
      onAddTag(clip, cleaned);
    }
    setTagDraft('');
    setAddingTag(false);
  };

  const handleAiClick = async () => {
    setAiBusy(true);
    try {
      await onAiEnhance(clip);
    } finally {
      setAiBusy(false);
    }
  };

  const typeMeta =
    clip.type === 'article'
      ? {
          label: clip.captureMode === 'block' ? '区块长文' : '整页正文',
          icon: FileText,
          cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
        }
      : clip.type === 'image'
      ? {
          label: clip.captureMode === 'crop' ? '区域截图' : '图片',
          icon: ImageIcon,
          cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
        }
      : {
          label:
            clip.captureMode === 'block'
              ? '区块摘录'
              : clip.captureMode === 'reader'
              ? '二次金句'
              : '划词',
          icon: Sparkles,
          cls: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/60',
        };

  const TypeIcon = typeMeta.icon;
  const jumpUrl = clip.highlightUrl || clip.sourceUrl;

  return (
    <article
      draggable={!clip.isDeleted}
      onDragStart={(e) => {
        const ids =
          isSelected && selectedIds && selectedIds.size > 0
            ? Array.from(selectedIds)
            : [clip.id];
        e.dataTransfer.setData('application/x-smart-clipper-ids', JSON.stringify(ids));
        e.dataTransfer.effectAllowed = 'move';
      }}
      className={`group relative rounded-xl border bg-white dark:bg-slate-900 transition-all duration-150 ${
        isSelected
          ? 'border-indigo-500 ring-2 ring-indigo-500/20 dark:border-indigo-400'
          : 'border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-sm hover:shadow'
      }`}
    >
      {/* Top Meta Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 pt-3 pb-2 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          {/* Multi-select Checkbox with Shift+Click range selection */}
          <label className="inline-flex items-center cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isSelected}
              onClick={(e) => {
                e.stopPropagation();
                onToggleSelect(clip.id, e.shiftKey);
              }}
              onChange={() => {
                // Handled in onClick so shiftKey is reliably captured
              }}
              className={`h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500 cursor-pointer transition-opacity ${
                batchMode || isSelected
                  ? 'opacity-100'
                  : 'opacity-50 group-hover:opacity-100'
              }`}
            />
          </label>

          {/* Type Badge */}
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border ${typeMeta.cls}`}
          >
            <TypeIcon className="w-3 h-3" />
            {typeMeta.label}
          </span>

          {/* Quick Group Selector */}
          {!clip.isDeleted && (
            <div className="relative inline-flex items-center">
              <span
                className="w-2 h-2 rounded-full mr-1.5 shrink-0"
                style={{ backgroundColor: groupColor }}
              />
              <select
                value={clip.groupId}
                onChange={(e) => onChangeGroup(clip.id, e.target.value)}
                title="切换所属分组（也可直接拖拽此卡片到左侧分组）"
                className="bg-transparent text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 focus:outline-none cursor-pointer pr-1"
              >
                <option value="ungrouped" className="bg-white dark:bg-slate-900">
                  未分组
                </option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id} className="bg-white dark:bg-slate-900">
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Character Count */}
          <span className="text-[11px] text-slate-400 dark:text-slate-500 font-mono">
            {clip.charCount.toLocaleString()} 字
          </span>
        </div>

        {/* Right Timestamp & Star */}
        <div className="flex items-center gap-1.5 shrink-0">
          <time className="text-[11px] text-slate-400 dark:text-slate-500">
            {formatDateTime(clip.createdAt)}
          </time>
          {!clip.isDeleted && (
            <button
              type="button"
              onClick={() => onToggleFavorite(clip)}
              title={clip.isFavorite ? '取消收藏' : '加入收藏'}
              className={`p-1 rounded-md transition-colors ${
                clip.isFavorite
                  ? 'text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                  : 'text-slate-300 dark:text-slate-600 hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Star className="w-4 h-4" fill={clip.isFavorite ? 'currentColor' : 'none'} />
            </button>
          )}
        </div>
      </div>

      {/* Main Content Body */}
      <div className="px-3.5 py-3 space-y-2.5">
        {/* Optional Article / Custom Title */}
        {clip.title && clip.type === 'article' && (
          <h3
            onClick={() => onOpenReader(clip)}
            title="点击打开沉浸式阅读抽屉"
            className="text-base font-bold text-slate-900 dark:text-slate-100 leading-snug cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400"
          >
            {renderHighlightedInline(clip.title, highlightQuery)}
          </h3>
        )}

        {/* Image Preview (Offline Blob first, then remote URL) */}
        {displayImageSrc && (clip.type === 'image' || Boolean(blobUrl)) && (
          <div className="relative group/img inline-block max-w-full overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950">
            <img
              src={displayImageSrc}
              alt={clip.title || '摘录图片'}
              onError={() => setImgError(true)}
              onClick={() => onPreviewImage(displayImageSrc, clip.title || clip.sourceTitle)}
              className="max-h-60 w-auto object-contain cursor-zoom-in transition-transform duration-200 group-hover/img:scale-[1.01]"
            />
            <button
              type="button"
              onClick={() => onPreviewImage(displayImageSrc, clip.title || clip.sourceTitle)}
              className="absolute right-2 bottom-2 opacity-0 group-hover/img:opacity-100 transition-opacity bg-slate-900/75 text-white text-[11px] px-2 py-1 rounded-md inline-flex items-center gap-1"
            >
              <ZoomIn className="w-3 h-3" />
              查看大图
              {blobUrl && <span className="text-emerald-300 ml-0.5">· 已离线缓存</span>}
            </button>
          </div>
        )}

        {/* Markdown Text Content */}
        {(clip.type !== 'image' || clip.contentPlain !== (clip.title || '')) && (
          <div className="relative">
            <div
              className={
                !expanded && isLongContent
                  ? 'max-h-44 overflow-hidden relative'
                  : ''
              }
            >
              <MarkdownRenderer
                markdown={clip.contentMarkdown}
                highlightQuery={highlightQuery}
                hidePrimaryImageUrl={
                  displayImageSrc && (clip.type === 'image' || Boolean(blobUrl))
                    ? clip.imageUrl
                    : undefined
                }
              />
              {!expanded && isLongContent && (
                <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-white dark:from-slate-900 to-transparent pointer-events-none" />
              )}
            </div>

            {isLongContent && (
              <div className="mt-1.5 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setExpanded((e) => !e)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  {expanded ? (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" /> 收起内容
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" /> 展开全文（共{' '}
                      {clip.charCount.toLocaleString()} 字）
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenReader(clip)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400"
                >
                  <BookOpen className="w-3.5 h-3.5" /> 沉浸阅读
                </button>
              </div>
            )}
          </div>
        )}

        {/* Tags Row */}
        {(clip.tags.length > 0 || addingTag) && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {clip.tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onFilterByTag?.(tag)}
                  className="hover:underline"
                >
                  #{tag}
                </button>
                {!clip.isDeleted && (
                  <button
                    type="button"
                    onClick={() => onRemoveTag(clip, tag)}
                    title="移除此标签"
                    className="text-slate-400 hover:text-rose-500 ml-0.5 leading-none"
                  >
                    ×
                  </button>
                )}
              </span>
            ))}

            {addingTag && (
              <input
                type="text"
                value={tagDraft}
                autoFocus
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleCommitTag();
                  } else if (e.key === 'Escape') {
                    setAddingTag(false);
                    setTagDraft('');
                  }
                }}
                onBlur={handleCommitTag}
                placeholder="输入标签回车"
                className="px-2 py-0.5 text-xs rounded-md border border-indigo-400 bg-white dark:bg-slate-950 focus:outline-none w-28"
              />
            )}
          </div>
        )}

        {/* Note Display / Inline Editor */}
        {editingNote ? (
          <div className="rounded-lg border border-indigo-300 dark:border-indigo-700 bg-indigo-50/40 dark:bg-indigo-950/20 p-2.5 space-y-2">
            <textarea
              value={noteDraft}
              autoFocus
              rows={2}
              onChange={(e) => setNoteDraft(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  handleCommitNote();
                } else if (e.key === 'Escape') {
                  setEditingNote(false);
                  setNoteDraft(clip.note || '');
                }
              }}
              placeholder="输入对这条摘录的想法或批注... (Ctrl+Enter 保存)"
              className="w-full text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md p-2 focus:outline-none focus:border-indigo-500 resize-y"
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setEditingNote(false);
                  setNoteDraft(clip.note || '');
                }}
                className="px-2.5 py-1 text-xs rounded-md text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleCommitNote}
                className="px-2.5 py-1 text-xs font-medium rounded-md bg-indigo-600 text-white hover:bg-indigo-500"
              >
                保存备注
              </button>
            </div>
          </div>
        ) : (
          clip.note && (
            <div
              onClick={() => !clip.isDeleted && setEditingNote(true)}
              title={clip.isDeleted ? undefined : '点击编辑备注'}
              className="rounded-lg bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50 px-3 py-2 text-xs text-amber-900 dark:text-amber-200 cursor-pointer hover:border-amber-300 dark:hover:border-amber-700 transition-colors whitespace-pre-wrap"
            >
              <span className="font-semibold mr-1">💡 备注：</span>
              {renderHighlightedInline(clip.note, highlightQuery)}
            </div>
          )
        )}
      </div>

      {/* Bottom Source & Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-slate-50/70 dark:bg-slate-900/60 border-t border-slate-100 dark:border-slate-800/80 rounded-b-xl">
        {/* Source Link */}
        <a
          href={jumpUrl}
          target="_blank"
          rel="noopener noreferrer"
          title={`${clip.sourceTitle}\n${
            clip.highlightUrl ? '点击打开原网页并高亮定位到摘录段落' : clip.sourceUrl
          }`}
          className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 min-w-0 max-w-[45%] truncate"
        >
          {clip.faviconUrl ? (
            <img
              src={clip.faviconUrl}
              alt=""
              className="w-3.5 h-3.5 rounded-sm shrink-0"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          ) : (
            <Folder className="w-3.5 h-3.5 shrink-0 text-slate-400" />
          )}
          <span className="truncate">{clip.sourceTitle || clip.sourceDomain}</span>
          <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
        </a>

        {/* Quick Action Buttons */}
        <div className="flex items-center gap-1 shrink-0 flex-wrap">
          {clip.isDeleted ? (
            <>
              <button
                type="button"
                onClick={() => onRestore?.(clip)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
              >
                <RotateCcw className="w-3.5 h-3.5" /> 恢复
              </button>
              <button
                type="button"
                onClick={() => onHardDelete?.(clip)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50"
              >
                <Trash2 className="w-3.5 h-3.5" /> 彻底删除
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleCopyMarkdown}
                title="按 Markdown 格式一键复制内容与来源链接"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-colors ${
                  copied
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                    : 'text-indigo-600 dark:text-indigo-400 bg-indigo-50/80 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60'
                }`}
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> 已复制
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> 复制 MD
                  </>
                )}
              </button>

              {(clip.type === 'article' || clip.charCount >= 100) && (
                <button
                  type="button"
                  onClick={() => onOpenReader(clip)}
                  title="沉浸式阅读（含大纲目录与二次划词）"
                  className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                disabled={aiBusy}
                onClick={handleAiClick}
                title="AI 一键生成摘要并推荐分组与标签"
                className="p-1.5 rounded-md text-violet-500 hover:text-violet-600 dark:text-violet-400 hover:bg-violet-50 dark:hover:bg-violet-950/50 disabled:opacity-50"
              >
                {aiBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Wand2 className="w-3.5 h-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => openClipInObsidianUri(clip, groupName, settings)}
                title="通过 obsidian:// 协议发送到 Obsidian"
                className="px-1.5 py-1 rounded-md text-[11px] font-semibold text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/40"
              >
                OB
              </button>

              <button
                type="button"
                onClick={() => setEditingNote((v) => !v)}
                title={clip.note ? '编辑备注' : '添加备注'}
                className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-200/60 dark:hover:bg-slate-800"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setAddingTag(true)}
                title="添加标签"
                className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-200/60 dark:hover:bg-slate-800"
              >
                <Tag className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => onEditFull(clip)}
                title="编辑摘录详情"
                className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-200/60 dark:hover:bg-slate-800"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => onDelete(clip)}
                title="删除到回收站"
                className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
};
