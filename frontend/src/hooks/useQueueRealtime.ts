import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { RealtimeChannel } from '@supabase/supabase-js';

export interface UseQueueRealtimeOptions {
  branchId?: string;
  ticketId?: string;
  onUpdate?: () => void;
}

/**
 * Custom React hook for robust Supabase Realtime synchronization with automatic cleanup,
 * reconnect refetching, and channel detachment.
 */
export function useQueueRealtime({ branchId, ticketId, onUpdate }: UseQueueRealtimeOptions) {
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const onUpdateRef = useRef(onUpdate);

  // Keep latest callback ref to prevent stale closures
  useEffect(() => {
    onUpdateRef.current = onUpdate;
  }, [onUpdate]);

  useEffect(() => {
    if (!branchId && !ticketId) return;

    const channelName = ticketId ? `realtime_ticket_${ticketId}` : `realtime_branch_${branchId}`;

    const channel = supabase.channel(channelName);

    if (ticketId) {
      channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'queue_tickets',
          filter: `id=eq.${ticketId}`,
        },
        () => {
          onUpdateRef.current?.();
        }
      );
    } else if (branchId) {
      channel
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'queue_tickets',
            filter: `branch_id=eq.${branchId}`,
          },
          () => {
            onUpdateRef.current?.();
          }
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'counters',
            filter: `branch_id=eq.${branchId}`,
          },
          () => {
            onUpdateRef.current?.();
          }
        );
    }

    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        setIsConnected(true);
        // Authoritative refetch on initial connect or reconnect
        onUpdateRef.current?.();
      } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') {
        setIsConnected(false);
      }
    });

    channelRef.current = channel;

    return () => {
      setIsConnected(false);
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [branchId, ticketId]);

  return { isConnected };
}
