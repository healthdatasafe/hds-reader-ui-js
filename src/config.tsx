import { useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { logger as hdsLogger, settings } from 'hds-lib';
import { readerUiText, type ReaderUiStrings, type ReaderUiTextKey, type ReaderUiTextValues } from './texts';
import { sharedContext } from './sharedContext';

/**
 * What a host may set for the whole library, once, around its screens: its logger (default hds-lib's), where things are
 * kept on the device (default: the keys of the library's first host, so nothing kept is lost), its own wording.
 * Without a provider every default applies.
 */

export interface ReaderUiLogger { warn: (...args: unknown[]) => void; info?: (...args: unknown[]) => void; error?: (...args: unknown[]) => void }
/** localStorage keys: the workspace's arrangement and sizes, the picture's overlay intensity. */
export interface ReaderUiStorageKeys { layout: string; sizes: string; intensity: string }
export const DEFAULT_STORAGE_KEYS: ReaderUiStorageKeys = { layout: 'monitor-chart-layout', sizes: 'monitor-chart-sizes', intensity: 'curation-overlay-intensity' };

/** The keys under a host's prefix (`<prefix>chart-layout`, `<prefix>chart-sizes`, `<prefix>overlay-intensity`), else the defaults; `keys` win. */
export function storageKeysFor (prefix?: string, keys: Partial<ReaderUiStorageKeys> = {}): ReaderUiStorageKeys {
  const base = prefix == null ? DEFAULT_STORAGE_KEYS : { layout: `${prefix}chart-layout`, sizes: `${prefix}chart-sizes`, intensity: `${prefix}overlay-intensity` };
  return { ...base, ...keys };
}

export interface ReaderUiConfig {
  logger?: ReaderUiLogger;
  storagePrefix?: string;
  storageKeys?: Partial<ReaderUiStorageKeys>;
  strings?: ReaderUiStrings;
}
export interface ReaderUiSettings { logger: ReaderUiLogger; storageKeys: ReaderUiStorageKeys; strings: ReaderUiStrings }

const DEFAULTS: ReaderUiSettings = { logger: hdsLogger, storageKeys: DEFAULT_STORAGE_KEYS, strings: {} };
const ReaderUiContext = sharedContext<ReaderUiSettings>('ReaderUiContext', DEFAULTS);

export function ReaderUiProvider ({ children, logger, storagePrefix, storageKeys, strings }: ReaderUiConfig & { children: ReactNode }) {
  const layout = storageKeys?.layout;
  const sizes = storageKeys?.sizes;
  const intensity = storageKeys?.intensity;
  const value = useMemo<ReaderUiSettings>(() => ({
    logger: logger ?? hdsLogger,
    storageKeys: storageKeysFor(storagePrefix, { ...(layout == null ? {} : { layout }), ...(sizes == null ? {} : { sizes }), ...(intensity == null ? {} : { intensity }) }),
    strings: strings ?? {}
  }), [logger, storagePrefix, layout, sizes, intensity, strings]);
  return <ReaderUiContext.Provider value={value}>{children}</ReaderUiContext.Provider>;
}

export const useReaderUi = (): ReaderUiSettings => useContext(ReaderUiContext);

/** The library's texts in hds-lib's preferred language, drawn again when it changes. */
export function useReaderUiText (): (key: ReaderUiTextKey, values?: ReaderUiTextValues) => string {
  const { strings } = useReaderUi();
  const [locales, setLocales] = useState(0);
  useEffect(() => settings.onPreferredLocalesChange?.(() => setLocales((n) => n + 1)), []);
  return useCallback((key: ReaderUiTextKey, values?: ReaderUiTextValues) => readerUiText(key, values, strings), [strings, locales]); // eslint-disable-line react-hooks/exhaustive-deps
}
