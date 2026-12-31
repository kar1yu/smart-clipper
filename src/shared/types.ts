export type ClipType = 'text' | 'image' | 'article';

export type HighlightColor = 'yellow' | 'green' | 'blue' | 'pink';

export type CaptureMode = 'selection' | 'block' | 'crop' | 'reader';

export type ImageHoverCorner = 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';

export interface TextAnchor {
  exact: string;
  prefix: string;
  suffix: string;
}

export interface ClipItem {
  id: string;
  type: ClipType;
  captureMode?: CaptureMode;
  title?: string;
  contentMarkdown: string;
  contentPlain: string;
  charCount: number;
  imageUrl?: string;
  imageBlob?: Blob;
  imageMimeType?: string;
  note: string;
  groupId: string; // 'ungrouped' or ClipGroup.id
  tags: string[];
  isFavorite: boolean;
  isDeleted: boolean;
  sourceUrl: string;
  highlightUrl?: string;
  highlightColor?: HighlightColor;
  textAnchor?: TextAnchor;
  sourceTitle: string;
  sourceDomain: string;
  faviconUrl?: string;
  author?: string;
  excerpt?: string;
  createdAt: number;
  updatedAt: number;
}

export interface ClipGroup {
  id: string;
  name: string;
  color: string;
  sortOrder: number;
  createdAt: number;
}

export type SortOption = 'time-desc' | 'time-asc' | 'length-desc' | 'length-asc';

export type SidebarView =
  | 'all'
  | 'favorites'
  | 'ungrouped'
  | 'trash'
  | `group:${string}`;

export interface ExtensionSettings {
  enableTextPopup: boolean;
  enableImageHover: boolean;
  minImageSize: number;
  ignoreEditableFields: boolean;
  cacheImagesOffline: boolean;
  disabledDomains: string[];
  copyTemplate: string;
  useHighlightUrlInCopy: boolean;
  exportIncludeFrontmatter: boolean;
  exportIncludeToc: boolean;
  theme: 'system' | 'light' | 'dark';
  // v2.0 Page Highlights & Image Hover Advanced
  enablePageHighlights: boolean;
  imageHoverPosition: ImageHoverCorner;
  imageHoverRequireAlt: boolean;
  // v2.0 Export granularity
  exportZipMode: 'merged' | 'individual';
  // v2.0 Cloud Sync (WebDAV / GitHub Gist)
  syncProvider: 'none' | 'webdav' | 'gist';
  webdavUrl: string;
  webdavUsername: string;
  webdavPassword: string;
  githubToken: string;
  gistId: string;
  lastSyncedAt?: number;
  // v2.0 AI Assistant
  aiProvider: 'openai-compatible' | 'gemini' | 'chrome-builtin';
  aiBaseUrl: string;
  aiApiKey: string;
  aiModel: string;
  aiTargetLang: string;
}

export interface NewClipPayload {
  type: ClipType;
  captureMode?: CaptureMode;
  title?: string;
  contentMarkdown: string;
  contentPlain: string;
  imageUrl?: string;
  inlineImageDataUrl?: string;
  note?: string;
  groupId?: string;
  tags?: string[];
  isFavorite?: boolean;
  sourceUrl: string;
  highlightUrl?: string;
  highlightColor?: HighlightColor;
  textAnchor?: TextAnchor;
  sourceTitle: string;
  faviconUrl?: string;
  author?: string;
  excerpt?: string;
}

export interface QuickUpdateClipPayload {
  id: string;
  note?: string;
  groupId?: string;
  tags?: string[];
  isFavorite?: boolean;
  highlightColor?: HighlightColor;
}

export type RuntimeMessage =
  | { type: 'SAVE_CLIP'; payload: NewClipPayload }
  | { type: 'UPDATE_CLIP_QUICK'; payload: QuickUpdateClipPayload }
  | { type: 'GET_FLOATING_CONTEXT' }
  | { type: 'GET_PAGE_CLIPS'; url: string }
  | { type: 'CAPTURE_VISIBLE_TAB' }
  | { type: 'AI_TRANSLATE_TEXT'; text: string }
  | { type: 'TOGGLE_DOMAIN_BLACKLIST'; domain: string; disabled?: boolean }
  | { type: 'CLIP_ACTIVE_TAB_FULL_PAGE'; tabId?: number }
  | { type: 'START_ACTIVE_TAB_BLOCK_PICKER'; tabId?: number }
  | { type: 'START_ACTIVE_TAB_AREA_SCREENSHOT'; tabId?: number }
  | { type: 'OPEN_SIDE_PANEL'; windowId?: number }
  | { type: 'OPEN_DASHBOARD' }
  | { type: 'CONTENT_CLIP_SELECTION' }
  | { type: 'CONTENT_CLIP_FULL_PAGE' }
  | { type: 'CONTENT_CLIP_IMAGE'; srcUrl: string }
  | { type: 'CONTENT_START_BLOCK_PICKER' }
  | { type: 'CONTENT_START_AREA_SCREENSHOT' }
  | { type: 'CONTENT_REFRESH_HIGHLIGHTS' };
