import React, { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../../lib/api.js';
import { supabase } from '../../lib/supabase.js';
import { PublicDisplayFeed } from '@smart-queue/shared';
import { Tv, Bell, Building2, Ticket, Users, Volume2, VolumeX, Maximize2, Minimize2 } from 'lucide-react';

export function PublicQueueDisplayPage() {
  const { branchId } = useParams<{ branchId: string }>();
  const [feed, setFeed] = useState<PublicDisplayFeed | null>(null);
  const [currentTime, setCurrentTime] = useState<string>('');
  const [lastCalledToken, setLastCalledToken] = useState<string | null>(null);
  const [hasNewAlert, setHasNewAlert] = useState<boolean>(false);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const announceToken = useCallback((ticketNumber: string, counterName: string) => {
    if (!audioEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(
        `Token ${ticketNumber}. Please proceed to ${counterName}.`
      );
      utterance.lang = 'en-IN';
      utterance.rate = 0.95;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Non-fatal if browser blocks speech
    }
  }, [audioEnabled]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  // Live Clock
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch Public Display Feed (Strictly non-PII)
  const fetchDisplayFeed = async () => {
    if (!branchId) return;
    try {
      const res = await api.get<PublicDisplayFeed>(`/public/display/${branchId}`);
      if (res.success && res.data) {
        setFeed(res.data);

        // Check if there is a newly called token
        const firstServing = res.data.currently_serving[0];
        const currentCalling = firstServing?.ticket_number;
        if (currentCalling && currentCalling !== lastCalledToken) {
          setLastCalledToken(currentCalling);
          setHasNewAlert(true);
          announceToken(currentCalling, firstServing.counter_name || 'assigned counter');
          setTimeout(() => setHasNewAlert(false), 5000);
        }
      }
    } catch (err) {
      console.error('Failed to update public display:', err);
    }
  };

  useEffect(() => {
    fetchDisplayFeed();

    // Realtime listener on queue_tickets for branch
    const channel = supabase
      .channel(`display_${branchId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'queue_tickets',
          filter: `branch_id=eq.${branchId}`,
        },
        () => {
          fetchDisplayFeed();
        }
      )
      .subscribe();

    // Fallback polling every 4 seconds
    const interval = setInterval(fetchDisplayFeed, 4000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, [branchId]);

  return (
    <div className="min-h-screen bg-slate-950 text-white font-sans flex flex-col justify-between select-none overflow-hidden p-6 sm:p-10">
      {/* Top TV Header Bar */}
      <header className="flex items-center justify-between border-b border-slate-800 pb-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-blue-600 flex items-center justify-center font-black text-2xl shadow-lg shadow-blue-500/20">
            SQ
          </div>
          <div>
            <h1 className="text-3xl font-black tracking-tight text-white">
              {feed?.organization_name || 'Smart Queue'}
            </h1>
            <p className="text-sm font-semibold text-blue-400 flex items-center gap-2 mt-0.5">
              <Building2 className="w-4 h-4" />
              {feed?.branch_name || 'Branch Display'} • Code: {feed?.branch_code || 'HQ'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setAudioEnabled((a) => !a)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
              audioEnabled
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            {audioEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            <span>{audioEnabled ? 'Audio On' : 'Audio Off'}</span>
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 transition-colors"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            <span className="hidden sm:inline">{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
          </button>
          <div className="text-right">
            <div className="text-4xl font-mono font-bold tracking-wider text-slate-100">
              {currentTime}
            </div>
            <span className="text-xs text-slate-400 uppercase tracking-widest font-medium">
              Live TV Display
            </span>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="grid grid-cols-12 gap-8 my-auto py-8">
        {/* Left Column: Currently Serving Counters (8 Columns) */}
        <div className="col-span-12 lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-xl font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
              <Tv className="w-5 h-5 text-blue-500" />
              Now Serving
            </h2>
            {feed && (
              <span className="text-sm font-semibold text-slate-400 bg-slate-900 px-3 py-1 rounded-full border border-slate-800 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-blue-400" />
                Waiting in line: <strong className="text-white">{feed.waiting_count}</strong>
              </span>
            )}
          </div>

          {!feed || feed.currently_serving.length === 0 ? (
            <div className="p-16 rounded-3xl bg-slate-900/60 border border-slate-800 text-center space-y-4">
              <Ticket className="w-16 h-16 text-slate-700 mx-auto" />
              <h3 className="text-2xl font-bold text-slate-400">All Counters Available</h3>
              <p className="text-slate-500 text-sm max-w-sm mx-auto">
                No tickets currently in service. Please listen for your token call.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {feed.currently_serving.map((item, idx) => (
                <div
                  key={idx}
                  className={`p-6 rounded-3xl border-2 transition-all ${
                    idx === 0 && hasNewAlert
                      ? 'border-amber-400 bg-amber-500/10 shadow-2xl shadow-amber-500/20 animate-pulse'
                      : 'border-slate-800 bg-slate-900/90 shadow-xl'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold uppercase tracking-widest text-blue-400 bg-blue-950/80 px-3 py-1 rounded-full border border-blue-800/40">
                      {item.counter_name} ({item.counter_number})
                    </span>
                    <span className="text-xs font-semibold text-slate-400">
                      {item.service_name}
                    </span>
                  </div>

                  <div className="text-center py-4">
                    <div className="text-6xl sm:text-7xl font-black tracking-tight text-white">
                      {item.ticket_number}
                    </div>
                  </div>

                  <div className="flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-400">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
                    Please Proceed to Counter
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Recently Called Ticker (4 Columns) */}
        <div className="col-span-12 lg:col-span-4">
          <div className="p-6 rounded-3xl bg-slate-900/70 border border-slate-800 h-full flex flex-col justify-between">
            <div>
              <h2 className="text-lg font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2 mb-4">
                <Bell className="w-5 h-5 text-amber-500" />
                Recently Called
              </h2>

              <div className="space-y-3">
                {!feed || feed.recently_called.length === 0 ? (
                  <p className="text-sm text-slate-500 py-6 text-center">No recent calls</p>
                ) : (
                  feed.recently_called.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800/80 flex items-center justify-between"
                    >
                      <div>
                        <span className="text-2xl font-black text-slate-100 mr-2">
                          {item.ticket_number}
                        </span>
                        <span className="text-xs text-slate-400 block">{item.service_name}</span>
                      </div>
                      <span className="text-xs font-bold text-blue-400 bg-blue-950/60 px-2.5 py-1 rounded-lg border border-blue-900/40">
                        {item.counter_name}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="pt-6 border-t border-slate-800/80 text-center text-xs text-slate-500">
              Smart Queue 2.0 • Digital Display Engine
            </div>
          </div>
        </div>
      </main>

      {/* Bottom Footer Notice */}
      <footer className="border-t border-slate-800 pt-4 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500">
        <p>Please watch the screen and listen for your token announcement.</p>
        <div className="flex items-center gap-2 mt-2 sm:mt-0">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          <span>Realtime Synchronized</span>
        </div>
      </footer>
    </div>
  );
}
