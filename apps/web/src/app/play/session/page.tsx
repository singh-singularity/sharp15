'use client';

import { AppProvider } from '@/components/AppContext';
import { SessionPlayer } from '@/components/SessionPlayer';

export default function SessionPage() {
  return (
    <AppProvider>
      <SessionPlayer />
    </AppProvider>
  );
}
