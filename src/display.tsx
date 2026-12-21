import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { StageView } from './components/StageView';
import type { Locale, PublicFrame } from './domain/types';
import { assertValidPublicFrame } from './domain/validator';
import { translate } from './locales';
import './styles.css';

interface SnapshotMessage {
  type: 'snapshot';
  seq: number;
  frame: unknown;
}

interface HeartbeatMessage {
  type: 'heartbeat';
  at: number;
}

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;
const STALE_AFTER_MS = 3000;

function initialLocale(): Locale {
  return typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('zh') ? 'zh-Hans' : 'en-GB';
}

/**
 * Read-only projector window. It never imports storage, reducer or editor code;
 * it only accepts validated PublicFrame snapshots with increasing sequence
 * numbers from its random BroadcastChannel session.
 */
function DisplayApp() {
  const token = useMemo(() => window.location.hash.replace(/^#/, ''), []);
  const validToken = TOKEN_PATTERN.test(token);
  const [frame, setFrame] = useState<PublicFrame | null>(null);
  const [stale, setStale] = useState(false);
  const lastSeqRef = useRef(-1);
  const lastHeartbeatRef = useRef<number | null>(null);
  const uiLocale = initialLocale();

  useEffect(() => {
    if (!validToken) return;
    const channel = new BroadcastChannel(`signal-projector-${token}`);
    let readyTimers: number[] = [];

    channel.onmessage = (event: MessageEvent<SnapshotMessage | HeartbeatMessage | { type: string }>) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'heartbeat' && typeof (data as HeartbeatMessage).at === 'number') {
        lastHeartbeatRef.current = Date.now();
        setStale(false);
        return;
      }
      if (data.type !== 'snapshot') return;
      const snapshot = data as SnapshotMessage;
      if (!Number.isInteger(snapshot.seq) || snapshot.seq <= lastSeqRef.current) return;
      if (!assertValidPublicFrame(snapshot.frame)) return;
      lastSeqRef.current = snapshot.seq;
      lastHeartbeatRef.current = Date.now();
      setFrame(snapshot.frame);
      setStale(false);
    };

    const announce = () => channel.postMessage({ type: 'ready' });
    announce();
    readyTimers = [120, 420, 1000, 1800].map((delay) => window.setTimeout(announce, delay));

    const liveness = window.setInterval(() => {
      if (lastHeartbeatRef.current !== null && Date.now() - lastHeartbeatRef.current > STALE_AFTER_MS) {
        setStale(true);
      }
    }, 300);

    return () => {
      for (const timer of readyTimers) window.clearTimeout(timer);
      window.clearInterval(liveness);
      channel.close();
    };
  }, [token, validToken]);

  if (!validToken) {
    return (
      <main className="display-shell display-shell--invalid">
        <div className="display-message">
          <h1>{translate(uiLocale, 'display.invalidTitle')}</h1>
          <p>{translate(uiLocale, 'display.invalidBody')}</p>
        </div>
      </main>
    );
  }

  const stageLocale: Locale =
    frame?.language === 'zh' ? 'zh-Hans' : frame?.language === 'en' ? 'en-GB' : uiLocale;

  return (
    <main className={`display-shell${stale ? ' display-shell--stale' : ''}`} data-testid="projector-display">
      {frame ? (
        <StageView frame={frame} locale={stageLocale} />
      ) : (
        <div className="display-waiting" role="status">
          <span className="display-waiting__pulse" aria-hidden="true" />
          <p>{translate(uiLocale, 'display.waiting')}</p>
        </div>
      )}
      {stale && (
        <div className="display-stale" role="alert" data-testid="projector-stale">
          {translate(uiLocale, 'display.stale')}
        </div>
      )}
      <span className="sr-only" data-testid="projector-last-seq">
        {lastSeqRef.current}
      </span>
    </main>
  );
}

const root = document.getElementById('display-root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <DisplayApp />
    </StrictMode>,
  );
}
