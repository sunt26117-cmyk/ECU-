import React, { createContext, useCallback, useContext, useLayoutEffect, useState } from 'react';
import { useWorkspace } from '../store/useWorkspaceStore';

type KnowledgeTarget = { kind: 'decision' | 'experience' | 'history' | 'note'; id: string };
type GuideTarget = { kind: 'guide'; id: string } | { kind: 'contacts' };
export type LibraryTarget = KnowledgeTarget | GuideTarget;

type Destination = 'knowledge' | 'guide';
const destination = (target: LibraryTarget): Destination =>
  target.kind === 'guide' || target.kind === 'contacts' ? 'guide' : 'knowledge';

const Navigation = createContext<{
  pending: LibraryTarget | null;
  open: (target: LibraryTarget) => void;
  consume: (target: LibraryTarget) => void;
} | null>(null);

export function LibraryNavigation({ children }: { children: React.ReactNode }) {
  const [pending, setPending] = useState<LibraryTarget | null>(null);
  const { setActiveTab, selectItem } = useWorkspace();
  const open = useCallback(
    (target: LibraryTarget) => {
      selectItem(null);
      setPending(target);
      setActiveTab(destination(target));
    },
    [selectItem, setActiveTab],
  );
  const consume = useCallback((target: LibraryTarget) => {
    setPending((current) => (current === target ? null : current));
  }, []);
  return <Navigation.Provider value={{ pending, open, consume }}>{children}</Navigation.Provider>;
}

function useNavigation() {
  const navigation = useContext(Navigation);
  if (!navigation) throw new Error('Missing LibraryNavigation provider');
  return navigation;
}

export function useOpenLibrary() {
  return useNavigation().open;
}

export function useLibraryTarget(page: 'knowledge', select: (target: KnowledgeTarget) => void): void;
export function useLibraryTarget(page: 'guide', select: (target: GuideTarget) => void): void;
export function useLibraryTarget(
  ...args:
    | [page: 'knowledge', select: (target: KnowledgeTarget) => void]
    | [page: 'guide', select: (target: GuideTarget) => void]
) {
  const [page, select] = args;
  const { pending, consume } = useNavigation();
  useLayoutEffect(() => {
    if (pending && destination(pending) === page) {
      if (pending.kind === 'guide' || pending.kind === 'contacts') {
        if (page === 'guide') select(pending);
      } else if (page === 'knowledge') select(pending);
      document.querySelector('main')?.scrollTo(0, 0);
      consume(pending);
    }
  }, [pending, consume, page, select]);
}
