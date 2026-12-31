import { db } from '../db/database';
import {
  formatSingleClipStandaloneMarkdown,
  sanitizeFilename,
} from './markdown';
import type { ClipGroup, ClipItem, ExtensionSettings } from './types';

const VAULT_HANDLE_KEY = 'obsidian_vault_handle';

interface FsDirectoryHandleLike {
  name: string;
  queryPermission?: (desc?: { mode?: 'read' | 'readwrite' }) => Promise<string>;
  requestPermission?: (desc?: { mode?: 'read' | 'readwrite' }) => Promise<string>;
  getDirectoryHandle: (
    name: string,
    options?: { create?: boolean }
  ) => Promise<FsDirectoryHandleLike>;
  getFileHandle: (
    name: string,
    options?: { create?: boolean }
  ) => Promise<{
    createWritable: () => Promise<{
      write: (data: string | Blob) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
}

export function isFileSystemAccessSupported(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

export async function bindObsidianVaultFolder(): Promise<string> {
  if (!isFileSystemAccessSupported()) {
    throw new Error('当前浏览器环境不支持 File System Access API');
  }
  const picker = (window as unknown as {
    showDirectoryPicker: (opts: { mode: 'readwrite' }) => Promise<FsDirectoryHandleLike>;
  }).showDirectoryPicker;
  const dirHandle = await picker({ mode: 'readwrite' });
  await db.kv.put({ key: VAULT_HANDLE_KEY, value: dirHandle });
  return dirHandle.name;
}

export async function getBoundVaultInfo(): Promise<{
  bound: boolean;
  name?: string;
  permission?: string;
}> {
  try {
    const entry = await db.kv.get(VAULT_HANDLE_KEY);
    const handle = entry?.value as FsDirectoryHandleLike | undefined;
    if (!handle) return { bound: false };
    const permission = handle.queryPermission
      ? await handle.queryPermission({ mode: 'readwrite' })
      : 'granted';
    return { bound: true, name: handle.name, permission };
  } catch {
    return { bound: false };
  }
}

export async function unbindObsidianVaultFolder(): Promise<void> {
  await db.kv.delete(VAULT_HANDLE_KEY);
}

function guessExt(mimeType?: string, url?: string): string {
  if (mimeType?.includes('webp')) return 'webp';
  if (mimeType?.includes('jpeg') || mimeType?.includes('jpg')) return 'jpg';
  if (mimeType?.includes('gif')) return 'gif';
  if (mimeType?.includes('png')) return 'png';
  const m = url?.match(/\.(png|jpe?g|webp|gif)(?:[?#]|$)/i);
  return m ? m[1].toLowerCase() : 'png';
}

export async function syncClipsToBoundVault(
  clips: ClipItem[],
  groupsMap: Map<string, ClipGroup>,
  settings: ExtensionSettings
): Promise<{ writtenCount: number; folderName: string }> {
  const entry = await db.kv.get(VAULT_HANDLE_KEY);
  const dirHandle = entry?.value as FsDirectoryHandleLike | undefined;
  if (!dirHandle) {
    throw new Error('尚未绑定本地 Obsidian 文件夹，请先选择目录');
  }

  if (dirHandle.queryPermission && dirHandle.requestPermission) {
    let perm = await dirHandle.queryPermission({ mode: 'readwrite' });
    if (perm !== 'granted') {
      perm = await dirHandle.requestPermission({ mode: 'readwrite' });
    }
    if (perm !== 'granted') {
      throw new Error('未获得该本地文件夹的写入权限');
    }
  }

  const activeClips = clips.filter((c) => !c.isDeleted);
  let assetsDir: FsDirectoryHandleLike | null = null;
  let writtenCount = 0;

  for (const clip of activeClips) {
    const groupName =
      clip.groupId === 'ungrouped'
        ? '未分组'
        : groupsMap.get(clip.groupId)?.name || '未分组';

    let localAssetPath: string | undefined;
    if (clip.imageBlob) {
      if (!assetsDir) {
        assetsDir = await dirHandle.getDirectoryHandle('assets', { create: true });
      }
      const ext = guessExt(clip.imageMimeType || clip.imageBlob.type, clip.imageUrl);
      const assetName = `clip-${clip.id.slice(0, 8)}.${ext}`;
      const assetFile = await assetsDir.getFileHandle(assetName, { create: true });
      const writable = await assetFile.createWritable();
      await writable.write(clip.imageBlob);
      await writable.close();
      localAssetPath = `./assets/${assetName}`;
    }

    const datePrefix = new Date(clip.createdAt).toISOString().slice(0, 10);
    const titlePart = sanitizeFilename(
      clip.title || clip.sourceTitle || clip.contentPlain.slice(0, 28)
    );
    const mdFilename = `${datePrefix}-${titlePart}-${clip.id.slice(0, 6)}.md`;
    const mdContent = formatSingleClipStandaloneMarkdown(
      clip,
      groupName,
      settings,
      localAssetPath
    );

    const fileHandle = await dirHandle.getFileHandle(mdFilename, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(mdContent);
    await writable.close();
    writtenCount++;
  }

  return { writtenCount, folderName: dirHandle.name };
}

export function openClipInObsidianUri(
  clip: ClipItem,
  groupName: string,
  settings: ExtensionSettings
): void {
  if (typeof window === 'undefined') return;
  const title = sanitizeFilename(
    clip.title || clip.sourceTitle || clip.contentPlain.slice(0, 32)
  );
  const content = formatSingleClipStandaloneMarkdown(clip, groupName, settings);
  const uri = `obsidian://new?name=${encodeURIComponent(title)}&content=${encodeURIComponent(
    content.slice(0, 12000)
  )}`;
  window.open(uri, '_blank');
}
