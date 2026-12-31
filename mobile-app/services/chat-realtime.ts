import { AppState, Platform, type AppStateStatus } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { io, type Socket } from 'socket.io-client';
import pako from 'pako';
import { apiRequest } from '@/services/api';
import { chatApi } from '@/services/chat-api';
import { getApiBaseUrl } from '@/services/env';

type Listener = (payload: Record<string, unknown>) => void;

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function decodeBase64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/=]/g, '');
  const len = clean.length;
  let pad = 0;
  if (clean.endsWith('==')) pad = 2;
  else if (clean.endsWith('=')) pad = 1;
  const outLen = Math.max(0, Math.floor((len * 3) / 4) - pad);
  const bytes = new Uint8Array(outLen);
  let p = 0;
  for (let i = 0; i < len; i += 4) {
    const c1 = BASE64_CHARS.indexOf(clean[i]);
    const c2 = BASE64_CHARS.indexOf(clean[i + 1]);
    const c3 = clean[i + 2] === '=' ? 0 : BASE64_CHARS.indexOf(clean[i + 2]);
    const c4 = clean[i + 3] === '=' ? 0 : BASE64_CHARS.indexOf(clean[i + 3]);
    const n = (c1 << 18) | (c2 << 12) | (c3 << 6) | c4;
    if (p < outLen) bytes[p++] = (n >> 16) & 255;
    if (p < outLen) bytes[p++] = (n >> 8) & 255;
    if (p < outLen) bytes[p++] = n & 255;
  }
  return bytes;
}

function utf8BytesToString(bytes: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') {
    return new TextDecoder('utf-8').decode(bytes);
  }
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  try {
    return decodeURIComponent(escape(out));
  } catch {
    return out;
  }
}

/**
 * Inflates gzipped Pusher payloads (`{ __gz: "<base64>" }`) in Hermes / React Native
 * using `pako` without relying on browser-only `DecompressionStream`.
 */
export function decodePusherPayload(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object') return {};
  const rec = raw as Record<string, unknown>;
  if (typeof rec.__gz === 'string' && rec.__gz.length > 0) {
    try {
      const bytes = decodeBase64ToBytes(rec.__gz);
      const inflatedBytes = pako.ungzip(bytes);
      const inflated =
        typeof inflatedBytes === 'string' ? inflatedBytes : utf8BytesToString(inflatedBytes);
      const parsed = JSON.parse(inflated);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return rec;
}

const SERVER_EVENTS = [
  'presence:update',
  'chat:error',
  'chat:send:ack',
  'chat:message',
  'chat:system_event',
  'chat:typing',
  'chat:read',
  'chat:delivered',
  'chat:message_edited',
  'chat:message_deleted',
  'chat:message:deleted',
  'chat:message:updated',
  'chat:thread:reply',
  'chat:message_pinned',
  'chat:reaction',
  'chat:poll_updated',
  'chat:group_created',
  'chat:group_updated',
  'chat:group_deleted',
  'chat:room_revoked',
  'chat:preference_updated',
  'chat:block_updated',
  'chat:conversation_pinned',
  'calendar:reminder-due',
  'calendar:event-shared',
  'calendar:event-revoked',
  'calendar:event-unshared',
  'calendar:rsvp-updated',
  'calendar:event-updated',
  'calendar:event-cancelled',
  'calendar:event-deleted',
  'calendar:deleted',
  'calendar:synced',
  'leave:updated',
  'punch:new',
  'notification:new',
  'notification:ack',
  'notification:read',
  'notification:unread',
  'notification:read-all',
  'notification:dismissed',
  'notification:deleted',
  'notification:cleared',
  'popup:new',
  'maintenance:updated',
  'announcement:published',
  'settings.updated',
  'field:sos:triggered',
  'field:sos:updated',
  'meeting:upcoming:sync',
  'call:error',
  'call:busy',
  'call:incoming',
  'call.incoming',
  'call:accepted',
  'call.accepted',
  'call:answered_elsewhere',
  'call.answered_elsewhere',
  'call:rejected',
  'call.rejected',
  'call:cancelled',
  'call.cancelled',
  'call:timeout',
  'call.timeout',
  'call:signal',
  'call:media-state',
  'call:chat',
  'call:ended',
  'call.ended',
  'call:participant_invited',
  'call:participant_joined',
  'call:participant_left',
  'call:participant:reconnecting',
  'call.participant.reconnecting',
  'call:participant:joined',
  'call.participant.joined',
  'call.reconnected',
  'group-call:incoming',
  'group-call:user_joined',
  'group-call:state_sync',
  'group-call:signal',
  'group-call:media_state',
  'group-call:invite_sent',
  'group-call:removed',
  'group-call:user_left',
  'group-call:ended',
] as const;

type PusherLike = {
  subscribe: (channel: string) => {
    bind: (event: string, cb: (data: unknown) => void) => void;
    unbind_all?: () => void;
  };
  unsubscribe?: (channel: string) => void;
  connect?: () => void;
  disconnect: () => void;
  connection?: {
    state?: string;
    bind?: (event: string, cb: (states: { current?: string; previous?: string }) => void) => void;
  };
};

class ChatRealtimeBus {
  private socket: Socket | null = null;
  private pusher: PusherLike | null = null;
  private pusherConnected = false;
  private pusherRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Map<string, Set<Listener>>();
  private statusListeners = new Set<(status: 'disconnected' | 'connecting' | 'connected' | 'reconnecting') => void>();
  private dedupeCache = new Map<string, number>();
  private joinedThreads = new Set<string>();
  private presenceTimer: ReturnType<typeof setInterval> | null = null;
  private appStateSub: { remove: () => void } | null = null;
  private netInfoUnsub: (() => void) | null = null;
  private currentCreds: { token: string; userId: string; tenantId: string } | null = null;
  private lastAppState: AppStateStatus = (AppState.currentState as AppStateStatus) || 'active';
  private status: 'disconnected' | 'connecting' | 'connected' | 'reconnecting' = 'disconnected';

  public getStatus() {
    return this.status;
  }

  public isSocketConnected(): boolean {
    return Boolean(this.socket?.connected);
  }

  public isPusherConnected(): boolean {
    return this.pusherConnected;
  }

  private setStatus(next: 'disconnected' | 'connecting' | 'connected' | 'reconnecting') {
    if (this.status === next) return;
    this.status = next;
    this.statusListeners.forEach((cb) => {
      try {
        cb(next);
      } catch {
        // ignore
      }
    });
  }

  public onStatus(cb: (status: 'disconnected' | 'connecting' | 'connected' | 'reconnecting') => void): () => void {
    this.statusListeners.add(cb);
    cb(this.status);
    return () => {
      this.statusListeners.delete(cb);
    };
  }

  public on(event: string, cb: Listener): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(cb);
    return () => {
      set?.delete(cb);
    };
  }

  private shouldDropDuplicate(event: string, data: Record<string, unknown>): boolean {
    const now = Date.now();
    // Prune stale entries lazily
    if (this.dedupeCache.size > 200) {
      for (const [k, ts] of this.dedupeCache.entries()) {
        if (now - ts > 4000) this.dedupeCache.delete(k);
      }
    }
    const id =
      (typeof data.id === 'string' && data.id) ||
      (typeof data.messageId === 'string' && data.messageId) ||
      (typeof data.callId === 'string' && data.callId) ||
      (typeof (data.message as Record<string, unknown> | undefined)?.id === 'string'
        ? String((data.message as Record<string, unknown>).id)
        : '');
    if (!id) return false;
    // Allow repeated signaling/media-state/in-call-chat packets with same callId
    if (
      event.includes('signal') ||
      event.includes('media-state') ||
      event.includes('media_state') ||
      event.includes('typing')
    ) {
      return false;
    }
    const normEvent = event.replace(/\./g, ':');
    const dedupeId =
      normEvent === 'call:chat'
        ? (typeof data.id === 'string' && data.id) || ''
        : id;
    if (!dedupeId) return false;
    const key = `${normEvent}::${dedupeId}`;
    const prev = this.dedupeCache.get(key);
    if (prev && now - prev < 3500) {
      return true;
    }
    this.dedupeCache.set(key, now);
    return false;
  }

  private dispatch(event: string, raw: unknown) {
    const payload = decodePusherPayload(raw);
    if (this.shouldDropDuplicate(event, payload)) return;
    const direct = this.listeners.get(event);
    if (direct) {
      direct.forEach((cb) => {
        try {
          cb(payload);
        } catch {
          // ignore listener errors
        }
      });
    }
    const anySet = this.listeners.get('*');
    if (anySet) {
      anySet.forEach((cb) => {
        try {
          cb({ __event: event, ...payload });
        } catch {
          // ignore
        }
      });
    }
  }

  public async connect(creds: { token: string; userId: string; tenantId: string }): Promise<void> {
    if (
      this.currentCreds &&
      this.currentCreds.userId === creds.userId &&
      this.currentCreds.token === creds.token &&
      (this.socket || this.pusher)
    ) {
      return;
    }

    this.disconnect();
    this.currentCreds = creds;
    this.setStatus('connecting');

    const baseUrl = getApiBaseUrl();

    // GAP-M030: Check /api/pusher/config FIRST so serverless backends (socketIoEnabled: false)
    // skip Socket.IO cleanly instead of looping 404 reconnect errors!
    const realtimeCfg = await chatApi.getPusherConfig().catch(() => ({
      enabled: false,
      key: null,
      cluster: null,
      socketIoEnabled: true,
    }));
    if (!this.currentCreds || this.currentCreds.userId !== creds.userId) {
      return;
    }

    // 1. Socket.IO primary transport (WebSocket) — ONLY when server advertises socketIoEnabled !== false
    if (realtimeCfg.socketIoEnabled !== false) {
      try {
        const sock = io(baseUrl, {
          auth: { token: creds.token },
          transports: ['websocket', 'polling'],
          reconnection: true,
          reconnectionAttempts: Infinity,
          reconnectionDelay: 1500,
          reconnectionDelayMax: 15000,
          timeout: 10000,
        });

        sock.on('connect', () => {
          this.setStatus('connected');
          sock.emit('join-tenant', creds.tenantId);
          for (const tid of this.joinedThreads) {
            sock.emit('chat:join', { threadId: tid });
          }
          this.dispatch('__reconnected', { transport: 'socket.io' });
        });

        sock.on('disconnect', () => {
          if (!this.pusher) {
            this.setStatus('reconnecting');
          }
        });

        sock.on('connect_error', () => {
          if (!this.pusher) {
            this.setStatus('reconnecting');
          }
        });

        for (const evt of SERVER_EVENTS) {
          sock.on(evt, (data: unknown) => this.dispatch(evt, data));
        }

        this.socket = sock;
      } catch {
        // Fallback to Pusher below
      }
    }

    // 2. Pusher Channels secondary/serverless transport
    void this.initPusher(creds, realtimeCfg);

    // 3. 30s presence heartbeat while foregrounded
    this.presenceTimer = setInterval(() => {
      if (AppState.currentState === 'active' && this.currentCreds) {
        void chatApi.updatePresence('online').catch(() => {});
      }
    }, 30000);

    // 4. AppState foreground/background hooks
    this.appStateSub = AppState.addEventListener('change', (nextState) => {
      const wasBg = this.lastAppState !== 'active';
      this.lastAppState = nextState;
      if (wasBg && nextState === 'active' && this.currentCreds) {
        if (this.socket && !this.socket.connected) {
          this.socket.connect();
        }
        if (this.pusher && !this.pusherConnected) {
          try {
            this.pusher.connect?.();
          } catch {
            void this.initPusher(this.currentCreds);
          }
        } else if (!this.pusher) {
          void this.initPusher(this.currentCreds);
        }
        void chatApi.updatePresence('online').catch(() => {});
        this.dispatch('__foreground_resume', {});
      } else if (nextState === 'background' && this.currentCreds) {
        // Keep Pusher alive in background for incoming calls/messages; only skip aggressive presence updates
      }
    });

    // 5. NetInfo reconnect hook
    this.netInfoUnsub = NetInfo.addEventListener((state) => {
      if (state.isConnected && this.currentCreds) {
        if (this.socket && !this.socket.connected) {
          this.socket.connect();
        }
        if (this.pusher && !this.pusherConnected) {
          try {
            this.pusher.connect?.();
          } catch {
            void this.initPusher(this.currentCreds);
          }
        } else if (!this.pusher) {
          void this.initPusher(this.currentCreds);
        }
        this.dispatch('__network_restored', {});
      }
    });
  }

  private async initPusher(
    creds: { token: string; userId: string; tenantId: string },
    preloadedCfg?: { enabled: boolean; key: string | null; cluster: string | null; authEndpoint?: string }
  ) {
    try {
      if (this.pusherRetryTimer) {
        clearTimeout(this.pusherRetryTimer);
        this.pusherRetryTimer = null;
      }
      const cfg = preloadedCfg ?? (await chatApi.getPusherConfig());
      if (!cfg.enabled || !cfg.key || !cfg.cluster) return;
      if (!this.currentCreds || this.currentCreds.userId !== creds.userId) return;

      if (this.pusher) {
        try {
          this.pusher.disconnect();
        } catch {
          // ignore
        }
        this.pusher = null;
        this.pusherConnected = false;
      }

      const mod =
        Platform.OS === 'web'
          ? await import('pusher-js')
          : await import('pusher-js/react-native').catch(() => import('pusher-js'));
      const PusherCtor = (mod.default || mod) as unknown as new (
        key: string,
        opts: Record<string, unknown>
      ) => PusherLike;

      // Custom fetch-based channelAuthorizer: immune to RN XMLHttpRequest header drops & auto-refreshes expired JWTs!
      const customAuthorizer = (
        params: { socketId: string; channelName: string },
        callback: (error: Error | null, authData: { auth: string; channel_data?: string } | null) => void
      ) => {
        void apiRequest<{ auth: string; channel_data?: string }>('/api/pusher/auth', {
          method: 'POST',
          body: {
            socket_id: params.socketId,
            channel_name: params.channelName,
          },
        })
          .then((res) => {
            if (res && typeof res.auth === 'string') {
              callback(null, res);
            } else {
              callback(new Error('Invalid Pusher auth response'), null);
            }
          })
          .catch((err) => {
            callback(err instanceof Error ? err : new Error('Pusher auth failed'), null);
          });
      };

      const client = new PusherCtor(cfg.key, {
        cluster: cfg.cluster,
        forceTLS: true,
        activityTimeout: 30000,
        pongTimeout: 15000,
        channelAuthorization: {
          transport: 'ajax',
          endpoint: cfg.authEndpoint || `${getApiBaseUrl()}/api/pusher/auth`,
          customHandler: customAuthorizer,
        },
        authorizer: (channel: { name: string }) => ({
          authorize: (
            socketId: string,
            callback: (error: Error | null, authData: { auth: string; channel_data?: string } | null) => void
          ) => customAuthorizer({ socketId, channelName: channel.name }, callback),
        }),
      });

      client.connection?.bind?.('state_change', (states) => {
        const cur = states?.current;
        if (cur === 'connected') {
          this.pusherConnected = true;
          this.setStatus('connected');
          this.dispatch('__reconnected', { transport: 'pusher' });
        } else if (cur === 'connecting' || cur === 'unavailable' || cur === 'failed') {
          this.pusherConnected = false;
          if (!this.socket?.connected) {
            this.setStatus('reconnecting');
          }
        }
      });

      const userChannel = client.subscribe(`private-user-${creds.userId}`);
      const tenantChannel = client.subscribe(`private-tenant-${creds.tenantId}`);

      userChannel.bind('pusher:subscription_succeeded', () => {
        this.pusherConnected = true;
        this.setStatus('connected');
      });

      userChannel.bind('pusher:subscription_error', () => {
        this.pusherConnected = false;
        if (this.currentCreds && !this.pusherRetryTimer) {
          this.pusherRetryTimer = setTimeout(() => {
            this.pusherRetryTimer = null;
            if (this.currentCreds) void this.initPusher(this.currentCreds);
          }, 5000);
        }
      });

      for (const evt of SERVER_EVENTS) {
        userChannel.bind(evt, (data: unknown) => this.dispatch(evt, data));
        tenantChannel.bind(evt, (data: unknown) => this.dispatch(evt, data));
      }

      this.pusher = client;
    } catch {
      this.pusherConnected = false;
      if (this.currentCreds && !this.pusherRetryTimer) {
        this.pusherRetryTimer = setTimeout(() => {
          this.pusherRetryTimer = null;
          if (this.currentCreds) void this.initPusher(this.currentCreds);
        }, 6000);
      }
    }
  }

  public disconnect() {
    this.currentCreds = null;
    this.pusherConnected = false;
    if (this.pusherRetryTimer) {
      clearTimeout(this.pusherRetryTimer);
      this.pusherRetryTimer = null;
    }
    if (this.presenceTimer) {
      clearInterval(this.presenceTimer);
      this.presenceTimer = null;
    }
    this.appStateSub?.remove();
    this.appStateSub = null;
    this.netInfoUnsub?.();
    this.netInfoUnsub = null;
    if (this.socket) {
      try {
        this.socket.removeAllListeners();
        this.socket.disconnect();
      } catch {
        // ignore
      }
      this.socket = null;
    }
    if (this.pusher) {
      try {
        this.pusher.disconnect();
      } catch {
        // ignore
      }
      this.pusher = null;
    }
    this.joinedThreads.clear();
    this.setStatus('disconnected');
  }

  // ── Outbound Emitters (Socket.IO primary, REST fallback) ──

  public joinThread(threadId: string) {
    if (!threadId) return;
    this.joinedThreads.add(threadId);
    if (this.socket?.connected) {
      this.socket.emit('chat:join', { threadId });
    }
  }

  public leaveThread(threadId: string) {
    if (!threadId) return;
    this.joinedThreads.delete(threadId);
    if (this.socket?.connected) {
      this.socket.emit('chat:leave', { threadId });
    }
  }

  public emitTyping(threadId: string, isTyping: boolean) {
    if (this.socket?.connected) {
      this.socket.emit('chat:typing', { threadId, isTyping });
    }
  }

  public emitRead(threadId: string) {
    if (this.socket?.connected) {
      this.socket.emit('chat:read', { threadId });
    }
    void chatApi.markThreadRead(threadId).catch(() => {});
  }

  public emitDelivered(threadId: string, messageIds: string[]) {
    if (messageIds.length === 0) return;
    if (this.socket?.connected) {
      this.socket.emit('chat:delivered', { threadId, messageIds });
    } else {
      void chatApi.acknowledgeDelivered(threadId, messageIds).catch(() => {});
    }
  }

  public emitCallEvent(event: string, payload: Record<string, unknown>) {
    if (this.socket?.connected) {
      this.socket.emit(event, payload);
    }
  }
}

export const chatRealtime = new ChatRealtimeBus();
