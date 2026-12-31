import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../firebase';
import { estimateDeliveryByPincode } from '../utils/shippingEstimator';
import { useStore } from './StoreContext';
import { safeSessionGet, safeSessionSet } from '../utils/safeStorage';

export type VisitorPageKey = 'home' | 'about' | 'why-us' | 'team' | 'returns' | 'blog' | 'admin';

interface LiveVisitorDoc {
  sessionId: string;
  page: VisitorPageKey;
  region: string;
  lastSeenMs: number;
}

interface LiveVisitorsContextValue {
  liveCount: number;
  activeRegions: string[];
  isLiveConnected: boolean;
}

const LiveVisitorsContext = createContext<LiveVisitorsContextValue>({
  liveCount: 1,
  activeRegions: [],
  isLiveConnected: false,
});

const SESSION_STORAGE_KEY = 'sahaj_live_visitor_sid_v1';
const HEARTBEAT_INTERVAL_MS = 75_000;
const ACTIVE_WINDOW_MS = 180_000; // Consider visitor active if heartbeat within last 3 minutes
const FRESHNESS_TICK_MS = 20_000;

function generateSessionId(): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = new Uint8Array(20);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < bytes.length; i += 1) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `vis_${suffix}`;
}

function getOrCreateSessionId(): string {
  try {
    const existing = safeSessionGet(SESSION_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{12,64}$/.test(existing)) {
      return existing;
    }
    const created = generateSessionId();
    safeSessionSet(SESSION_STORAGE_KEY, created);
    return created;
  } catch {
    return generateSessionId();
  }
}

function sanitizeRegion(raw?: string): string {
  const cleaned = (raw || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  return cleaned || 'All India';
}

interface LiveVisitorsProviderProps {
  activePage: VisitorPageKey;
  paused?: boolean;
  children: React.ReactNode;
}

export const LiveVisitorsProvider: React.FC<LiveVisitorsProviderProps> = ({
  activePage,
  paused = false,
  children,
}) => {
  const { deliveryPincode, currentUser } = useStore();

  const sessionIdRef = useRef<string>(getOrCreateSessionId());
  const docCreatedRef = useRef<boolean>(false);

  const [rawVisitors, setRawVisitors] = useState<LiveVisitorDoc[]>([]);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [isLiveConnected, setIsLiveConnected] = useState<boolean>(false);

  // Derive coarse, zero-PII Indian state label if customer entered a PIN code or has a state
  const currentRegion = useMemo(() => {
    const pin = (deliveryPincode || currentUser?.pincode || '').replace(/\D/g, '').slice(0, 6);
    if (/^[1-8]\d{5}$/.test(pin)) {
      const est = estimateDeliveryByPincode(pin, []);
      if (est.valid && est.state) {
        return sanitizeRegion(est.state.replace(/\s*\(NCR\)/i, ''));
      }
    }
    if (currentUser?.state?.trim()) {
      return sanitizeRegion(currentUser.state);
    }
    return 'All India';
  }, [deliveryPincode, currentUser?.pincode, currentUser?.state]);

  const latestPageRef = useRef<VisitorPageKey>(activePage);
  const latestRegionRef = useRef<string>(currentRegion);
  const pausedRef = useRef<boolean>(paused);
  latestPageRef.current = activePage;
  latestRegionRef.current = currentRegion;
  pausedRef.current = paused;

  // 1. Single real-time Firestore listener bounded to 200 most recent sessions (paused during Razorpay checkout)
  useEffect(() => {
    if (paused) return;

    const liveQuery = query(
      collection(db, 'liveVisitors'),
      orderBy('lastSeenAt', 'desc'),
      limit(200)
    );

    const unsubscribe = onSnapshot(
      liveQuery,
      (snapshot) => {
        const now = Date.now();
        const docs: LiveVisitorDoc[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const ts = data.lastSeenAt as Timestamp | null | undefined;
          const lastSeenMs = ts && typeof ts.toMillis === 'function' ? ts.toMillis() : now;
          docs.push({
            sessionId: typeof data.sessionId === 'string' ? data.sessionId : docSnap.id,
            page: (data.page as VisitorPageKey) || 'home',
            region: typeof data.region === 'string' ? data.region : 'All India',
            lastSeenMs,
          });
        });
        setRawVisitors(docs);
        setNowTick(now);
        setIsLiveConnected(true);
      },
      (error) => {
        console.warn('LiveVisitors listener warning:', error.message);
        setIsLiveConnected(false);
      }
    );

    const freshnessTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      setNowTick(Date.now());
    }, FRESHNESS_TICK_MS);

    return () => {
      unsubscribe();
      clearInterval(freshnessTimer);
    };
  }, [paused]);

  // 2a. Clean leave removal on actual tab close / provider unmount (skipped during active Razorpay/bank/UPI redirects)
  useEffect(() => {
    const sid = sessionIdRef.current;
    const visitorRef = doc(db, 'liveVisitors', sid);

    const handlePageHide = () => {
      if (pausedRef.current) return;
      if (docCreatedRef.current) {
        docCreatedRef.current = false;
        void deleteDoc(visitorRef).catch(() => undefined);
      }
    };

    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      if (docCreatedRef.current) {
        docCreatedRef.current = false;
        void deleteDoc(visitorRef).catch(() => undefined);
      }
    };
  }, []);

  // 2b. Heartbeat writer (initial register + 75s visibility-gated ping, suspended during Razorpay checkout)
  useEffect(() => {
    if (paused) return;

    const sid = sessionIdRef.current;
    const visitorRef = doc(db, 'liveVisitors', sid);
    let cancelled = false;

    const sendHeartbeat = async () => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

      const page = latestPageRef.current;
      const region = latestRegionRef.current;

      try {
        if (!docCreatedRef.current) {
          await setDoc(visitorRef, {
            sessionId: sid,
            page,
            region,
            createdAt: serverTimestamp(),
            lastSeenAt: serverTimestamp(),
          });
          docCreatedRef.current = true;
        } else {
          await updateDoc(visitorRef, {
            page,
            region,
            lastSeenAt: serverTimestamp(),
          });
        }
      } catch (err) {
        // If doc was purged while tab was inactive, recreate cleanly
        const msg = err instanceof Error ? err.message.toLowerCase() : '';
        if (msg.includes('no document to update') || msg.includes('not-found')) {
          docCreatedRef.current = false;
          try {
            await setDoc(visitorRef, {
              sessionId: sid,
              page,
              region,
              createdAt: serverTimestamp(),
              lastSeenAt: serverTimestamp(),
            });
            docCreatedRef.current = true;
          } catch {
            // Silently ignore transient offline errors
          }
        }
      }
    };

    void sendHeartbeat();

    const intervalId = setInterval(() => {
      void sendHeartbeat();
    }, HEARTBEAT_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void sendHeartbeat();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelled = true;
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [paused]);

  // 3. Update presence metadata when page or coarse Indian state changes (only after initial create & not paused)
  useEffect(() => {
    if (paused || !docCreatedRef.current) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const visitorRef = doc(db, 'liveVisitors', sessionIdRef.current);
    void updateDoc(visitorRef, {
      page: activePage,
      region: currentRegion,
      lastSeenAt: serverTimestamp(),
    }).catch(() => undefined);
  }, [activePage, currentRegion, paused]);

  const value = useMemo<LiveVisitorsContextValue>(() => {
    const cutoff = nowTick - ACTIVE_WINDOW_MS;
    const activeSessions = rawVisitors.filter((v) => v.lastSeenMs >= cutoff);
    const hasSelf = activeSessions.some((v) => v.sessionId === sessionIdRef.current);
    const liveCount = Math.max(1, activeSessions.length + (hasSelf ? 0 : 1));

    const regionSet = new Set<string>();
    activeSessions.forEach((v) => {
      if (v.region && v.region !== 'All India' && v.region !== 'India') {
        regionSet.add(v.region);
      }
    });
    if (currentRegion !== 'All India' && currentRegion !== 'India') {
      regionSet.add(currentRegion);
    }

    return {
      liveCount,
      activeRegions: Array.from(regionSet).slice(0, 6),
      isLiveConnected,
    };
  }, [rawVisitors, nowTick, isLiveConnected, currentRegion]);

  return (
    <LiveVisitorsContext.Provider value={value}>
      {children}
    </LiveVisitorsContext.Provider>
  );
};

export function useLiveVisitors(): LiveVisitorsContextValue {
  return useContext(LiveVisitorsContext);
}
