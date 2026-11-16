/**
 * @file useSettingsAssistantOnboarding.ts
 * @input Active settings conversation and live seed-cleanup commands
 * @output A request-triggered first-use choice and a cancellable gate before foreground AI requests
 * @pos Hook (Settings Assistant Onboarding)
 * @updated 2026-11-16: Defers the dialog until the user sends the first settings request.
 * @updated 2026-11-16: Waits for the user's choice, durable cleanup and refreshed React state.
 */
import { useEffect, useRef, useState } from 'react';
import { initialSetupProfile, type createSettingsAssistantOnboarding, type SettingsAssistantInitialState } from '../../services/settingsAssistantOnboarding';

type Commands = ReturnType<typeof createSettingsAssistantOnboarding>;
type Profile = ReturnType<typeof initialSetupProfile>;
type Stage = 'loading' | 'choice' | 'applying' | 'refreshing' | 'ready' | 'dismissed';

export function useSettingsAssistantOnboarding({ sessionId, ready, commands, getState }: {
  sessionId: string | null; ready: boolean; commands: Commands; getState: () => SettingsAssistantInitialState;
}) {
  const [stage, setStage] = useState<Stage>('loading');
  const [error, setError] = useState('');
  const pending = useRef<((profile: Profile | null) => void) | null>(null);
  const expected = useRef<SettingsAssistantInitialState | null>(null);
  const busy = useRef(false);
  const decided = useRef(false);
  const generation = useRef(0);
  const live = useRef({ sessionId, ready, commands, getState, stage });
  live.current = { sessionId, ready, commands, getState, stage };

  useEffect(() => {
    const current = ++generation.current;
    setError(''); setStage('loading'); expected.current = null; busy.current = false; decided.current = false;
    if (sessionId && ready) {
      if (!initialSetupProfile(live.current.getState()).isNewUser) setStage('ready');
      else void commands.loadChoice().then((choice) => {
        if (generation.current === current) {
          decided.current = !!choice;
          setStage('ready');
          if (!choice && pending.current && initialSetupProfile(live.current.getState()).isNewUser) setStage('choice');
        }
      }).catch(() => {
        if (generation.current === current) {
          setError('首次使用状态读取失败，请重试选择。');
          setStage(pending.current ? 'choice' : 'ready');
        }
      });
    }
    return () => { ++generation.current; pending.current?.(null); pending.current = null; };
  }, [sessionId, ready, commands]);

  useEffect(() => {
    if (stage === 'refreshing' && expected.current && JSON.stringify(getState()) === JSON.stringify(expected.current)) {
      expected.current = null; setStage('ready');
    }
    if (stage === 'ready' && (decided.current || !initialSetupProfile(getState()).isNewUser)) {
      pending.current?.(initialSetupProfile(getState())); pending.current = null;
    }
  });

  const choose = async (choice: 'keep' | 'clear') => {
    if (busy.current || !live.current.ready) return;
    busy.current = true;
    const current = generation.current;
    setStage('applying'); setError('');
    try {
      const next = await live.current.commands.choose(choice);
      if (current !== generation.current) return;
      decided.current = true;
      if (next) { expected.current = next; setStage('refreshing'); } else setStage('ready');
    } catch (reason) {
      if (current === generation.current) { setError(reason instanceof Error ? reason.message : '处理失败，请重试。'); setStage('choice'); }
    } finally { if (current === generation.current) busy.current = false; }
  };
  const dismiss = () => {
    if (busy.current || stage === 'refreshing') return;
    pending.current?.(null); pending.current = null; setStage('dismissed');
  };
  const beforeStart = (): Promise<Profile | null> => {
    if (!live.current.sessionId) return Promise.resolve(null);
    if (live.current.stage === 'ready' && (decided.current || !initialSetupProfile(live.current.getState()).isNewUser)) return Promise.resolve(initialSetupProfile(live.current.getState()));
    if (pending.current) return Promise.resolve(null);
    if (live.current.stage === 'dismissed' || live.current.stage === 'ready') setStage('choice');
    return new Promise((resolve) => { pending.current = resolve; });
  };
  return { visible: !!sessionId && ['choice', 'applying', 'refreshing'].includes(stage), busy: stage === 'applying' || stage === 'refreshing', error, choose, dismiss, beforeStart };
}
