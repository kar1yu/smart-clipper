import type { ExtensionSettings } from './types';

export const SETTINGS_STORAGE_KEY = 'smart_clipper_settings_v1';

export const TEMPLATE_PRESETS: Array<{ id: string; name: string; template: string }> = [
  {
    id: 'quote',
    name: '标准引用格式（默认）',
    template: `{{quoteOrContent}}\n\n{{noteBlock}}🔗 来源：[{{title}}]({{url}})`,
  },
  {
    id: 'obsidian',
    name: 'Obsidian Callout 笔记风格',
    template: `> [!quote] [{{title}}]({{url}})\n{{blockquoteContent}}\n\n{{noteBlock}}{{tagsBlock}}*摘录于 {{date}} · {{charCount}} 字*`,
  },
  {
    id: 'minimal',
    name: '极简原文 + 链接',
    template: `{{content}}\n\n— [{{title}}]({{url}})`,
  },
];

export const DEFAULT_SETTINGS: ExtensionSettings = {
  enableTextPopup: true,
  enableImageHover: true,
  minImageSize: 120,
  ignoreEditableFields: true,
  cacheImagesOffline: true,
  disabledDomains: [],
  copyTemplate: TEMPLATE_PRESETS[0].template,
  useHighlightUrlInCopy: true,
  exportIncludeFrontmatter: true,
  exportIncludeToc: true,
  theme: 'system',
  enablePageHighlights: true,
  imageHoverPosition: 'top-right',
  imageHoverRequireAlt: false,
  exportZipMode: 'merged',
  syncProvider: 'none',
  webdavUrl: '',
  webdavUsername: '',
  webdavPassword: '',
  githubToken: '',
  gistId: '',
  aiProvider: 'openai-compatible',
  aiBaseUrl: 'https://api.openai.com/v1',
  aiApiKey: '',
  aiModel: 'gpt-4o-mini',
  aiTargetLang: '简体中文',
};

export async function getSettings(): Promise<ExtensionSettings> {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const result = await chrome.storage.local.get(SETTINGS_STORAGE_KEY);
      const saved = result[SETTINGS_STORAGE_KEY];
      if (saved && typeof saved === 'object') {
        return { ...DEFAULT_SETTINGS, ...saved };
      }
    } else {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
      }
    }
  } catch (err) {
    console.warn('[SmartClipper] Failed to load settings:', err);
  }
  return { ...DEFAULT_SETTINGS };
}

export async function updateSettings(
  patch: Partial<ExtensionSettings>
): Promise<ExtensionSettings> {
  const current = await getSettings();
  const next: ExtensionSettings = { ...current, ...patch };
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await chrome.storage.local.set({ [SETTINGS_STORAGE_KEY]: next });
    } else {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    }
  } catch (err) {
    console.warn('[SmartClipper] Failed to save settings:', err);
  }
  return next;
}

export function isDomainDisabled(hostname: string, disabledDomains: string[]): boolean {
  const normalized = hostname.trim().toLowerCase();
  if (!normalized) return false;
  return disabledDomains.some((d) => {
    const target = d.trim().toLowerCase();
    return normalized === target || normalized.endsWith(`.${target}`);
  });
}

export function extractDomain(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.hostname || parsed.protocol.replace(':', '');
  } catch {
    return 'local';
  }
}

export function normalizePageUrlForMatch(rawUrl: string): string {
  try {
    const url = new URL(rawUrl);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    let hashPart = '';
    if (url.hash && (url.hash.startsWith('#/') || url.hash.startsWith('#!'))) {
      hashPart = url.hash.split(':~:')[0].replace(/\/+$/, '');
    }
    return `${url.origin}${pathname}${url.search}${hashPart}`;
  } catch {
    return rawUrl.split('#')[0].replace(/\/+$/, '');
  }
}
