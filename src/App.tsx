import { HabitFormModal } from './components/habits/HabitFormModal';
import { AppShell } from './components/layout/AppShell';
import { HabitDetailSheet } from './components/progress/HabitDetailSheet';
import { ProgressView } from './components/progress/ProgressView';
import { SettingsView } from './components/settings/SettingsView';
import { SharePreviewModal } from './components/share/SharePreviewModal';
import { SharedSnapshotModal } from './components/share/SharedSnapshotModal';
import { TodayView } from './components/today/TodayView';
import { HabitProvider, useHabits } from './state/HabitContext';
import type { HabitStorageRepository } from './storage/repository';

function HabitSpartaContent() {
  const { activeTab } = useHabits();

  return (
    <AppShell>
      {activeTab === 'today' && <TodayView />}
      {activeTab === 'progress' && <ProgressView />}
      {activeTab === 'settings' && <SettingsView />}
      <HabitDetailSheet />
      <HabitFormModal />
      <SharePreviewModal />
      <SharedSnapshotModal />
    </AppShell>
  );
}

interface AppProps {
  repository?: HabitStorageRepository;
  initialToday?: string;
}

export function App({ repository, initialToday }: AppProps) {
  return (
    <HabitProvider repository={repository} initialToday={initialToday}>
      <HabitSpartaContent />
    </HabitProvider>
  );
}

export default App;
