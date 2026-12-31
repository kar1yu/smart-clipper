import React, { useState } from 'react';
import {
  Archive,
  Check,
  CheckSquare,
  Copy,
  Download,
  Files,
  FolderInput,
  RotateCcw,
  Star,
  StarOff,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type { ClipGroup } from '../../shared/types';

interface BatchToolbarProps {
  selectedCount: number;
  totalVisibleCount: number;
  isTrashView: boolean;
  groups: ClipGroup[];
  onSelectAllVisible: () => void;
  onInvertSelection: () => void;
  onClearSelection: () => void;
  onBatchMoveGroup: (groupId: string) => void;
  onBatchAddTags: (tags: string[]) => void;
  onBatchFavorite: (isFavorite: boolean) => void;
  onBatchCopyMarkdown: () => Promise<void>;
  onBatchExportMarkdown: () => void;
  onBatchExportZip: () => Promise<void>;
  onBatchExportIndividualZip: () => Promise<void>;
  onBatchDelete: () => void;
  onBatchRestore: () => void;
  onBatchHardDelete: () => void;
}

export const BatchToolbar: React.FC<BatchToolbarProps> = ({
  selectedCount,
  totalVisibleCount,
  isTrashView,
  groups,
  onSelectAllVisible,
  onInvertSelection,
  onClearSelection,
  onBatchMoveGroup,
  onBatchAddTags,
  onBatchFavorite,
  onBatchCopyMarkdown,
  onBatchExportMarkdown,
  onBatchExportZip,
  onBatchExportIndividualZip,
  onBatchDelete,
  onBatchRestore,
  onBatchHardDelete,
}) => {
  const [groupToMove, setGroupToMove] = useState('');
  const [showTagInput, setShowTagInput] = useState(false);
  const [tagText, setTagText] = useState('');
  const [copiedBatch, setCopiedBatch] = useState(false);
  const [zipping, setZipping] = useState(false);
  const [splitZipping, setSplitZipping] = useState(false);

  const handleCopy = async () => {
    await onBatchCopyMarkdown();
    setCopiedBatch(true);
    setTimeout(() => setCopiedBatch(false), 1800);
  };

  const handleZip = async () => {
    setZipping(true);
    try {
      await onBatchExportZip();
    } finally {
      setZipping(false);
    }
  };

  const handleSplitZip = async () => {
    setSplitZipping(true);
    try {
      await onBatchExportIndividualZip();
    } finally {
      setSplitZipping(false);
    }
  };

  const handleApplyTags = () => {
    const list = tagText
      .split(/[\s,，]+/)
      .map((t) => t.replace(/^#+/, '').trim())
      .filter(Boolean);
    if (list.length > 0) {
      onBatchAddTags(list);
    }
    setTagText('');
    setShowTagInput(false);
  };

  return (
    <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/90 dark:bg-indigo-950/50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-sm">
      {/* Left Selection Info */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold text-indigo-800 dark:text-indigo-200 inline-flex items-center gap-1">
          <CheckSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          已选 {selectedCount} / {totalVisibleCount} 条
        </span>
        <button
          type="button"
          onClick={onSelectAllVisible}
          className="px-2 py-1 rounded bg-white/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700"
        >
          全选当前
        </button>
        <button
          type="button"
          onClick={onInvertSelection}
          className="px-2 py-1 rounded bg-white/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700"
        >
          反选
        </button>
        <button
          type="button"
          onClick={onClearSelection}
          className="p-1 rounded text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          title="退出批量选择"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Right Batch Actions */}
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        {isTrashView ? (
          <>
            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={onBatchRestore}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-medium bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-40"
            >
              <RotateCcw className="w-3.5 h-3.5" /> 批量恢复
            </button>
            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={onBatchHardDelete}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-medium bg-rose-600 text-white hover:bg-rose-500 disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" /> 彻底删除
            </button>
          </>
        ) : (
          <>
            {/* Move Group */}
            <div className="inline-flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1">
              <FolderInput className="w-3.5 h-3.5 text-slate-400 mr-1" />
              <select
                value={groupToMove}
                disabled={selectedCount === 0}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) return;
                  onBatchMoveGroup(val);
                  setGroupToMove('');
                }}
                className="bg-transparent text-xs text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer disabled:opacity-40"
              >
                <option value="">移动分组...</option>
                <option value="ungrouped">📥 未分组</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    📁 {g.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Batch Add Tags */}
            {showTagInput ? (
              <div className="inline-flex items-center gap-1 bg-white dark:bg-slate-900 border border-indigo-400 rounded-lg px-2 py-0.5">
                <input
                  type="text"
                  value={tagText}
                  autoFocus
                  onChange={(e) => setTagText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleApplyTags();
                    if (e.key === 'Escape') setShowTagInput(false);
                  }}
                  placeholder="标签(空格分隔)"
                  className="w-24 text-xs bg-transparent focus:outline-none py-0.5"
                />
                <button
                  type="button"
                  onClick={handleApplyTags}
                  className="text-indigo-600 dark:text-indigo-400 font-semibold px-1"
                >
                  确定
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={selectedCount === 0}
                onClick={() => setShowTagInput(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400 disabled:opacity-40"
              >
                <Tag className="w-3.5 h-3.5" /> 加标签
              </button>
            )}

            {/* Batch Star / Unstar */}
            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={() => onBatchFavorite(true)}
              title="批量设为收藏"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-amber-600 dark:text-amber-400 hover:border-amber-400 disabled:opacity-40"
            >
              <Star className="w-3.5 h-3.5" /> 收藏
            </button>
            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={() => onBatchFavorite(false)}
              title="批量取消收藏"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500 hover:border-slate-400 disabled:opacity-40"
            >
              <StarOff className="w-3.5 h-3.5" />
            </button>

            {/* Batch Copy Markdown */}
            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={handleCopy}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-medium bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-900/40 disabled:opacity-40"
            >
              {copiedBatch ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" /> 已复制
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" /> 复制 MD
                </>
              )}
            </button>

            {/* Export Selected to Markdown (.md) */}
            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={onBatchExportMarkdown}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-medium bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" /> 导出 .md
            </button>

            {/* Export ZIP with offline images */}
            <button
              type="button"
              disabled={selectedCount === 0 || zipping}
              onClick={handleZip}
              title="合并为单篇汇总 Markdown 并打包本地离线图片"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-medium bg-slate-800 dark:bg-slate-700 text-white hover:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40"
            >
              <Archive className="w-3.5 h-3.5" /> {zipping ? '打包中...' : '导出 .zip'}
            </button>

            {/* Export Individual Multi-File Markdown ZIP */}
            <button
              type="button"
              disabled={selectedCount === 0 || splitZipping}
              onClick={handleSplitZip}
              title="将每条选中摘录拆分为独立命名的 .md 文件并附带离线图片打包"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-medium bg-emerald-700 text-white hover:bg-emerald-600 disabled:opacity-40"
            >
              <Files className="w-3.5 h-3.5" />{' '}
              {splitZipping ? '拆分中...' : '独立多文件 .zip'}
            </button>

            {/* Batch Delete */}
            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={onBatchDelete}
              title="移入回收站"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" /> 删除
            </button>
          </>
        )}
      </div>
    </div>
  );
};
