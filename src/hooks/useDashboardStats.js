import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/services/supabase';
import { getAdminDashboardStats } from '@/services/ticketService';

/**
 * Loads live dashboard statistics and subscribes to Supabase Realtime changes
 * on tickets and scan_logs with lightweight debouncing for mobile smoothness.
 *
 * @param {string} [eventCode='NY27']
 */
export function useDashboardStats(eventCode = 'NY27') {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [realtimeStatus, setRealtimeStatus] = useState('connecting');
  const debounceRef = useRef(null);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const data = await getAdminDashboardStats(eventCode);
      setStats(data);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard stats.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [eventCode]);

  useEffect(() => {
    let active = true;

    const fetchQuietly = () => {
      getAdminDashboardStats(eventCode)
        .then((data) => {
          if (!active) return;
          setStats(data);
          setError('');
        })
        .catch((err) => {
          if (!active) return;
          setError(err instanceof Error ? err.message : 'Unable to load dashboard stats.');
        })
        .finally(() => {
          if (active) {
            setLoading(false);
            setRefreshing(false);
          }
        });
    };

    fetchQuietly();

    if (!supabase) {
      return undefined;
    }

    const scheduleRefresh = () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
      debounceRef.current = setTimeout(() => {
        if (active) {
          fetchQuietly();
        }
      }, 350);
    };

    const channel = supabase
      .channel(`admin-stats-${eventCode}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tickets' },
        scheduleRefresh
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'scan_logs' },
        scheduleRefresh
      )
      .subscribe((status) => {
        if (!active) return;
        if (status === 'SUBSCRIBED') {
          setRealtimeStatus('live');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setRealtimeStatus('offline');
        }
      });

    return () => {
      active = false;
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
      supabase.removeChannel(channel);
    };
  }, [eventCode]);

  return {
    stats,
    loading,
    refreshing,
    error,
    realtimeStatus,
    refresh,
  };
}
