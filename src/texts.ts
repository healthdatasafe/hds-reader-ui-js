import { localizeText, type Localizable } from 'hds-lib';

/**
 * Every text the library shows, in each language it ships (FR and EN mandatory; pt-BR from Mater Fecunda, not yet read by a native speaker), keyed as its first host keyed them
 * (`workspace.*`, `reader.rowDay*`). The language is hds-lib's preferred locale (`settings.setPreferredLocales`), as for
 * hds-forms-js; a host replaces any wording with `strings` (`ReaderUiProvider`). `{{name}}` is filled from the values.
 */
export const READER_UI_TEXTS = {
  'workspace.layout': { en: 'Layout', fr: 'Disposition', 'pt-BR': 'Disposição' },
  'workspace.layouts.columns': { en: 'Three columns', fr: 'Trois colonnes', 'pt-BR': 'Três colunas' },
  'workspace.layouts.pictureTop': { en: 'Photo above the chart, tasks on the right', fr: 'Photo au-dessus du tableau, tâches à droite', 'pt-BR': 'Foto acima do gráfico, tarefas à direita' },
  'workspace.layouts.documentTop': { en: 'Chart above the photo, tasks on the right', fr: 'Tableau au-dessus de la photo, tâches à droite', 'pt-BR': 'Gráfico acima da foto, tarefas à direita' },
  'workspace.layouts.workLeft': { en: 'Tasks on the left', fr: 'Tâches à gauche', 'pt-BR': 'Tarefas à esquerda' },
  'workspace.zones.picture': { en: 'Photo', fr: 'Photo', 'pt-BR': 'Foto' },
  'workspace.zones.work': { en: 'Tasks', fr: 'Tâches', 'pt-BR': 'Tarefas' },
  'workspace.zones.document': { en: 'Digital chart', fr: 'Tableau numérique', 'pt-BR': 'Gráfico digital' },
  'workspace.resize.picture': { en: 'Photo width (arrow keys; double-click: default sizes)', fr: 'Largeur de la photo (flèches ; double-clic : tailles par défaut)', 'pt-BR': 'Largura da foto (setas; duplo clique: tamanhos padrão)' },
  'workspace.resize.work': { en: 'Tasks width (arrow keys; double-click: default sizes)', fr: 'Largeur des tâches (flèches ; double-clic : tailles par défaut)', 'pt-BR': 'Largura das tarefas (setas; duplo clique: tamanhos padrão)' },
  'workspace.resize.rows': { en: 'Height between photo and chart (arrow keys; double-click: default sizes)', fr: 'Hauteur entre photo et tableau (flèches ; double-clic : tailles par défaut)', 'pt-BR': 'Altura entre a foto e o gráfico (setas; duplo clique: tamanhos padrão)' },
  'workspace.wholePhoto': { en: 'Whole photo', fr: 'Toute la photo', 'pt-BR': 'Foto inteira' },
  'workspace.markedBox': { en: 'The marked box', fr: 'La case marquée', 'pt-BR': 'O quadro marcado' },
  // 0.5.0: a box on the picture (`PictureSync`)
  'workspace.box': { en: 'Row {{row}}, day {{day}}', fr: 'Ligne {{row}}, jour {{day}}', 'pt-BR': 'Linha {{row}}, dia {{day}}' },
  'workspace.intensity':{ en: 'Intensity', fr: 'Intensité', 'pt-BR': 'Intensidade' },
  'workspace.tones.legend': { en: 'Box colours', fr: 'Couleurs des cases', 'pt-BR': 'Cores dos quadros' },
  'workspace.tones.done': { en: 'Done', fr: 'Validée', 'pt-BR': 'Concluído' },
  'workspace.tones.sure': { en: 'Read with confidence', fr: 'Lecture sûre', 'pt-BR': 'Lido com segurança' },
  'workspace.tones.check': { en: 'To check', fr: 'À vérifier', 'pt-BR': 'A conferir' },
  'workspace.tones.problem': { en: 'To settle', fr: 'À régler', 'pt-BR': 'A resolver' },
  'workspace.tones.selected': { en: 'Selected', fr: 'Sélectionnée', 'pt-BR': 'Selecionado' },
  // why a box is to settle (`reasonOf`, `ReasonBadge`), as hds-forms-js words it (D110)
  'reason.marked-unsure': { en: 'Marked "?"', fr: 'Marqué « ? »', 'pt-BR': 'Marcado "?"' },
  'reason.stamp-differs': { en: 'Sticker and writing differ', fr: 'Timbre et écriture diffèrent', 'pt-BR': 'O selo e a escrita não coincidem' },
  // 0.28.0 (data-model 4.93.0): a box outside the photo (reason `not-visible`), as hds-forms-js 0.96.0 words it
  'reason.not-visible': { en: 'Not visible on the photo', fr: 'Non visible sur la photo', 'pt-BR': 'Não visível na foto' },
  'workspace.notVisible': { en: 'This box is outside the photo: nothing was read for this day. If something is written there on the chart, enter it.', fr: 'Cette case est hors de la photo : rien n’a été lu pour ce jour. Si quelque chose y est écrit sur le tableau, saisissez-le.', 'pt-BR': 'Este quadro está fora da foto: nada foi lido para este dia. Se houver algo escrito nele no gráfico, insira.' },
  // the picture's toolbar (Easy Monitor: `monitor.viewer.*`, renamed brand-neutral)
  'workspace.viewer.tools': { en: 'Photo tools', fr: 'Outils de la photo', 'pt-BR': 'Ferramentas da foto' },
  'workspace.viewer.zoomIn': { en: 'Zoom in', fr: 'Agrandir', 'pt-BR': 'Aproximar' },
  'workspace.viewer.zoomOut': { en: 'Zoom out', fr: 'Réduire', 'pt-BR': 'Afastar' },
  // `PhotoViewer` (from Easy Monitor's `monitor.viewer.*`)
  'workspace.viewer.rotate': { en: 'Turn a quarter', fr: "Tourner d'un quart de tour", 'pt-BR': 'Girar um quarto de volta' },
  'workspace.viewer.reset': { en: 'Back to the original', fr: "Revenir à l'original", 'pt-BR': 'Voltar ao original' },
  // `ChartCheck` (from Easy Monitor's `workspace.*`)
  'workspace.initialFirst': { en: 'Fill the initial data first: the first day of each row places the rest and lets it be deduced. Corrections come next.', fr: "Remplissez d'abord les données initiales : la date du premier jour de chaque ligne permet de placer et de déduire le reste. Les corrections viennent ensuite.", 'pt-BR': 'Preencha primeiro os dados iniciais: a data do primeiro dia de cada linha permite posicionar e deduzir o resto. As correções vêm depois.' },
  'workspace.initialFill': { en: 'Fill the initial data', fr: 'Remplir les données initiales', 'pt-BR': 'Preencher os dados iniciais' },
  'workspace.nextToTreat': { en: 'Next to treat', fr: 'Suivant à traiter', 'pt-BR': 'Próximo a tratar' },
  'workspace.dayLine': { en: 'R{{row}} - D{{day}}', fr: 'L{{row}} - J{{day}}', 'pt-BR': 'L{{row}} - D{{day}}' },
  'workspace.dayUndated': { en: 'day not dated', fr: 'jour non daté', 'pt-BR': 'dia sem data' },
  'workspace.editRowDay': { en: "Change this row's day", fr: 'Changer le jour de cette ligne', 'pt-BR': 'Alterar o dia desta linha' },
  'workspace.save': { en: 'Save', fr: 'Enregistrer', 'pt-BR': 'Salvar' },
  'workspace.validate': { en: 'Validate', fr: 'Valider', 'pt-BR': 'Validar' },
  'workspace.saveReplace': { en: 'Save and replace hers', fr: "Enregistrer et remplacer l'existant", 'pt-BR': 'Salvar e substituir o existente' },
  'workspace.intercourse': { en: 'Intercourse (I) on this day', fr: 'Rapport (I) ce jour-là', 'pt-BR': 'Relação (I) neste dia' },
  'workspace.stamp': { en: 'Sticker', fr: 'Timbre', 'pt-BR': 'Selo' },
  'workspace.noStamp': { en: 'No sticker', fr: 'Pas de timbre', 'pt-BR': 'Sem selo' },
  'workspace.stampDone': { en: 'Sticker validated', fr: 'Timbre validé', 'pt-BR': 'Selo validado' },
  'workspace.stampOpen': { en: 'Sticker to check', fr: 'Timbre à vérifier', 'pt-BR': 'Selo a conferir' },
  // 0.25.0 (B-2026-12-15-3): a row's open stickers checked at once, apart from its codes (D97), as hds-forms-js `ChartReview`
  'workspace.rowStamps_one': { en: 'Check the sticker of {{row}}', fr: 'Vérifier le timbre de la {{row}}', 'pt-BR': 'Conferir o selo da {{row}}' },
  'workspace.rowStamps_other': { en: 'Check the {{count}} stickers of {{row}}', fr: 'Vérifier les {{count}} timbres de la {{row}}', 'pt-BR': 'Conferir os {{count}} selos da {{row}}' },
  'workspace.rowStampsSend_one': { en: 'Send the sticker of {{row}} to {{name}}', fr: 'Envoyer le timbre de la {{row}} à {{name}}', 'pt-BR': 'Enviar o selo da {{row}} para {{name}}' },
  'workspace.rowStampsSend_other': { en: 'Send the {{count}} stickers of {{row}} to {{name}}', fr: 'Envoyer les {{count}} timbres de la {{row}} à {{name}}', 'pt-BR': 'Enviar os {{count}} selos da {{row}} para {{name}}' },
  'workspace.rowStampsCheck': { en: '{{row}}: do these stickers match the chart? This confirms the stickers only, never a day\'s codes. A wrong one: open its day and change it there.', fr: '{{row}} : ces timbres correspondent-ils au tableau ? Cela confirme seulement les timbres, jamais les codes d’un jour. S’il y en a un faux : ouvrez son jour et changez-le.', 'pt-BR': '{{row}}: estes selos batem com o gráfico? Isto confirma somente os selos, nunca os códigos de um dia. Se algum estiver errado: abra o dia dele e altere-o.' },
  'workspace.rowStampsCheckSend': { en: '{{row}}: do these stickers match the chart? This sends the stickers only to {{name}}, never a day\'s codes. A wrong one: open its day and change it there.', fr: '{{row}} : ces timbres correspondent-ils au tableau ? Cela envoie seulement les timbres à {{name}}, jamais les codes d’un jour. S’il y en a un faux : ouvrez son jour et changez-le.', 'pt-BR': '{{row}}: estes selos batem com o gráfico? Isto envia somente os selos para {{name}}, nunca os códigos de um dia. Se algum estiver errado: abra o dia dele e altere-o.' },
  'workspace.rowStampsStrip': { en: 'Stickers read on {{row}}', fr: 'Timbres lus sur la {{row}}', 'pt-BR': 'Selos lidos na {{row}}' },
  'workspace.stampDay': { en: 'Day {{n}}: {{stamp}}', fr: 'Jour {{n}} : {{stamp}}', 'pt-BR': 'Dia {{n}}: {{stamp}}' },
  'workspace.rowStampsYes_one': { en: 'Yes, this sticker', fr: 'Oui, ce timbre', 'pt-BR': 'Sim, este selo' },
  'workspace.rowStampsYes_other': { en: 'Yes, the {{count}} stickers', fr: 'Oui, les {{count}} timbres', 'pt-BR': 'Sim, os {{count}} selos' },
  'workspace.rowStampsYesSend_one': { en: 'Send this sticker to {{name}}', fr: 'Envoyer ce timbre à {{name}}', 'pt-BR': 'Enviar este selo para {{name}}' },
  'workspace.rowStampsYesSend_other': { en: 'Send the {{count}} stickers to {{name}}', fr: 'Envoyer les {{count}} timbres à {{name}}', 'pt-BR': 'Enviar os {{count}} selos para {{name}}' },
  'workspace.clearDay': { en: 'Clear', fr: 'Effacer', 'pt-BR': 'Apagar' },
  'workspace.undoCorrection': { en: 'Undo the correction', fr: 'Annuler la correction', 'pt-BR': 'Desfazer a correção' },
  'workspace.hersDiffers': { en: 'Her records: {{value}}', fr: 'Son dossier : {{value}}', 'pt-BR': 'Registros dela: {{value}}' },
  'workspace.state.same': { en: 'Already in her records, the same', fr: 'Déjà dans le dossier, identique', 'pt-BR': 'Já está nos registros dela, igual' },
  'workspace.state.changed': { en: 'Changed', fr: 'Modifié', 'pt-BR': 'Alterado' },
  'workspace.state.new': { en: 'New', fr: 'Nouveau', 'pt-BR': 'Novo' },
  'workspace.state.done': { en: 'Nothing to do', fr: 'Rien à faire', 'pt-BR': 'Nada a fazer' },
  'reader.rowDay': { en: 'Row {{n}} day:', fr: 'Jour ligne {{n}} :', 'pt-BR': 'Dia da linha {{n}}:' },
  'reader.rowDayBox': { en: 'Row {{n}}, day of box {{box}}:', fr: 'Ligne {{n}}, jour de la case {{box}} :', 'pt-BR': 'Linha {{n}}, dia do quadro {{box}}:' },
  'thread.notRecorded': { en: 'This replay does not hold that answer: nothing was sent, and the replay stays where it was.', fr: 'Ce rejeu ne contient pas cette réponse : rien n’a été envoyé, et le rejeu reste où il était.', 'pt-BR': 'Esta repetição não contém essa resposta: nada foi enviado, e a repetição continua onde estava.' },
  'reader.rowDayBoxDone': { en: 'Row {{n}}, box {{box}}:', fr: 'Ligne {{n}}, case {{box}} :', 'pt-BR': 'Linha {{n}}, quadro {{box}}:' },
  'reader.rowDayEdit': { en: "Change row {{n}}'s day", fr: 'Changer le jour de la ligne {{n}}', 'pt-BR': 'Alterar o dia da linha {{n}}' },
  'reader.rowDaySave': { en: 'OK', fr: 'OK', 'pt-BR': 'OK' },
  'reader.rowDayConfirm': { en: 'Confirm', fr: 'Confirmer', 'pt-BR': 'Confirmar' },
  'reader.rowDayPrinted': { en: 'Printed on the chart: {{printed}}', fr: 'Imprimé sur le tableau : {{printed}}', 'pt-BR': 'Impresso no gráfico: {{printed}}' },
  'reader.rowDayDiscrepancy': { en: 'Read on the chart: {{read}}, you gave: {{given}}', fr: 'Lu sur le tableau : {{read}}, vous avez indiqué : {{given}}', 'pt-BR': 'Lido no gráfico: {{read}}, você informou: {{given}}' },
  'reader.rowDayDiscrepancyBox': { en: 'Box {{box}}: read on the chart {{read}}, you gave: {{given}}', fr: 'Case {{box}} : lu sur le tableau {{read}}, vous avez indiqué : {{given}}', 'pt-BR': 'Quadro {{box}}: lido no gráfico {{read}}, você informou: {{given}}' },
  'reader.rowDayCancel': { en: 'Cancel', fr: 'Annuler', 'pt-BR': 'Cancelar' },
  'reader.rowDaySkip': { en: 'Skip', fr: 'Passer', 'pt-BR': 'Pular' },
  'reader.rowDaySkipped': { en: 'unknown', fr: 'inconnu', 'pt-BR': 'desconhecido' },
  'reader.rowDayAuto': { en: '(auto)', fr: '(auto)', 'pt-BR': '(automático)' },
  'reader.rowDayAutoHelp': { en: 'Deduced from the row above: the day after its last box.', fr: 'Déduit de la ligne au-dessus : le jour après sa dernière case.', 'pt-BR': 'Deduzido da linha acima: o dia seguinte ao seu último quadro.' },
  'reader.rowDayFuture': { en: 'Deduced from the row above, it would fall on {{date}}, after today: check the day of the rows above.', fr: "Déduite de la ligne au-dessus, elle tomberait le {{date}}, après aujourd'hui : vérifiez le jour des lignes au-dessus.", 'pt-BR': 'Deduzido da linha acima, cairia em {{date}}, depois de hoje: confira o dia das linhas acima.' },
  'reader.rowDayUnknown': { en: 'No day deduced: the end of the row above is not certain (its last box, or every box, was not read). Give the day of the marked box.', fr: "Pas de jour déduit : la fin de la ligne au-dessus n'est pas sûre (sa dernière case n'a pas été lue, ou aucune). Indiquez le jour de la case marquée.", 'pt-BR': 'Nenhum dia deduzido: o fim da linha acima não é certo (seu último quadro, ou todos os quadros, não foram lidos). Informe o dia do quadro marcado.' },
  'reader.rowDayPast': { en: 'With this day the row would run to {{date}}, after today: the reader would refuse it. Check the day (and the year).', fr: "Avec ce jour, la ligne irait jusqu'au {{date}}, après aujourd'hui : le lecteur la refuserait. Vérifiez le jour (et l'année).", 'pt-BR': 'Com este dia a linha iria até {{date}}, depois de hoje: o leitor a recusaria. Confira o dia (e o ano).' },
  // 0.21.0 (hds-lib 2.130.0, B-2026-12-02-17): a row may run on past the next row's first days; refused is a row out of order
  'reader.rowDayOverlap': { en: 'With this day the row would start out of order with the row above or below: the reader would refuse it. Check the day.', fr: 'Avec ce jour, la ligne ne commencerait pas dans l’ordre avec la ligne du dessus ou du dessous : le lecteur la refuserait. Vérifiez le jour.', 'pt-BR': 'Com este dia a linha começaria fora de ordem com a linha de cima ou de baixo: o leitor a recusaria. Confira o dia.' },
  'reader.rowDayAbove': { en: 'With this day the row would start on or before the first day of the row above: the reader would refuse it. Check the day.', fr: 'Avec ce jour, la ligne commencerait le premier jour de la ligne du dessus, ou avant : le lecteur la refuserait. Vérifiez le jour.', 'pt-BR': 'Com este dia a linha começaria no primeiro dia da linha de cima, ou antes: o leitor a recusaria. Confira o dia.' },
  'reader.rowDayBelow': { en: 'With this day the row would start on or after the first day of the row below: the reader would refuse it. Check the day.', fr: 'Avec ce jour, la ligne commencerait le premier jour de la ligne du dessous, ou après : le lecteur la refuserait. Vérifiez le jour.', 'pt-BR': 'Com este dia a linha começaria no primeiro dia da linha de baixo, ou depois: o leitor a recusaria. Confira o dia.' },
  // 0.4.0: a row whose day the reader did not keep (hds-lib `gridRows`, `day-not-kept`), and the row below it
  'reader.rowDayNotKept': { en: 'The reader did not keep the day {{day}} you gave: give it again.', fr: "Le lecteur n'a pas gardé le jour indiqué ({{day}}) : indiquez-le à nouveau.", 'pt-BR': 'O leitor não manteve o dia {{day}} que você informou: informe-o novamente.' },
  'reader.rowDayNotKeptNoDay': { en: 'The reader did not keep the day you gave: give it again.', fr: "Le lecteur n'a pas gardé le jour indiqué : indiquez-le à nouveau.", 'pt-BR': 'O leitor não manteve o dia que você informou: informe-o novamente.' },
  'reader.proposedTitle': { en: 'Proposed days, to check before saving:', fr: "Jours proposés, à vérifier avant d'enregistrer :", 'pt-BR': 'Dias propostos, a conferir antes de salvar:' },
  'reader.proposedRow': { en: 'Row {{n}}, box {{box}}: {{date}}', fr: 'Ligne {{n}}, case {{box}} : {{date}}', 'pt-BR': 'Linha {{n}}, quadro {{box}}: {{date}}' },
  'reader.proposedRowNoBox': { en: 'Row {{n}}: {{date}}', fr: 'Ligne {{n}} : {{date}}', 'pt-BR': 'Linha {{n}}: {{date}}' },
  'reader.proposedNoCrop': { en: 'Box not shown: confirm this day on its row above.', fr: 'Case non affichée : confirmez ce jour sur sa ligne ci-dessus.', 'pt-BR': 'Quadro não exibido: confirme este dia na sua linha acima.' },
  'reader.proposedSave_one': { en: 'Save this day', fr: 'Enregistrer ce jour', 'pt-BR': 'Salvar este dia' },
  'reader.proposedSave_other': { en: 'Save these {{count}} days', fr: 'Enregistrer ces {{count}} jours', 'pt-BR': 'Salvar estes {{count}} dias' },
  'reader.rowDayAboveNotKept': { en: 'Date row {{n}} first.', fr: "Datez d'abord la ligne {{n}}.", 'pt-BR': 'Date primeiro a linha {{n}}.' },
  // 0.4.0: the reader's steps while it works (`ReadingSteps`)
  'reader.steps.title': { en: 'Reading steps', fr: 'Étapes de la lecture', 'pt-BR': 'Etapas da leitura' },
  'reader.steps.sent': { en: 'Photo sent to the reader', fr: 'Photo envoyée au lecteur', 'pt-BR': 'Foto enviada ao leitor' },
  'reader.steps.started': { en: 'Reading started', fr: 'Lecture commencée', 'pt-BR': 'Leitura iniciada' },
  'reader.steps.values_one': { en: '{{count}} value proposed', fr: '{{count}} valeur proposée', 'pt-BR': '{{count}} valor proposto' },
  'reader.steps.values_other': { en: '{{count}} values proposed', fr: '{{count}} valeurs proposées', 'pt-BR': '{{count}} valores propostos' },
  'reader.steps.questions_one': { en: '{{count}} question asked', fr: '{{count}} question posée', 'pt-BR': '{{count}} pergunta feita' },
  'reader.steps.questions_other': { en: '{{count}} questions asked', fr: '{{count}} questions posées', 'pt-BR': '{{count}} perguntas feitas' },
  'reader.steps.done': { en: 'Reading done: ready to check', fr: 'Lecture terminée : prête à contrôler', 'pt-BR': 'Leitura concluída: pronta para conferir' },
  'reader.steps.working': { en: 'Reading…', fr: 'Lecture en cours…', 'pt-BR': 'Lendo…' },
  'reader.steps.waiting': { en: 'Waiting for the reader…', fr: 'En attente du lecteur…', 'pt-BR': 'Aguardando o leitor…' }
} as const satisfies Record<string, { en: string; fr: string; 'pt-BR': string }>;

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
