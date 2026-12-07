import {useCallback} from 'react';

import {Toaster} from 'sonner';

import DropOverlay from '~/chrome/DropOverlay';
import EmptyState from '~/chrome/EmptyState';
import {useIsDark} from '~/chrome/theme';
import TopBar from '~/chrome/TopBar';
import {useFileDrop} from '~/chrome/useFileDrop';

/** 데모 앱: 씬 하나를 브라우저 메모리에 두고 보고 고친다(docs/guides/demo-app.md). */
export default function App() {
  const dark = useIsDark();
  const onFiles = useCallback((_files: File[]) => {}, []);
  const {dragging} = useFileDrop(onFiles);

  return (
    <div className="flex h-full flex-col bg-background text-foreground">
      <TopBar />
      <main className="flex min-h-0 flex-1 flex-col">
        <EmptyState />
      </main>
      {dragging && <DropOverlay />}
      <Toaster theme={dark ? 'dark' : 'light'} position="bottom-right" richColors />
    </div>
  );
}
