import React, { useMemo, useRef, useState } from 'react';
import {
  Database,
  Download,
  FileCode,
  Keyboard,
  Plus,
  Sliders,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  exportFullBackupJson,
  importFullBackupJson,
} from '../../db/database';
import { formatClipForCopy, triggerDownload } from '../../shared/markdown';
import { TEMPLATE_PRESETS } from '../../shared/settings';
import type { ClipItem, ExtensionSettings } from '../../shared/types';

interface SettingsModalProps {
  settings: ExtensionSettings;
  onUpdateSettings: (patch: Partial<ExtensionSettings>) => Promise<ExtensionSettings>;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

const SAMPLE_CLIP: ClipItem = {
  id: 'sample-1',
  type: 'text',
  contentMarkdown: '好的工具应该像空气一样自然：在需要划词摘录时伸手可得，在专注写作与编码时安静退场。',
  contentPlain: '好的工具应该像空气一样自然：在需要划词摘录时伸手可得，在专注写作与编码时安静退场。',
  charCount: 41,
  note: '产品设计核心原则',
  groupId: 'grp-reading',
  tags: ['产品思考', '效率'],
  isFavorite: true,
  isDeleted: false,
  sourceUrl: 'https://example.com/design-notes',
  highlightUrl: 'https://example.com/design-notes#:~:text=%E5%A5%BD%E7%9A%84%E5%B7%A5%E5%85%B7',
  sourceTitle: '现代浏览器扩展交互设计指南',
  sourceDomain: 'example.com',
  createdAt: Date.now(),
  updatedAt: Date.now(),
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onUpdateSettings,
  onClose,
  onNotify,
}) => {
  const [tab, setTab] = useState<'capture' | 'markdown' | 'backup'>('capture');
  const [newDomain, setNewDomain] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [busyBackup, setBusyBackup] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const previewMarkdown = useMemo(
    () => formatClipForCopy(SAMPLE_CLIP, '阅读与灵感', settings),
    [settings]
  );

  const handleAddBlacklistDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newDomain
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .split('/')[0];
    if (!cleaned) return;
    if (!settings.disabledDomains.includes(cleaned)) {
      await onUpdateSettings({
        disabledDomains: [...settings.disabledDomains, cleaned],
      });
    }
    setNewDomain('');
  };

  const handleRemoveDomain = async (domain: string) => {
    await onUpdateSettings({
      disabledDomains: settings.disabledDomains.filter((d) => d !== domain),
    });
  };

  const handleExportJson = async () => {
    setBusyBackup(true);
    try {
      const jsonStr = await exportFullBackupJson();
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
      const dateStr = new Date().toISOString().slice(0, 10);
      triggerDownload(blob, `smart-clipper-backup-${dateStr}.json`);
      onNotify('全量 JSON 数据备份已导出');
    } finally {
      setBusyBackup(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyBackup(true);
    try {
      const text = await file.text();
      const res = await importFullBackupJson(text, importMode);
      onNotify(`成功导入 ${res.importedClips} 条摘录与 ${res.importedGroups} 个分组`);
    } catch (err) {
      onNotify(`导入失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusyBackup(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            扩展设置 · Markdown 模板 · 数据备份
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 px-5 bg-slate-50/70 dark:bg-slate-900/50 gap-4 text-xs font-medium">
          <button
            type="button"
            onClick={() => setTab('capture')}
            className={`py-2.5 border-b-2 inline-flex items-center gap-1.5 ${
              tab === 'capture'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" /> 网页采集与外观
          </button>
          <button
            type="button"
            onClick={() => setTab('markdown')}
            className={`py-2.5 border-b-2 inline-flex items-center gap-1.5 ${
              tab === 'markdown'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <FileCode className="w-3.5 h-3.5" /> Markdown 复制与导出模板
          </button>
          <button
            type="button"
            onClick={() => setTab('backup')}
            className={`py-2.5 border-b-2 inline-flex items-center gap-1.5 ${
              tab === 'backup'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Database className="w-3.5 h-3.5" /> 数据备份与快捷键
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {tab === 'capture' && (
            <>
              <div className="space-y-3">
                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100">
                      划词悬浮摘录按钮
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      在网页上选中文字时弹出胶囊工具条，支持一键保存、加星标与快速备注
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.enableTextPopup}
                    onChange={(e) => onUpdateSettings({ enableTextPopup: e.target.checked })}
                    className="h-4 w-4 rounded text-indigo-600"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100">
                      图片悬停摘录按钮
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      鼠标移入内容大图时在右上角浮现「摘录图片」按钮
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.enableImageHover}
                    onChange={(e) => onUpdateSettings({ enableImageHover: e.target.checked })}
                    className="h-4 w-4 rounded text-indigo-600"
                  />
                </label>

                <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100">
                      图片最小识别尺寸阈值（像素）
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      自动跳过小于此宽高的网页图标、头像或装饰按钮
                    </div>
                  </div>
                  <input
                    type="number"
                    min={48}
                    max={600}
                    value={settings.minImageSize}
                    onChange={(e) =>
                      onUpdateSettings({
                        minImageSize: Math.max(48, Number(e.target.value) || 120),
                      })
                    }
                    className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-right"
                  />
                </div>

                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100">
                      输入框与在线编辑器智能避让
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      在表单输入框、代码编辑器（Monaco/CodeMirror）及富文本编辑区选字时不弹悬浮窗
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.ignoreEditableFields}
                    onChange={(e) =>
                      onUpdateSettings({ ignoreEditableFields: e.target.checked })
                    }
                    className="h-4 w-4 rounded text-indigo-600"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100">
                      自动离线缓存摘录图片（防盗链 / 防失效）
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      后台自动抓取图片二进制存入本地 IndexedDB，断网或原图防盗链也能查看与打包导出
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.cacheImagesOffline}
                    onChange={(e) =>
                      onUpdateSettings({ cacheImagesOffline: e.target.checked })
                    }
                    className="h-4 w-4 rounded text-indigo-600"
                  />
                </label>

                <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="font-semibold text-slate-800 dark:text-slate-100">
                    界面主题外观
                  </div>
                  <select
                    value={settings.theme}
                    onChange={(e) =>
                      onUpdateSettings({
                        theme: e.target.value as ExtensionSettings['theme'],
                      })
                    }
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="system">跟随系统自动切换</option>
                    <option value="light">浅色模式</option>
                    <option value="dark">深色模式</option>
                  </select>
                </div>
              </div>

              {/* Blacklist Domains */}
              <div className="space-y-2 pt-2">
                <div className="font-semibold text-slate-800 dark:text-slate-100">
                  已禁用悬浮按钮的网站域名（免打扰名单）
                </div>
                <form onSubmit={handleAddBlacklistDomain} className="flex gap-2">
                  <input
                    type="text"
                    value={newDomain}
                    onChange={(e) => setNewDomain(e.target.value)}
                    placeholder="输入域名，如 docs.google.com"
                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-medium hover:bg-indigo-500"
                  >
                    <Plus className="w-3.5 h-3.5" /> 添加
                  </button>
                </form>
                {settings.disabledDomains.length === 0 ? (
                  <p className="text-slate-400">当前没有屏蔽任何网站。</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {settings.disabledDomains.map((d) => (
                      <span
                        key={d}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                      >
                        {d}
                        <button
                          type="button"
                          onClick={() => handleRemoveDomain(d)}
                          className="text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'markdown' && (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    一键复制 Markdown 格式模板
                  </span>
                  <div className="flex gap-1.5">
                    {TEMPLATE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onUpdateSettings({ copyTemplate: preset.template })}
                        className="px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950 text-slate-600 dark:text-slate-300 hover:text-indigo-600 text-[11px]"
                      >
                        {preset.name}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  rows={4}
                  value={settings.copyTemplate}
                  onChange={(e) => onUpdateSettings({ copyTemplate: e.target.value })}
                  className="w-full font-mono text-xs p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-indigo-500"
                />
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  可用变量：<code>{'{{quoteOrContent}}'}</code>、<code>{'{{content}}'}</code>、
                  <code>{'{{title}}'}</code>、<code>{'{{url}}'}</code>、
                  <code>{'{{noteBlock}}'}</code>、<code>{'{{tagsBlock}}'}</code>、
                  <code>{'{{group}}'}</code>、<code>{'{{date}}'}</code>、
                  <code>{'{{charCount}}'}</code>
                </p>
              </div>

              <div>
                <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  实时复制效果预览：
                </div>
                <pre className="p-3 rounded-xl bg-slate-900 text-slate-100 font-mono text-[11px] whitespace-pre-wrap leading-relaxed overflow-x-auto">
                  {previewMarkdown}
                </pre>
              </div>

              <div className="space-y-2.5 pt-1">
                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100">
                      来源链接附带原文高亮定位锚点（<code>#:~:text=</code>）
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      从 Markdown 打开来源链接时，Chrome 将自动滚动并高亮定位到原网页摘录位置
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.useHighlightUrlInCopy}
                    onChange={(e) =>
                      onUpdateSettings({ useHighlightUrlInCopy: e.target.checked })
                    }
                    className="h-4 w-4 rounded text-indigo-600"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100">
                      批量导出 Markdown 时包含 YAML Frontmatter（适配 Obsidian）
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.exportIncludeFrontmatter}
                    onChange={(e) =>
                      onUpdateSettings({ exportIncludeFrontmatter: e.target.checked })
                    }
                    className="h-4 w-4 rounded text-indigo-600"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100">
                      批量导出多条摘录时自动生成顶部目录（TOC）
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.exportIncludeToc}
                    onChange={(e) =>
                      onUpdateSettings({ exportIncludeToc: e.target.checked })
                    }
                    className="h-4 w-4 rounded text-indigo-600"
                  />
                </label>
              </div>
            </div>
          )}

          {tab === 'backup' && (
            <div className="space-y-5">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="font-semibold text-slate-800 dark:text-slate-100">
                  全量 JSON 数据备份与迁移（无损包含离线图片、分组、备注与时间戳）
                </div>
                <p className="text-slate-500">
                  重装浏览器或更换电脑时，导出 JSON 备份可 100% 恢复所有摘录库结构。
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    disabled={busyBackup}
                    onClick={handleExportJson}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-semibold bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" /> 导出全量 JSON 备份
                  </button>

                  <div className="inline-flex items-center gap-2">
                    <select
                      value={importMode}
                      onChange={(e) =>
                        setImportMode(e.target.value as 'merge' | 'replace')
                      }
                      className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    >
                      <option value="merge">合并导入（保留现有数据）</option>
                      <option value="replace">覆盖恢复（清空后导入）</option>
                    </select>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json,application/json"
                      onChange={handleImportFile}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={busyBackup}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-medium bg-slate-800 dark:bg-slate-700 text-white hover:bg-slate-700 disabled:opacity-50"
                    >
                      <Upload className="w-3.5 h-3.5" /> 选择备份文件导入
                    </button>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
                  <Keyboard className="w-4 h-4 text-indigo-500" /> 全局键盘快捷键
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70">
                    <div className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      Alt + S
                    </div>
                    <div className="text-slate-500 mt-0.5">摘录当前选中的文字</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70">
                    <div className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      Alt + P
                    </div>
                    <div className="text-slate-500 mt-0.5">一键净化摘录整页正文</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70">
                    <div className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      Alt + B
                    </div>
                    <div className="text-slate-500 mt-0.5">打开摘录侧边栏</div>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400">
                  提示：可在 Chrome 地址栏访问 <code>chrome://extensions/shortcuts</code>{' '}
                  自由修改上述快捷键。
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
