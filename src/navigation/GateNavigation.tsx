import React, { createContext, useCallback, useContext, useState } from 'react';
import { useWorkspace } from '../store/useWorkspaceStore';

type Target = { projectName: string; stageId: string };
const Navigation = createContext<{
  pending: Target | null;
  open: (projectName: string, stageId: string) => void;
  consume: (target: Target) => void;
} | null>(null);

export function GateNavigation({ children }: { children: React.ReactNode }) {
  const [pending, setPending] = useState<Target | null>(null);
  const { setActiveTab, setActiveProject, selectItem, isReadOnlyTab, data, showNotice } = useWorkspace();
  const open = useCallback((projectName: string, stageId: string) => {
    if (isReadOnlyTab && projectName !== data.settings.activeProject) {
      showNotice('此窗口只读，请接管编辑权后切换项目。', 'warning');
      return;
    }
    selectItem(null);
    if (projectName !== data.settings.activeProject) setActiveProject(projectName);
    setPending({ projectName, stageId });
    setActiveTab('project');
  }, [setActiveTab, setActiveProject, selectItem, isReadOnlyTab, data.settings.activeProject, showNotice]);
  const consume = useCallback((target: Target) => {
    setPending(current => current === target ? null : current);
  }, []);
  return <Navigation.Provider value={{ pending, open, consume }}>{children}</Navigation.Provider>;
}

export function useGateNavigation() {
  const navigation = useContext(Navigation);
  if (!navigation) throw new Error('Missing GateNavigation provider');
  return navigation;
}

export function useOpenGate() {
  return useGateNavigation().open;
}
