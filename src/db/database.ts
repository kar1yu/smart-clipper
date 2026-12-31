import Dexie, { type Table } from 'dexie';
import type { ClipGroup, ClipItem, NewClipPayload } from '../shared/types';
import { extractDomain, normalizePageUrlForMatch } from '../shared/settings';

export const SYNC_CHANNEL_NAME = 'smart-clipper-db-sync';

export class SmartClipperDB extends Dexie {
  clips!: Table<ClipItem, string>;
  groups!: Table<ClipGroup, string>;
  kv!: Table<{ key: string; value: unknown }, string>;

  constructor() {
    super('SmartClipperDatabase');
    this.version(1).stores({
      clips:
        'id, type, charCount, groupId, *tags, isFavorite, isDeleted, sourceDomain, createdAt, updatedAt',
      groups: 'id, name, sortOrder, createdAt',
    });
    this.version(2).stores({
      clips:
        'id, type, charCount, groupId, *tags, isFavorite, isDeleted, sourceDomain, sourceUrl, createdAt, updatedAt',
      groups: 'id, name, sortOrder, createdAt',
      kv: 'key',
    });
  }
}

export const db = new SmartClipperDB();

export function broadcastDbChange(): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(SYNC_CHANNEL_NAME);
      bc.postMessage({ type: 'DB_UPDATED', ts: Date.now() });
      bc.close();
    }
  } catch {
    // Ignore environments without BroadcastChannel
  }
}

export const GROUP_COLORS = [
  '#6366f1', // Indigo
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#ec4899', // Pink
  '#06b6d4', // Cyan
  '#8b5cf6', // Violet
  '#ef4444', // Red
  '#3b82f6', // Blue
];

export async function ensureDefaultGroups(): Promise<void> {
  const count = await db.groups.count();
  if (count > 0) return;

  const now = Date.now();
  const defaults: ClipGroup[] = [
    {
      id: 'grp-reading',
      name: '阅读与灵感',
      color: '#6366f1',
      sortOrder: 1,
      createdAt: now,
    },
    {
      id: 'grp-tech',
      name: '技术与资料',
      color: '#10b981',
      sortOrder: 2,
      createdAt: now + 1,
    },
    {
      id: 'grp-work',
      name: '工作备忘',
      color: '#f59e0b',
      sortOrder: 3,
      createdAt: now + 2,
    },
  ];
  await db.groups.bulkPut(defaults);
  broadcastDbChange();
}

export function countContentChars(plainText: string, markdown: string): number {
  const clean = (plainText || markdown || '').replace(/\s+/g, ' ').trim();
  return clean.length;
}

export async function createClipItem(
  payload: NewClipPayload,
  imageData?: { blob: Blob; mimeType: string }
): Promise<ClipItem> {
  const now = Date.now();
  const plain = (payload.contentPlain || '').trim();
  const markdown = (payload.contentMarkdown || plain).trim();

  // Deduplicate rapid accidental double-clicks within 6 seconds on identical content & URL
  const recentDuplicate = await db.clips
    .where('createdAt')
    .above(now - 6000)
    .filter(
      (c) =>
        !c.isDeleted &&
        c.type === payload.type &&
        c.sourceUrl === payload.sourceUrl &&
        c.contentMarkdown === markdown
    )
    .first();

  if (recentDuplicate) {
    return recentDuplicate;
  }

  const item: ClipItem = {
    id: crypto.randomUUID(),
    type: payload.type,
    captureMode: payload.captureMode,
    title: payload.title?.trim() || undefined,
    contentMarkdown: markdown,
    contentPlain: plain,
    charCount: countContentChars(plain, markdown),
    imageUrl: payload.imageUrl,
    imageBlob: imageData?.blob,
    imageMimeType: imageData?.mimeType,
    note: payload.note?.trim() || '',
    groupId: payload.groupId || 'ungrouped',
    tags: normalizeTags(payload.tags || []),
    isFavorite: Boolean(payload.isFavorite),
    isDeleted: false,
    sourceUrl: payload.sourceUrl,
    highlightUrl: payload.highlightUrl,
    highlightColor: payload.highlightColor || 'yellow',
    textAnchor: payload.textAnchor,
    sourceTitle: payload.sourceTitle?.trim() || extractDomain(payload.sourceUrl),
    sourceDomain: extractDomain(payload.sourceUrl),
    faviconUrl: payload.faviconUrl,
    author: payload.author,
    excerpt: payload.excerpt,
    createdAt: now,
    updatedAt: now,
  };

  await db.clips.add(item);
  broadcastDbChange();
  return item;
}

export function normalizeTags(tags: string[]): string[] {
  return Array.from(
    new Set(
      tags
        .map((t) => t.replace(/^#+/, '').trim())
        .filter((t) => t.length > 0)
    )
  );
}

export async function updateClipItem(
  id: string,
  patch: Partial<Omit<ClipItem, 'id' | 'createdAt'>>
): Promise<void> {
  const updates: Partial<ClipItem> = {
    ...patch,
    updatedAt: Date.now(),
  };
  if (patch.tags) {
    updates.tags = normalizeTags(patch.tags);
  }
  if (patch.contentMarkdown !== undefined || patch.contentPlain !== undefined) {
    const existing = await db.clips.get(id);
    const md = patch.contentMarkdown ?? existing?.contentMarkdown ?? '';
    const plain = patch.contentPlain ?? existing?.contentPlain ?? md;
    updates.charCount = countContentChars(plain, md);
  }
  await db.clips.update(id, updates);
  broadcastDbChange();
}

export async function softDeleteClips(ids: string[]): Promise<void> {
  const now = Date.now();
  await db.transaction('rw', db.clips, async () => {
    for (const id of ids) {
      await db.clips.update(id, { isDeleted: true, updatedAt: now });
    }
  });
  broadcastDbChange();
}

export async function restoreClips(ids: string[]): Promise<void> {
  const now = Date.now();
  await db.transaction('rw', db.clips, async () => {
    for (const id of ids) {
      await db.clips.update(id, { isDeleted: false, updatedAt: now });
    }
  });
  broadcastDbChange();
}

export async function hardDeleteClips(ids: string[]): Promise<void> {
  await db.clips.bulkDelete(ids);
  broadcastDbChange();
}

export async function emptyRecycleBin(): Promise<void> {
  const deletedIds = await db.clips
    .filter((c) => c.isDeleted)
    .primaryKeys();
  await db.clips.bulkDelete(deletedIds);
  broadcastDbChange();
}

export async function batchMoveToGroup(ids: string[], groupId: string): Promise<void> {
  const now = Date.now();
  await db.transaction('rw', db.clips, async () => {
    for (const id of ids) {
      await db.clips.update(id, { groupId, updatedAt: now });
    }
  });
  broadcastDbChange();
}

export async function batchSetFavorite(ids: string[], isFavorite: boolean): Promise<void> {
  const now = Date.now();
  await db.transaction('rw', db.clips, async () => {
    for (const id of ids) {
      await db.clips.update(id, { isFavorite, updatedAt: now });
    }
  });
  broadcastDbChange();
}

export async function batchAddTagsToClips(ids: string[], newTags: string[]): Promise<void> {
  const normalizedNew = normalizeTags(newTags);
  if (normalizedNew.length === 0) return;
  const now = Date.now();
  await db.transaction('rw', db.clips, async () => {
    const items = await db.clips.bulkGet(ids);
    for (const item of items) {
      if (!item) continue;
      const merged = normalizeTags([...item.tags, ...normalizedNew]);
      await db.clips.update(item.id, { tags: merged, updatedAt: now });
    }
  });
  broadcastDbChange();
}

export async function createGroup(name: string, color?: string): Promise<ClipGroup> {
  const count = await db.groups.count();
  const group: ClipGroup = {
    id: `grp-${crypto.randomUUID().slice(0, 8)}`,
    name: name.trim(),
    color: color || GROUP_COLORS[count % GROUP_COLORS.length],
    sortOrder: count + 1,
    createdAt: Date.now(),
  };
  await db.groups.add(group);
  broadcastDbChange();
  return group;
}

export async function updateGroup(
  id: string,
  patch: Partial<Pick<ClipGroup, 'name' | 'color' | 'sortOrder'>>
): Promise<void> {
  await db.groups.update(id, patch);
  broadcastDbChange();
}

export async function deleteGroup(id: string): Promise<void> {
  await db.transaction('rw', db.groups, db.clips, async () => {
    await db.groups.delete(id);
    const affected = await db.clips.where('groupId').equals(id).primaryKeys();
    for (const clipId of affected) {
      await db.clips.update(clipId, { groupId: 'ungrouped', updatedAt: Date.now() });
    }
  });
  broadcastDbChange();
}

interface SerializedClip extends Omit<ClipItem, 'imageBlob'> {
  imageBase64?: string;
}

export interface FullBackupArchive {
  version: 1;
  exportedAt: number;
  groups: ClipGroup[];
  clips: SerializedClip[];
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBlob(base64: string, mimeType = 'image/png'): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export async function exportFullBackupJson(): Promise<string> {
  const [groups, clips] = await Promise.all([db.groups.toArray(), db.clips.toArray()]);
  const serializedClips: SerializedClip[] = [];

  for (const clip of clips) {
    const { imageBlob, ...rest } = clip;
    let imageBase64: string | undefined;
    if (imageBlob) {
      try {
        imageBase64 = await blobToBase64(imageBlob);
      } catch {
        // Skip corrupt blob
      }
    }
    serializedClips.push({ ...rest, imageBase64 });
  }

  const payload: FullBackupArchive = {
    version: 1,
    exportedAt: Date.now(),
    groups,
    clips: serializedClips,
  };
  return JSON.stringify(payload, null, 2);
}

export async function getPageClipsForUrl(rawUrl: string): Promise<ClipItem[]> {
  const domain = extractDomain(rawUrl);
  const target = normalizePageUrlForMatch(rawUrl);
  const candidates = await db.clips.where('sourceDomain').equals(domain).toArray();
  return candidates
    .filter((c) => !c.isDeleted && normalizePageUrlForMatch(c.sourceUrl) === target)
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function importFullBackupJson(
  jsonText: string,
  mode: 'merge' | 'replace' = 'merge'
): Promise<{ importedClips: number; importedGroups: number }> {
  const parsed = JSON.parse(jsonText) as FullBackupArchive;
  if (!parsed || !Array.isArray(parsed.clips) || !Array.isArray(parsed.groups)) {
    throw new Error('无效的备份文件格式');
  }

  const restoredClips: ClipItem[] = parsed.clips.map((c) => {
    const { imageBase64, ...rest } = c;
    const imageBlob = imageBase64
      ? base64ToBlob(imageBase64, rest.imageMimeType || 'image/png')
      : undefined;
    return {
      ...rest,
      tags: normalizeTags(rest.tags || []),
      charCount: rest.charCount ?? countContentChars(rest.contentPlain, rest.contentMarkdown),
      imageBlob,
    };
  });

  await db.transaction('rw', db.groups, db.clips, async () => {
    if (mode === 'replace') {
      await db.groups.clear();
      await db.clips.clear();
      if (parsed.groups.length > 0) {
        await db.groups.bulkPut(parsed.groups);
      }
      if (restoredClips.length > 0) {
        await db.clips.bulkPut(restoredClips);
      }
    } else {
      for (const grp of parsed.groups) {
        const existingGrp = await db.groups.get(grp.id);
        if (!existingGrp) {
          await db.groups.put(grp);
        }
      }
      for (const incoming of restoredClips) {
        const existing = await db.clips.get(incoming.id);
        if (!existing || (incoming.updatedAt || 0) >= (existing.updatedAt || 0)) {
          await db.clips.put({
            ...incoming,
            imageBlob: incoming.imageBlob ?? existing?.imageBlob,
            imageMimeType: incoming.imageMimeType ?? existing?.imageMimeType,
          });
        }
      }
    }
  });

  broadcastDbChange();
  return {
    importedClips: restoredClips.length,
    importedGroups: parsed.groups.length,
  };
}
