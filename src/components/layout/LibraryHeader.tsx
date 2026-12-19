import React from 'react';
import { useWorkspace, type LibraryTab } from '../../store/useWorkspaceStore';
import { PageHeader, type PageHeaderTab } from './PageHeader';

interface LibraryHeaderProps {
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function LibraryHeader({
  subtitle,
  actions,
  className = '',
}: LibraryHeaderProps) {
  const { activeTab, setActiveTab, pendingKnowledgeItems } = useWorkspace();

  const tabs: PageHeaderTab[] = [
    { id: 'guide', label: '流程与指南' },
    {
      id: 'knowledge',
      label: '知识',
      badge: pendingKnowledgeItems.length > 0 ? pendingKnowledgeItems.length : undefined,
    },
    { id: 'mind', label: '思考与行动' },
  ];

  return (
    <PageHeader
      title="知识库"
      subtitle={subtitle}
      tabs={tabs}
      activeTab={activeTab}
      onTab={(id) => setActiveTab(id as LibraryTab)}
      actions={actions}
      width="wide"
      className={`!px-0 !pt-0 !max-w-none border-b border-[var(--border-hairline)] pb-3 ${className}`}
    />
  );
}
