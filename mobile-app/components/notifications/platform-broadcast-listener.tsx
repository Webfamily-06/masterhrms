import { useEffect, useRef } from 'react';
import { Href, usePathname, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { hrmsApi, type PlatformBroadcastItem } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { buildBroadcastDismissKey, useBroadcastPopupStore } from '@/store/broadcast-popup-store';

/**
 * Watches active Super Admin platform broadcasts (maintenance notices, festive wishes,
 * high-priority security alerts, announcements) and automatically presents the native
 * `sheets/broadcast-popup` formSheet when an un-dismissed `popup` / `both` item arrives.
 */
export function PlatformBroadcastListener() {
  const router = useRouter();
  const pathname = usePathname();
  const token = useAppStore((s) => s.token);
  const hydrated = useAppStore((s) => s.hydrated);
  const isLocked = useAppStore((s) => s.isLocked);
  const popupHydrated = useBroadcastPopupStore((s) => s.hydrated);
  const hydratePopups = useBroadcastPopupStore((s) => s.hydrate);
  const openPopup = useBroadcastPopupStore((s) => s.openPopup);
  const isDismissed = useBroadcastPopupStore((s) => s.isDismissed);
  const activePopup = useBroadcastPopupStore((s) => s.activePopup);
  const lastPresentedRef = useRef<string | null>(null);

  useEffect(() => {
    void hydratePopups();
  }, [hydratePopups]);

  const sessionStartedRef = useRef<string>(new Date().toISOString());
  const enqueuePopups = useBroadcastPopupStore((s) => s.enqueuePopups);

  const broadcastsQuery = useQuery<PlatformBroadcastItem[]>({
    queryKey: ['platform-active-popups'],
    queryFn: async () => {
      try {
        const res = await hrmsApi.getActivePlatformPopups(sessionStartedRef.current);
        if (Array.isArray(res.popups)) return res.popups;
      } catch {
        // Fallback to legacy broadcasts
      }
      const legacy = await hrmsApi.getActivePlatformBroadcasts();
      return legacy.filter((b) => b.displayMode === 'popup' || b.displayMode === 'both');
    },
    enabled: Boolean(hydrated && token && !isLocked),
    staleTime: 60_000,
    refetchInterval: 2 * 60_000,
    retry: false,
  });

  useEffect(() => {
    if (!popupHydrated || !token || isLocked) return;
    // Never interrupt splash, onboarding, auth, biometric lock, or an already open sheet
    if (
      !pathname ||
      pathname === '/' ||
      pathname.startsWith('/onboarding') ||
      pathname.startsWith('/auth') ||
      pathname.startsWith('/loading') ||
      pathname.startsWith('/permissions') ||
      pathname.startsWith('/sheets/broadcast-popup')
    ) {
      return;
    }
    if (activePopup) return;

    const list = (broadcastsQuery.data || []).filter((b) => {
      if (b.dismissedAt || isDismissed(b)) return false;
      const presentKey = buildBroadcastDismissKey(b);
      return lastPresentedRef.current !== presentKey;
    });

    if (list.length > 0) {
      const opened = enqueuePopups(list);
      if (opened) {
        lastPresentedRef.current = buildBroadcastDismissKey(opened);
        router.push('/sheets/broadcast-popup' as Href);
      }
    }
  }, [
    activePopup,
    broadcastsQuery.data,
    enqueuePopups,
    isDismissed,
    isLocked,
    openPopup,
    pathname,
    popupHydrated,
    router,
    token,
  ]);

  return null;
}
