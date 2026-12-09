import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { DevShell, useHashPath, type DevRoute } from './shell';
import { EngineProvider } from './engine';
import { ToastProvider } from '@studio/ui';
import { RunNotifier } from './routes/RunNotifier';
import { LiveShell } from './live/LiveShell';
import { StudioScreen } from './studio/StudioScreen';
import { EditScreen } from './studio/edit/EditScreen';
import { PackagesPage } from './pages/Packages';
import { TimelinePlayground } from './pages/TimelinePlayground';
import { EnginePage } from './pages/EnginePage';
import { DesktopPage } from './pages/DesktopPage';
import { KitPage } from './pages/KitPage';
import { VideoKitPage } from './pages/VideoKitPage';
import { WorkspacePage } from './pages/WorkspacePage';
import { LauncherPage } from './pages/LauncherPage';
import { RecorderPage } from './pages/RecorderPage';
import { TakePage } from './pages/TakePage';
import { ReferencePage } from './pages/ReferencePage';
import { StagePage } from './pages/StagePage';
import { VideoPlanePage } from './pages/VideoPlanePage';
import { SdkPage } from './pages/SdkPage';
import { GalleryPage } from './pages/GalleryPage';
import { HotReloadPage } from './pages/HotReloadPage';
import { TimelineSyncPage } from './pages/TimelineSyncPage';
import { VoicePage } from './pages/VoicePage';
import { HomeScreen } from './routes/home/HomeScreen';
import { BriefScreen } from './routes/brief/BriefScreen';
import { CaptureScreen } from './routes/capture/CaptureScreen';
import { SeriesOutlineScreen } from './routes/series-outline/SeriesOutlineScreen';
import { StoryboardScreen } from './routes/storyboard/StoryboardScreen';
import { MakingScreen } from './routes/making/MakingScreen';
import { RenderScreen } from './render/RenderScreen';
import { AgentFixScreen } from './routes/agentfix/AgentFixScreen';
import { ExportScreen } from './routes/export/ExportScreen';
import { SettingsScreen } from './routes/settings/SettingsScreen';
import { GuideScreen } from './routes/guide/GuideScreen';
import { HelpScreen } from './routes/help/HelpScreen';
import '@studio/ui/styles.css';
import './styles.css';
import './routes/routes.css';
import { registerSharedModules } from './studio/shared';
import { useApplyTheme } from './theme';

registerSharedModules();

/** A focused element that Backspace edits (not a read-only or disabled field). */
function editable(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  if (el instanceof HTMLInputElement)
    return (
      !el.readOnly &&
      !el.disabled &&
      ['text', 'search', 'email', 'url', 'password', 'number', 'tel', ''].includes(el.type)
    );
  return false;
}

// The macOS webview goes back in history on Backspace outside a text field, which jumps to the
// previous screen. Backspace only edits text here, or deletes what the screen has selected
// (the Studio's own shortcut still sees the key).
window.addEventListener(
  'keydown',
  (e) => {
    if (e.key === 'Backspace' && !editable(e.target)) e.preventDefault();
  },
  { capture: true },
);

const routes: DevRoute[] = [
  { path: '/packages', step: '0.1', label: 'Packages', render: () => <PackagesPage /> },
  { path: '/timeline', step: '0.2', label: 'Timeline core', render: () => <TimelinePlayground /> },
  { path: '/engine', step: '0.3', label: 'Engine and RPC', render: () => <EnginePage /> },
  { path: '/desktop', step: '0.4', label: 'Desktop shell', render: () => <DesktopPage /> },
  { path: '/kit', step: '0.5', label: 'Design kit', render: () => <KitPage /> },
  { path: '/workspace', step: '0.6', label: 'Workspace', render: () => <WorkspacePage /> },
  { path: '/launcher', step: '1.1', label: 'Integrator launcher', render: () => <LauncherPage /> },
  { path: '/recorder', step: '1.2', label: 'Recorder helpers', render: () => <RecorderPage /> },
  { path: '/take', step: '1.4', label: 'Take (MP4)', render: () => <TakePage /> },
  { path: '/reference', step: '1.5', label: 'Reference tutorial', render: () => <ReferencePage /> },
  { path: '/stage', step: '2.1', label: 'Stage and clock', render: () => <StagePage /> },
  { path: '/video', step: '2.2', label: 'Video plane & camera', render: () => <VideoPlanePage /> },
  { path: '/sdk', step: '2.3', label: 'Overlay SDK', render: () => <SdkPage /> },
  { path: '/gallery', step: '2.4', label: 'Core overlays', render: () => <GalleryPage /> },
  { path: '/hot', step: '2.5', label: 'Overlay hot-loading', render: () => <HotReloadPage /> },
  { path: '/timeline-sync', step: '2.6', label: 'Timeline sync & undo', render: () => <TimelineSyncPage /> },
  { path: '/studio-link', step: '2.7', label: 'Studio (demo-http)', render: () => <StudioLink /> },
  // Handled by <App> (the real home screen); listed so the developer shell links to it.
  { path: '/projects', step: '3.8', label: 'Projects (app home)', render: () => null },
  { path: '/voice', step: '4.1', label: 'Voice (ElevenLabs)', render: () => <VoicePage /> },
  { path: '/video-kit', step: '14', label: 'Video kit', render: () => <VideoKitPage /> },
];

/** Opens the real Studio screen (full window) for the reference project. */
function StudioLink() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 640 }}>
      <h1 style={{ margin: 0, color: 'var(--ui-navy)' }}>Step 2.7 · Studio</h1>
      <p style={{ margin: 0, color: 'var(--ui-gray-600)', lineHeight: 1.5 }}>
        The Studio is a full-window screen. It opens on the demo-http project; use the header’s Projects icon
        to come back here.
      </p>
      <a className="ui-btn ui-btn-primary" href="#/studio/demo-http">
        Open the Studio
      </a>
    </div>
  );
}

const SLUG = '([a-z0-9][a-z0-9-]*)';
const match = (path: string, prefix: string) => new RegExp(`^/${prefix}/${SLUG}`).exec(path)?.[1];

/**
 * Hash routes: the app screens and (in dev builds) the developer pages. Phase 13 folded the old
 * Storyboard and Live screens into Making: their addresses open Making, and the old screens stay
 * reachable in dev builds only (`/storyboard-classic/<slug>`, `/live-classic`).
 */
function App() {
  const path = useHashPath();
  // The export renderer captures the video, so it stays light.
  useApplyTheme(!path.startsWith('/render/'));
  return (
    <>
      {!path.startsWith('/render/') && <RunNotifier />}
      <Screen path={path} />
    </>
  );
}

/** Old addresses (bookmarks, notifications, other windows) go to the screen that replaced them. */
function Redirect({ to }: { to: string }) {
  useEffect(() => {
    window.location.replace(`#${to}`);
  }, [to]);
  return null;
}

function Screen({ path }: { path: string }) {
  const [route = '', query] = path.split('?');
  if (route === '/' || route === '/projects') return <HomeScreen query={query} />;
  if (path === '/settings') return <SettingsScreen />;
  if (route === '/guide') return <HelpScreen />;
  const studio = match(path, 'studio');
  if (studio) return <EditScreen key={studio} slug={studio} />;
  // The old Studio, until the Phase 13 cleanup (dev builds only).
  const classic = import.meta.env.DEV ? match(path, 'studio-classic') : undefined;
  if (classic) return <StudioScreen key={classic} slug={classic} />;
  const series = match(path, 'series');
  if (series) return <SeriesOutlineScreen key={`${series}?${query ?? ''}`} slug={series} query={query} />;
  const brief = match(path, 'brief');
  if (brief) return <BriefScreen key={brief} slug={brief} />;
  const capture = match(path, 'capture');
  if (capture) return <CaptureScreen key={capture} slug={capture} />;
  const fix = match(path, 'agentfix');
  if (fix) {
    const run = Number(new URLSearchParams(path.split('?')[1] ?? '').get('run')) || null;
    return <AgentFixScreen key={fix} slug={fix} initialRun={run} />;
  }
  const render = match(path, 'render');
  if (render) return <RenderScreen slug={render} />;
  const exporting = match(path, 'export');
  if (exporting) return <ExportScreen key={exporting} slug={exporting} />;
  const making = match(path, 'making');
  if (making)
    return (
      <MakingScreen
        key={making}
        slug={making}
        preview={new URLSearchParams(path.split('?')[1] ?? '').get('preview')}
      />
    );
  const storyboard = match(path, 'storyboard');
  if (storyboard) return <Redirect to={`/making/${storyboard}`} />;
  if (route === '/live' || route.startsWith('/live/'))
    return <Redirect to={match(path, 'live') ? `/making/${match(path, 'live')}` : '/projects'} />;
  if (import.meta.env.DEV) {
    const oldBoard = match(path, 'storyboard-classic');
    if (oldBoard) return <StoryboardScreen key={oldBoard} slug={oldBoard} />;
    if (route === '/live-classic' || route.startsWith('/live-classic/'))
      return <LiveShell slug={match(path, 'live-classic') ?? null} />;
    if (route === '/guide-classic')
      return <GuideScreen section={new URLSearchParams(query ?? '').get('s')} />;
  }
  // The developer pages exist only in development; elsewhere an unknown address goes home.
  if (import.meta.env.DEV) return <DevShell routes={routes} />;
  return <HomeScreen />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <EngineProvider>
      <ToastProvider>
        <App />
      </ToastProvider>
    </EngineProvider>
  </StrictMode>,
);
