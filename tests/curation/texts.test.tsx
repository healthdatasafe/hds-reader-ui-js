import { describe, it, expect, afterEach } from 'vitest';
import { act } from 'react';
import { settings } from 'hds-lib';
import { READER_UI_TEXTS, readerUiText } from '../../src/texts';
import { ReaderUiProvider, storageKeysFor, DEFAULT_STORAGE_KEYS } from '../../src/config';
import { ToneLegend } from '../../src/curation/tones';
import { render } from '../render';

afterEach(() => { settings.setPreferredLocales(['en']); });

describe('texts', () => {
  it('ship every text in English and in French', () => {
    for (const [key, text] of Object.entries(READER_UI_TEXTS)) {
      expect(text.en, key).not.toBe('');
      expect(text.fr, key).not.toBe('');
    }
  });
  it('follow hds-lib\'s preferred language and fill their values', () => {
    settings.setPreferredLocales(['fr']);
    expect(readerUiText('reader.rowDay', { n: 2 })).toBe('Jour ligne 2 :');
    settings.setPreferredLocales(['en']);
    expect(readerUiText('reader.rowDay', { n: 2 })).toBe('Row 2 day:');
  });
  it('take the host\'s wording first, one text or one per language', () => {
    expect(readerUiText('workspace.layout', undefined, { 'workspace.layout': 'Arrangement' })).toBe('Arrangement');
    settings.setPreferredLocales(['fr']);
    expect(readerUiText('reader.rowDayEdit', { n: 3 }, { 'reader.rowDayEdit': { en: 'Row {{n}}', fr: 'Ligne {{n}}' } })).toBe('Ligne 3');
  });
  it('are resolved at render time: a language changed with settings.setPreferredLocales shows on the next render', () => {
    settings.setPreferredLocales(['en']);
    const view = render(<ToneLegend />);
    expect(view.container.textContent).toContain('To check');
    act(() => { settings.setPreferredLocales(['fr']); });
    expect(view.container.textContent).toContain('À vérifier');
    view.unmount();
  });
  it('are replaced by a provider\'s strings', () => {
    const view = render(<ReaderUiProvider strings={{ 'workspace.tones.check': 'Look again' }}><ToneLegend /></ReaderUiProvider>);
    expect(view.container.textContent).toContain('Look again');
    view.unmount();
  });
});

describe('storage keys', () => {
  it('are the first host\'s by default, so nothing kept on a device is lost', () => {
    expect(DEFAULT_STORAGE_KEYS).toEqual({ layout: 'monitor-chart-layout', sizes: 'monitor-chart-sizes', intensity: 'curation-overlay-intensity' });
    expect(storageKeysFor()).toEqual(DEFAULT_STORAGE_KEYS);
  });
  it('follow a host\'s prefix, a key given by name winning', () => {
    expect(storageKeysFor('trainer-', { intensity: 'x' })).toEqual({ layout: 'trainer-chart-layout', sizes: 'trainer-chart-sizes', intensity: 'x' });
  });
});
