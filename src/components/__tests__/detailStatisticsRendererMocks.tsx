/**
 * @file detailStatisticsRendererMocks.tsx
 * @updated 2026-11-19: Supplies timeline data and image adapters while running the real calendar.
 * @updated 2026-10-26: Supplies empty sticker collections for real tag-detail integration checks.
 * @input Detail renderer tests requiring isolated settings and unrelated panels.
 * @output Offline platform and ancillary UI adapters.
 * @pos Test Support
 * @updated 2026-10-06: Keeps real detail views, buffered scope saving, charts, and card editor under test.
 */
import React from 'react';
import { DEFAULT_TIMELINE_STYLE_CONFIGS } from '../../services/timelineStyleService';

export const useSettings = () => ({ uiIconTheme: 'default', customStickerSets: [], customStickers: [], timelineStyleTheme: 'default', timelineStyleConfigs: DEFAULT_TIMELINE_STYLE_CONFIGS });
export const useNavigation = () => ({ isGoalBatchManaging: false, setIsGoalBatchManaging: () => undefined });
export const useData = () => ({ collections: [], collectionEntries: [] });
export const usePrivacy = () => ({ isPrivacyMode: false });
export const useSponsorshipUnlocked = () => true;
export const useChartPaletteSequences = () => [];
export const useCustomColors = () => [];
export const useGoalStatus = () => ({});
export const TimelineImage = ({ filename }: { filename: string }) => <span data-test-image={filename} />;
export const IconRenderer = ({ icon }: { icon: string }) => <span>{icon}</span>;
export const UIIconSelector = () => null;
export const GoalCard = () => null;
export const MajorGoalCard = () => null;
export const GoalBatchManageView = () => null;
export const NoteTemplateManager = () => null;
export const AssociatedTodoList = () => null;
export const ConfirmModal = () => null;
