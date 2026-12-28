import React, { useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api.js';
import {
  DEMO_CALL_LABEL,
  DemoCallLanguage,
  DemoCallStatus,
  buildDemoCallAnnouncement,
} from '../../lib/demoCall.js';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../ui/Card.js';
import { Button } from '../ui/Button.js';
import { Badge } from '../ui/Badge.js';
import { Select } from '../ui/Select.js';
import {
  PhoneCall,
  PhoneOff,
  Volume2,
  VolumeX,
  AlertTriangle,
  History,
  CheckCircle2,
  XCircle,
  Radio,
} from 'lucide-react';

export type { DemoCallLanguage, DemoCallStatus };

export interface DemoCallRequest {
  id: string;
  ticketNumber: string;
  counterName: string;
  customerName?: string;
  customerPhone?: string;
  language: DemoCallLanguage;
  simulateFailure?: boolean;
}

export interface DemoCallHistoryEntry {
  id: string;
  ticketNumber: string;
  counterName: string;
  language: DemoCallLanguage;
  status: DemoCallStatus;
  spokenText: string;
  timestamp: string;
}

interface SimulatedPhoneCallPanelProps {
  callRequest: DemoCallRequest | null;
  preferredLanguage: DemoCallLanguage;
  onChangeLanguage: (lang: DemoCallLanguage) => void;
  autoCallEnabled: boolean;
  onToggleAutoCall: (enabled: boolean) => void;
  onManualDemoCall: () => void;
  onSimulateFailedCall: () => void;
  canCallCurrent: boolean;
}

export function SimulatedPhoneCallPanel({
  callRequest,
  preferredLanguage,
  onChangeLanguage,
  autoCallEnabled,
  onToggleAutoCall,
  onManualDemoCall,
  onSimulateFailedCall,
  canCallCurrent,
}: SimulatedPhoneCallPanelProps) {
  const [activeCall, setActiveCall] = useState<{
    id: string;
    ticketNumber: string;
    counterName: string;
    customerName?: string;
    customerPhone?: string;
    language: DemoCallLanguage;
    status: DemoCallStatus;
    spokenText: string;
    callSid: string;
  } | null>(null);
  const [history, setHistory] = useState<DemoCallHistoryEntry[]>([]);
  const [ttsMuted, setTtsMuted] = useState(false);
  const [ttsSupported] = useState(
    typeof window !== 'undefined' && 'speechSynthesis' in window
  );

  const timersRef = useRef<number[]>([]);
  const lastHandledIdRef = useRef<string | null>(null);

  const clearTimers = () => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  };

  const speakAnnouncement = (text: string, lang: DemoCallLanguage) => {
    if (ttsMuted || !ttsSupported) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang === 'kn' ? 'kn-IN' : 'en-IN';
      utterance.rate = 0.95;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Non-fatal if browser blocks autoplay speech
    }
  };

  const upsertHistory = (entry: DemoCallHistoryEntry) => {
    setHistory((prev) => {
      const idx = prev.findIndex((h) => h.id === entry.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = entry;
        return copy;
      }
      return [entry, ...prev].slice(0, 15);
    });
  };

  useEffect(() => {
    if (!callRequest || callRequest.id === lastHandledIdRef.current) return;
    lastHandledIdRef.current = callRequest.id;
    clearTimers();

    const fallbackText = buildDemoCallAnnouncement(
      callRequest.language,
      callRequest.ticketNumber,
      callRequest.counterName
    );
    const timestamp = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    setActiveCall({
      id: callRequest.id,
      ticketNumber: callRequest.ticketNumber,
      counterName: callRequest.counterName,
      customerName: callRequest.customerName,
      customerPhone: callRequest.customerPhone,
      language: callRequest.language,
      status: 'Initiated',
      spokenText: fallbackText,
      callSid: `CA_demo_${Date.now()}`,
    });

    upsertHistory({
      id: callRequest.id,
      ticketNumber: callRequest.ticketNumber,
      counterName: callRequest.counterName,
      language: callRequest.language,
      status: 'Initiated',
      spokenText: fallbackText,
      timestamp,
    });

    let cancelled = false;

    const runCallLifecycle = async () => {
      let resolvedText = fallbackText;
      let resolvedSid = `CA_demo_${Date.now()}`;

      try {
        const res = await api.post<{
          callSid: string;
          isSimulated: boolean;
          spokenText: string;
        }>('/integrations/ivr/call', {
          to: callRequest.customerPhone || '+910000000000',
          language: callRequest.language,
          eventType: 'TOKEN_CALL',
          ticketNumber: callRequest.ticketNumber,
          counterName: callRequest.counterName,
          forceSandbox: true,
        });
        if (res.success && res.data) {
          resolvedText = res.data.spokenText || fallbackText;
          resolvedSid = res.data.callSid || resolvedSid;
        }
      } catch {
        // Keep local fallback text in Demo Mode even if network request fails
      }

      if (cancelled) return;

      const t1 = window.setTimeout(() => {
        setActiveCall((prev) =>
          prev && prev.id === callRequest.id
            ? { ...prev, status: 'Ringing', spokenText: resolvedText, callSid: resolvedSid }
            : prev
        );
        upsertHistory({
          id: callRequest.id,
          ticketNumber: callRequest.ticketNumber,
          counterName: callRequest.counterName,
          language: callRequest.language,
          status: 'Ringing',
          spokenText: resolvedText,
          timestamp,
        });
      }, 650);

      const shouldFail = Boolean(callRequest.simulateFailure) || !callRequest.customerPhone;

      const t2 = window.setTimeout(() => {
        const nextStatus: DemoCallStatus = shouldFail ? 'Failed' : 'Answered';
        setActiveCall((prev) =>
          prev && prev.id === callRequest.id ? { ...prev, status: nextStatus } : prev
        );
        upsertHistory({
          id: callRequest.id,
          ticketNumber: callRequest.ticketNumber,
          counterName: callRequest.counterName,
          language: callRequest.language,
          status: nextStatus,
          spokenText: resolvedText,
          timestamp,
        });
        if (nextStatus === 'Answered') {
          speakAnnouncement(resolvedText, callRequest.language);
        }
      }, 1500);

      timersRef.current.push(t1, t2);

      if (!shouldFail) {
        const t3 = window.setTimeout(() => {
          setActiveCall((prev) =>
            prev && prev.id === callRequest.id ? { ...prev, status: 'Completed' } : prev
          );
          upsertHistory({
            id: callRequest.id,
            ticketNumber: callRequest.ticketNumber,
            counterName: callRequest.counterName,
            language: callRequest.language,
            status: 'Completed',
            spokenText: resolvedText,
            timestamp,
          });
        }, 4200);
        timersRef.current.push(t3);
      }
    };

    runCallLifecycle();

    return () => {
      cancelled = true;
      clearTimers();
    };
  }, [callRequest]);

  useEffect(() => {
    return () => {
      clearTimers();
      if (ttsSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [ttsSupported]);

  const handleEndOrDismissCall = () => {
    clearTimers();
    if (ttsSupported) window.speechSynthesis.cancel();
    if (activeCall && activeCall.status !== 'Completed' && activeCall.status !== 'Failed') {
      const finishedStatus: DemoCallStatus = 'Completed';
      setActiveCall({ ...activeCall, status: finishedStatus });
      upsertHistory({
        id: activeCall.id,
        ticketNumber: activeCall.ticketNumber,
        counterName: activeCall.counterName,
        language: activeCall.language,
        status: finishedStatus,
        spokenText: activeCall.spokenText,
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      });
    } else {
      setActiveCall(null);
    }
  };

  const statusBadgeVariant = (status: DemoCallStatus) => {
    if (status === 'Completed' || status === 'Answered') return 'success';
    if (status === 'Failed') return 'destructive';
    if (status === 'Ringing') return 'warning';
    return 'primary';
  };

  return (
    <Card className="border-amber-300/80 dark:border-amber-800/60">
      <CardHeader className="border-b border-border bg-amber-50/60 dark:bg-amber-950/20 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PhoneCall className="h-4 w-4 text-amber-700 dark:text-amber-400" />
            <div>
              <CardTitle className="text-sm font-semibold">
                Voice Call Announcement (Demo Mode)
              </CardTitle>
              <CardDescription className="text-[11px]">
                Browser Text-to-Speech simulation — Twilio integration preserved for production activation.
              </CardDescription>
            </div>
          </div>
          <Badge variant="warning" className="font-semibold tracking-wide">
            {DEMO_CALL_LABEL}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="p-4 space-y-4">
        {/* Controls */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-40">
              <Select
                label="Announcement Language"
                value={preferredLanguage}
                onChange={(e) => onChangeLanguage(e.target.value as DemoCallLanguage)}
                options={[
                  { value: 'en', label: 'English (en-IN)' },
                  { value: 'kn', label: 'Kannada (kn-IN)' },
                ]}
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-foreground pt-4 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoCallEnabled}
                onChange={(e) => onToggleAutoCall(e.target.checked)}
                className="rounded border-input"
              />
              Auto-trigger demo call on Call Next / Recall
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setTtsMuted((m) => !m)}
            >
              {ttsMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              {ttsMuted ? 'Unmute TTS' : 'TTS Active'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!canCallCurrent}
              onClick={onManualDemoCall}
            >
              <PhoneCall className="h-3.5 w-3.5" />
              Test Demo Call
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!canCallCurrent}
              onClick={onSimulateFailedCall}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Simulate Failed
            </Button>
          </div>
        </div>

        {/* Active Simulated Outgoing Call Card */}
        {activeCall && (
          <div className="rounded-lg border border-border bg-muted/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/10 text-primary">
                  {activeCall.status === 'Completed' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : activeCall.status === 'Failed' ? (
                    <XCircle className="h-4 w-4 text-destructive" />
                  ) : (
                    <Radio className="h-4 w-4 animate-pulse" />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-foreground font-mono-token">
                      {activeCall.ticketNumber}
                    </span>
                    <span className="text-xs text-muted-foreground">→ {activeCall.counterName}</span>
                    <Badge variant={statusBadgeVariant(activeCall.status)}>{activeCall.status}</Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {activeCall.customerName || 'Visitor'} ({activeCall.customerPhone || 'No phone on file'}) ·{' '}
                    {activeCall.language === 'kn' ? 'Kannada' : 'English'} · Sim ID: {activeCall.callSid}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => speakAnnouncement(activeCall.spokenText, activeCall.language)}
                  disabled={!ttsSupported}
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  Replay Voice
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={handleEndOrDismissCall}
                >
                  <PhoneOff className="h-3.5 w-3.5" />
                  {activeCall.status === 'Completed' || activeCall.status === 'Failed'
                    ? 'Dismiss'
                    : 'End Call'}
                </Button>
              </div>
            </div>

            <div className="rounded border border-border bg-card px-3 py-2 text-xs text-foreground">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block mb-0.5">
                Spoken Announcement ({activeCall.language === 'kn' ? 'Kannada' : 'English'})
              </span>
              {activeCall.spokenText}
            </div>
          </div>
        )}

        {/* Simulated Call History */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <History className="h-3.5 w-3.5" />
            <span>Simulated Call History ({history.length})</span>
          </div>

          {history.length === 0 ? (
            <div className="rounded-md border border-dashed border-border py-4 text-center text-xs text-muted-foreground">
              No simulated calls yet. Call a token or click <strong>Test Demo Call</strong> above.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/50">
                  <tr className="border-b border-border text-[10px] uppercase text-muted-foreground">
                    <th className="p-2">Token</th>
                    <th className="p-2">Counter</th>
                    <th className="p-2">Language</th>
                    <th className="p-2">Status</th>
                    <th className="p-2 text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {history.map((item) => (
                    <tr key={item.id}>
                      <td className="p-2 font-mono-token font-semibold text-foreground">{item.ticketNumber}</td>
                      <td className="p-2 text-muted-foreground">{item.counterName}</td>
                      <td className="p-2">{item.language === 'kn' ? 'Kannada' : 'English'}</td>
                      <td className="p-2">
                        <Badge variant={statusBadgeVariant(item.status)}>{item.status}</Badge>
                      </td>
                      <td className="p-2 text-right tabular-nums text-muted-foreground">{item.timestamp}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
