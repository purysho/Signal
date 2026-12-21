import { useCallback, useEffect, useRef, useState } from 'react';

const LOCK_NAME = 'signal-writer-lock';
const CHANNEL_NAME = 'signal-tab-lock';

interface LockMessage {
  type: 'takeover' | 'released';
  from: string;
}

function randomToken(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

interface LockManagerLike {
  request(
    name: string,
    options: { mode: 'exclusive'; ifAvailable: boolean },
    callback: (lock: { name: string } | null) => Promise<void>,
  ): Promise<void>;
}

/**
 * One editable tab at a time. A second tab is read-only until the teacher
 * explicitly takes over; the previous writer releases its Web Lock and becomes
 * read-only. Browsers without Web Locks remain single-writer and usable.
 */
export function useWriterLock() {
  const [isWriter, setIsWriter] = useState(false);
  const [acquiring, setAcquiring] = useState(true);
  const [waitingForTakeover, setWaitingForTakeover] = useState(false);
  const writerRef = useRef(false);
  const releaseRef = useRef<(() => void) | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const tokenRef = useRef(randomToken());
  const mountedRef = useRef(true);

  const setWriter = useCallback((value: boolean) => {
    writerRef.current = value;
    if (mountedRef.current) setIsWriter(value);
  }, []);

  const acquire = useCallback(async () => {
    const locks = (navigator as Navigator & { locks?: LockManagerLike }).locks;
    if (!locks || typeof locks.request !== 'function') {
      setWriter(true);
      setAcquiring(false);
      return;
    }
    try {
      await locks.request(LOCK_NAME, { mode: 'exclusive', ifAvailable: true }, async (lock) => {
        if (!lock) {
          if (mountedRef.current) {
            setWriter(false);
            setAcquiring(false);
          }
          return;
        }
        setWriter(true);
        if (mountedRef.current) setAcquiring(false);
        await new Promise<void>((resolve) => {
          releaseRef.current = resolve;
        });
        releaseRef.current = null;
        setWriter(false);
      });
    } catch {
      // Web Locks can be unavailable in opaque origins; do not lock the teacher out of a local app.
      setWriter(true);
      setAcquiring(false);
    }
  }, [setWriter]);

  useEffect(() => {
    mountedRef.current = true;
    const token = tokenRef.current;
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channelRef.current = channel;
      channel.onmessage = (event: MessageEvent<LockMessage>) => {
        const data = event.data;
        if (!data || data.from === tokenRef.current) return;
        if (data.type === 'takeover' && writerRef.current) {
          channelRef.current?.postMessage({ type: 'released', from: tokenRef.current } satisfies LockMessage);
          releaseRef.current?.();
        }
        if (data.type === 'released') {
          setWaitingForTakeover(false);
          void acquire();
        }
      };
    }
    void acquire();
    return () => {
      mountedRef.current = false;
      if (writerRef.current) {
        channelRef.current?.postMessage({ type: 'released', from: token } satisfies LockMessage);
      }
      releaseRef.current?.();
      channelRef.current?.close();
      channelRef.current = null;
    };
  }, [acquire, setWriter]);

  const takeOver = useCallback(() => {
    if (writerRef.current) return;
    setWaitingForTakeover(true);
    setAcquiring(true);
    channelRef.current?.postMessage({ type: 'takeover', from: tokenRef.current } satisfies LockMessage);
    window.setTimeout(() => {
      void acquire().finally(() => {
        if (mountedRef.current) setWaitingForTakeover(false);
      });
    }, 180);
  }, [acquire]);

  return { isWriter, acquiring, waitingForTakeover, takeOver, token: tokenRef.current };
}
