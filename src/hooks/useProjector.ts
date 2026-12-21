import { useCallback, useEffect, useRef, useState } from 'react';
import type { PublicFrame } from '../domain/types';

export type ProjectorStatus = 'closed' | 'open' | 'blocked';

export interface ProjectorMessage {
  type: 'snapshot';
  seq: number;
  frame: PublicFrame;
}

interface HeartbeatMessage {
  type: 'heartbeat';
  at: number;
}

interface DisplayReadyMessage {
  type: 'ready';
}

type IncomingMessage = DisplayReadyMessage | { type: 'stale' | 'live' };

function randomSessionToken(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function projectorUrl(token: string): string {
  const url = new URL('display.html', window.location.href);
  url.hash = token;
  return url.toString();
}

/**
 * Owns the separate, read-only projector window. The random session token is
 * only a BroadcastChannel name; teacher content never appears in the URL, and
 * only validated PublicFrame snapshots are posted on the channel.
 */
export function useProjector(
  frame: PublicFrame | null,
  onDisconnected?: () => void,
) {
  const [status, setStatus] = useState<ProjectorStatus>('closed');
  const popupRef = useRef<Window | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const heartbeatRef = useRef<number | null>(null);
  const monitorRef = useRef<number | null>(null);
  const seqRef = useRef(0);
  const frameRef = useRef<PublicFrame | null>(frame);
  const onDisconnectedRef = useRef(onDisconnected);
  const statusRef = useRef<ProjectorStatus>('closed');
  frameRef.current = frame;
  onDisconnectedRef.current = onDisconnected;
  const frameKey = frame ? JSON.stringify(frame) : 'null';

  const sendSnapshot = useCallback(() => {
    if (!channelRef.current || !frameRef.current) return;
    seqRef.current += 1;
    channelRef.current.postMessage({
      type: 'snapshot',
      seq: seqRef.current,
      frame: frameRef.current,
    } satisfies ProjectorMessage);
  }, []);

  const stopTimersAndChannel = useCallback(() => {
    if (heartbeatRef.current !== null) window.clearInterval(heartbeatRef.current);
    if (monitorRef.current !== null) window.clearInterval(monitorRef.current);
    heartbeatRef.current = null;
    monitorRef.current = null;
    channelRef.current?.close();
    channelRef.current = null;
  }, []);

  const handleDisconnected = useCallback(() => {
    stopTimersAndChannel();
    popupRef.current = null;
    statusRef.current = 'closed';
    setStatus('closed');
    onDisconnectedRef.current?.();
  }, [stopTimersAndChannel]);

  const closeProjector = useCallback(() => {
    stopTimersAndChannel();
    const popup = popupRef.current;
    popupRef.current = null;
    if (popup && !popup.closed) popup.close();
    statusRef.current = 'closed';
    setStatus('closed');
  }, [stopTimersAndChannel]);

  const openProjector = useCallback((): boolean => {
    if (statusRef.current === 'open' && popupRef.current && !popupRef.current.closed) {
      popupRef.current.focus();
      return true;
    }
    if (typeof BroadcastChannel === 'undefined' || typeof window.open !== 'function') {
      statusRef.current = 'blocked';
      setStatus('blocked');
      return false;
    }
    const token = randomSessionToken();
    let popup: Window | null = null;
    try {
      popup = window.open(projectorUrl(token), 'signal-display', 'popup=yes,width=1280,height=720');
    } catch {
      popup = null;
    }
    if (!popup || popup.closed) {
      statusRef.current = 'blocked';
      setStatus('blocked');
      return false;
    }
    stopTimersAndChannel();
    popupRef.current = popup;
    const channel = new BroadcastChannel(`signal-projector-${token}`);
    channelRef.current = channel;
    seqRef.current = 0;
    channel.onmessage = (event: MessageEvent<IncomingMessage>) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'ready') {
        // Each new display window gets a fresh sequence number and the current frame.
        seqRef.current = 0;
        sendSnapshot();
      }
    };

    heartbeatRef.current = window.setInterval(() => {
      channelRef.current?.postMessage({ type: 'heartbeat', at: Date.now() } satisfies HeartbeatMessage);
    }, 800);
    monitorRef.current = window.setInterval(() => {
      if (popupRef.current && popupRef.current.closed) handleDisconnected();
    }, 450);

    statusRef.current = 'open';
    setStatus('open');
    sendSnapshot();
    popup.focus();
    return true;
  }, [handleDisconnected, sendSnapshot, stopTimersAndChannel]);

  useEffect(() => {
    if (statusRef.current !== 'open') return;
    sendSnapshot();
  }, [frameKey, sendSnapshot, status]);

  useEffect(() => {
    return () => {
      stopTimersAndChannel();
      if (popupRef.current && !popupRef.current.closed) popupRef.current.close();
      popupRef.current = null;
    };
  }, [stopTimersAndChannel]);

  return { status, openProjector, closeProjector };
}
