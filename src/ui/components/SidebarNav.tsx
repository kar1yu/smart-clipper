import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Edit2,
  FolderPlus,
  Globe,
  Inbox,
  Layers,
  Settings,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { GROUP_COLORS } from '../../db/database';
import type { ClipGroup, ClipItem, SidebarView } from '../../shared/types';

interface SidebarNavProps {
  clips: ClipItem[];
  groups: ClipGroup[];
  activeView: SidebarView;
  activeTag: string | null;
  activeDomain: string | null;
  onSelectView: (view: SidebarView) => void;
  onSelectTag: (tag: string | null) => void;
  onSelectDomain: (domain: string | null) => void;
  onCreateGroup: (name: string, color: string) => Promise<void>;
  onUpdateGroup: (id: string, name: string, color: string) => Promise<void>;
  onDeleteGroup: (id: string) => Promise<void>;
  onEmptyTrash: () => Promise<void>;
  onOpenSettings: () => void;
  onDropClips?: (clipIds: string[], target: SidebarView) => Promise<void>;
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  clips,
  groups,
  activeView,
  activeTag,
  activeDomain,
  onSelectView,
  onSelectTag,
  onSelectDomain,
  onCreateGroup,
  onUpdateGroup,
  onDeleteGroup,
  onEmptyTrash,
  onOpenSettings,
  onDropClips,
}) => {
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupColor, setNewGroupColor] = useState(GROUP_COLORS[0]);
  const [dragOverTarget, setDragOverTarget] = useState<SidebarView | null>(null);

  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState(GROUP_COLORS[0]);

  const stats = useMemo(() => {
    const active = clips.filter((c) => !c.isDeleted);
    const trashCount = clips.length - active.length;
    const favCount = active.filter((c) => c.isFavorite).length;
    const ungroupedCount = active.filter((c) => c.groupId === 'ungrouped').length;

    const groupCounts = new Map<string, number>();
    const tagCounts = new Map<string, number>();
    const domainCounts = new Map<string, number>();

    for (const c of active) {
      groupCounts.set(c.groupId, (groupCounts.get(c.groupId) || 0) + 1);
      for (const t of c.tags) {
        tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
      }
      if (c.sourceDomain) {
        domainCounts.set(c.sourceDomain, (domainCounts.get(c.sourceDomain) || 0) + 1);
      }
    }

    const sortedTags = Array.from(tagCounts.entries()).sort((a, b) => b[1] - a[1]);
    const sortedDomains = Array.from(domainCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12);

    return {
      allCount: active.length,
      favCount,
      ungroupedCount,
      trashCount,
      groupCounts,
      sortedTags,
      sortedDomains,
    };
  }, [clips]);

  const handleAddGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    await onCreateGroup(newGroupName.trim(), newGroupColor);
    setNewGroupName('');
    setCreatingGroup(false);
  };

  const handleSaveEditGroup = async (id: string) => {
    if (!editName.trim()) return;
    await onUpdateGroup(id, editName.trim(), editColor);
    setEditingGroupId(null);
  };

  const navItemClass = (selected: boolean, target?: SidebarView) =>
    `w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
      selected
        ? 'bg-indigo-600 text-white shadow-sm'
        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
    } ${
      target && dragOverTarget === target
        ? 'ring-2 ring-indigo-500 bg-indigo-50 dark:bg-indigo-950/70'
        : ''
    }`;

  const makeDropHandlers = (target: SidebarView) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes('application/x-smart-clipper-ids')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      setDragOverTarget(target);
    },
    onDragLeave: () => {
      setDragOverTarget((cur) => (cur === target ? null : cur));
    },
    onDrop: async (e: React.DragEvent) => {
      e.preventDefault();
      setDragOverTarget(null);
      const raw = e.dataTransfer.getData('application/x-smart-clipper-ids');
      if (!raw || !onDropClips) return;
      try {
        const ids = JSON.parse(raw) as string[];
        if (Array.isArray(ids) && ids.length > 0) {
          await onDropClips(ids, target);
        }
      } catch {
        // Ignore invalid drag payload
      }
    },
  });

  return (
    <aside className="flex flex-col h-full bg-slate-100/80 dark:bg-slate-900/90 border-r border-slate-200 dark:border-slate-800 select-none">
      {/* Brand Header */}
      <div className="px-4 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white shadow-sm">
            <BookOpen className="w-4 h-4" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
              Smart Clipper
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">
              网页图文与正文摘录库
            </div>
          </div>
        </div>
      </div>

      {/* Scrollable Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
        {/* Core Views */}
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => onSelectView('all')}
            className={navItemClass(activeView === 'all')}
          >
            <span className="inline-flex items-center gap-2">
              <Layers className="w-4 h-4" /> 全部摘录
            </span>
            <span className="opacity-75">{stats.allCount}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectView('favorites')}
            {...makeDropHandlers('favorites')}
            className={navItemClass(activeView === 'favorites', 'favorites')}
          >
            <span className="inline-flex items-center gap-2">
              <Star className="w-4 h-4 text-amber-400" /> 星标收藏
            </span>
            <span className="opacity-75">{stats.favCount}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectView('ungrouped')}
            {...makeDropHandlers('ungrouped')}
            className={navItemClass(activeView === 'ungrouped', 'ungrouped')}
          >
            <span className="inline-flex items-center gap-2">
              <Inbox className="w-4 h-4" /> 未分组
            </span>
            <span className="opacity-75">{stats.ungroupedCount}</span>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onSelectView('trash')}
              {...makeDropHandlers('trash')}
              className={navItemClass(activeView === 'trash', 'trash')}
            >
              <span className="inline-flex items-center gap-2">
                <Trash2 className="w-4 h-4" /> 回收站
              </span>
              <span className="opacity-75">{stats.trashCount}</span>
            </button>
            {activeView === 'trash' && stats.trashCount > 0 && (
              <button
                type="button"
                onClick={onEmptyTrash}
                title="彻底清空回收站"
                className="px-2 py-2 rounded-lg text-[11px] font-medium text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-950/50 shrink-0"
              >
                清空
              </button>
            )}
          </div>
        </div>

        {/* Custom Groups Section */}
        <div>
          <div className="flex items-center justify-between px-2 mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              我的分组
            </span>
            <button
              type="button"
              onClick={() => setCreatingGroup((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              <FolderPlus className="w-3.5 h-3.5" /> 新建
            </button>
          </div>

          {creatingGroup && (
            <form
              onSubmit={handleAddGroup}
              className="mb-2 p-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-2"
            >
              <input
                type="text"
                value={newGroupName}
                autoFocus
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="输入分组名称..."
                className="w-full text-xs px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:outline-none focus:border-indigo-500"
              />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1">
                  {GROUP_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewGroupColor(c)}
                      className={`w-4 h-4 rounded-full transition-transform ${
                        newGroupColor === c ? 'scale-125 ring-2 ring-offset-1 ring-indigo-500' : ''
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setCreatingGroup(false)}
                    className="p-1 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="submit"
                    className="p-1 text-indigo-600 dark:text-indigo-400 hover:text-indigo-500"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="space-y-1">
            {groups.map((g) => {
              const viewKey: SidebarView = `group:${g.id}`;
              const isSelected = activeView === viewKey;
              const count = stats.groupCounts.get(g.id) || 0;

              if (editingGroupId === g.id) {
                return (
                  <div
                    key={g.id}
                    className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-indigo-400 space-y-2"
                  >
                    <input
                      type="text"
                      value={editName}
                      autoFocus
                      onChange={(e) => setEditName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveEditGroup(g.id);
                        if (e.key === 'Escape') setEditingGroupId(null);
                      }}
                      className="w-full text-xs px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:outline-none"
                    />
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1">
                        {GROUP_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setEditColor(c)}
                            className={`w-3.5 h-3.5 rounded-full ${
                              editColor === c ? 'ring-2 ring-indigo-500 scale-110' : ''
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => setEditingGroupId(null)}
                          className="text-xs text-slate-400 px-1"
                        >
                          取消
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEditGroup(g.id)}
                          className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 px-1"
                        >
                          保存
                        </button>
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div key={g.id} className="group/grp relative flex items-center">
                  <button
                    type="button"
                    onClick={() => onSelectView(viewKey)}
                    {...makeDropHandlers(viewKey)}
                    className={navItemClass(isSelected, viewKey)}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0 truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: g.color }}
                      />
                      <span className="truncate">{g.name}</span>
                    </span>
                    <span className="opacity-75 group-hover/grp:opacity-0 transition-opacity">
                      {count}
                    </span>
                  </button>
                  <div className="absolute right-2 opacity-0 group-hover/grp:opacity-100 transition-opacity flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingGroupId(g.id);
                        setEditName(g.name);
                        setEditColor(g.color);
                      }}
                      title="重命名分组"
                      className={`p-1 rounded ${
                        isSelected
                          ? 'text-white/80 hover:text-white'
                          : 'text-slate-400 hover:text-indigo-600'
                      }`}
                    >
                      <Edit2 className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteGroup(g.id);
                      }}
                      title="删除分组（组内摘录将移回未分组）"
                      className={`p-1 rounded ${
                        isSelected
                          ? 'text-white/80 hover:text-rose-200'
                          : 'text-slate-400 hover:text-rose-600'
                      }`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Tags Cloud */}
        {stats.sortedTags.length > 0 && (
          <div>
            <div className="flex items-center justify-between px-2 mb-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 inline-flex items-center gap-1">
                <Tag className="w-3 h-3" /> 标签筛选
              </span>
              {activeTag && (
                <button
                  type="button"
                  onClick={() => onSelectTag(null)}
                  className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  清除
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5 px-1">
              {stats.sortedTags.map(([tag, cnt]) => {
                const active = activeTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onSelectTag(active ? null : tag)}
                    className={`px-2 py-0.5 rounded-full text-[11px] transition-colors ${
                      active
                        ? 'bg-indigo-600 text-white font-medium'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                    }`}
                  >
                    #{tag} <span className="opacity-65">{cnt}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Source Domains */}
        {stats.sortedDomains.length > 0 && (
          <div>
            <div className="flex items-center justify-between px-2 mb-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 inline-flex items-center gap-1">
                <Globe className="w-3 h-3" /> 来源站点
              </span>
              {activeDomain && (
                <button
                  type="button"
                  onClick={() => onSelectDomain(null)}
                  className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  清除
                </button>
              )}
            </div>
            <div className="space-y-0.5">
              {stats.sortedDomains.map(([domain, cnt]) => {
                const active = activeDomain === domain;
                return (
                  <button
                    key={domain}
                    type="button"
                    onClick={() => onSelectDomain(active ? null : domain)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs truncate transition-colors ${
                      active
                        ? 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-medium'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="truncate">{domain}</span>
                    <span className="text-[11px] opacity-70 ml-2">{cnt}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Footer Settings Button */}
      <div className="p-3 border-t border-slate-200/80 dark:border-slate-800">
        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400 transition-colors"
        >
          <Settings className="w-3.5 h-3.5" />
          设置 · 模板 · 备份导入
        </button>
      </div>
    </aside>
  );
};
