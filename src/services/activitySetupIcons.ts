/**
 * @file activitySetupIcons.ts
 * @updated 2026-11-18: Exposes individual validations for partial scene icon edits.
 * @updated 2026-11-09: Supplies uiicon semantics only; emoji selection belongs to the model.
 * @input Canonical UI icon slots and the current verified theme state
 * @output Compact semantic icon entries without credentials or inaccessible theme assets
 * @pos Service (Settings Assistant Skills)
 * @updated 2026-11-08: Reuses 96 canonical number/word mappings and validates dual-icon proposals.
 */
import { RedemptionService } from './redemptionService';
import { ICON_LABELS, getUIIconNumber, uiIconService, type UIIconType } from './uiIconService';

export const isActivitySetupEmoji = (icon: unknown): icon is string =>
  typeof icon === 'string' && icon.length <= 20 && /[\p{Extended_Pictographic}\p{Regional_Indicator}]/u.test(icon) && !/[a-zA-Z<>]/.test(icon);
export const isActivitySetupUIIcon = (icon: unknown): icon is string =>
  typeof icon === 'string' && icon.startsWith('ui:') && Object.prototype.hasOwnProperty.call(ICON_LABELS, icon.slice(3));

export function validateActivitySetupIcons(icon: unknown, uiIcon: unknown): void {
  if (!isActivitySetupEmoji(icon) || !isActivitySetupUIIcon(uiIcon)) {
    throw new Error('需要图标的配置项都必须提供有效的 emoji 和 uiicon；emoji 自行选择，uiicon 从图标目录中选择。');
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
      ...(unlocked && theme !== 'default' ? { number: getUIIconNumber(type) } : {})
    }))
  };
}
