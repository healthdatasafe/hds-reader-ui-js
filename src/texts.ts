import { localizeText, type Localizable } from 'hds-lib';

/**
 * Every text the library shows, in each language it ships (FR and EN mandatory), keyed as its first host keyed them
 * (`workspace.*`, `reader.rowDay*`). The language is hds-lib's preferred locale (`settings.setPreferredLocales`), as for
 * hds-forms-js; a host replaces any wording with `strings` (`ReaderUiProvider`). `{{name}}` is filled from the values.
 */
export const READER_UI_TEXTS = {
  'workspace.layout': { en: 'Layout', fr: 'Disposition' },
  'workspace.layouts.columns': { en: 'Three columns', fr: 'Trois colonnes' },
  'workspace.layouts.pictureTop': { en: 'Photo above the chart, tasks on the right', fr: 'Photo au-dessus du tableau, tâches à droite' },
  'workspace.layouts.documentTop': { en: 'Chart above the photo, tasks on the right', fr: 'Tableau au-dessus de la photo, tâches à droite' },
  'workspace.layouts.workLeft': { en: 'Tasks on the left', fr: 'Tâches à gauche' },
  'workspace.zones.picture': { en: 'Photo', fr: 'Photo' },
  'workspace.zones.work': { en: 'Tasks', fr: 'Tâches' },
  'workspace.zones.document': { en: 'Digital chart', fr: 'Tableau numérique' },
  'workspace.resize.picture': { en: 'Photo width (arrow keys; double-click: default sizes)', fr: 'Largeur de la photo (flèches ; double-clic : tailles par défaut)' },
  'workspace.resize.work': { en: 'Tasks width (arrow keys; double-click: default sizes)', fr: 'Largeur des tâches (flèches ; double-clic : tailles par défaut)' },
  'workspace.resize.rows': { en: 'Height between photo and chart (arrow keys; double-click: default sizes)', fr: 'Hauteur entre photo et tableau (flèches ; double-clic : tailles par défaut)' },
  'workspace.wholePhoto': { en: 'Whole photo', fr: 'Toute la photo' },
  'workspace.markedBox': { en: 'The marked box', fr: 'La case marquée' },
  'workspace.intensity': { en: 'Intensity', fr: 'Intensité' },
  'workspace.tones.legend': { en: 'Box colours', fr: 'Couleurs des cases' },
  'workspace.tones.done': { en: 'Done', fr: 'Validée' },
  'workspace.tones.sure': { en: 'Read with confidence', fr: 'Lecture sûre' },
  'workspace.tones.check': { en: 'To check', fr: 'À vérifier' },
  'workspace.tones.problem': { en: 'To settle', fr: 'À régler' },
  'workspace.tones.selected': { en: 'Selected', fr: 'Sélectionnée' },
  // the picture's toolbar (Easy Monitor: `monitor.viewer.*`, renamed brand-neutral)
  'workspace.viewer.tools': { en: 'Photo tools', fr: 'Outils de la photo' },
  'workspace.viewer.zoomIn': { en: 'Zoom in', fr: 'Agrandir' },
  'workspace.viewer.zoomOut': { en: 'Zoom out', fr: 'Réduire' },
  'reader.rowDay': { en: 'Row {{n}} day:', fr: 'Jour ligne {{n}} :' },
  'reader.rowDayEdit': { en: "Change row {{n}}'s day", fr: 'Changer le jour de la ligne {{n}}' },
  'reader.rowDaySave': { en: 'OK', fr: 'OK' },
  'reader.rowDayConfirm': { en: 'Confirm', fr: 'Confirmer' },
  'reader.rowDayPrinted': { en: 'Printed on the chart: {{printed}}', fr: 'Imprimé sur le tableau : {{printed}}' },
  'reader.rowDayDiscrepancy': { en: 'Read on the chart: {{read}}, you gave: {{given}}', fr: 'Lu sur le tableau : {{read}}, vous avez indiqué : {{given}}' },
  'reader.rowDayDiscrepancyBox': { en: 'Box {{box}}: read on the chart {{read}}, you gave: {{given}}', fr: 'Case {{box}} : lu sur le tableau {{read}}, vous avez indiqué : {{given}}' },
  'reader.rowDayCancel': { en: 'Cancel', fr: 'Annuler' },
  'reader.rowDaySkip': { en: 'Skip', fr: 'Passer' },
  'reader.rowDaySkipped': { en: 'unknown', fr: 'inconnu' },
  'reader.rowDayAuto': { en: '(auto)', fr: '(auto)' },
  'reader.rowDayAutoHelp': { en: 'Deduced from the row above: the day after its last box.', fr: 'Déduit de la ligne au-dessus : le jour après sa dernière case.' },
  'reader.rowDayFuture': { en: 'Deduced from the row above, it would fall on {{date}}, after today: check the day of the rows above.', fr: "Déduite de la ligne au-dessus, elle tomberait le {{date}}, après aujourd'hui : vérifiez le jour des lignes au-dessus." },
  'reader.rowDayUnknown': { en: 'No day deduced: the end of the row above is not certain (its last box, or every box, was not read). Give the day of the marked box.', fr: "Pas de jour déduit : la fin de la ligne au-dessus n'est pas sûre (sa dernière case n'a pas été lue, ou aucune). Indiquez le jour de la case marquée." },
  'reader.rowDayPast': { en: 'With this day the row would run to {{date}}, after today: the reader would refuse it. Check the day (and the year).', fr: "Avec ce jour, la ligne irait jusqu'au {{date}}, après aujourd'hui : le lecteur la refuserait. Vérifiez le jour (et l'année)." },
  'reader.rowDayOverlap': { en: 'With this day the row would overlap its neighbour: the reader would refuse it. Check the day.', fr: 'Avec ce jour, la ligne chevaucherait sa voisine : le lecteur la refuserait. Vérifiez le jour.' }
} as const satisfies Record<string, { en: string; fr: string }>;

export type ReaderUiTextKey = keyof typeof READER_UI_TEXTS;
/** A host's wording: one text for every language, or one per language (`en` required). */
export type ReaderUiStrings = Partial<Record<ReaderUiTextKey, string | Localizable>>;
export type ReaderUiTextValues = Record<string, string | number>;

const fill = (text: string, values?: ReaderUiTextValues) => (values == null ? text : text.replace(/\{\{\s*(\w+)\s*\}\}/g, (all, name: string) => (values[name] != null ? String(values[name]) : all)));

/** A text in hds-lib's preferred language, the host's wording first. */
export function readerUiText (key: ReaderUiTextKey, values?: ReaderUiTextValues, strings?: ReaderUiStrings): string {
  const own = strings?.[key];
  const text = own == null ? localizeText(READER_UI_TEXTS[key]) : typeof own === 'string' ? own : localizeText(own);
  return fill(text, values);
}
