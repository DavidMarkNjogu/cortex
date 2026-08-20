'use client';

import { useState } from 'react';
import { KeysTab } from '@/components/KeysTab';
import { ActionsTab } from '@/components/ActionsTab';
import { ConnectionsTab } from '@/components/ConnectionsTab';
import { LogsTab } from '@/components/LogsTab';

const TABS = ['KEYS', 'ACTIONS', 'CONNECTIONS', 'LOGS'] as const;
type Tab = typeof TABS[number];

export default function Home() {
  const [activeTab, setActiveTab] = useState<Tab>('KEYS');

  return (
    <div className="app">
      <header className="header">
        <span className="header-label">TOOLKIT</span>
        <span className="header-status">v5 standalone</span>
      </header>

      <nav className="tabs">
        {TABS.map(tab => (
          <button
            key={tab}
            className="tab"
            data-active={activeTab === tab}
            onClick={() => setActiveTab(tab)}
          >
            {tab}
          </button>
        ))}
      </nav>

      <main className="content">
        {activeTab === 'KEYS' && <KeysTab />}
        {activeTab === 'ACTIONS' && <ActionsTab />}
        {activeTab === 'CONNECTIONS' && <ConnectionsTab />}
        {activeTab === 'LOGS' && <LogsTab />}
      </main>
    </div>
  );
}
