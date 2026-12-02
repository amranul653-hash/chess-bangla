import type { RealtimeChannel } from '@supabase/supabase-js';
import type { Square } from 'chess.js';
import { getSupabaseBrowserClient, isSupabaseClientConfigured } from '../supabase/client';
import type { LanMatchRoom } from '../server/lanStore';
import type { TimeControlId } from '../../types/chess';
import type { LanRelayAction } from './roomRelay';

export type SupabaseLanEvent =
  | {
      type: 'host_announce';
      code: string;
      hostPeerId: string;
      hostName: string;
      timeControlId: TimeControlId;
      ts: number;
    }
  | {
      type: 'join_hello';
      code: string;
      joinerPeerId: string;
      joinerName: string;
      ts: number;
    }
  | {
      type: 'match_sync';
      code: string;
      match: LanMatchRoom;
      senderId: string;
      isInitialStart?: boolean;
      ts: number;
    }
  | {
      type: 'move_intent';
      code: string;
      senderId: string;
      from: Square;
      to: Square;
      promotion?: 'q' | 'r' | 'b' | 'n';
      ts: number;
    }
  | {
      type: 'action_intent';
      code: string;
      senderId: string;
      action: LanRelayAction;
      ts: number;
    }
  | {
      type: 'host_cancelled';
      code: string;
      senderId: string;
      ts: number;
    };

export interface SupabaseLanChannelHandle {
  isReady: () => boolean;
  send: (event: SupabaseLanEvent) => Promise<boolean>;
  close: () => Promise<void>;
}

export function isSupabaseLanRelayAvailable(): boolean {
  return isSupabaseClientConfigured();
}

export function openSupabaseLanChannel(params: {
  code: string;
  peerId: string;
  role: 'host' | 'guest';
  hostMeta?: { hostName: string; timeControlId: TimeControlId };
  onEvent: (event: SupabaseLanEvent) => void;
  onStatus?: (status: string) => void;
}): SupabaseLanChannelHandle | null {
  const client = getSupabaseBrowserClient();
  if (!client) return null;

  let closed = false;
  let subscribed = false;
  const queue: SupabaseLanEvent[] = [];

  const channelName = `cb-lan-room-${params.code}`;
  const channel: RealtimeChannel = client.channel(channelName, {
    config: {
      broadcast: { self: false, ack: false },
      presence: { key: params.peerId },
    },
  });

  channel.on('broadcast', { event: 'lan_event' }, (msg) => {
    if (closed) return;
    const payload = msg?.payload as SupabaseLanEvent | undefined;
    if (!payload || typeof payload !== 'object' || !payload.type) return;
    params.onEvent(payload);
  });

  channel.on('presence', { event: 'sync' }, () => {
    if (closed || params.role !== 'guest') return;
    const state = channel.presenceState() as Record<
      string,
      Array<{ role?: string; hostPeerId?: string; hostName?: string; timeControlId?: TimeControlId }>
    >;
    for (const entries of Object.values(state)) {
      for (const item of entries) {
        if (item.role === 'host' && item.hostPeerId && item.hostName) {
          params.onEvent({
            type: 'host_announce',
            code: params.code,
            hostPeerId: item.hostPeerId,
            hostName: item.hostName,
            timeControlId: item.timeControlId ?? '10m',
            ts: Date.now(),
          });
        }
      }
    }
  });

  channel.subscribe(async (status) => {
    if (closed) return;
    params.onStatus?.(status);
    if (status === 'SUBSCRIBED') {
      subscribed = true;
      if (params.role === 'host' && params.hostMeta) {
        try {
          await channel.track({
            role: 'host',
            hostPeerId: params.peerId,
            hostName: params.hostMeta.hostName,
            timeControlId: params.hostMeta.timeControlId,
          });
        } catch {
          // ignore presence track failures
        }
      }
      while (queue.length > 0 && !closed) {
        const next = queue.shift()!;
        await channel.send({
          type: 'broadcast',
          event: 'lan_event',
          payload: next,
        });
      }
    }
  });

  return {
    isReady: () => subscribed && !closed,
    send: async (event: SupabaseLanEvent) => {
      if (closed) return false;
      if (!subscribed) {
        queue.push(event);
        return true;
      }
      try {
        const res = await channel.send({
          type: 'broadcast',
          event: 'lan_event',
          payload: event,
        });
        return res === 'ok';
      } catch {
        return false;
      }
    },
    close: async () => {
      if (closed) return;
      closed = true;
      subscribed = false;
      queue.length = 0;
      try {
        await client.removeChannel(channel);
      } catch {
        // ignore
      }
    },
  };
}
