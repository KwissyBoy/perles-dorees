/**
 * Every string of the app lives here.
 *
 * The child-facing screen shows no text at all: these strings are used only
 * for the hidden parent menu, for accessible names (aria-label, read by
 * VoiceOver, never displayed) and, if a parent turns them on, for the
 * column word labels.
 */

export type Lang = 'fr-BE' | 'en';
export const LANGS: readonly Lang[] = ['fr-BE', 'en'];
export const DEFAULT_LANG: Lang = 'fr-BE';

const frBE = {
  appName: 'Perles dorées',
  // accessible names (not displayed)
  aFree: 'Jeu libre',
  aBuild: 'Construire le nombre',
  aRead: 'Lire les perles',
  aSuperpose: 'Superposer les cartes',
  aNew: 'Nouveau nombre',
  aClear: 'Vider le tapis',
  aExchangeUp: 'Échanger dix contre un',
  aSettings: 'Réglages (appui long)',
  aTray: 'Réserve de perles',
  aMat: 'Tapis de travail',
  aRotate: 'Tourner la tablette en mode paysage',
  aCorrect: 'Juste',
  // column words (thousands, hundreds, tens, units → indexed by place)
  placeWords: ['unités', 'dizaines', 'centaines', 'milliers'],
  categoryNames: ['perle', 'barre de dix', 'carré de cent', 'cube de mille'],
  // parent menu
  menuTitle: 'Réglages parent',
  menuIntro: 'Ces réglages sont enregistrés sur cet appareil uniquement. Aucune donnée ne quitte la tablette.',
  close: 'Fermer',
  sectionColours: 'Couleurs',
  colourBackground: 'Fond',
  colourMat: 'Tapis',
  colourText: 'Texte',
  colourBeads: 'Perles',
  customColour: 'Autre couleur…',
  contrastWarning: 'Contraste {pair} trop faible : {ratio}:1 (minimum recommandé 4,5:1).',
  pairTextBackground: 'texte / fond',
  pairTextMat: 'texte / tapis',
  sectionLayout: 'Disposition',
  trayPosition: 'Position de la réserve',
  trayBottom: 'En bas',
  trayLeft: 'À gauche',
  trayRight: 'À droite',
  beadSize: 'Taille des perles',
  sizeSmall: 'Petite',
  sizeMedium: 'Moyenne',
  sizeLarge: 'Grande',
  cardColours: 'Couleurs des cartes',
  cardMontessori: 'Montessori',
  cardMonochrome: 'Une seule couleur',
  columnLabels: 'Étiquettes des colonnes',
  labelsDots: 'Points de couleur',
  labelsWords: 'Mots',
  sectionActivity: 'Activités',
  sound: 'Son de réussite',
  on: 'Activé',
  off: 'Désactivé',
  maxNumber: 'Nombre maximum',
  activitiesEnabled: 'Activités proposées',
  lastActivityNote: 'Au moins une activité doit rester active.',
  language: 'Langue des réglages',
  reset: 'Rétablir les réglages par défaut',
  resetConfirm: 'Rétablir tous les réglages par défaut ?',
  about:
    'Contrôle de l’erreur dans le matériel : pas de score, pas de minuterie, pas de message d’erreur. Un nombre juste n’est valide que sous forme standard (moins de 10 par colonne).',
};

export type Strings = typeof frBE;

const en: Strings = {
  appName: 'Golden Beads',
  aFree: 'Free play',
  aBuild: 'Build the number',
  aRead: 'Read the beads',
  aSuperpose: 'Stack the cards',
  aNew: 'New number',
  aClear: 'Clear the mat',
  aExchangeUp: 'Exchange ten for one',
  aSettings: 'Settings (long press)',
  aTray: 'Bead supply',
  aMat: 'Work mat',
  aRotate: 'Turn the tablet to landscape',
  aCorrect: 'Correct',
  placeWords: ['units', 'tens', 'hundreds', 'thousands'],
  categoryNames: ['unit bead', 'ten bar', 'hundred square', 'thousand cube'],
  menuTitle: 'Parent settings',
  menuIntro: 'Settings are saved on this device only. No data leaves the tablet.',
  close: 'Close',
  sectionColours: 'Colours',
  colourBackground: 'Background',
  colourMat: 'Mat',
  colourText: 'Text',
  colourBeads: 'Beads',
  customColour: 'Other colour…',
  contrastWarning: 'Low {pair} contrast: {ratio}:1 (recommended minimum 4.5:1).',
  pairTextBackground: 'text / background',
  pairTextMat: 'text / mat',
  sectionLayout: 'Layout',
  trayPosition: 'Bead supply position',
  trayBottom: 'Bottom',
  trayLeft: 'Left',
  trayRight: 'Right',
  beadSize: 'Bead size',
  sizeSmall: 'Small',
  sizeMedium: 'Medium',
  sizeLarge: 'Large',
  cardColours: 'Card colours',
  cardMontessori: 'Montessori',
  cardMonochrome: 'Single colour',
  columnLabels: 'Column labels',
  labelsDots: 'Coloured dots',
  labelsWords: 'Words',
  sectionActivity: 'Activities',
  sound: 'Success sound',
  on: 'On',
  off: 'Off',
  maxNumber: 'Largest number',
  activitiesEnabled: 'Activities offered',
  lastActivityNote: 'At least one activity must stay on.',
  language: 'Settings language',
  reset: 'Restore default settings',
  resetConfirm: 'Restore all default settings?',
  about:
    'Control of error is in the material: no score, no timer, no error message. A build only counts in standard form (fewer than 10 in every column).',
};

const TABLE: Record<Lang, Strings> = { 'fr-BE': frBE, en };

export function strings(lang: Lang): Strings {
  return TABLE[lang] ?? TABLE[DEFAULT_LANG];
}

/** Replaces {name} placeholders. */
export function format(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => values[k] ?? `{${k}}`);
}

/** Display names of the languages, in their own language. */
export const LANG_NAMES: Record<Lang, string> = { 'fr-BE': 'Français (Belgique)', en: 'English' };
