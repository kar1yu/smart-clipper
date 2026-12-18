import React, { useEffect, useState } from 'react';
import { Eye, Edit3, Star, X } from 'lucide-react';
import type { ClipGroup, ClipItem } from '../../shared/types';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ClipEditorModalProps {
  clip: ClipItem | null; // null means creating a manual note/clip
  groups: ClipGroup[];
  defaultGroupId?: string;
  onClose: () => void;
  onSave: (data: {
    id?: string;
    title: string;
    contentMarkdown: string;
    contentPlain: string;
    note: string;
    groupId: string;
    tags: string[];
    isFavorite: boolean;
    sourceUrl: string;
    sourceTitle: string;
  }) => Promise<void>;
}

export const ClipEditorModal: React.FC<ClipEditorModalProps> = ({
  clip,
  groups,
  defaultGroupId = 'ungrouped',
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState(clip?.title || '');
  const [contentMarkdown, setContentMarkdown] = useState(clip?.contentMarkdown || '');
  const [note, setNote] = useState(clip?.note || '');
  const [groupId, setGroupId] = useState(clip?.groupId || defaultGroupId);
  const [tagsText, setTagsText] = useState((clip?.tags || []).join(' '));
  const [isFavorite, setIsFavorite] = useState(Boolean(clip?.isFavorite));
  const [sourceUrl, setSourceUrl] = useState(clip?.sourceUrl || '');
  const [sourceTitle, setSourceTitle] = useState(clip?.sourceTitle || '手动笔记');
  const [previewTab, setPreviewTab] = useState<'edit' | 'preview'>('edit');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contentMarkdown.trim()) return;
    setSaving(true);
    try {
      const tags = tagsText
        .split(/[\s,，]+/)
        .map((t) => t.replace(/^#+/, '').trim())
        .filter(Boolean);

      // Strip markdown formatting roughly for plain text search & charCount
      const plain = contentMarkdown
        .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/[`*_>#~-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      await onSave({
        id: clip?.id,
        title: title.trim(),
        contentMarkdown: contentMarkdown.trim(),
        contentPlain: plain || contentMarkdown.trim(),
        note: note.trim(),
        groupId,
        tags,
        isFavorite,
        sourceUrl: sourceUrl.trim() || 'https://local.note',
        sourceTitle: sourceTitle.trim() || title.trim() || '手动笔记',
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            {clip ? '编辑摘录与备注' : '手动新建摘录 / 笔记'}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsFavorite((v) => !v)}
              className={`p-1.5 rounded-lg transition-colors ${
                isFavorite
                  ? 'text-amber-400 bg-amber-50 dark:bg-amber-950/40'
                  : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="切换收藏状态"
            >
              <Star className="w-4 h-4" fill={isFavorite ? 'currentColor' : 'none'} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                标题（可选）
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="为摘录设置简短标题..."
                className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                所属分组
              </label>
              <select
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
                className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-indigo-500"
              >
                <option value="ungrouped">📥 未分组</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    📁 {g.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Content Markdown with Edit/Preview Switch */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                摘录正文（支持 Markdown）
              </label>
              <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setPreviewTab('edit')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
                    previewTab === 'edit'
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm font-medium'
                      : 'text-slate-500'
                  }`}
                >
                  <Edit3 className="w-3 h-3" /> 编辑
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('preview')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
                    previewTab === 'preview'
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm font-medium'
                      : 'text-slate-500'
                  }`}
                >
                  <Eye className="w-3 h-3" /> 预览
                </button>
              </div>
            </div>

            {previewTab === 'edit' ? (
              <textarea
                value={contentMarkdown}
                required
                rows={9}
                onChange={(e) => setContentMarkdown(e.target.value)}
                placeholder="输入或编辑 Markdown 内容..."
                className="w-full text-xs font-mono leading-relaxed px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-indigo-500 resize-y"
              />
            ) : (
              <div className="min-h-[190px] max-h-72 overflow-y-auto px-3.5 py-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950/60">
                <MarkdownRenderer markdown={contentMarkdown || '*暂无内容*'} />
              </div>
            )}
          </div>

          {/* Note & Tags */}
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              个人备注 / 想法
            </label>
            <textarea
              value={note}
              rows={2}
              onChange={(e) => setNote(e.target.value)}
              placeholder="添加阅读批注、个人总结或待办事项..."
              className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-amber-50/30 dark:bg-slate-950 focus:outline-none focus:border-indigo-500 resize-y"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                标签（空格或逗号分隔）
              </label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="例如：AI 论文 待整理"
                className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                来源网址（可选）
              </label>
              <input
                type="text"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://..."
                className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={saving || !contentMarkdown.trim()}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {saving ? '保存中...' : '保存摘录'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
