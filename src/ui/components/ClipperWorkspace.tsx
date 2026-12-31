import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Camera,
  CheckSquare,
  Crosshair,
  Download,
  ExternalLink,
  FilePlus2,
  FileText,
  FolderSync,
  Menu,
  Plus,
  Search,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import {
  batchAddTagsToClips,
  batchMoveToGroup,
  batchSetFavorite,
  createClipItem,
  createGroup,
  deleteGroup,
  emptyRecycleBin,
  hardDeleteClips,
  normalizeTags,
  restoreClips,
  softDeleteClips,
  updateClipItem,
  updateGroup,
} from '../../db/database';
import { summarizeAndTagClipWithAi } from '../../shared/aiAssistant';
import {
  exportClipsToMarkdownDocument,
  exportClipsToZipBlob,
  exportIndividualClipsToZipBlob,
  formatClipForCopy,
  triggerDownload,
} from '../../shared/markdown';
import type {
  ClipGroup,
  ClipItem,
  ClipType,
  RuntimeMessage,
  SidebarView,
  SortOption,
} from '../../shared/types';
import { getBoundVaultInfo, syncClipsToBoundVault } from '../../shared/vaultSync';
import { useClipsAndGroups, useExtensionSettings } from '../hooks/useClipsData';
import { ArticleReaderDrawer } from './ArticleReaderDrawer';
import { BatchToolbar } from './BatchToolbar';
import { ClipCard } from './ClipCard';
import { ClipEditorModal } from './ClipEditorModal';
import { SettingsModal } from './SettingsModal';
import { SidebarNav } from './SidebarNav';

interface ClipperWorkspaceProps {
  mode: 'sidepanel' | 'dashboard';
}

const PAGE_CHUNK_SIZE = 30;

export const ClipperWorkspace: React.FC<ClipperWorkspaceProps> = ({ mode }) => {
  const { clips, groups } = useClipsAndGroups();
  const { settings, saveSettings } = useExtensionSettings();

  const [activeView, setActiveView] = useState<SidebarView>('all');
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [activeDomain, setActiveDomain] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<'all' | ClipType>('all');
  const [sortBy, setSortBy] = useState<SortOption>('time-desc');
  const [searchQuery, setSearchQuery] = useState('');

  const [visibleLimit, setVisibleLimit] = useState(PAGE_CHUNK_SIZE);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  const [batchMode, setBatchMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [lastSelectedId, setLastSelectedId] = useState<string | null>(null);

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [editingClip, setEditingClip] = useState<ClipItem | null | 'new'>(null);
  const [readingClipId, setReadingClipId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; title?: string } | null>(
    null
  );
  const [clippingPage, setClippingPage] = useState(false);
  const [vaultBoundName, setVaultBoundName] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  useEffect(() => {
    getBoundVaultInfo().then((info) => {
      setVaultBoundName(info.bound && info.name ? info.name : null);
    });
  }, [settingsOpen]);

  const groupsMap = useMemo(() => {
    const map = new Map<string, ClipGroup>();
    groups.forEach((g) => map.set(g.id, g));
    return map;
  }, [groups]);

  // Filter & Sort Pipeline
  const filteredAndSortedClips = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = clips.filter((c) => {
      if (activeView === 'trash') {
        if (!c.isDeleted) return false;
      } else {
        if (c.isDeleted) return false;
        if (activeView === 'favorites' && !c.isFavorite) return false;
        if (activeView === 'ungrouped' && c.groupId !== 'ungrouped') return false;
        if (activeView.startsWith('group:')) {
          const targetGrp = activeView.slice('group:'.length);
          if (c.groupId !== targetGrp) return false;
        }
      }

      if (typeFilter !== 'all' && c.type !== typeFilter) return false;
      if (activeTag && !c.tags.includes(activeTag)) return false;
      if (activeDomain && c.sourceDomain !== activeDomain) return false;

      if (q) {
        const hay = `${c.title || ''} ${c.contentPlain} ${c.note} ${c.sourceTitle} ${
          c.sourceDomain
        } ${c.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'time-desc':
          return b.createdAt - a.createdAt;
        case 'time-asc':
          return a.createdAt - b.createdAt;
        case 'length-desc':
          return b.charCount - a.charCount || b.createdAt - a.createdAt;
        case 'length-asc':
          return a.charCount - b.charCount || b.createdAt - a.createdAt;
        default:
          return b.createdAt - a.createdAt;
      }
    });

    return filtered;
  }, [clips, activeView, typeFilter, activeTag, activeDomain, searchQuery, sortBy]);

  // Reset incremental window on filter/search/sort changes
  useEffect(() => {
    setVisibleLimit(PAGE_CHUNK_SIZE);
  }, [activeView, typeFilter, activeTag, activeDomain, searchQuery, sortBy]);

  // Incremental lazy loading observer for large clip libraries
  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || visibleLimit >= filteredAndSortedClips.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleLimit((prev) => prev + PAGE_CHUNK_SIZE);
        }
      },
      { rootMargin: '240px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [visibleLimit, filteredAndSortedClips.length]);

  const visibleClips = useMemo(
    () => filteredAndSortedClips.slice(0, visibleLimit),
    [filteredAndSortedClips, visibleLimit]
  );

  const selectedClipsOrdered = useMemo(
    () => filteredAndSortedClips.filter((c) => selectedIds.has(c.id)),
    [filteredAndSortedClips, selectedIds]
  );

  const activeReadingClip = useMemo(
    () => (readingClipId ? clips.find((c) => c.id === readingClipId) || null : null),
    [readingClipId, clips]
  );

  const toggleSelect = (id: string, shiftKey = false) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (shiftKey && lastSelectedId && lastSelectedId !== id) {
        const startIdx = filteredAndSortedClips.findIndex((c) => c.id === lastSelectedId);
        const endIdx = filteredAndSortedClips.findIndex((c) => c.id === id);
        if (startIdx !== -1 && endIdx !== -1) {
          const [from, to] = startIdx < endIdx ? [startIdx, endIdx] : [endIdx, startIdx];
          for (let i = from; i <= to; i++) {
            next.add(filteredAndSortedClips[i].id);
          }
          return next;
        }
      }
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setLastSelectedId(id);
  };

  const handleSelectAllVisible = () => {
    setSelectedIds(new Set(filteredAndSortedClips.map((c) => c.id)));
  };

  const handleInvertSelection = () => {
    setSelectedIds((prev) => {
      const next = new Set<string>();
      for (const c of filteredAndSortedClips) {
        if (!prev.has(c.id)) next.add(c.id);
      }
      return next;
    });
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
    setLastSelectedId(null);
    setBatchMode(false);
  };

  const handleDropClipsToSidebar = async (clipIds: string[], target: SidebarView) => {
    if (clipIds.length === 0) return;
    if (target === 'favorites') {
      await batchSetFavorite(clipIds, true);
      showToast(`已将 ${clipIds.length} 条摘录加入星标收藏`);
    } else if (target === 'trash') {
      await softDeleteClips(clipIds);
      showToast(`已将 ${clipIds.length} 条摘录移入回收站`);
    } else if (target === 'ungrouped') {
      await batchMoveToGroup(clipIds, 'ungrouped');
      showToast(`已将 ${clipIds.length} 条摘录移至未分组`);
    } else if (target.startsWith('group:')) {
      const grpId = target.slice('group:'.length);
      const grpName = groupsMap.get(grpId)?.name || '分组';
      await batchMoveToGroup(clipIds, grpId);
      showToast(`已将 ${clipIds.length} 条摘录移入「${grpName}」`);
    }
  };

  const handleClipCurrentTabFullPage = async () => {
    setClippingPage(true);
    try {
      const res = (await chrome.runtime.sendMessage({
        type: 'CLIP_ACTIVE_TAB_FULL_PAGE',
      } satisfies RuntimeMessage)) as {
        ok?: boolean;
        charCount?: number;
        error?: string;
      };
      if (res?.ok) {
        showToast(`整页正文已提取保存（${(res.charCount || 0).toLocaleString()} 字）`);
      } else {
        showToast(res?.error || '无法摘录当前标签页，请确认打开的是普通网页');
      }
    } catch {
      showToast('无法连接当前标签页，请刷新网页后重试');
    } finally {
      setClippingPage(false);
    }
  };

  const handleStartBlockPicker = async () => {
    try {
      const res = (await chrome.runtime.sendMessage({
        type: 'START_ACTIVE_TAB_BLOCK_PICKER',
      } satisfies RuntimeMessage)) as { ok?: boolean; error?: string };
      if (res?.ok) {
        showToast('已进入网页区块点选模式，请在网页上点击目标区块');
      } else {
        showToast(res?.error || '无法启动区块点选模式');
      }
    } catch {
      showToast('无法连接当前网页标签页');
    }
  };

  const handleStartAreaScreenshot = async () => {
    try {
      const res = (await chrome.runtime.sendMessage({
        type: 'START_ACTIVE_TAB_AREA_SCREENSHOT',
      } satisfies RuntimeMessage)) as { ok?: boolean; error?: string };
      if (res?.ok) {
        showToast('已进入区域截图模式，请在网页上拖拽框选截图区域');
      } else {
        showToast(res?.error || '无法启动区域截图模式');
      }
    } catch {
      showToast('无法连接当前网页标签页');
    }
  };

  const handleAiEnhanceClip = async (clip: ClipItem) => {
    try {
      const result = await summarizeAndTagClipWithAi(clip, groups, settings);
      const mergedTags = normalizeTags([...clip.tags, ...result.suggestedTags]);
      const nextNote = result.summary
        ? clip.note?.trim()
          ? `${clip.note.trim()}\n\n✨ AI 摘要：${result.summary}`
          : `✨ AI 摘要：${result.summary}`
        : clip.note;
      const nextGroupId =
        clip.groupId === 'ungrouped' && result.suggestedGroupId
          ? result.suggestedGroupId
          : clip.groupId;

      await updateClipItem(clip.id, {
        note: nextNote,
        tags: mergedTags,
        groupId: nextGroupId,
      });
      showToast('AI 已生成摘要并更新标签与推荐分组');
    } catch (err) {
      showToast(`AI 处理失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleQuickVaultSync = async () => {
    try {
      const res = await syncClipsToBoundVault(clips, groupsMap, settings);
      showToast(`已直写同步 ${res.writtenCount} 条摘录到「${res.folderName}」`);
    } catch (err) {
      showToast(`同步失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleExportCurrentOrSelectedMarkdown = (items: ClipItem[]) => {
    if (items.length === 0) return;
    const doc = exportClipsToMarkdownDocument(items, groupsMap, settings);
    const blob = new Blob([doc], { type: 'text/markdown;charset=utf-8' });
    const dateStr = new Date().toISOString().slice(0, 10);
    triggerDownload(blob, `smart-clipper-${items.length}条摘录-${dateStr}.md`);
    showToast(`已导出 ${items.length} 条摘录为 Markdown`);
  };

  const handleExportSelectedZip = async () => {
    if (selectedClipsOrdered.length === 0) return;
    const zipBlob =
      settings.exportZipMode === 'individual'
        ? await exportIndividualClipsToZipBlob(selectedClipsOrdered, groupsMap, settings)
        : await exportClipsToZipBlob(selectedClipsOrdered, groupsMap, settings);
    const dateStr = new Date().toISOString().slice(0, 10);
    triggerDownload(
      zipBlob,
      `smart-clipper-${selectedClipsOrdered.length}条摘录-${dateStr}.zip`
    );
    showToast(`已打包导出 ${selectedClipsOrdered.length} 条摘录及离线图片`);
  };

  const handleExportSelectedIndividualZip = async () => {
    if (selectedClipsOrdered.length === 0) return;
    const zipBlob = await exportIndividualClipsToZipBlob(
      selectedClipsOrdered,
      groupsMap,
      settings
    );
    const dateStr = new Date().toISOString().slice(0, 10);
    triggerDownload(
      zipBlob,
      `smart-clipper-独立多文件-${selectedClipsOrdered.length}条-${dateStr}.zip`
    );
    showToast(`已将 ${selectedClipsOrdered.length} 条摘录拆分为独立 .md 文件并打包`);
  };

  const handleBatchCopyMarkdown = async () => {
    if (selectedClipsOrdered.length === 0) return;
    const combined = selectedClipsOrdered
      .map((clip) => {
        const gName =
          clip.groupId === 'ungrouped'
            ? '未分组'
            : groupsMap.get(clip.groupId)?.name || '未分组';
        return formatClipForCopy(clip, gName, settings);
      })
      .join('\n\n---\n\n');
    await navigator.clipboard.writeText(combined);
    showToast(`已复制 ${selectedClipsOrdered.length} 条摘录的 Markdown`);
  };

  const currentViewTitle = useMemo(() => {
    if (activeView === 'all') return '全部摘录';
    if (activeView === 'favorites') return '星标收藏';
    if (activeView === 'ungrouped') return '未分组';
    if (activeView === 'trash') return '回收站';
    if (activeView.startsWith('group:')) {
      const g = groupsMap.get(activeView.slice('group:'.length));
      return g ? g.name : '分组';
    }
    return '全部摘录';
  }, [activeView, groupsMap]);

  const isSidePanel = mode === 'sidepanel';

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      {!isSidePanel && (
        <div className="w-64 shrink-0 h-full">
          <SidebarNav
            clips={clips}
            groups={groups}
            activeView={activeView}
            activeTag={activeTag}
            activeDomain={activeDomain}
            onSelectView={(v) => {
              setActiveView(v);
              setSelectedIds(new Set());
            }}
            onSelectTag={setActiveTag}
            onSelectDomain={setActiveDomain}
            onCreateGroup={async (name, color) => {
              const g = await createGroup(name, color);
              setActiveView(`group:${g.id}`);
              showToast(`已创建分组「${g.name}」`);
            }}
            onUpdateGroup={async (id, name, color) => {
              await updateGroup(id, { name, color });
              showToast('分组已更新');
            }}
            onDeleteGroup={async (id) => {
              await deleteGroup(id);
              if (activeView === `group:${id}`) setActiveView('all');
              showToast('分组已删除，组内摘录已移回未分组');
            }}
            onEmptyTrash={async () => {
              await emptyRecycleBin();
              setSelectedIds(new Set());
              showToast('回收站已彻底清空');
            }}
            onDropClips={handleDropClipsToSidebar}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        </div>
      )}

      {/* Slide-over Sidebar Drawer for SidePanel */}
      {isSidePanel && mobileDrawerOpen && (
        <div className="fixed inset-0 z-40 flex">
          <div className="w-64 max-w-[82vw] h-full shadow-2xl z-10">
            <SidebarNav
              clips={clips}
              groups={groups}
              activeView={activeView}
              activeTag={activeTag}
              activeDomain={activeDomain}
              onSelectView={(v) => {
                setActiveView(v);
                setSelectedIds(new Set());
                setMobileDrawerOpen(false);
              }}
              onSelectTag={(t) => {
                setActiveTag(t);
                setMobileDrawerOpen(false);
              }}
              onSelectDomain={(d) => {
                setActiveDomain(d);
                setMobileDrawerOpen(false);
              }}
              onCreateGroup={async (name, color) => {
                const g = await createGroup(name, color);
                setActiveView(`group:${g.id}`);
              }}
              onUpdateGroup={async (id, name, color) => {
                await updateGroup(id, { name, color });
              }}
              onDeleteGroup={async (id) => {
                await deleteGroup(id);
                if (activeView === `group:${id}`) setActiveView('all');
              }}
              onEmptyTrash={async () => {
                await emptyRecycleBin();
                setSelectedIds(new Set());
              }}
              onDropClips={handleDropClipsToSidebar}
              onOpenSettings={() => {
                setMobileDrawerOpen(false);
                setSettingsOpen(true);
              }}
            />
          </div>
          <div
            className="flex-1 bg-slate-950/40 backdrop-blur-[1px]"
            onClick={() => setMobileDrawerOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        <header className="px-4 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {isSidePanel && (
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(true)}
                  title="打开分组与筛选菜单"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Menu className="w-4 h-4" />
                </button>
              )}
              <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                {currentViewTitle}
              </h1>
              <span className="text-xs text-slate-400 font-normal">
                ({filteredAndSortedClips.length})
              </span>
            </div>

            {/* Primary Toolbar Buttons */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                disabled={clippingPage}
                onClick={handleClipCurrentTabFullPage}
                title="提取当前活动网页的正文（自动去除导航栏、头尾、侧边栏与广告）"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50 shadow-sm"
              >
                <FileText className="w-3.5 h-3.5" />
                {clippingPage ? '提取中...' : isSidePanel ? '摘录本页' : '摘录当前活动页正文'}
              </button>

              <button
                type="button"
                onClick={handleStartBlockPicker}
                title="在当前网页点选指定 DOM 区块摘录"
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                <Crosshair className="w-3.5 h-3.5" />
                {!isSidePanel && '点选区块'}
              </button>

              <button
                type="button"
                onClick={handleStartAreaScreenshot}
                title="框选当前网页任意区域截图摘录"
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                <Camera className="w-3.5 h-3.5" />
                {!isSidePanel && '区域截图'}
              </button>

              <button
                type="button"
                onClick={() => setEditingClip('new')}
                title="手动新建摘录或笔记"
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                {!isSidePanel && '新建'}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (batchMode || selectedIds.size > 0) {
                    handleClearSelection();
                  } else {
                    setBatchMode(true);
                  }
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  batchMode || selectedIds.size > 0
                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                }`}
              >
                <CheckSquare className="w-3.5 h-3.5" />
                批量管理
              </button>

              {vaultBoundName && !isSidePanel && (
                <button
                  type="button"
                  onClick={handleQuickVaultSync}
                  title={`一键同步到已绑定的本地 Obsidian 文件夹「${vaultBoundName}」`}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-purple-300 dark:border-purple-800 bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 hover:bg-purple-100"
                >
                  <FolderSync className="w-3.5 h-3.5" /> 同步 Obsidian
                </button>
              )}

              {!isSidePanel && filteredAndSortedClips.length > 0 && activeView !== 'trash' && (
                <button
                  type="button"
                  onClick={() =>
                    handleExportCurrentOrSelectedMarkdown(filteredAndSortedClips)
                  }
                  title="将当前列表全部导出为 Markdown"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-400"
                >
                  <Download className="w-3.5 h-3.5" /> 导出当前列表
                </button>
              )}

              {isSidePanel && (
                <>
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    title="设置与同步"
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Settings className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') })
                    }
                    title="在独立标签页打开全屏管理工作台"
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Search + Type Filter + Sort Bar */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[170px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索摘录内容、备注、网页标题、标签（结果自动高亮）..."
                className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-indigo-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px] font-medium">
              {(
                [
                  ['all', '全部'],
                  ['text', '文字'],
                  ['image', '图片'],
                  ['article', '正文'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTypeFilter(key)}
                  className={`px-2 py-1 rounded-md transition-colors ${
                    typeFilter === key
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 mr-1 shrink-0" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                title="排序方式"
                className="bg-transparent text-xs text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                <option value="time-desc">时间：最新优先</option>
                <option value="time-asc">时间：最早优先</option>
                <option value="length-desc">长度：从长到短</option>
                <option value="length-asc">长度：从短到长</option>
              </select>
            </div>
          </div>

          {(activeTag || activeDomain) && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-slate-400">当前筛选：</span>
              {activeTag && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                  标签 #{activeTag}
                  <button type="button" onClick={() => setActiveTag(null)}>
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              {activeDomain && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                  站点 {activeDomain}
                  <button type="button" onClick={() => setActiveDomain(null)}>
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
            </div>
          )}
        </header>

        {/* Scrollable Main List */}
        <main className="flex-1 overflow-y-auto p-4 space-y-3">
          <div className={isSidePanel ? 'space-y-3' : 'max-w-4xl mx-auto space-y-3'}>
            {(batchMode || selectedIds.size > 0) && (
              <BatchToolbar
                selectedCount={selectedClipsOrdered.length}
                totalVisibleCount={filteredAndSortedClips.length}
                isTrashView={activeView === 'trash'}
                groups={groups}
                onSelectAllVisible={handleSelectAllVisible}
                onInvertSelection={handleInvertSelection}
                onClearSelection={handleClearSelection}
                onBatchMoveGroup={async (targetGroupId) => {
                  const ids = selectedClipsOrdered.map((c) => c.id);
                  await batchMoveToGroup(ids, targetGroupId);
                  showToast(`已将 ${ids.length} 条摘录移动分组`);
                }}
                onBatchAddTags={async (tags) => {
                  const ids = selectedClipsOrdered.map((c) => c.id);
                  await batchAddTagsToClips(ids, tags);
                  showToast(`已为 ${ids.length} 条摘录添加标签`);
                }}
                onBatchFavorite={async (fav) => {
                  const ids = selectedClipsOrdered.map((c) => c.id);
                  await batchSetFavorite(ids, fav);
                  showToast(fav ? `已批量收藏 ${ids.length} 条摘录` : '已批量取消收藏');
                }}
                onBatchCopyMarkdown={handleBatchCopyMarkdown}
                onBatchExportMarkdown={() =>
                  handleExportCurrentOrSelectedMarkdown(selectedClipsOrdered)
                }
                onBatchExportZip={handleExportSelectedZip}
                onBatchExportIndividualZip={handleExportSelectedIndividualZip}
                onBatchDelete={async () => {
                  const ids = selectedClipsOrdered.map((c) => c.id);
                  await softDeleteClips(ids);
                  setSelectedIds(new Set());
                  showToast(`已将 ${ids.length} 条摘录移入回收站`);
                }}
                onBatchRestore={async () => {
                  const ids = selectedClipsOrdered.map((c) => c.id);
                  await restoreClips(ids);
                  setSelectedIds(new Set());
                  showToast(`已恢复 ${ids.length} 条摘录`);
                }}
                onBatchHardDelete={async () => {
                  const ids = selectedClipsOrdered.map((c) => c.id);
                  await hardDeleteClips(ids);
                  setSelectedIds(new Set());
                  showToast(`已彻底删除 ${ids.length} 条摘录`);
                }}
              />
            )}

            {filteredAndSortedClips.length === 0 ? (
              <div className="py-16 px-4 text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/40 space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-500 flex items-center justify-center mx-auto">
                  <Sparkles className="w-6 h-6" />
                </div>
                <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  {searchQuery || activeTag || activeDomain || typeFilter !== 'all'
                    ? '没有找到符合筛选条件的摘录'
                    : activeView === 'trash'
                    ? '回收站是空的'
                    : '还没有保存任何摘录'}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                  {activeView === 'trash'
                    ? '删除的摘录会暂存在这里，方便随时找回。'
                    : '在任意网页选中文字、悬停大图、点选区块或框选截图即可摘录；也可点击上方按钮一键提取纯净整页正文。'}
                </p>
                {activeView !== 'trash' && !searchQuery && (
                  <div className="pt-1 flex justify-center gap-2">
                    <button
                      type="button"
                      onClick={handleClipCurrentTabFullPage}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-500"
                    >
                      <FileText className="w-3.5 h-3.5" /> 摘录当前网页正文
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingClip('new')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    >
                      <Plus className="w-3.5 h-3.5" /> 手动写一条
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                {visibleClips.map((clip) => (
                  <ClipCard
                    key={clip.id}
                    clip={clip}
                    groups={groups}
                    settings={settings}
                    isSelected={selectedIds.has(clip.id)}
                    selectedIds={selectedIds}
                    batchMode={batchMode}
                    compact={isSidePanel}
                    highlightQuery={searchQuery}
                    onToggleSelect={toggleSelect}
                    onToggleFavorite={async (c) => {
                      await updateClipItem(c.id, { isFavorite: !c.isFavorite });
                    }}
                    onChangeGroup={async (clipId, groupId) => {
                      await updateClipItem(clipId, { groupId });
                      showToast('已更新所属分组');
                    }}
                    onSaveNote={async (clipId, note) => {
                      await updateClipItem(clipId, { note });
                      showToast('备注已保存');
                    }}
                    onAddTag={async (c, tag) => {
                      const merged = normalizeTags([...c.tags, tag]);
                      await updateClipItem(c.id, { tags: merged });
                    }}
                    onRemoveTag={async (c, tag) => {
                      await updateClipItem(c.id, {
                        tags: c.tags.filter((t) => t !== tag),
                      });
                    }}
                    onEditFull={(c) => setEditingClip(c)}
                    onOpenReader={(c) => setReadingClipId(c.id)}
                    onAiEnhance={handleAiEnhanceClip}
                    onDelete={async (c) => {
                      await softDeleteClips([c.id]);
                      showToast('已移入回收站');
                    }}
                    onRestore={async (c) => {
                      await restoreClips([c.id]);
                      showToast('已恢复摘录');
                    }}
                    onHardDelete={async (c) => {
                      await hardDeleteClips([c.id]);
                      showToast('已彻底删除');
                    }}
                    onPreviewImage={(src, title) => setLightboxImage({ src, title })}
                    onFilterByTag={(tag) => setActiveTag(tag)}
                  />
                ))}

                {visibleLimit < filteredAndSortedClips.length && (
                  <div ref={loadMoreRef} className="py-4 text-center">
                    <button
                      type="button"
                      onClick={() => setVisibleLimit((prev) => prev + PAGE_CHUNK_SIZE)}
                      className="px-4 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-400"
                    >
                      加载更多（剩余 {filteredAndSortedClips.length - visibleLimit} 条）
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </main>
      </div>

      {/* Immersive Reader Drawer */}
      {activeReadingClip && (
        <ArticleReaderDrawer
          clip={activeReadingClip}
          groups={groups}
          settings={settings}
          onClose={() => setReadingClipId(null)}
          onNotify={showToast}
          onAiEnhance={handleAiEnhanceClip}
        />
      )}

      {/* Full Editor / Manual Note Modal */}
      {editingClip !== null && (
        <ClipEditorModal
          clip={editingClip === 'new' ? null : editingClip}
          groups={groups}
          defaultGroupId={
            activeView.startsWith('group:')
              ? activeView.slice('group:'.length)
              : 'ungrouped'
          }
          onClose={() => setEditingClip(null)}
          onSave={async (data) => {
            if (data.id) {
              await updateClipItem(data.id, {
                title: data.title || undefined,
                contentMarkdown: data.contentMarkdown,
                contentPlain: data.contentPlain,
                note: data.note,
                groupId: data.groupId,
                tags: data.tags,
                isFavorite: data.isFavorite,
                sourceUrl: data.sourceUrl,
                sourceTitle: data.sourceTitle,
              });
              showToast('摘录修改已保存');
            } else {
              await createClipItem({
                type: 'text',
                title: data.title || undefined,
                contentMarkdown: data.contentMarkdown,
                contentPlain: data.contentPlain,
                note: data.note,
                groupId: data.groupId,
                tags: data.tags,
                isFavorite: data.isFavorite,
                sourceUrl: data.sourceUrl,
                sourceTitle: data.sourceTitle,
              });
              showToast('新摘录已创建');
            }
          }}
        />
      )}

      {/* Settings & Sync Modal */}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onUpdateSettings={saveSettings}
          onClose={() => setSettingsOpen(false)}
          onNotify={showToast}
        />
      )}

      {/* Image Lightbox */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/85 backdrop-blur-sm p-6 cursor-zoom-out"
        >
          <img
            src={lightboxImage.src}
            alt={lightboxImage.title || '预览大图'}
            className="max-w-full max-h-[82vh] rounded-xl shadow-2xl object-contain"
          />
          {lightboxImage.title && (
            <div className="mt-3 text-xs text-slate-300 max-w-lg truncate">
              {lightboxImage.title}
            </div>
          )}
        </div>
      )}

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white text-xs font-medium shadow-lg">
          ✨ {toastMsg}
        </div>
      )}
    </div>
  );
};
