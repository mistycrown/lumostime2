/**
 * @file activitySetupIcons.ts
 * @input Canonical UI icon slots and the current verified theme state
 * @output Compact semantic icon entries without credentials or inaccessible theme assets
 * @pos Service (Settings Assistant Skills)
 * @updated 2026-11-08: Reuses 96 canonical number/word mappings and validates dual-icon proposals.
 */
import { RedemptionService } from './redemptionService';
import { ICON_LABELS, getUIIconNumber, uiIconService, type UIIconType } from './uiIconService';

export function validateActivitySetupIcons(icon: unknown, uiIcon: unknown): void {
  if (typeof icon !== 'string' || icon.length > 20 || !/[\p{Extended_Pictographic}\p{Regional_Indicator}]/u.test(icon)
    || /[a-zA-Z<>]/.test(icon) || typeof uiIcon !== 'string' || !uiIcon.startsWith('ui:')
    || !Object.prototype.hasOwnProperty.call(ICON_LABELS, uiIcon.slice(3))) {
    throw new Error('每个对象都需要有效的 emoji 和 uiicon，请从图标目录中选择。');
  }
}

export async function getActivitySetupIconCatalog() {
  const { isVerified: unlocked } = await new RedemptionService().isVerified();
  const theme = unlocked ? uiIconService.getCurrentTheme() : 'default';
  return {
    theme, unlocked,
    descriptionSource: 'canonical_ui_icon_slot_labels',
    entries: (Object.keys(ICON_LABELS) as UIIconType[]).map((type) => ({
      uiIcon: `ui:${type}`,
      word: ICON_LABELS[type],
      ...(unlocked && theme !== 'default' ? { number: getUIIconNumber(type) } : {}),
      emojiSuggestion: uiIconService.convertUIIconToEmoji(`ui:${type}`) === '❓' ? null : uiIconService.convertUIIconToEmoji(`ui:${type}`)
    }))
  };
}
