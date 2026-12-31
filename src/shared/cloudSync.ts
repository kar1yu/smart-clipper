import { exportFullBackupJson, importFullBackupJson } from '../db/database';
import { updateSettings } from './settings';
import type { ExtensionSettings } from './types';

const SYNC_FILENAME = 'smart-clipper-sync.json';

function buildBasicAuthHeader(username: string, password: string): string {
  const bytes = new TextEncoder().encode(`${username}:${password}`);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `Basic ${btoa(binary)}`;
}

function resolveWebdavFileUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) throw new Error('请填写 WebDAV 服务器地址');
  if (trimmed.toLowerCase().endsWith('.json')) return trimmed;
  return `${trimmed.replace(/\/+$/, '')}/${SYNC_FILENAME}`;
}

async function syncWebdav(
  settings: ExtensionSettings,
  direction: 'push' | 'pull' | 'bidirectional'
): Promise<string> {
  const fileUrl = resolveWebdavFileUrl(settings.webdavUrl);
  const headers: Record<string, string> = {};
  if (settings.webdavUsername || settings.webdavPassword) {
    headers['Authorization'] = buildBasicAuthHeader(
      settings.webdavUsername || '',
      settings.webdavPassword || ''
    );
  }

  let pulledMsg = '';
  if (direction === 'pull' || direction === 'bidirectional') {
    const resp = await fetch(fileUrl, { method: 'GET', headers });
    if (resp.ok) {
      const remoteText = await resp.text();
      if (remoteText.trim()) {
        const res = await importFullBackupJson(remoteText, 'merge');
        pulledMsg = `已合并远端 ${res.importedClips} 条摘录`;
      }
    } else if (resp.status === 404 && direction === 'bidirectional') {
      pulledMsg = '远端尚无同步文件，将创建初始备份';
    } else {
      throw new Error(`WebDAV 拉取失败（HTTP ${resp.status}）`);
    }
  }

  if (direction === 'push' || direction === 'bidirectional') {
    const jsonPayload = await exportFullBackupJson();
    const putResp = await fetch(fileUrl, {
      method: 'PUT',
      headers: {
        ...headers,
        'Content-Type': 'application/json; charset=utf-8',
      },
      body: jsonPayload,
    });
    if (!putResp.ok) {
      throw new Error(`WebDAV 上传失败（HTTP ${putResp.status}）`);
    }
    return pulledMsg ? `${pulledMsg}，并已上传最新数据` : '已上传最新摘录库到 WebDAV';
  }

  return pulledMsg || 'WebDAV 拉取完成';
}

async function syncGitHubGist(
  settings: ExtensionSettings,
  direction: 'push' | 'pull' | 'bidirectional'
): Promise<string> {
  const token = settings.githubToken.trim();
  if (!token) throw new Error('请填写 GitHub Personal Access Token（需具备 gist 权限）');

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };

  let gistId = settings.gistId.trim();
  let pulledMsg = '';

  if ((direction === 'pull' || direction === 'bidirectional') && gistId) {
    const resp = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
      method: 'GET',
      headers,
    });
    if (!resp.ok) {
      throw new Error(`拉取 GitHub Gist 失败（HTTP ${resp.status}）`);
    }
    const data = (await resp.json()) as {
      files?: Record<string, { content?: string; truncated?: boolean; raw_url?: string }>;
    };
    const fileEntry = data.files?.[SYNC_FILENAME];
    let remoteContent = fileEntry?.content || '';
    if (fileEntry?.truncated && fileEntry.raw_url) {
      const rawResp = await fetch(fileEntry.raw_url);
      if (rawResp.ok) remoteContent = await rawResp.text();
    }
    if (remoteContent.trim()) {
      const res = await importFullBackupJson(remoteContent, 'merge');
      pulledMsg = `已合并 Gist 中的 ${res.importedClips} 条摘录`;
    }
  } else if (direction === 'pull' && !gistId) {
    throw new Error('请先填写已有的 Gist ID，或先执行一次上传自动创建');
  }

  if (direction === 'push' || direction === 'bidirectional') {
    const jsonPayload = await exportFullBackupJson();
    if (gistId) {
      const patchResp = await fetch(
        `https://api.github.com/gists/${encodeURIComponent(gistId)}`,
        {
          method: 'PATCH',
          headers,
          body: JSON.stringify({
            files: {
              [SYNC_FILENAME]: { content: jsonPayload },
            },
          }),
        }
      );
      if (!patchResp.ok) {
        throw new Error(`更新 GitHub Gist 失败（HTTP ${patchResp.status}）`);
      }
      return pulledMsg ? `${pulledMsg}，并已同步至 Gist` : '已更新私有 GitHub Gist 同步库';
    } else {
      const postResp = await fetch('https://api.github.com/gists', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          description: 'Smart Clipper Cloud Sync Archive',
          public: false,
          files: {
            [SYNC_FILENAME]: { content: jsonPayload },
          },
        }),
      });
      if (!postResp.ok) {
        throw new Error(`创建 GitHub Gist 失败（HTTP ${postResp.status}）`);
      }
      const created = (await postResp.json()) as { id: string };
      gistId = created.id;
      await updateSettings({ gistId });
      return `已创建私有 Gist (${gistId.slice(0, 8)}...) 并完成首次上传`;
    }
  }

  return pulledMsg || 'GitHub Gist 拉取完成';
}

export async function syncWithCloud(
  settings: ExtensionSettings,
  direction: 'push' | 'pull' | 'bidirectional' = 'bidirectional'
): Promise<{ message: string; syncedAt: number }> {
  if (settings.syncProvider === 'none') {
    throw new Error('请先选择 WebDAV 或 GitHub Gist 同步方式');
  }

  const message =
    settings.syncProvider === 'webdav'
      ? await syncWebdav(settings, direction)
      : await syncGitHubGist(settings, direction);

  const syncedAt = Date.now();
  await updateSettings({ lastSyncedAt: syncedAt });
  return { message, syncedAt };
}
