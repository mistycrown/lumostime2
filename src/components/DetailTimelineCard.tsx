/**
 * @file DetailTimelineCard.tsx
 * @updated 2026-11-19: Persists manual calendar modes per detail entity and removes image-count switching.
 * @updated 2026-11-09: Places the detail month calendar and summaries left of the record timeline on wide screens.
 * @updated 2026-11-01: Uses white dates on keyword-colored cells while keeping uncolored and sticker dates gray.
 * @updated 2026-11-01: Softens keyword calendar segments and legend swatches with a shared 35% white overlay.
 * @updated 2026-10-11: Adds collapsible linked reviews with ten-card batches and resets pagination when the entity or period changes.
 * @updated 2026-10-11: Uses the Lucide Orbit icon for node identity in timeline metadata.
 * @updated 2026-10-07: Renders linked daily-review answers as independent cards above the Log history and keeps Log rows keyboard-accessible without nested buttons.
 * @updated 2026-10-06: Renders node links, current-node highlights and saved-note suggestions.
 * @updated 2026-10-02: Replaces keyword calendar colors with linked tag stickers when enabled, retaining color fallback and date navigation.
 * @updated 2026-10-02: Centers only the day's first available sticker at full cell size and overlays the date in the bottom-right corner.
 * @updated 2026-10-02: Matches keyword calendar empty cells and date colors to the theme-aware heatmap treatment.
 * @updated 2026-10-02: Uses neutral gray dates in keyword/sticker calendars while retaining theme colors in heatmaps.
 * @input Filtered logs, display date, entity info
 * @output Timeline UI with detail-page month heatmap duration captions, stats, history, and shared custom timeline styling with per-day rail termination, English day-total duration labels, plus month-based quick navigation in all-record mode
 * @pos Component (Shared Detail View UI)
 * @updated 2026-09-07: Renders Activity attributes directly below each timeline note across detail, tag, and filter views.
 * @updated 2026-09-03: Includes selected keyword-source Activity attribute options in keyword calendar matching.
 * @updated 2026-07-21: Added dark-mode heatmap surface hooks and a readable neutral duration scale.
 * @updated 2026-05-14: Detail timelines now resolve `◬ Collection` membership for each log and pass those names into both the default metadata row and custom metadata renderers shared by detail pages.
 * @updated 2026-05-10: Added compact `4H5M`-style duration captions beneath day numbers in the detail-page month heatmap only, with automatic white-text switching on darker heatmap cells.
 * @updated 2026-04-16: Added English `h`/`m` formatting for detail-page day-total duration labels.
 * @description 详情页面共享的时间线卡片组件，包括月历热图、统计信息、历史记录列表，以及与主时间线同步且在每个分组末端及时收线的自定义轨道样式；每日总时长支持按中文显示为“X小时Y分钟”
 * @updated 2026-04-15: 每日时间线总和超过 60 分钟时改为显示“X小时Y分钟”，整小时仅显示“X小时”
 * 
 * ⚠️ Once I am updated, be sure to update my header comment and the folder's md.
 * @updated 2026-08-09: Planned timeline blocks are excluded from detail-page statistics while remaining visible in timelines.
 * @updated 2026-08-09: Month-view groups now use only countable dates from the selected month, removing cross-month and planned-only headings.
 * @updated 2026-09-12: Renders Routine checklist notes as visual checklist rows in detail timelines.
 * @updated 2026-09-15: Added contextual guidance for activity timeline calendar display modes.
 * @updated 2026-09-15: Positioned the activity calendar hint before the mode switcher and restored its dark-red treatment.
 */
import React, { useMemo } from 'react';
import { ActivityAttributeDefinition, ActivityKeyword, Log, Category } from '../types';
import { Clock, Zap, Heart, MessageCircle, ChevronDown, ChevronLeft, ChevronRight, Grid, Image as ImageIcon, Hash, Orbit } from 'lucide-react';
import { TimelineImage } from './TimelineImage';
import { IconRenderer } from './IconRenderer';
import { useData } from '../contexts/DataContext';
import { useOptionalCategoryScope } from '../contexts/CategoryScopeContext';
import { usePrivacy } from '../contexts/PrivacyContext';
import { useSettings } from '../contexts/SettingsContext';
import { TimelineStyleRail } from './TimelineStyleRail';
import { ActivityAttributeSummary } from './ActivityAttributeSummary';
import { RoutineChecklistPreview } from './RoutineChecklistPreview';
import { FeatureHint } from './FeatureHint';
import { NodeText } from './NodeText';
import { NodeSuggestions } from './NodeSuggestions';
import { GoalLogAssociationChips } from './GoalLogAssociationChips';
import { buildGoalLogAssociations } from '../utils/goalLogAssociations';
import { filterCountableLogs } from '../utils/statLogUtils';
import { isRoutineChecklistMarkdown } from '../utils/routineChecklist';
import {
    buildDetailTimelineGroupedData,
    doesReviewPeriodOverlapMonth,
    DetailTimelineViewMode,
} from '../utils/detailTimelineGrouping';
import { getDefaultKeywordColor, getDetailTimelineKeywords, getDetailTimelineKeywordRecords, getLogMatchedDetailTimelineKeywords } from '../utils/detailTimelineKeywordUtils';
import { getKeywordStickerMap, getTagStickerSets } from '../utils/tagStickerUtils';
import type { NodeReviewKind } from '../utils/nodeUtils';
type ScoreBarColor = {
    bg: string;
    bgStyle?: React.CSSProperties;
    text: string;
    useInlineStyle: boolean;
};

export interface DetailReviewEntry {
    id: string;
    kind: NodeReviewKind;
    startDate: string;
    endDate: string;
    question: string;
    answer: string;
    onOpen?: () => void;
}

const CALENDAR_WEEK_DAYS_MONDAY_FIRST = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
const WEEK_DAYS_SUNDAY_FIRST = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

const handleKeyboardActivation = (
    event: React.KeyboardEvent<HTMLElement>,
    action: () => void
) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    event.stopPropagation();
    action();
};

const REVIEW_KIND_LABEL: Record<NodeReviewKind, string> = { daily: '日报', weekly: '周报', monthly: '月报' };
const REVIEW_BATCH_SIZE = 10;

const formatReviewPeriod = (entry: Pick<DetailReviewEntry, 'kind' | 'startDate' | 'endDate'>): string => {
    if (entry.kind === 'daily') return entry.startDate;
    if (entry.kind === 'monthly') return entry.startDate.slice(0, 7);
    return `${entry.startDate} ~ ${entry.endDate}`;
};

const formatDayTotalDuration = (totalSeconds: number): string => {
    const totalMinutes = Math.floor(totalSeconds / 60);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    if (hours === 0) {
        return `${totalMinutes}分钟`;
    }

    if (minutes === 0) {
        return `${hours}小时`;
    }

    return `${hours}小时${minutes}分钟`;
};

const formatDayTotalDurationShort = (totalSeconds: number): string => {
    const totalMinutes = Math.floor(totalSeconds / 60);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    if (hours === 0) {
        return `${totalMinutes}m`;
    }

    if (minutes === 0) {
        return `${hours}h`;
    }

    return `${hours}h ${minutes}m`;
};

const formatHeatmapDurationCaption = (totalSeconds: number): string => {
    const totalMinutes = Math.floor(totalSeconds / 60);

    if (totalMinutes <= 0) {
        return '';
    }

    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    if (hours === 0) {
        return `${totalMinutes}M`;
    }

    if (minutes === 0) {
        return `${hours}H`;
    }

    return `${hours}H${minutes}M`;
};

const getHeatmapTextStyle = (
    useTheme: boolean,
    opacity?: number
): React.CSSProperties | undefined => {
    if (useTheme && typeof opacity === 'number' && opacity >= 0.7) {
        return { color: '#ffffff' };
    }

    return { color: 'var(--icon-button-icon)' };
};

type CalendarViewMode = 'heatmap' | 'gallery' | 'keywords';

const readCalendarViewMode = (storageKey: string | null): CalendarViewMode | null => {
    if (!storageKey) return null;
    try {
        const mode = window.localStorage.getItem(storageKey);
        return mode === 'heatmap' || mode === 'gallery' || mode === 'keywords' ? mode : null;
    } catch {
        return null;
    }
};

interface DetailTimelineCardProps {
    highlightNodeName?: string;
    // 数据
    filteredLogs: Log[];              // 已过滤的日志（category/activity/scope特定）
    displayDate: Date;                // 当前显示的月份
    onDateChange: (date: Date) => void;

    // 自定义选项
    customScale?: { min: number; max: number }; // 可选的热图刻度
    entityInfo: {                     // 实体信息（用于显示标签）
        id?: string;
        icon?: string;
        name: string;
        type: 'category' | 'activity' | 'scope' | 'filter' | 'node' | 'other';
    };

    // 回调
    onEditLog?: (log: Log) => void;
    reviewEntries?: DetailReviewEntry[];

    // 可选的类别信息（用于显示activity名称）
    categories?: Category[];

    // 自定义元数据渲染（用于显示不同页面特定的标签）
    renderLogMetadata?: (log: Log, context: { collectionNames: string[] }) => React.ReactNode;
    // 默认视图模式 (默认 'month')
    defaultViewMode?: 'month' | 'all';
    
    // 待办列表（用于获取 Cover Image）
    todos?: import('../types').TodoItem[];
    
    // 关键字支持
    keywords?: Array<string | ActivityKeyword>;
    keywordRecords?: ActivityKeyword[];
    keywordAttribute?: ActivityAttributeDefinition;
    tagStickerEnabled?: boolean;
    
    // 专注分数支持
    enableFocusScore?: boolean;

    // 情绪分数支持
    enableMoodScore?: boolean;
    
    // 进度追踪支持（Ink Grid）
    progressTracking?: {
        isProgress: boolean;
        totalAmount: number;
        unitAmount: number;
        completedUnits: number;
    };
}

export const DetailTimelineCard: React.FC<DetailTimelineCardProps> = ({
    filteredLogs,
    displayDate,
    onDateChange,
    customScale,
    entityInfo,
    onEditLog,
    reviewEntries = [],
    categories,
    renderLogMetadata,
    defaultViewMode = 'month',
    todos = [],
    keywords = [],
    keywordRecords,
    keywordAttribute,
    tagStickerEnabled = false,
    enableFocusScore = false,
    enableMoodScore = false,
    progressTracking,
    highlightNodeName
}) => {
    const { collections, collectionEntries, todos: dataTodos = [], todoCategories = [] } = useData();
    const categoryScope = useOptionalCategoryScope();
    const { isPrivacyMode } = usePrivacy();
    const { timelineStyleTheme, timelineStyleConfigs, customStickerSets, customStickers } = useSettings();
    const goalAssociationsByLogId = useMemo(() => buildGoalLogAssociations(filteredLogs, categoryScope?.goalsV2 || [], {
        logs: filteredLogs,
        todos: todos.length > 0 ? todos : dataTodos,
        todoCategories,
        scopes: categoryScope?.scopes || [],
        categories: categories || categoryScope?.categories || []
    }), [categories, categoryScope?.categories, categoryScope?.goalsV2, categoryScope?.scopes, filteredLogs, todoCategories, todos, dataTodos]);
    const activeConfig = timelineStyleConfigs[timelineStyleTheme];
    const [viewMode, setViewMode] = React.useState<DetailTimelineViewMode>(defaultViewMode);
    const [reviewsCollapsed, setReviewsCollapsed] = React.useState(false);
    const [visibleReviewCount, setVisibleReviewCount] = React.useState(REVIEW_BATCH_SIZE);
    const reviewListId = React.useId();
    const calendarStorageKey = entityInfo.id && entityInfo.type !== 'node' && entityInfo.type !== 'other'
        ? `lumostime_detail_calendar_mode:${entityInfo.type}:${entityInfo.id}`
        : null;
    const [calendarPreference, setCalendarPreference] = React.useState(() => ({
        storageKey: calendarStorageKey,
        mode: readCalendarViewMode(calendarStorageKey),
    }));
    if (calendarPreference.storageKey !== calendarStorageKey) {
        setCalendarPreference({ storageKey: calendarStorageKey, mode: readCalendarViewMode(calendarStorageKey) });
    }
    const selectCalendarViewMode = (mode: CalendarViewMode) => {
        setCalendarPreference({ storageKey: calendarStorageKey, mode });
        if (calendarStorageKey) {
            try {
                window.localStorage.setItem(calendarStorageKey, mode);
            } catch {
                // The selection still applies to the open calendar.
            }
        }
    };
    const timelineKeywordRecords = useMemo(
        () => keywordRecords || getDetailTimelineKeywordRecords(keywords),
        [keywordRecords, keywords]
    );
    const tagStickerSets = useMemo(() => entityInfo.type === 'activity' && entityInfo.id ? getTagStickerSets(entityInfo.id, customStickerSets, customStickers) : [], [entityInfo.type, entityInfo.id, customStickerSets, customStickers]);
    const useTagStickers = tagStickerEnabled && tagStickerSets.length > 0;
    const keywordStickerMap = useMemo(() => getKeywordStickerMap(timelineKeywordRecords, tagStickerSets), [timelineKeywordRecords, tagStickerSets]);
    const timelineKeywords = useMemo(
        () => keywordRecords ? keywordRecords.map((keyword) => keyword.label) : getDetailTimelineKeywords(keywords, keywordAttribute),
        [keywordAttribute, keywordRecords, keywords]
    );
    const preferredCalendarMode = calendarPreference.mode ?? (tagStickerEnabled ? 'keywords' : 'heatmap');
    const calendarViewMode = preferredCalendarMode === 'keywords' && timelineKeywords.length === 0
        ? 'heatmap'
        : preferredCalendarMode;
    
    // 用于存储日期对应的 DOM 元素引用
    const dateRefs = React.useRef<Map<number, HTMLDivElement>>(new Map());
    
    // 日期悬浮条相关状态
    const [showDateSidebar, setShowDateSidebar] = React.useState(false);
    const [activeSidebarKey, setActiveSidebarKey] = React.useState<string | null>(null);
    const scrollContainerRef = React.useRef<HTMLElement | null>(null);

    const displayMonth = displayDate.getMonth();
    const displayYear = displayDate.getFullYear();
    const reviewPeriodKey = viewMode === 'month' ? `${displayYear}-${displayMonth}` : 'all';

    React.useEffect(() => {
        setVisibleReviewCount(REVIEW_BATCH_SIZE);
    }, [entityInfo.id, entityInfo.type, reviewPeriodKey]);

    React.useEffect(() => {
        setReviewsCollapsed(false);
    }, [entityInfo.id, entityInfo.type]);

    const logCollectionNames = useMemo(() => {
        const collectionById = new Map(collections.map((collection) => [collection.id, collection]));
        const collectionIdsByLogId = new Map<string, string[]>();

        collectionEntries.forEach((entry) => {
            if (entry.itemType !== 'log') {
                return;
            }

            const current = collectionIdsByLogId.get(entry.itemId) || [];
            current.push(entry.collectionId);
            collectionIdsByLogId.set(entry.itemId, current);
        });

        const namesByLogId = new Map<string, string[]>();
        collectionIdsByLogId.forEach((collectionIds, logId) => {
            const orderedNames = Array.from(new Set(collectionIds))
                .map((collectionId) => collectionById.get(collectionId))
                .filter((collection): collection is NonNullable<typeof collection> => Boolean(collection))
                .map((collection) => collection.name.trim())
                .filter(Boolean);

            if (orderedNames.length > 0) {
                namesByLogId.set(logId, orderedNames);
            }
        });

        return namesByLogId;
    }, [collectionEntries, collections]);

    const getSidebarKey = React.useCallback((timestamp: number) => {
        const date = new Date(timestamp);
        if (viewMode === 'month') {
            return String(date.getDate()).padStart(2, '0');
        }

        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    }, [viewMode]);
    
    // 处理日期点击，滚动到对应的时间轴记录
    const handleDayClick = React.useCallback((date: Date) => {
        const timestamp = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
        const element = dateRefs.current.get(timestamp);
        
        if (element) {
            // 滚动到对应的日期记录，带平滑动画
            element.scrollIntoView({ 
                behavior: 'smooth', 
                block: 'start',
                inline: 'nearest'
            });
        }
    }, []);
    
    // 关键字颜色系统
    const KEYWORD_COLORS = [
        'bg-red-100 text-red-600 border-red-200',
        'bg-cyan-100 text-cyan-600 border-cyan-200',
        'bg-yellow-100 text-yellow-600 border-yellow-200',
        'bg-blue-100 text-blue-600 border-blue-200',
        'bg-orange-100 text-orange-600 border-orange-200',
        'bg-teal-100 text-teal-600 border-teal-200',
        'bg-amber-100 text-amber-600 border-amber-200',
        'bg-indigo-100 text-indigo-600 border-indigo-200',
        'bg-lime-100 text-lime-600 border-lime-200',
        'bg-purple-100 text-purple-600 border-purple-200',
        'bg-green-100 text-green-600 border-green-200',
        'bg-fuchsia-100 text-fuchsia-600 border-fuchsia-200',
        'bg-emerald-100 text-emerald-600 border-emerald-200',
        'bg-pink-100 text-pink-600 border-pink-200',
        'bg-sky-100 text-sky-600 border-sky-200',
        'bg-rose-100 text-rose-600 border-rose-200',
        'bg-violet-100 text-violet-600 border-violet-200',
    ];

    const getKeywordColor = (keyword: string): React.CSSProperties => {
        const record = timelineKeywordRecords.find((item) => item.label === keyword);
        return {
            backgroundColor: record?.color || getDefaultKeywordColor(keyword),
            backgroundImage: 'linear-gradient(rgb(255 255 255 / 35%), rgb(255 255 255 / 35%))',
        };
    };

    // 当月日志
    const countableLogs = useMemo(() => filterCountableLogs(filteredLogs), [filteredLogs]);
    const monthLogs = useMemo(() => filteredLogs.filter(log => {
        const d = new Date(log.startTime);
        return d.getMonth() === displayMonth && d.getFullYear() === displayYear;
    }), [filteredLogs, displayMonth, displayYear]);
    const countableMonthLogs = useMemo(() => countableLogs.filter(log => {
        const d = new Date(log.startTime);
        return d.getMonth() === displayMonth && d.getFullYear() === displayYear;
    }), [countableLogs, displayMonth, displayYear]);

    // 显示日志：根据模式选择
    const logsToDisplay = viewMode === 'month' ? monthLogs : filteredLogs;
    const countableLogsToDisplay = viewMode === 'month' ? countableMonthLogs : countableLogs;
    const reviewsToDisplay = useMemo(() => reviewEntries.filter((entry) => {
        if (viewMode === 'all') return true;
        return doesReviewPeriodOverlapMonth(entry.startDate, entry.endDate, displayYear, displayMonth);
    }), [displayMonth, displayYear, reviewEntries, viewMode]);

    const styledLogIndexMap = useMemo(() => {
        return [...logsToDisplay]
            .sort((first, second) => {
                if (second.startTime !== first.startTime) {
                    return second.startTime - first.startTime;
                }

                return first.id.localeCompare(second.id);
            })
            .reduce((map, log, index) => {
                map.set(log.id, index);
                return map;
            }, new Map<string, number>());
    }, [logsToDisplay]);

    // 总计统计
    const totalSeconds = countableLogs.reduce((acc, curr) => acc + curr.duration, 0);
    const totalHours = Math.floor(totalSeconds / 3600);
    const totalMins = Math.floor((totalSeconds % 3600) / 60);

    // 当月统计
    const monthSeconds = countableMonthLogs.reduce((acc, curr) => acc + curr.duration, 0);
    const monthHours = Math.floor(monthSeconds / 3600);
    const monthMins = Math.floor((monthSeconds % 3600) / 60);

    // 平均时长 (All View)
    const avgDurationMins = countableLogs.length > 0
        ? Math.round(totalSeconds / countableLogs.length / 60)
        : 0;
    const avgDurationH = Math.floor(avgDurationMins / 60);
    const avgDurationM = avgDurationMins % 60;

    // 热图/分组数据
    const groupedData = useMemo(
        () => buildDetailTimelineGroupedData(logsToDisplay, countableLogsToDisplay, viewMode),
        [countableLogsToDisplay, logsToDisplay, viewMode]
    );
    
    // 滚动监听：显示日期悬浮条并更新活跃日期
    React.useEffect(() => {
        // 查找最近的滚动容器（向上遍历 DOM）
        const findScrollContainer = (element: HTMLElement | null): HTMLElement | null => {
            if (!element) return null;
            const style = window.getComputedStyle(element);
            if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
                return element;
            }
            return findScrollContainer(element.parentElement);
        };

        // 使用任意一个 dateRef 来找到滚动容器
        const firstDateElement = Array.from(dateRefs.current.values())[0];
        if (!firstDateElement) return;

        const container = findScrollContainer(firstDateElement);
        if (!container) return;

        scrollContainerRef.current = container;

        const handleScroll = () => {
            const scrollTop = container.scrollTop;
            setShowDateSidebar(scrollTop > 200); // 需要滚动超过 200px 才显示悬浮条

            // 确定当前活跃的日期
            const dayElements = Array.from(dateRefs.current.entries());
            let currentActive: string | null = null;
            let minDistance = Infinity;

            dayElements.forEach(([timestamp, el]) => {
                const rect = el.getBoundingClientRect();
                const distance = Math.abs(rect.top - 100);
                if (distance < minDistance) {
                    minDistance = distance;
                    currentActive = getSidebarKey(timestamp);
                }
            });

            if (currentActive) {
                setActiveSidebarKey(currentActive);
            }
        };

        container.addEventListener('scroll', handleScroll);
        handleScroll();
        return () => container.removeEventListener('scroll', handleScroll);
    }, [getSidebarKey, groupedData.durationMap]);
    
    // 日期/月份点击处理
    const handleSidebarNavigationClick = React.useCallback((timestamp: number) => {
        const element = dateRefs.current.get(timestamp);
        
        if (element) {
            element.scrollIntoView({ 
                behavior: 'smooth', 
                block: 'start',
                inline: 'nearest'
            });
        }
    }, []);

    // 计算日历数据（包含热力图和画廊数据）
    const calendarData = useMemo(() => {
        const map = new Map<number, { duration: number; images: string[]; focusScore?: number }>();
        const daysInMonth = new Date(displayDate.getFullYear(), displayDate.getMonth() + 1, 0).getDate();
        
        // 初始化所有日期
        for (let day = 1; day <= daysInMonth; day++) {
            map.set(day, { duration: 0, images: [] });
        }
        
        // 填充数据
        countableMonthLogs.forEach(log => {
            const d = new Date(log.startTime);
            const day = d.getDate();
            const current = map.get(day)!;
            current.duration += log.duration;
            
            // 收集所有图片（从日记记录中）
            if (log.images && log.images.length > 0) {
                // 将这条记录的所有图片添加到当天的图片列表中
                log.images.forEach(img => {
                    if (!current.images.includes(img)) {
                        current.images.push(img);
                    }
                });
            } else if (log.linkedTodoId && todos && todos.length > 0) {
                // 如果记录没有图片，但关联了待办，尝试获取待办的 Cover Image
                const linkedTodo = todos.find(t => t.id === log.linkedTodoId);
                if (linkedTodo?.coverImage && !current.images.includes(linkedTodo.coverImage)) {
                    current.images.push(linkedTodo.coverImage);
                }
            }
            
            // 累计专注分数
            if (log.focusScore) {
                if (!current.focusScore) {
                    current.focusScore = log.focusScore;
                } else {
                    current.focusScore += log.focusScore;
                }
            }
        });
        
        return map;
    }, [countableMonthLogs, displayDate, todos]);

    const handleMonthChange = (offset: number) => {
        const newDate = new Date(displayDate);
        newDate.setMonth(newDate.getMonth() + offset);
        onDateChange(newDate);
    };

    // 热力图颜色计算函数
    const getHeatmapColor = (duration: number) => {
        if (duration === 0) return { bg: 'bg-stone-50', text: 'text-stone-300', border: '', useTheme: false };
        
        // 计算阈值
        let t1 = 1800; // 30m
        let t2 = 7200; // 2h
        let t3 = 14400; // 4h

        if (customScale && customScale.max > customScale.min) {
            const min = Math.max(0, customScale.min);
            const max = Math.max(min + 60, customScale.max);
            const range = max - min;
            t1 = min + (range * 0.33);
            t2 = min + (range * 0.66);
            t3 = max;
        }

        // 根据时长返回对应透明度，所有有背景色的都使用白色文字
        if (duration >= t3) {
            return { bg: '', text: 'text-white', border: '', useTheme: true, opacity: 0.9 };
        } else if (duration <= t1) {
            return { bg: '', text: 'text-white', border: '', useTheme: true, opacity: 0.2 };
        } else if (duration <= t2) {
            return { bg: '', text: 'text-white', border: '', useTheme: true, opacity: 0.4 };
        } else {
            return { bg: '', text: 'text-white', border: '', useTheme: true, opacity: 0.7 };
        }
    };

    return (
        <div className={`relative ${viewMode === 'month' ? 'xl:grid xl:grid-cols-[minmax(360px,0.9fr)_minmax(0,1.1fr)] xl:items-start xl:gap-x-10' : ''}`}>
            {viewMode === 'month' ? (
                <div className="mb-8 xl:col-start-1 xl:row-start-1">
                    {/* 简洁的日历头部 - 左边月份切换，右边视图切换 */}
                    <div className="flex items-center justify-between mb-4 px-2 xl:max-w-[560px]">
                        {/* 左侧：月份切换 */}
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => handleMonthChange(-1)}
                                aria-label="上个月"
                                className="p-1.5 hover:bg-stone-100/50 rounded-lg transition-colors"
                            >
                                <ChevronLeft size={18} className="text-stone-600" />
                            </button>
                            <span className="text-lg font-bold text-stone-800 font-mono min-w-[100px] text-center">
                                {displayDate.getFullYear()}.{String(displayDate.getMonth() + 1).padStart(2, '0')}
                            </span>
                            <button
                                onClick={() => handleMonthChange(1)}
                                aria-label="下个月"
                                className="p-1.5 hover:bg-stone-100/50 rounded-lg transition-colors"
                            >
                                <ChevronRight size={18} className="text-stone-600" />
                            </button>
                        </div>

                        {/* 右侧：视图切换 */}
                        <div className="flex items-center gap-1.5">
                          {entityInfo.type === 'activity' && (
                            <FeatureHint
                              hintId="tag-detail-timeline-calendar-modes"
                              title="时间线月历图说明"
                              iconSize={13}
                              className="text-red-900/75 hover:text-red-900"
                              message={'时间线月历图有三种模式：\n\n一、热力图\n当日专注记录时间越久，颜色越深。\n\n二、画廊\n读取的当日专注记录中的图片填充日期格子，也会读取记录所关联待办的封面图片填充日期格子。\n\n示例用法：\n饮食日历：在关联了饮食标签的记录中，添加饮食图片即可。\n读书日历：在关联了读书标签的记录中，同时关联至书籍待办，并在书籍待办中设置封面图片，即可生成图书日历。\n\n三、关键字\n读取关键字或作为关键字的属性来渲染颜色，支持多个关键字同时渲染在一个格子内。\n\n示例用法：\n训练部位记录：在运动标签的自定义属性内添加选择题“部位”，并添加腿部、腰腹、手臂等训练部位。在关联到运动的记录中，通过备注或者属性选择记录训练部位，即可生成训练部位记录日历。'}
                            />
                          )}
                          <div className="flex bg-stone-100/50 p-0.5 rounded-lg">
                            <button
                                onClick={() => selectCalendarViewMode('heatmap')}
                                aria-pressed={calendarViewMode === 'heatmap'}
                                className={`p-1.5 rounded-md transition-all ${
                                    calendarViewMode === 'heatmap'
                                        ? 'bg-white text-stone-900 shadow-sm'
                                        : 'text-stone-400 hover:text-stone-600'
                                }`}
                                title="热力图"
                            >
                                <Grid size={14} />
                            </button>
                            <button
                                onClick={() => selectCalendarViewMode('gallery')}
                                aria-pressed={calendarViewMode === 'gallery'}
                                className={`p-1.5 rounded-md transition-all ${
                                    calendarViewMode === 'gallery'
                                        ? 'bg-white text-stone-900 shadow-sm'
                                        : 'text-stone-400 hover:text-stone-600'
                                }`}
                                title="画廊"
                            >
                                <ImageIcon size={14} />
                            </button>
                            {timelineKeywords.length > 0 && (
                                <button
                                    onClick={() => selectCalendarViewMode('keywords')}
                                    aria-pressed={calendarViewMode === 'keywords'}
                                    className={`p-1.5 rounded-md transition-all ${
                                        calendarViewMode === 'keywords'
                                            ? 'bg-white text-stone-900 shadow-sm'
                                            : 'text-stone-400 hover:text-stone-600'
                                    }`}
                                    title={useTagStickers ? '标签贴纸' : '关键字'}
                                    aria-label={useTagStickers ? '标签贴纸' : '关键字'}
                                >
                                    <Hash size={14} />
                                </button>
                            )}
                          </div>
                        </div>
                    </div>

                    {/* 日历主体 - 统一的网格布局 */}
                    <div className="mb-6 xl:mb-0 xl:max-w-[560px]">
                        {/* 星期标题 */}
                        <div className="grid grid-cols-7 gap-2 mb-2 px-2">
                            {CALENDAR_WEEK_DAYS_MONDAY_FIRST.map(day => (
                                <div key={day} className="text-center text-[10px] font-medium text-stone-400">
                                    {day}
                                </div>
                            ))}
                        </div>
                        
                        {/* 日历格子 */}
                        <div className="grid grid-cols-7 gap-2 px-2">
                            {(() => {
                                const year = displayDate.getFullYear();
                                const month = displayDate.getMonth();
                                const firstDay = new Date(year, month, 1);
                                const daysInMonth = new Date(year, month + 1, 0).getDate();
                                // 转换为周一开始：周日(0) => 6，周一(1) => 0
                                const startDay = (firstDay.getDay() + 6) % 7;
                                
                                const cells = [];
                                
                                // 填充前面的空白
                                for (let i = 0; i < startDay; i++) {
                                    cells.push(<div key={`empty-${i}`} />);
                                }
                                
                                // 填充日期
                                for (let day = 1; day <= daysInMonth; day++) {
                                    const data = calendarData.get(day);
                                    const hasData = data && data.duration > 0;
                                    
                                    if (calendarViewMode === 'keywords') {
                                        // 关键字视图
                                        const dayDate = new Date(year, month, day);
                                        const dayLogs = countableMonthLogs.filter(l => {
                                            const d = new Date(l.startTime);
                                            return d.getDate() === day;
                                        }).sort((first, second) => first.startTime - second.startTime);
                                        
                                        // 找到匹配的关键字
                                        const matchedKeywords = new Set<string>();
                                        dayLogs.forEach(log => {
                                            getLogMatchedDetailTimelineKeywords(log, timelineKeywordRecords, keywordAttribute)
                                                .forEach((keyword) => matchedKeywords.add(keyword));
                                        });
                                        const firstStickerKeyword = Array.from(matchedKeywords).find((keyword) => keywordStickerMap.has(keyword));
                                        const firstSticker = firstStickerKeyword ? keywordStickerMap.get(firstStickerKeyword) : undefined;
                                        
                                        cells.push(
                                            <div
                                                key={day}
                                                className="aspect-square rounded-lg overflow-hidden relative cursor-pointer"
                                                onClick={() => handleDayClick(new Date(year, month, day))}
                                            >
                                                {matchedKeywords.size === 0 ? (
                                                    // 无匹配关键字：沿用热力图的空日期样式
                                                    <div className="detail-heatmap-cell w-full h-full bg-stone-50 flex items-center justify-center">
                                                        <span className="text-sm font-medium leading-none" style={{ color: '#a8a29e' }}>{day}</span>
                                                    </div>
                                                ) : useTagStickers && firstSticker ? (
                                                    <div className="detail-heatmap-cell relative flex h-full w-full items-center justify-center bg-stone-50 p-0.5" title={Array.from(matchedKeywords).join('、')}>
                                                        <IconRenderer icon={`image:${firstSticker.path}`} size="100%" alt={firstStickerKeyword} />
                                                        <span className="pointer-events-none absolute bottom-1 right-1 z-10 text-[8px] font-medium leading-none" style={{ color: '#a8a29e' }}>{day}</span>
                                                    </div>
                                                ) : (
                                                    // 有匹配关键字：分割颜色
                                                    <div className="w-full h-full flex">
                                                        {Array.from(matchedKeywords).map(kw => (
                                                            <div
                                                                key={kw}
                                                                className="h-full flex-1"
                                                                style={getKeywordColor(kw)}
                                                            />
                                                        ))}
                                                        <span className="absolute inset-0 flex items-center justify-center text-sm font-medium" style={{ color: '#ffffff' }}>
                                                            {day}
                                                        </span>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    } else if (calendarViewMode === 'gallery') {
                                        // 画廊视图
                                        const images = data?.images || [];
                                        const firstImage = images.length > 0 ? images[0] : null;
                                        
                                        cells.push(
                                            <div
                                                key={day}
                                                className="aspect-square rounded-lg overflow-hidden relative group cursor-pointer"
                                                onClick={() => handleDayClick(new Date(year, month, day))}
                                            >
                                                {firstImage ? (
                                                    // 有图片：显示第一张图片，日期居中
                                                    <div className="w-full h-full relative">
                                                        <TimelineImage 
                                                            filename={firstImage} 
                                                            className="w-full h-full object-cover"
                                                            useThumbnail={true}
                                                        />
                                                        <span className="absolute inset-0 flex items-center justify-center text-white text-sm font-medium drop-shadow-lg">
                                                            {day}
                                                        </span>
                                                    </div>
                                                ) : hasData ? (
                                                    // 有数据但没图片：显示浅色背景
                                                    <div className="w-full h-full bg-stone-100 flex items-center justify-center">
                                                        <span className="text-sm font-medium text-stone-600">{day}</span>
                                                    </div>
                                                ) : (
                                                    // 无数据：显示空白
                                                    <div className="w-full h-full bg-stone-50 flex items-center justify-center">
                                                        <span className="text-sm font-medium text-stone-300">{day}</span>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    } else {
                                        // 热力图视图
                                        const colors = getHeatmapColor(data?.duration || 0);
                                        const heatmapDurationCaption = formatHeatmapDurationCaption(data?.duration || 0);
                                        const heatmapTextStyle = getHeatmapTextStyle(
                                            colors.useTheme,
                                            'opacity' in colors ? colors.opacity : undefined
                                        );
                                        
                                        cells.push(
                                            <div
                                                key={day}
                                                className={`detail-heatmap-cell aspect-square rounded-lg flex flex-col items-center justify-center transition-colors cursor-pointer ${colors.useTheme ? '' : colors.bg}`}
                                                style={colors.useTheme ? {
                                                    backgroundColor: `color-mix(in srgb, var(--progress-bar-fill) ${colors.opacity * 100}%, transparent)`
                                                } : undefined}
                                                onClick={() => handleDayClick(new Date(year, month, day))}
                                            >
                                                <span
                                                    className={`font-medium leading-none ${heatmapDurationCaption ? 'text-[13px]' : 'text-sm'}`}
                                                    style={heatmapTextStyle}
                                                >
                                                    {day}
                                                </span>
                                                {heatmapDurationCaption && (
                                                    <span
                                                        className="mt-1 text-[8px] font-semibold leading-none tracking-[0.02em]"
                                                        style={heatmapTextStyle}
                                                    >
                                                        {heatmapDurationCaption}
                                                    </span>
                                                )}
                                            </div>
                                        );
                                    }
                                }
                                
                                return cells;
                            })()}
                        </div>
                    </div>

                    {/* 统计信息 - 简洁版本 */}
                    <div className="mt-6 min-w-0 space-y-3 xl:mt-6 xl:max-w-[560px]">
                        {/* Total Time */}
                        <div className="flex items-baseline gap-2">
                            <span className="text-xs font-medium text-stone-400 uppercase tracking-wider">Total</span>
                            <div className="flex-1 border-b border-dotted border-stone-200" />
                            <span className="text-xs font-medium text-stone-400">
                                {totalHours}h {totalMins}m / {monthHours}h {monthMins}m
                            </span>
                        </div>

                        {/* Average Daily */}
                        <div className="flex items-baseline gap-2">
                            <span className="text-xs font-medium text-stone-400 uppercase tracking-wider">Avg</span>
                            <div className="flex-1 border-b border-dotted border-stone-200" />
                            <span className="text-xs font-medium text-stone-400">
                                {(() => {
                                    const totalDays = new Set(countableLogs.map(l => new Date(l.startTime).toDateString())).size;
                                    const avgTotal = totalDays > 0 ? Math.round(totalSeconds / 60 / totalDays) : 0;
                                    const monthDays = new Set(countableMonthLogs.map(l => new Date(l.startTime).toDateString())).size;
                                    const avgMonth = monthDays > 0 ? Math.round(monthSeconds / 60 / monthDays) : 0;
                                    return `${avgTotal}m / ${avgMonth}m`;
                                })()}
                            </span>
                        </div>

                        {/* Focus Score Distribution */}
                        {enableFocusScore && (() => {
                            // 计算当月专注度分布
                            const focusDistribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
                            let totalFocusTime = 0;
                            
                            countableMonthLogs.forEach(log => {
                                if (log.focusScore && log.focusScore >= 1 && log.focusScore <= 5) {
                                    focusDistribution[log.focusScore as 1 | 2 | 3 | 4 | 5] += log.duration;
                                    totalFocusTime += log.duration;
                                }
                            });
                            
                            // 如果有专注度数据，显示分布图
                            if (totalFocusTime > 0) {
                                const percentages = {
                                    1: (focusDistribution[1] / totalFocusTime) * 100,
                                    2: (focusDistribution[2] / totalFocusTime) * 100,
                                    3: (focusDistribution[3] / totalFocusTime) * 100,
                                    4: (focusDistribution[4] / totalFocusTime) * 100,
                                    5: (focusDistribution[5] / totalFocusTime) * 100,
                                };
                                
                                // 检查是否使用主题色（通过检查 CSS 变量是否为默认黑色）
                                const useThemeColor = getComputedStyle(document.documentElement)
                                    .getPropertyValue('--accent-color').trim() !== '#1c1917';
                                
                                // 获取专注度对应的颜色
                                const getFocusColor = (score: number): ScoreBarColor => {
                                    if (useThemeColor) {
                                        // 使用主题色的不同透明度
                                        const opacities = {
                                            1: 0.1,
                                            2: 0.3,
                                            3: 0.5,
                                            4: 0.75,
                                            5: 1.0
                                        };
                                        return {
                                            bg: '',
                                            bgStyle: {
                                                backgroundColor: 'var(--progress-bar-fill)',
                                                opacity: opacities[score as keyof typeof opacities]
                                            },
                                            text: 'text-white',
                                            useInlineStyle: true
                                        };
                                    } else {
                                        // 使用原有的颜色逻辑
                                        const colors = {
                                            1: { bg: 'bg-red-100', text: 'text-red-600' },
                                            2: { bg: 'bg-orange-100', text: 'text-orange-600' },
                                            3: { bg: 'bg-amber-100', text: 'text-amber-600' },
                                            4: { bg: 'bg-lime-100', text: 'text-lime-600' },
                                            5: { bg: 'bg-green-200', text: 'text-green-600' }
                                        };
                                        return {
                                            ...colors[score as keyof typeof colors],
                                            useInlineStyle: false
                                        };
                                    }
                                };
                                
                                return (
                                    <>
                                        {/* Focus 文字行 - 与 Total 和 Average 并列 */}
                                        <div className="flex items-baseline gap-2">
                                            <span className="text-xs font-medium text-stone-400 uppercase tracking-wider">Focus</span>
                                            <div className="flex-1 border-b border-dotted border-stone-200" />
                                            <span className="text-xs font-medium text-stone-400">
                                                {Math.floor(totalFocusTime / 3600)}h {Math.floor((totalFocusTime % 3600) / 60)}m
                                            </span>
                                        </div>
                                        
                                        {/* 条形统计图 - 独立的模块 */}
                                        <div className="flex h-6 rounded-lg overflow-hidden">
                                            {[1, 2, 3, 4, 5].map(score => {
                                                if (percentages[score as keyof typeof percentages] <= 0) return null;
                                                const color = getFocusColor(score);
                                                const percentage = percentages[score as keyof typeof percentages];
                                                
                                                return (
                                                    <div 
                                                        key={score}
                                                        className={`flex items-center justify-center transition-all hover:opacity-80 ${color.useInlineStyle ? '' : color.bg}`}
                                                        style={color.useInlineStyle ? { 
                                                            width: `${percentage}%`,
                                                            ...color.bgStyle
                                                        } : { 
                                                            width: `${percentage}%` 
                                                        }}
                                                        title={`专注度${score}: ${Math.round(percentage)}%`}
                                                    >
                                                        {percentage > 8 && (
                                                            <span className={`text-[10px] font-bold ${color.text}`}>{score}</span>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </>
                                );
                            }
                            return null;
                        })()}

                        {/* Mood Score Distribution */}
                        {enableMoodScore && (() => {
                            // 计算当月情绪分布
                            const moodDistribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
                            let totalMoodTime = 0;
                            
                            countableMonthLogs.forEach(log => {
                                if (log.moodScore && log.moodScore >= 1 && log.moodScore <= 5) {
                                    moodDistribution[log.moodScore as 1 | 2 | 3 | 4 | 5] += log.duration;
                                    totalMoodTime += log.duration;
                                }
                            });
                            
                            // 如果有情绪数据，显示分布图
                            if (totalMoodTime > 0) {
                                const percentages = {
                                    1: (moodDistribution[1] / totalMoodTime) * 100,
                                    2: (moodDistribution[2] / totalMoodTime) * 100,
                                    3: (moodDistribution[3] / totalMoodTime) * 100,
                                    4: (moodDistribution[4] / totalMoodTime) * 100,
                                    5: (moodDistribution[5] / totalMoodTime) * 100,
                                };
                                
                                // 检查是否使用主题色（通过检查 CSS 变量是否为默认黑色）
                                const useThemeColor = getComputedStyle(document.documentElement)
                                    .getPropertyValue('--accent-color').trim() !== '#1c1917';
                                
                                // 获取情绪对应的颜色
                                const getMoodColor = (score: number): ScoreBarColor => {
                                    if (useThemeColor) {
                                        // 使用主题色的不同透明度
                                        const opacities = {
                                            1: 0.1,
                                            2: 0.3,
                                            3: 0.5,
                                            4: 0.75,
                                            5: 1.0
                                        };
                                        return {
                                            bg: '',
                                            bgStyle: {
                                                backgroundColor: 'var(--progress-bar-fill)',
                                                opacity: opacities[score as keyof typeof opacities]
                                            },
                                            text: 'text-white',
                                            useInlineStyle: true
                                        };
                                    } else {
                                        // 使用原有的颜色逻辑
                                        const colors = {
                                            1: { bg: 'bg-red-100', text: 'text-red-600' },
                                            2: { bg: 'bg-orange-100', text: 'text-orange-600' },
                                            3: { bg: 'bg-amber-100', text: 'text-amber-600' },
                                            4: { bg: 'bg-lime-100', text: 'text-lime-600' },
                                            5: { bg: 'bg-green-200', text: 'text-green-600' }
                                        };
                                        return {
                                            ...colors[score as keyof typeof colors],
                                            useInlineStyle: false
                                        };
                                    }
                                };
                                
                                return (
                                    <>
                                        {/* Mood 文字行 - 与 Total 和 Average 并列 */}
                                        <div className="flex items-baseline gap-2">
                                            <span className="text-xs font-medium text-stone-400 uppercase tracking-wider">Mood</span>
                                            <div className="flex-1 border-b border-dotted border-stone-200" />
                                            <span className="text-xs font-medium text-stone-400">
                                                {Math.floor(totalMoodTime / 3600)}h {Math.floor((totalMoodTime % 3600) / 60)}m
                                            </span>
                                        </div>
                                        
                                        {/* 条形统计图 - 独立的模块 */}
                                        <div className="flex h-6 rounded-lg overflow-hidden">
                                            {[1, 2, 3, 4, 5].map(score => {
                                                const percentage = percentages[score as keyof typeof percentages];
                                                if (percentage <= 0) return null;
                                                const color = getMoodColor(score);
                                                // 确保至少显示1%的宽度，让用户能看到
                                                const displayPercentage = Math.max(percentage, 1);
                                                
                                                return (
                                                    <div 
                                                        key={score}
                                                        className={`flex items-center justify-center transition-all hover:opacity-80 ${color.useInlineStyle ? '' : color.bg}`}
                                                        style={color.useInlineStyle ? { 
                                                            width: `${displayPercentage}%`,
                                                            minWidth: '4px',
                                                            ...color.bgStyle
                                                        } : { 
                                                            width: `${displayPercentage}%`,
                                                            minWidth: '4px'
                                                        }}
                                                        title={`情绪${score}: ${percentage.toFixed(1)}% (${Math.floor(moodDistribution[score as keyof typeof moodDistribution] / 60)}分钟)`}
                                                    >
                                                        {percentage > 8 && (
                                                            <span className={`text-[10px] font-bold ${color.text}`}>{score}</span>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </>
                                );
                            }
                            return null;
                        })()}
                    </div>
                    
                    {/* 关键字图例 - 仅在关键字视图时显示 */}
                    {calendarViewMode === 'keywords' && timelineKeywords.length > 0 && (
                        <div className="mt-4 pt-3 border-t border-stone-100 xl:max-w-[560px]">
                            <div className="flex flex-wrap gap-2 justify-center">
                                <div className="flex items-center gap-1.5">
                                    <div className="w-2.5 h-2.5 rounded bg-stone-50"></div>
                                    <span className="text-[10px] text-stone-400">Unmatched</span>
                                </div>
                                {timelineKeywords.map(kw => (
                                    <div key={kw} className="flex items-center gap-1.5">
                                        {useTagStickers && keywordStickerMap.has(kw) ? <IconRenderer icon={`image:${keywordStickerMap.get(kw)!.path}`} size={20} alt={kw} /> : <div className="w-2.5 h-2.5 rounded" style={getKeywordColor(kw)}></div>}
                                        <span className="text-[10px] text-stone-500">{kw}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            ) : (
                // All View Stats (Three Columns)
                <div className="flex items-start justify-around py-4 mb-8">
                    {/* Total Duration */}
                    <div className="flex flex-col items-center gap-2">
                        <span className="text-xs font-bold text-stone-900 tracking-wider">累计投入</span>
                        <div className="flex items-baseline text-stone-800">
                            <span className="text-3xl font-black font-mono tracking-tight">{totalHours}</span>
                            <span className="text-sm font-bold opacity-60 ml-0.5 mr-1 text-stone-400">h</span>
                            <span className="text-xl font-bold font-mono tracking-tight">{totalMins}</span>
                            <span className="text-xs font-bold opacity-60 ml-0.5 text-stone-400">m</span>
                        </div>
                    </div>

                    {/* Divider */}
                    <div className="w-px h-10 bg-stone-200/50 mt-1"></div>

                    {/* Count */}
                    <div className="flex flex-col items-center gap-2">
                        <span className="text-xs font-bold text-stone-900 tracking-wider">累计次数</span>
                        <div className="flex items-baseline text-stone-800">
                            <span className="text-3xl font-black font-mono tracking-tight">{countableLogs.length}</span>
                        </div>
                    </div>

                    {/* Divider */}
                    <div className="w-px h-10 bg-stone-200/50 mt-1"></div>

                    {/* Avg Duration */}
                    <div className="flex flex-col items-center gap-2">
                        <span className="text-xs font-bold text-stone-900 tracking-wider">平均时长</span>
                        <div className="flex items-baseline text-stone-800">
                            {avgDurationH > 0 ? (
                                <>
                                    <span className="text-3xl font-black font-mono tracking-tight">{avgDurationH}</span>
                                    <span className="text-sm font-bold opacity-60 ml-0.5 mr-1 text-stone-400">h</span>
                                    {avgDurationM > 0 && (
                                        <>
                                            <span className="text-xl font-bold font-mono tracking-tight">{avgDurationM}</span>
                                            <span className="text-xs font-bold opacity-60 ml-0.5 text-stone-400">m</span>
                                        </>
                                    )}
                                </>
                            ) : (
                                <>
                                    <span className="text-3xl font-black font-mono tracking-tight">{avgDurationM}</span>
                                    <span className="text-sm font-bold opacity-60 ml-0.5 text-stone-400">m</span>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Ink Grid Progress Visualization */}
            {progressTracking?.isProgress && 
             progressTracking.totalAmount > 0 && 
             progressTracking.unitAmount > 0 && 
             viewMode === 'month' && (
              <div className="mb-8">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-stone-400 uppercase tracking-widest">Progress Grid</span>
                  <span className="text-xs text-stone-500 font-mono">
                    {progressTracking.completedUnits} / {progressTracking.totalAmount}
                  </span>
                </div>
                
                {/* Grid Container with max size constraint */}
                <div className="grid gap-1.5" style={{
                  gridTemplateColumns: 'repeat(auto-fill, minmax(20px, 1fr))',
                  maxWidth: '100%'
                }}>
                  {(() => {
                    const totalSquares = Math.ceil(progressTracking.totalAmount / progressTracking.unitAmount);
                    const renderSquares = totalSquares > 3000 ? 3000 : totalSquares;
                    
                    return Array.from({ length: renderSquares }).map((_, i) => {
                      const squareStart = i * progressTracking.unitAmount;
                      const squareEnd = (i + 1) * progressTracking.unitAmount;
                      
                      // Case A: Completed square (fully filled)
                      if (progressTracking.completedUnits >= squareEnd) {
                        return (
                          <div
                            key={i}
                            className="aspect-square rounded-sm transition-all duration-300"
                            style={{ 
                              backgroundColor: 'var(--progress-bar-fill)',
                              opacity: 1,
                              maxWidth: '32px',
                              maxHeight: '32px'
                            }}
                            title={`${squareStart}-${squareEnd}: Completed`}
                          />
                        );
                      }
                      
                      // Case B: Active square (partially filled with watercolor effect)
                      if (progressTracking.completedUnits > squareStart && progressTracking.completedUnits < squareEnd) {
                        const remainder = progressTracking.completedUnits % progressTracking.unitAmount;
                        const rawOpacity = remainder / progressTracking.unitAmount;
                        const finalOpacity = Math.max(0.15, rawOpacity);
                        
                        return (
                          <div
                            key={i}
                            className="aspect-square rounded-sm transition-all duration-300"
                            style={{ 
                              backgroundColor: 'var(--progress-bar-fill)',
                              opacity: finalOpacity,
                              maxWidth: '32px',
                              maxHeight: '32px'
                            }}
                            title={`${squareStart}-${squareEnd}: ${Math.round(rawOpacity * 100)}% (${remainder}/${progressTracking.unitAmount})`}
                          />
                        );
                      }
                      
                      // Case C: Empty square (outline only)
                      return (
                        <div
                          key={i}
                          className="aspect-square rounded-sm border border-stone-300 bg-transparent transition-all duration-300"
                          style={{
                            maxWidth: '32px',
                            maxHeight: '32px'
                          }}
                          title={`${squareStart}-${squareEnd}: Not started`}
                        />
                      );
                    });
                  })()}
                </div>
                
                {(() => {
                  const totalSquares = Math.ceil(progressTracking.totalAmount / progressTracking.unitAmount);
                  return totalSquares > 3000 && (
                    <p className="text-[10px] text-stone-400 text-center mt-2">
                      Showing first 3000 of {totalSquares} squares
                    </p>
                  );
                })()}
              </div>
            )}

            {reviewsToDisplay.length > 0 && (
                <section aria-label="关联回顾" className="mb-8 space-y-3">
                    <div className="flex items-center gap-2">
                        <Clock size={14} className="text-stone-400" />
                        <h2 className="text-xs font-bold uppercase tracking-widest text-stone-400">关联回顾</h2>
                        <span className="font-mono text-[10px] text-stone-300">{reviewsToDisplay.length}</span>
                        <button
                            type="button"
                            aria-label={reviewsCollapsed ? '展开关联回顾' : '收起关联回顾'}
                            aria-expanded={!reviewsCollapsed}
                            aria-controls={reviewListId}
                            onClick={() => {
                                setReviewsCollapsed((collapsed) => !collapsed);
                                setVisibleReviewCount(REVIEW_BATCH_SIZE);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-2 text-xs text-stone-400 hover:text-stone-700"
                        >
                            <ChevronDown size={14} aria-hidden="true" className={`transition-transform ${reviewsCollapsed ? '-rotate-90' : ''}`} />
                            {reviewsCollapsed ? '展开' : '收起'}
                        </button>
                    </div>
                    {!reviewsCollapsed && <div id={reviewListId} className="space-y-3">
                      <div className="grid gap-3 md:grid-cols-2">
                        {reviewsToDisplay.slice(0, visibleReviewCount).map((entry) => {
                            const entryDate = new Date(`${entry.startDate}T12:00:00`);
                            const dateLabel = Number.isNaN(entryDate.getTime())
                                ? entry.startDate
                                : entryDate.toLocaleDateString('zh-CN');
                            const openReview = entry.onOpen || (() => undefined);

                            return (
                                <article
                                    key={entry.id}
                                    tabIndex={0}
                                    role="button"
                                    aria-label={`打开${REVIEW_KIND_LABEL[entry.kind]}：${formatReviewPeriod(entry)}`}
                                    onClick={openReview}
                                    onKeyDown={(event) => handleKeyboardActivation(event, openReview)}
                                    className="group rounded-xl border border-stone-200/80 bg-white/70 p-4 text-left shadow-sm transition-colors hover:border-stone-300 hover:bg-stone-50/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-400"
                                >
                                    <div className="mb-2 flex items-center justify-between gap-3">
                                        <span className="font-mono text-xs text-stone-400">{entry.kind === 'daily' ? dateLabel : formatReviewPeriod(entry)}</span>
                                        <span className="text-[10px] uppercase tracking-wider text-stone-400">{REVIEW_KIND_LABEL[entry.kind]}</span>
                                    </div>
                                    <h3 className="mb-1 text-sm font-semibold leading-6 text-stone-900">{entry.question}</h3>
                                    <p className="whitespace-pre-wrap break-words text-sm font-light leading-7 text-stone-600">
                                        <NodeText text={entry.answer} highlightName={highlightNodeName} />
                                    </p>
                                </article>
                            );
                        })}
                      </div>
                      {visibleReviewCount < reviewsToDisplay.length && (
                          <button
                              type="button"
                              onClick={() => setVisibleReviewCount((count) => count + REVIEW_BATCH_SIZE)}
                              className="flex w-full items-center justify-center gap-1 py-3 text-xs text-stone-500 hover:text-stone-900"
                          >
                              查看更多
                              <ChevronDown size={14} aria-hidden="true" />
                          </button>
                      )}
                    </div>}
                </section>
            )}

            {/* History List */}
            <div className={`space-y-8 ${viewMode === 'month' ? 'xl:col-start-2 xl:row-start-1' : ''}`}>
                <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                        <Clock size={14} className="text-stone-400" />
                        <span className="text-xs font-bold text-stone-400 uppercase tracking-widest">
                            {viewMode === 'month'
                                ? `History (${displayMonth + 1}/${displayYear})`
                                : `History (All)`
                            }
                        </span>
                    </div>

                    {/* Toggle Button */}
                    <div className="flex bg-stone-100/50 p-0.5 rounded-lg">
                        <button
                            onClick={() => setViewMode('all')}
                            className={`px-3 py-1 text-[10px] font-bold rounded-md transition-all ${viewMode === 'all'
                                ? 'bg-white text-stone-900 shadow-sm'
                                : 'text-stone-400 hover:text-stone-600'
                                }`}
                        >
                            全部
                        </button>
                        <button
                            onClick={() => setViewMode('month')}
                            className={`px-3 py-1 text-[10px] font-bold rounded-md transition-all ${viewMode === 'month'
                                ? 'bg-white text-stone-900 shadow-sm'
                                : 'text-stone-400 hover:text-stone-600'
                                }`}
                        >
                            {displayMonth + 1}月
                        </button>
                    </div>
                </div>

                {groupedData.durationMap.size === 0 ? (
                    <div className="text-center py-10 text-stone-400 text-sm italic border border-dashed border-stone-200 rounded-2xl">
                        {viewMode === 'month' ? 'No activity recorded in this month.' : 'No activity recorded.'}
                    </div>
                ) : (
                    Array.from(groupedData.durationMap.keys()).sort((a: number, b: number) => b - a).map((timestamp: number) => {
                        const daySeconds = groupedData.durationMap.get(timestamp) || 0;
                        const dayLogsFiltered = groupedData.logsMap.get(timestamp) || [];
                        const date = new Date(timestamp);
                        const month = date.getMonth() + 1;
                        const day = date.getDate();
                        const weekDay = WEEK_DAYS_SUNDAY_FIRST[date.getDay()];

                        return (
                            <div 
                                key={timestamp} 
                                className="flex flex-col gap-3 group"
                                ref={(el) => {
                                    if (el) {
                                        dateRefs.current.set(timestamp, el);
                                    } else {
                                        dateRefs.current.delete(timestamp);
                                    }
                                }}
                            >
                                <div className="flex justify-between items-end border-b border-stone-100 pb-2">
                                    <div className="flex items-baseline gap-2">
                                        <span className="text-lg font-bold text-stone-800 font-mono">
                                            {String(month).padStart(2, '0')}/{String(day).padStart(2, '0')}
                                        </span>
                                        <span className="text-xs font-medium text-stone-400">{weekDay}</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="font-bold text-stone-900 font-mono">{formatDayTotalDurationShort(daySeconds)}</span>
                                    </div>
                                </div>

                                <div className="relative ml-[70px] space-y-6 pb-4">
                                    {timelineStyleTheme === 'default' && (
                                        <div className="absolute left-0 top-0 bottom-0 w-[1px] border-l border-stone-300 pointer-events-none" />
                                    )}

                                    {dayLogsFiltered.sort((a, b) => b.startTime - a.startTime).map((log, index, sortedLogs) => {
                                        // 查找对应的category和activity
                                        const category = categories?.find(c => c.id === log.categoryId);
                                        const activity = category?.activities.find(a => a.id === log.activityId);
                                        const collectionNames = logCollectionNames.get(log.id) || [];

                                        const d = new Date(log.startTime);
                                        const timeStr = `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
                                        const durationMins = Math.round(log.duration / 60);
                                        const h = Math.floor(durationMins / 60);
                                        const m = durationMins % 60;
                                        const durStr = h > 0 ? `${h}h ${m}m` : `${m}m`;

                                        return (
                                            <div
                                                key={log.id}
                                                className="relative pl-8 group animate-in slide-in-from-bottom-2 duration-500"
                                            >
                                                {/* Time & Duration - Absolute Left */}
                                                <div className="absolute -left-[60px] top-0 w-[45px] text-right flex flex-col items-end">
                                                    <span className="text-sm font-bold text-stone-800 leading-none font-mono">
                                                        {timeStr}
                                                    </span>
                                                    <span className="text-[10px] font-medium text-stone-400 mt-1">
                                                        {durStr}
                                                    </span>
                                                </div>

                                                <TimelineStyleRail
                                                    theme={timelineStyleTheme}
                                                    config={activeConfig}
                                                    index={styledLogIndexMap.get(log.id) ?? 0}
                                                    showLine={true}
                                                    extendLinePastContainer={index < sortedLogs.length - 1}
                                                />

                                                <div
                                                    role="button"
                                                    tabIndex={0}
                                                    aria-label={`打开记录：${activity?.name || category?.name || 'Unknown Activity'}`}
                                                    className="cursor-pointer rounded-xl hover:bg-stone-50/80 transition-colors px-2 pb-2 -ml-2"
                                                    onClick={() => onEditLog?.(log)}
                                                    onKeyDown={(event) => handleKeyboardActivation(event, () => onEditLog?.(log))}
                                                >
                                                    <div className="flex items-center gap-2 mb-1">
                                                        <span className="text-lg font-bold text-stone-900 leading-tight">
                                                            {activity?.name || category?.name || 'Unknown Activity'}
                                                        </span>

                                                        {/* Reactions */}
                                                        {log.reactions && log.reactions.length > 0 && (
                                                            <div className="flex items-center -space-x-1 ml-0.5">
                                                                {Array.from(new Set(log.reactions)).map((emoji, idx) => (
                                                                    <span key={idx} className="text-sm scale-90">
                                                                        <IconRenderer icon={emoji} />
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        )}
                                                        <div className="flex items-center gap-2">
                                                            {log.focusScore && log.focusScore > 0 && (
                                                                <span className="text-sm font-bold text-stone-400 font-mono inline-flex items-center gap-0.5">
                                                                    <Zap size={12} fill="currentColor" strokeWidth={0} className="align-middle" />
                                                                    <span className="align-middle">{log.focusScore}</span>
                                                                </span>
                                                            )}
                                                            {log.moodScore && log.moodScore > 0 && (
                                                                <span className="text-sm font-bold text-stone-400 font-mono inline-flex items-center gap-0.5">
                                                                    <Heart size={12} fill="currentColor" strokeWidth={0} className="align-middle" />
                                                                    <span className="align-middle">{log.moodScore}</span>
                                                                </span>
                                                            )}
                                                            {log.comments && log.comments.length > 0 && (
                                                                <span className="text-xs font-bold text-stone-400 font-mono flex items-center gap-0.5">
                                                                    <MessageCircle size={10} />
                                                                    {log.comments.length}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                    {log.note && (
                                                        isRoutineChecklistMarkdown(log.note) ? (
                                                            <RoutineChecklistPreview
                                                                markdown={log.note}
                                                                highlightNodeName={highlightNodeName}
                                                                className={`mb-2 text-stone-500 ${isPrivacyMode ? 'blur-sm select-none' : ''}`}
                                                            />
                                                        ) : (
                                                            <p className={`text-sm text-stone-500 font-light leading-relaxed mb-2 whitespace-pre-wrap ${isPrivacyMode ? 'blur-sm select-none' : ''}`}>
                                                                <NodeText text={log.note} highlightName={highlightNodeName} />
                                                            </p>
                                                        )
                                                    )}

                                                    <NodeSuggestions log={log} />
                                                    <ActivityAttributeSummary
                                                        activity={activity}
                                                        values={log.attributeValues}
                                                    />

                                                    {/* 自定义元数据渲染 */}
                                                    {renderLogMetadata ? (
                                                        renderLogMetadata(log, { collectionNames })
                                                    ) : (
                                                        <div className="flex flex-wrap items-center gap-2 mt-1">
                                                            {collectionNames.map((collectionName) => (
                                                                <span key={`${log.id}-collection-${collectionName}`} className="text-[10px] font-medium text-stone-500 border border-stone-200 px-2 py-0.5 rounded flex items-center gap-1 bg-stone-50/30">
                                                                    <span className="font-bold text-stone-400">◬</span>
                                                                    <span>{collectionName}</span>
                                                                </span>
                                                            ))}
                                                            <span className="text-[10px] font-medium text-stone-500 border border-stone-200 px-2 py-0.5 rounded flex items-center gap-1 bg-stone-50/30">
                                                                <span className="font-bold text-stone-400">
                                                                    {entityInfo.type === 'node' ? <Orbit aria-hidden="true" size={11} strokeWidth={1.7} /> : entityInfo.type === 'category' || entityInfo.type === 'activity' ? '#' : '%'}
                                                                </span>
                                                                <IconRenderer icon={entityInfo.icon || ''} uiIcon={category?.uiIcon} className="text-xs" />
                                                                <span>{entityInfo.name}</span>
                                                                {activity && entityInfo.type === 'category' && (
                                                                    <>
                                                                        <span className="mx-1 text-stone-300">/</span>
                                                                        <IconRenderer 
                                                                            icon={activity.icon} 
                                                                            uiIcon={activity.uiIcon}
                                                                            className="text-xs mr-1" 
                                                                        />
                                                                        <span className="text-stone-500">{activity.name}</span>
                                                                    </>
                                                                )}
                                                            </span>
                                                        </div>
                                                    )}
                                                    <GoalLogAssociationChips associations={goalAssociationsByLogId.get(log.id) || []} />

                                                    {/* Images */}
                                                    {log.images && log.images.length > 0 && (
                                                        <div className="flex gap-2 mt-2 mb-1 overflow-x-auto pb-1 no-scrollbar">
                                                            {(log.images.length > 3
                                                                ? log.images.slice(0, 2)
                                                                : log.images
                                                            ).map(img => (
                                                                <TimelineImage key={img} filename={img} className="w-16 h-16 shadow-sm" useThumbnail={true} />
                                                            ))}
                                                            {log.images.length > 3 && (
                                                                <div className="w-16 h-16 rounded-xl bg-stone-100 flex items-center justify-center border border-stone-200 text-stone-400 font-bold text-sm shrink-0">
                                                                    +{log.images.length - 2}
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
            
            {/* 日期/月份悬浮条 - 月视图按日显示，全部视图按月份显示 */}
            {logsToDisplay.length > 0 && (
                <DateNavigationSidebar
                    groupedData={groupedData}
                    viewMode={viewMode}
                    activeKey={activeSidebarKey}
                    onItemClick={handleSidebarNavigationClick}
                    visible={showDateSidebar}
                />
            )}
        </div>
    );
};

// 日期导航悬浮条组件
const DateNavigationSidebar: React.FC<{
    groupedData: { durationMap: Map<number, number>; logsMap: Map<number, Log[]> };
    viewMode: 'month' | 'all';
    activeKey: string | null;
    onItemClick: (timestamp: number) => void;
    visible: boolean;
}> = ({ groupedData, viewMode, activeKey, onItemClick, visible }) => {
    const containerRef = React.useRef<HTMLDivElement>(null);
    
    // 提取导航项：月视图按日，全部视图按年月
    const items = React.useMemo(() => {
        const timestamps = Array.from(groupedData.durationMap.keys()).sort((a, b) => b - a);

        if (viewMode === 'month') {
            return timestamps.map(timestamp => {
                const date = new Date(timestamp);
                const dayLabel = String(date.getDate()).padStart(2, '0');
                return {
                    key: dayLabel,
                    label: dayLabel,
                    timestamp
                };
            });
        }

        const monthItems: Array<{ key: string; label: string; timestamp: number }> = [];
        const seenMonths = new Set<string>();

        timestamps.forEach(timestamp => {
            const date = new Date(timestamp);
            const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
            if (seenMonths.has(monthKey)) {
                return;
            }

            seenMonths.add(monthKey);
            monthItems.push({
                key: monthKey,
                label: String(date.getMonth() + 1).padStart(2, '0'),
                timestamp
            });
        });

        return monthItems;
    }, [groupedData, viewMode]);

    // 自动滚动活跃导航项到视图中心
    React.useEffect(() => {
        if (activeKey && containerRef.current) {
            const activeBtn = Array.from(containerRef.current.children).find(
                child => child instanceof HTMLElement && child.dataset.navKey === activeKey
            );
            if (activeBtn) {
                activeBtn.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }
    }, [activeKey]);

    return (
        <div
            ref={containerRef}
            className={`fixed right-0 top-1/2 -translate-y-1/2 z-50 flex flex-col items-center gap-3 py-4 rounded-l-xl h-[216px] overflow-y-auto no-scrollbar scroll-smooth transition-opacity duration-300 ${visible ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        >
            {items.map(({ key, label, timestamp }) => {
                const isActive = activeKey === key;
                return (
                    <button
                        key={key}
                        data-nav-key={key}
                        onClick={() => onItemClick(timestamp)}
                        className="group relative flex items-center justify-center w-6 h-4 select-none touch-manipulation shrink-0"
                    >
                        <span className={`
               font-serif text-[10px] transition-all duration-300
               ${isActive
                                ? 'text-stone-900 font-bold scale-150 origin-right'
                                : 'text-stone-300 font-medium group-hover:text-stone-500'}
             `}>
                            {label}
                        </span>
                        <div className={`
               absolute -left-1 w-1 h-1 rounded-full bg-stone-900 transition-all duration-300
               ${isActive ? 'opacity-100 scale-100' : 'opacity-0 scale-0'}
             `}></div>
                    </button>
                );
            })}
        </div>
    );
};
