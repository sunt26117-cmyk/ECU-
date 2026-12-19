import React, { Activity, useLayoutEffect, useRef, useState } from 'react';
import { GuideView } from '../components/views/GuideView';
import { KnowledgeView } from '../components/views/KnowledgeView';
import { MindActionView } from '../components/views/MindActionView';
import { OutcomeView } from '../components/views/OutcomeView';
import { ProjectView } from '../components/views/ProjectView';
import { TodayView } from '../components/views/TodayView';
import { useWorkspace } from '../store/useWorkspaceStore';
import type { NavTab } from '../types/schema';

const pages = {
  today: TodayView,
  project: ProjectView,
  knowledge: KnowledgeView,
  guide: GuideView,
  mind: MindActionView,
  outcome: OutcomeView,
} satisfies Record<NavTab, React.ComponentType>;

// Mount on first visit. Activity detaches keyboard and document effects while hidden.
export function WorkspacePages() {
  const { activeTab, selectedItemId, selectItem } = useWorkspace();
  const [visited, setVisited] = useState<NavTab[]>([activeTab]);
  const viewport = useRef<HTMLElement>(null);
  const offsets = useRef(new Map<NavTab, number>());
  const tabs = visited.includes(activeTab) ? visited : [...visited, activeTab];

  useLayoutEffect(() => {
    setVisited((current) => (current.includes(activeTab) ? current : [...current, activeTab]));
    const main = viewport.current!;
    main.scrollTop = offsets.current.get(activeTab) ?? 0;
    const save = () => offsets.current.set(activeTab, main.scrollTop);
    main.addEventListener('scroll', save);
    return () => main.removeEventListener('scroll', save);
  }, [activeTab]);

  return (
    <main
      ref={viewport}
      className="flex-1 overflow-y-auto"
      onClick={(event) => {
        if (event.target === event.currentTarget && selectedItemId) selectItem(null);
      }}
    >
      {tabs.map((tab) => {
        const Page = pages[tab];
        return (
          <Activity key={tab} mode={tab === activeTab ? 'visible' : 'hidden'}>
            <div className="workspace-sheet" data-workspace-page={tab}>
              <Page />
            </div>
          </Activity>
        );
      })}
    </main>
  );
}
