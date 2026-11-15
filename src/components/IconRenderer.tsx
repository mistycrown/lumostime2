/**
 * @file IconRenderer.tsx
 * @updated 2026-10-11: Displays managed theme icons and stickers from their original files.
 * @description 通用图标渲染组件 - 支持双图标系统（emoji + uiIcon）
 * @updated 2026-08-06: Added an explicit UI-icon precedence option for scene time-slot rendering while preserving emoji fallback data.
 * @updated 2026-10-05: Refreshes loaded icons and clears failed-image state on theme or asset changes.
 * @updated 2026-11-15: Renders emoji images through React so activity switches cannot retain stale icons.
 * 
 * 新的双图标系统：
 * - icon: 始终保存 emoji（用于默认主题）
 * - uiIcon: 保存 UI 图标 ID（用于自定义主题）
 * - 根据当前主题自动选择渲染哪个图标
 */

import React, { useState, useEffect } from 'react';
import { uiIconService, UIIconType, useUIIconTheme } from '../services/uiIconService';
import { getDisplayIcon } from '../utils/iconUtils';
import { resolveAssetPath } from '../utils/assetPath';
import { useSettings } from '../contexts/SettingsContext';
import { imageService } from '../services/imageService';

interface IconRendererProps {
    icon: string;                    // Emoji 图标（用于默认主题）
    uiIcon?: string;                 // UI 图标 ID（用于自定义主题，格式：ui:iconType）
    preferUiIcon?: boolean;          // 在当前自定义主题下显式优先使用 UI 图标
    className?: string;              // 额外的 CSS 类名
    size?: number | string;          // 图标大小（像素或 CSS 值）
    alt?: string;                    // 图片的 alt 文本
    fallbackEmoji?: string;          // 如果图片加载失败，使用的降级 Emoji
}

/**
 * 图标渲染组件
 * 
 * 使用示例：
 * ```tsx
 * // 旧数据（只有 icon）
 * <IconRenderer icon="📚" />
 * <IconRenderer icon="ui:book" />
 * 
 * // 新数据（同时有 icon 和 uiIcon）
 * <IconRenderer icon="📚" uiIcon="ui:book" />
 * 
 * // 从对象中传递
 * <IconRenderer icon={category.icon} uiIcon={category.uiIcon} />
 * ```
 */
export const IconRenderer: React.FC<IconRendererProps> = ({
    icon,
    uiIcon,
    preferUiIcon = false,
    className = '',
    size,
    alt,
    fallbackEmoji
}) => {
    // ===== 所有 Hooks 必须在最前面，不能在条件语句中 =====
    const [imageError, setImageError] = useState(false);
    const [hasFallbackAttempted, setHasFallbackAttempted] = useState(false);
    const [resolvedManagedImageSrc, setResolvedManagedImageSrc] = useState<string | null>(null);
    const [failedEmojiSrc, setFailedEmojiSrc] = useState<string | null>(null);
    const { emojiStyle } = useSettings();
    
    const currentTheme = useUIIconTheme();
    
    // 使用工具函数获取应该显示的图标
    const displayIcon = preferUiIcon && uiIcon && currentTheme !== 'default'
        ? uiIcon
        : getDisplayIcon(icon, uiIcon, currentTheme);
    const { isUIIcon, value } = uiIconService.parseIconString(displayIcon);
    const uiIconPaths = isUIIcon
        ? uiIconService.getIconPathWithFallback(value as UIIconType)
        : { primary: '', fallback: '' };
    
    // 当图标变化时，重置错误状态
    React.useEffect(() => {
        setImageError(false);
        setHasFallbackAttempted(false);
    }, [displayIcon, currentTheme, uiIconPaths.primary]);
    
    // 检查是否是自定义图片（格式：image:/path/to/image）
    const isCustomImage = displayIcon.startsWith('image:');
    let customImagePath = isCustomImage ? displayIcon.substring(6) : null; // 移除 "image:" 前缀
    const isManagedImage = !!customImagePath && !customImagePath.startsWith('/');
    
    // 如果路径没有扩展名，优先尝试 .webp
    if (customImagePath && !customImagePath.match(/\.(png|webp|jpg|jpeg|gif|svg)$/i)) {
        customImagePath = `${customImagePath}.webp`;
    }
    const resolvedCustomImagePath = customImagePath && !isManagedImage ? resolveAssetPath(customImagePath) : null;
    
    useEffect(() => {
        let disposed = false;

        if (!isCustomImage || !customImagePath || !isManagedImage) {
            setResolvedManagedImageSrc(null);
            return () => {
                disposed = true;
            };
        }

        imageService.getImageUrl(customImagePath, 'original')
            .then((src) => {
                if (!disposed) {
                    setResolvedManagedImageSrc(src || null);
                }
            })
            .catch((error) => {
                console.error('[IconRenderer] Failed to load managed image icon', error);
                if (!disposed) {
                    setResolvedManagedImageSrc(null);
                }
            });

        return () => {
            disposed = true;
        };
    }, [customImagePath, isCustomImage, isManagedImage]);

    // 4. 渲染 Emoji（原生、Twemoji 或 OpenMoji）
    // 图片加载失败时保留原生 Emoji 作为降级内容。
    const displayEmoji = imageError ? (fallbackEmoji || icon || value) : value;
    
    // 获取 emoji 的 Unicode codepoint（用于 CDN URL）
    const getEmojiCodepoint = (emoji: string): string => {
        const codePoints = [];
        for (const char of emoji) {
            const code = char.codePointAt(0);
            if (code !== undefined) {
                // 跳过变体选择器 (U+FE0F) 和零宽连接符 (U+200D)
                if (code !== 0xFE0F && code !== 0x200D) {
                    codePoints.push(code.toString(16));
                }
            }
        }
        return codePoints.join('-');
    };
    
    // ===== 所有 Hooks 调用完毕，现在可以做条件渲染 =====
    
    // 辅助函数：计算图片尺寸
    const getImageSize = (): string => {
        if (size) {
            return typeof size === 'number' ? `${size}px` : size;
        }
        
        // 从 className 中提取 text-* 尺寸类
        const textSizeMatch = className.match(/text-(xs|sm|base|lg|xl|2xl|3xl|4xl|5xl|6xl|7xl|8xl|9xl)/);
        if (textSizeMatch) {
            const sizeMap: Record<string, string> = {
                'xs': '0.75rem',
                'sm': '1.125rem',
                'base': '1.25rem',
                'lg': '1.5rem',
                'xl': '1.625rem',
                '2xl': '2rem',
                '3xl': '2.5rem',
                '4xl': '3rem',
                '5xl': '4rem',
                '6xl': '5rem',
                '7xl': '6rem',
                '8xl': '8rem',
                '9xl': '10rem'
            };
            return sizeMap[textSizeMatch[1]] || '1.25rem';
        }
        
        return '1.25rem';
    };
    
    // 辅助函数：计算 emoji 尺寸（emoji 使用更小的默认尺寸）
    const getEmojiSize = (): string => {
        if (size) {
            return typeof size === 'number' ? `${size}px` : size;
        }
        
        // 从 className 中提取 text-* 尺寸类
        const textSizeMatch = className.match(/text-(xs|sm|base|lg|xl|2xl|3xl|4xl|5xl|6xl|7xl|8xl|9xl)/);
        if (textSizeMatch) {
            const sizeMap: Record<string, string> = {
                'xs': '0.75rem',
                'sm': '1.125rem',
                'base': '1.25rem',
                'lg': '1.5rem',
                'xl': '1.625rem',
                '2xl': '2rem',
                '3xl': '2.5rem',
                '4xl': '3rem',
                '5xl': '4rem',
                '6xl': '5rem',
                '7xl': '6rem',
                '8xl': '8rem',
                '9xl': '10rem'
            };
            return sizeMap[textSizeMatch[1]] || '11px';
        }
        
        // emoji 默认使用 11px
        return '11px';
    };
    
    if (isCustomImage && isManagedImage && !imageError && !resolvedManagedImageSrc) {
        const imageSize = getImageSize();
        return (
            <span
                className={`inline-block rounded-md bg-stone-100 ${className}`}
                style={{ width: imageSize, height: imageSize }}
            />
        );
    }

    // 1. 判断是否使用自定义图片
    if (isCustomImage && !imageError && ((isManagedImage && resolvedManagedImageSrc) || resolvedCustomImagePath)) {
        const imageSize = getImageSize();
        const sizeStyle = { 
            width: imageSize, 
            height: imageSize,
            objectFit: 'contain' as const  // 保持宽高比
        };

        return (
            <img
                src={isManagedImage ? resolvedManagedImageSrc || '' : resolvedCustomImagePath || ''}
                alt={alt || 'Custom icon'}
                className={`inline-block ${className}`}
                style={sizeStyle}
                onError={(e) => {
                    if (isManagedImage) {
                        setImageError(true);
                        return;
                    }
                    // 获取当前尝试的路径
                    const currentSrc = e.currentTarget.src;
                    const currentPath = new URL(currentSrc).pathname;
                    
                    // 如果是 .webp 加载失败，尝试 .png
                    if (currentPath.endsWith('.webp') && !hasFallbackAttempted) {
                        const pngPath = resolveAssetPath(customImagePath!.replace(/\.webp$/i, '.png'));
                        setHasFallbackAttempted(true);
                        e.currentTarget.src = pngPath;
                    } 
                    // 如果是 .png 加载失败，尝试 .webp
                    else if (currentPath.endsWith('.png') && !hasFallbackAttempted) {
                        const webpPath = resolveAssetPath(customImagePath!.replace(/\.png$/i, '.webp'));
                        setHasFallbackAttempted(true);
                        e.currentTarget.src = webpPath;
                    }
                    // 如果都失败了，使用 fallback emoji
                    else if (fallbackEmoji) {
                        setImageError(true);
                    } else {
                        setImageError(true);
                    }
                }}
            />
        );
    }
    
    // 2. 判断是否使用自定义主题的 UI Icon
    const shouldUseUIIcon = isUIIcon && currentTheme !== 'default' && !imageError;
    
    // 3. 如果使用 UI Icon，渲染图片
    if (shouldUseUIIcon) {
        const iconType = value as UIIconType;
        const { primary, fallback } = uiIconPaths;
        
        const imageSize = getImageSize();
        const sizeStyle = { 
            width: imageSize, 
            height: imageSize,
            objectFit: 'contain' as const
        };

        return (
            <span className={`inline-flex items-center justify-center ${className}`}>
                <img
                    src={primary}
                    alt={alt || uiIconService.getIconLabel(iconType)}
                    className="inline-block"
                    style={sizeStyle}
                    onError={(e) => {
                        if (!hasFallbackAttempted) {
                            setHasFallbackAttempted(true);
                            e.currentTarget.src = fallback;
                        } else {
                            setImageError(true);
                        }
                    }}
                />
            </span>
        );
    }
    
    // 4. 渲染 Emoji（原生、Twemoji 或 OpenMoji）
    // emoji 使用更小的默认尺寸（11px）
    const emojiSize = getEmojiSize();
    const codepoint = getEmojiCodepoint(displayEmoji);
    const emojiSrc = emojiStyle === 'twemoji'
        ? `https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/${codepoint}.svg`
        : emojiStyle === 'openmoji'
        ? `https://cdn.jsdelivr.net/npm/openmoji@15.0.0/color/svg/${codepoint.toUpperCase()}.svg`
        : null;
    const showEmojiImage = emojiSrc !== null && failedEmojiSrc !== emojiSrc;
    const scaleFactor = emojiStyle === 'openmoji' ? 1.3 : 0.85;
    const emojiImageSize = typeof size === 'number'
        ? `${size * scaleFactor}px`
        : size || `${scaleFactor}em`;
    
    return (
        <span 
            className={`inline-flex items-center justify-center ${className}`} 
            style={
                emojiStyle === 'native' && size 
                    ? { 
                        fontSize: emojiSize,
                        width: emojiSize, 
                        height: emojiSize,
                        lineHeight: 1
                      }
                    : emojiStyle === 'native'
                    ? { fontSize: '11px', lineHeight: 1 }
                    : { width: emojiSize, height: emojiSize }
            }
        >
            {showEmojiImage ? (
                <img
                    key={emojiSrc}
                    src={emojiSrc}
                    alt={displayEmoji}
                    draggable={false}
                    style={{
                        width: emojiImageSize,
                        height: emojiImageSize,
                        transform: typeof size === 'string' ? `scale(${scaleFactor})` : undefined,
                        verticalAlign: 'middle',
                        display: 'inline-block',
                        objectFit: 'contain'
                    }}
                    onError={() => setFailedEmojiSrc(emojiSrc)}
                />
            ) : displayEmoji}
        </span>
    );
};

/**
 * React Hook - 获取图标渲染信息
 * 
 * 使用示例：
 * ```tsx
 * const { isImage, src, emoji } = useIconRenderer(category.icon, category.uiIcon);
 * 
 * if (isImage) {
 *   return <img src={src} alt="icon" />;
 * } else {
 *   return <span>{emoji}</span>;
 * }
 * ```
 */
export const useIconRenderer = (icon: string, uiIcon?: string) => {
    const currentTheme = useUIIconTheme();
    
    // 使用工具函数获取应该显示的图标
    const displayIcon = getDisplayIcon(icon, uiIcon, currentTheme);
    
    const { isUIIcon, value } = uiIconService.parseIconString(displayIcon);
    
    // 判断是否应该渲染为图片
    const shouldRenderAsImage = isUIIcon && currentTheme !== 'default';
    
    if (shouldRenderAsImage) {
        const iconType = value as UIIconType;
        const { primary, fallback } = uiIconService.getIconPathWithFallback(iconType);
        
        return {
            isImage: true,
            src: primary,
            fallbackSrc: fallback,
            emoji: null,
            iconType,
            label: uiIconService.getIconLabel(iconType)
        };
    }
    
    return {
        isImage: false,
        src: null,
        fallbackSrc: null,
        emoji: value,
        iconType: null,
        label: value
    };
};
