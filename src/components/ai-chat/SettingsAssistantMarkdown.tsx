/**
 * @file SettingsAssistantMarkdown.tsx
 * @input A validated application-page navigation callback
 * @output Chat Markdown components with allowlisted internal navigation links
 * @pos Component Support (AI Settings Assistant)
 * @updated 2026-11-08: Adds clickable help destinations without enabling arbitrary application routes.
 */
import type { Components } from 'react-markdown';
import { resolveSettingsAssistantPage, SETTINGS_ASSISTANT_PAGE_PREFIX, type SettingsAssistantPage } from '../../constants/settingsAssistantHelp';
import { CHAT_MARKDOWN_COMPONENTS } from './AIBackfillChatMarkdown';

export function createSettingsAssistantMarkdown(onNavigate: (page: SettingsAssistantPage) => void): Components {
  return {
    ...CHAT_MARKDOWN_COMPONENTS,
    a: ({ node, href, children, ...props }) => {
      const page = typeof href === 'string' ? resolveSettingsAssistantPage(href) : undefined;
      if (!page) {
        if (href?.startsWith(SETTINGS_ASSISTANT_PAGE_PREFIX)) return <span>{children}</span>;
        return <a className="underline underline-offset-2" href={href} {...props}>{children}</a>;
      }
      return (
        <button
          type="button"
          className="underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-400"
          onClick={() => onNavigate(page)}
        >
          {children}
        </button>
      );
    }
  };
}
