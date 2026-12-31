import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Camera,
  Check,
  Copy,
  Crosshair,
  FileText,
  LayoutDashboard,
  PanelRightOpen,
  Sparkles,
  Star,
} from 'lucide-react';
import { formatClipForCopy } from '../../shared/markdown';
import { extractDomain, isDomainDisabled } from '../../shared/settings';
import type { ClipItem, RuntimeMessage } from '../../shared/types';
import { useClipsAndGroups, useExtensionSettings } from '../hooks/useClipsData';

export const PopupApp: React.FC = () => {
  const { clips, groups } = useClipsAndGroups();
  const { settings } = useExtensionSettings();

  const [activeTab, setActiveTab] = useState<chrome.tabs.Tab | null>(null);
  const [clipping, setClipping] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    chrome.tabs?.query({ active: true, currentWindow: true }).then(([tab]) => {
      if (tab) setActiveTab(tab);
    });
  }, []);

  const currentDomain = useMemo(() => {
    if (!activeTab?.url) return '';
    if (!activeTab.url.startsWith('http://') && !activeTab.url.startsWith('https://')) {
      return '';
    }
    return extractDomain(activeTab.url);
  }, [activeTab]);

  const domainMuted = useMemo(
    () => (currentDomain ? isDomainDisabled(currentDomain, settings.disabledDomains) : false),
    [currentDomain, settings.disabledDomains]
  );

  const activeClips = useMemo(
    () =>
      clips
        .filter((c) => !c.isDeleted)
        .sort((a, b) => b.createdAt - a.createdAt),
    [clips]
  );

  const recentThree = useMemo(() => activeClips.slice(0, 3), [activeClips]);
  const favoriteCount = useMemo(
    () => activeClips.filter((c) => c.isFavorite).length,
    [activeClips]
  );

  const handleClipFullPage = async () => {
    setClipping(true);
    setStatusMsg(null);
    try {
      const res = (await chrome.runtime.sendMessage({
        type: 'CLIP_ACTIVE_TAB_FULL_PAGE',
        tabId: activeTab?.id,
      } satisfies RuntimeMessage)) as {
        ok?: boolean;
        charCount?: number;
        error?: string;
      };
      if (res?.ok) {
        setStatusMsg(`✓ 已净化提取整页正文（${(res.charCount || 0).toLocaleString()} 字）`);
      } else {
        setStatusMsg(res?.error || '当前页面不支持提取');
      }
    } catch {
      setStatusMsg('无法连接页面，请刷新网页后重试');
    } finally {
      setClipping(false);
    }
  };

  const handleStartBlockPicker = async () => {
    const res = (await chrome.runtime.sendMessage({
      type: 'START_ACTIVE_TAB_BLOCK_PICKER',
      tabId: activeTab?.id,
    } satisfies RuntimeMessage)) as { ok?: boolean; error?: string };
    if (res?.ok) {
      window.close();
    } else {
      setStatusMsg(res?.error || '当前页面不支持点选区块');
    }
  };

  const handleStartAreaScreenshot = async () => {
    const res = (await chrome.runtime.sendMessage({
      type: 'START_ACTIVE_TAB_AREA_SCREENSHOT',
      tabId: activeTab?.id,
    } satisfies RuntimeMessage)) as { ok?: boolean; error?: string };
    if (res?.ok) {
      window.close();
    } else {
      setStatusMsg(res?.error || '当前页面不支持区域截图');
    }
  };

  const handleToggleDomain = async () => {
    if (!currentDomain) return;
    await chrome.runtime.sendMessage({
      type: 'TOGGLE_DOMAIN_BLACKLIST',
      domain: currentDomain,
      disabled: !domainMuted,
    } satisfies RuntimeMessage);
  };

  const handleOpenSidePanel = async () => {
    try {
      if (activeTab?.windowId && chrome.sidePanel?.open) {
        await chrome.sidePanel.open({ windowId: activeTab.windowId });
        window.close();
        return;
      }
    } catch {
      // Fallback
    }
    await chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') });
    window.close();
  };

  const handleOpenDashboard = async () => {
    await chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') });
    window.close();
  };

  const handleCopyItem = async (clip: ClipItem) => {
    const grp =
      clip.groupId === 'ungrouped'
        ? '未分组'
        : groups.find((g) => g.id === clip.groupId)?.name || '未分组';
    const text = formatClipForCopy(clip, grp, settings);
    await navigator.clipboard.writeText(text);
    setCopiedId(clip.id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="w-[360px] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 select-none">
      {/* Header */}
      <div className="px-4 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white shadow-sm">
            <BookOpen className="w-4 h-4" />
          </div>
          <div>
            <div className="text-sm font-bold leading-tight">Smart Clipper</div>
            <div className="text-[10px] text-slate-400">划词 · 摘图 · 整页正文净化</div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span>{activeClips.length} 条</span>
          <span>·</span>
          <span className="inline-flex items-center gap-0.5 text-amber-500">
            <Star className="w-3 h-3" fill="currentColor" /> {favoriteCount}
          </span>
        </div>
      </div>

      {/* Active Page Actions */}
      <div className="p-3.5 space-y-2.5">
        <button
          type="button"
          disabled={clipping}
          onClick={handleClipFullPage}
          className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-semibold text-xs shadow-sm flex items-center justify-center gap-2 transition-all disabled:opacity-60"
        >
          <FileText className="w-4 h-4" />
          {clipping ? '正在净化提取本页正文...' : '一键摘录本页正文（去头尾与广告）'}
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleStartBlockPicker}
            className="py-2 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 text-slate-700 dark:text-slate-200 font-medium text-xs flex items-center justify-center gap-1.5 transition-colors"
          >
            <Crosshair className="w-3.5 h-3.5 text-indigo-500" />
            点选网页区块
          </button>
          <button
            type="button"
            onClick={handleStartAreaScreenshot}
            className="py-2 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 text-slate-700 dark:text-slate-200 font-medium text-xs flex items-center justify-center gap-1.5 transition-colors"
          >
            <Camera className="w-3.5 h-3.5 text-emerald-500" />
            框选区域截图
          </button>
        </div>

        {statusMsg && (
          <div className="px-3 py-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs text-center font-medium">
            {statusMsg}
          </div>
        )}

        {currentDomain && (
          <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs cursor-pointer">
            <div className="min-w-0 pr-2">
              <div className="font-medium text-slate-700 dark:text-slate-200 truncate">
                在 {currentDomain} 启用悬浮按钮
              </div>
              <div className="text-[10px] text-slate-400">
                划选文字或悬停图片时弹出摘录工具
              </div>
            </div>
            <input
              type="checkbox"
              checked={!domainMuted}
              onChange={handleToggleDomain}
              className="h-4 w-4 rounded text-indigo-600 shrink-0"
            />
          </label>
        )}

        {/* Recent 3 Clips Preview */}
        <div className="pt-1">
          <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 mb-1.5 px-0.5">
            最近摘录
          </div>

          {recentThree.length === 0 ? (
            <div className="py-5 px-3 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400">
              <Sparkles className="w-4 h-4 mx-auto mb-1 text-indigo-400" />
              在网页上选中文字或点击上方按钮开始摘录
            </div>
          ) : (
            <div className="space-y-1.5">
              {recentThree.map((clip) => (
                <div
                  key={clip.id}
                  className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-slate-800 dark:text-slate-200 line-clamp-2 leading-snug">
                      {clip.title || clip.contentPlain}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1 truncate">
                      {clip.sourceDomain} · {clip.charCount} 字
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyItem(clip)}
                    title="一键复制 Markdown"
                    className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 shrink-0"
                  >
                    {copiedId === clip.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Footer Navigation */}
      <div className="grid grid-cols-2 gap-2 p-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={handleOpenSidePanel}
          className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 transition-colors"
        >
          <PanelRightOpen className="w-3.5 h-3.5" /> 打开侧边栏
        </button>
        <button
          type="button"
          onClick={handleOpenDashboard}
          className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
        >
          <LayoutDashboard className="w-3.5 h-3.5" /> 全屏工作台
        </button>
      </div>
    </div>
  );
};
