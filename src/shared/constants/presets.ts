import type {
  CoverThemeId,
  NoteMoodId,
  NoteTone,
  ReactionKind,
} from "@shared/types/club";
export const MOOD_PRESETS: NoteMoodId[] = [
  "surto",
  "riso",
  "lagrima",
  "teoria",
  "citacao",
];
export const TONE_PRESETS: NoteTone[] = [
  "trecho",
  "reflexao",
  "virada",
  "sorriso",
  "tocou_fundo",
];
export const REACTION_PRESETS: ReactionKind[] = [
  "senti_igual",
  "boa_leitura",
  "marquei",
];
export const TROPE_PRESETS = [
  "ideia",
  "personagem",
  "estilo",
  "referência",
  "virada",
];
export const COVER_THEMES: CoverThemeId[] = [
  "sebo_creme",
  "noturno_tinta",
  "risografia_terracota",
  "floresta_classico",
];
