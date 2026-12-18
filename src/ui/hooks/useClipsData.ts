import { useEffect, useState, useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, ensureDefaultGroups, SYNC_CHANNEL_NAME } from '../../db/database';
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  getSettings,
  updateSettings,
} from '../../shared/settings';
import type { ClipGroup, ClipItem, ExtensionSettings } from '../../shared/types';

export function useClipsAndGroups() {
  const [syncVersion, setSyncVersion] = useState(0);

  useEffect(() => {
    ensureDefaultGroups();

    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel(SYNC_CHANNEL_NAME);
        bc.onmessage = () => {
          setSyncVersion((v) => v + 1);
        };
      }
    } catch {
      // Ignore
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        setSyncVersion((v) => v + 1);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      bc?.close();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const clips = useLiveQuery(
    async () => {
      const all = await db.clips.toArray();
      return all;
    },
    [syncVersion],
    [] as ClipItem[]
  );

  const groups = useLiveQuery(
    async () => {
      const all = await db.groups.orderBy('sortOrder').toArray();
      return all;
    },
    [syncVersion],
    [] as ClipGroup[]
  );

  return {
    clips: clips ?? [],
    groups: groups ?? [],
  };
}

export function useExtensionSettings() {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let mounted = true;
    getSettings().then((s) => {
      if (mounted) {
        setSettings(s);
        setLoaded(true);
      }
    });

    const listener = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string
    ) => {
      if (areaName === 'local' && changes[SETTINGS_STORAGE_KEY]?.newValue) {
        setSettings({
          ...DEFAULT_SETTINGS,
          ...changes[SETTINGS_STORAGE_KEY].newValue,
        });
      }
    };

    if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      chrome.storage.onChanged.addListener(listener);
    }
    return () => {
      mounted = false;
      if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
        chrome.storage.onChanged.removeListener(listener);
      }
    };
  }, []);

  // Apply theme to <html>
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const isDark =
        settings.theme === 'dark' || (settings.theme === 'system' && media.matches);
      root.classList.toggle('dark', isDark);
    };

    applyTheme();
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [settings.theme]);

  const saveSettings = useCallback(async (patch: Partial<ExtensionSettings>) => {
    const next = await updateSettings(patch);
    setSettings(next);
    return next;
  }, []);

  return { settings, saveSettings, loaded };
}
