export type ClipType = 'text' | 'image' | 'article';

export interface ClipItem {
  id: string;
  type: ClipType;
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
}

export interface NewClipPayload {
  type: ClipType;
  title?: string;
  contentMarkdown: string;
  contentPlain: string;
  imageUrl?: string;
  note?: string;
  groupId?: string;
  tags?: string[];
  isFavorite?: boolean;
  sourceUrl: string;
  highlightUrl?: string;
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
}

export type RuntimeMessage =
  | { type: 'SAVE_CLIP'; payload: NewClipPayload }
  | { type: 'UPDATE_CLIP_QUICK'; payload: QuickUpdateClipPayload }
  | { type: 'GET_FLOATING_CONTEXT' }
  | { type: 'TOGGLE_DOMAIN_BLACKLIST'; domain: string; disabled?: boolean }
  | { type: 'CLIP_ACTIVE_TAB_FULL_PAGE'; tabId?: number }
  | { type: 'OPEN_SIDE_PANEL'; windowId?: number }
  | { type: 'OPEN_DASHBOARD' }
  | { type: 'CONTENT_CLIP_SELECTION' }
  | { type: 'CONTENT_CLIP_FULL_PAGE' }
  | { type: 'CONTENT_CLIP_IMAGE'; srcUrl: string };
