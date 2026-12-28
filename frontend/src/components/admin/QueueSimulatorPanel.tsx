import React, { useState } from 'react';
import { api } from '../../lib/api.js';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../ui/Card.js';
import { Button } from '../ui/Button.js';
import { Input } from '../ui/Input.js';
import { Badge } from '../ui/Badge.js';
import { Alert } from '../ui/Alert.js';
import { Play, RotateCcw, Sliders } from 'lucide-react';

interface SimulationResult {
  isSimulation: true;
  label: 'SIMULATION_DATA';
  summary: {
    effectiveCounters: number;
    effectiveDailyDemand: number;
    capacityPerHour: number;
    counterUtilizationPct: number;
    expectedWaitMinutes: number;
    projectedQueueLength: number;
    customerThroughputPerHour: number;
    peakHourCongestion: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
    recommendedStaffCount: number;
    staffingGap: number;
  };
  comparison: {
    currentWaitMinutes: number;
    optimizedCounters: number;
    optimizedWaitMinutes: number;
    waitReductionPct: number;
  };
  hourlyProfile: Array<{
    hourLabel: string;
    expectedArrivals: number;
    projectedQueueLength: number;
    expectedWaitMinutes: number;
    utilizationPct: number;
  }>;
}

const DEFAULT_PARAMS = {
  arrivalRatePerHour: 24,
  countersCount: 3,
  avgServiceMinutes: 10,
  staffCount: 4,
  appointmentVolume: 60,
  walkInVolume: 80,
  priorityPercent: 15,
  noShowPercent: 10,
  operatingHours: 8,
};

export function QueueSimulatorPanel() {
  const [params, setParams] = useState(DEFAULT_PARAMS);
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsRunning(true);
    setError(null);
    try {
      const res = await api.post<SimulationResult>('/intelligence/simulate', params);
      if (res.success && res.data) {
        setResult(res.data);
      } else {
        setError(res.error || 'Simulation failed');
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to run queue simulation');
    } finally {
      setIsRunning(false);
    }
  };

  const congestionVariant = (level: string) => {
    if (level === 'CRITICAL') return 'destructive';
    if (level === 'HIGH') return 'warning';
    if (level === 'MODERATE') return 'primary';
    return 'success';
  };

  return (
    <div className="space-y-5">
      <Alert
        variant="warning"
        title="SIMULATION DATA ONLY"
        message="This What-If Queue Simulator runs purely in memory on the TypeScript backend and never modifies live Supabase queue or appointment records."
      />

      {error && <Alert variant="error" message={error} onDismiss={() => setError(null)} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Sliders className="h-4 w-4 text-primary" />
              <CardTitle>Simulation Parameters</CardTitle>
            </div>
            <CardDescription>
              Configure arrival, staffing, appointment, and no-show assumptions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRun} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Arrival Rate (/hr)"
                  type="number"
                  min={1}
                  max={500}
                  value={params.arrivalRatePerHour}
                  onChange={(e) => setParams({ ...params, arrivalRatePerHour: Number(e.target.value) })}
                  required
                />
                <Input
                  label="Counters"
                  type="number"
                  min={1}
                  max={100}
                  value={params.countersCount}
                  onChange={(e) => setParams({ ...params, countersCount: Number(e.target.value) })}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Avg Service (min)"
                  type="number"
                  min={1}
                  max={180}
                  value={params.avgServiceMinutes}
                  onChange={(e) => setParams({ ...params, avgServiceMinutes: Number(e.target.value) })}
                  required
                />
                <Input
                  label="Staff Members"
                  type="number"
                  min={1}
                  max={200}
                  value={params.staffCount}
                  onChange={(e) => setParams({ ...params, staffCount: Number(e.target.value) })}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Appointment Volume"
                  type="number"
                  min={0}
                  max={2000}
                  value={params.appointmentVolume}
                  onChange={(e) => setParams({ ...params, appointmentVolume: Number(e.target.value) })}
                  required
                />
                <Input
                  label="Walk-In Volume"
                  type="number"
                  min={0}
                  max={2000}
                  value={params.walkInVolume}
                  onChange={(e) => setParams({ ...params, walkInVolume: Number(e.target.value) })}
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <Input
                  label="Priority (%)"
                  type="number"
                  min={0}
                  max={100}
                  value={params.priorityPercent}
                  onChange={(e) => setParams({ ...params, priorityPercent: Number(e.target.value) })}
                  required
                />
                <Input
                  label="No-Show (%)"
                  type="number"
                  min={0}
                  max={100}
                  value={params.noShowPercent}
                  onChange={(e) => setParams({ ...params, noShowPercent: Number(e.target.value) })}
                  required
                />
                <Input
                  label="Shift (hrs)"
                  type="number"
                  min={1}
                  max={24}
                  value={params.operatingHours}
                  onChange={(e) => setParams({ ...params, operatingHours: Number(e.target.value) })}
                  required
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <Button type="submit" size="sm" isLoading={isRunning}>
                  <Play className="h-3.5 w-3.5" />
                  Run Simulation
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setParams(DEFAULT_PARAMS);
                    setResult(null);
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="lg:col-span-7 space-y-4">
          {!result ? (
            <Card>
              <CardContent className="py-16 text-center text-xs text-muted-foreground">
                Configure parameters and click <strong>Run Simulation</strong> to evaluate expected wait times,
                utilization, congestion, and staffing recommendations.
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <Card>
                  <CardContent className="p-4">
                    <p className="text-[11px] text-muted-foreground">Expected Wait</p>
                    <p className="text-xl font-bold tabular-nums text-foreground mt-0.5">
                      {result.summary.expectedWaitMinutes} min
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <p className="text-[11px] text-muted-foreground">Projected Queue</p>
                    <p className="text-xl font-bold tabular-nums text-foreground mt-0.5">
                      {result.summary.projectedQueueLength} visitors
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <p className="text-[11px] text-muted-foreground">Counter Utilization</p>
                    <p className="text-xl font-bold tabular-nums text-foreground mt-0.5">
                      {result.summary.counterUtilizationPct}%
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <p className="text-[11px] text-muted-foreground">Throughput</p>
                    <p className="text-xl font-bold tabular-nums text-foreground mt-0.5">
                      {result.summary.customerThroughputPerHour} / hr
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <p className="text-[11px] text-muted-foreground">Peak Congestion</p>
                    <div className="mt-1">
                      <Badge variant={congestionVariant(result.summary.peakHourCongestion)}>
                        {result.summary.peakHourCongestion}
                      </Badge>
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <p className="text-[11px] text-muted-foreground">Recommended Staff</p>
                    <p className="text-xl font-bold tabular-nums text-foreground mt-0.5">
                      {result.summary.recommendedStaffCount}
                      {result.summary.staffingGap > 0 && (
                        <span className="text-xs font-normal text-amber-600 ml-1">
                          (+{result.summary.staffingGap} needed)
                        </span>
                      )}
                    </p>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle>Comparison Report: Current vs Optimized Counters</CardTitle>
                    <Badge variant="warning">SIMULATION</Badge>
                  </div>
                </CardHeader>
                <CardContent className="text-xs space-y-3">
                  <div className="grid grid-cols-3 gap-3 rounded-md border border-border bg-muted/30 p-3 text-center">
                    <div>
                      <div className="text-muted-foreground">Current Wait</div>
                      <div className="text-base font-semibold tabular-nums">{result.comparison.currentWaitMinutes} min</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">At {result.comparison.optimizedCounters} Counters</div>
                      <div className="text-base font-semibold tabular-nums text-emerald-600">
                        {result.comparison.optimizedWaitMinutes} min
                      </div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Wait Reduction</div>
                      <div className="text-base font-semibold tabular-nums text-primary">
                        {result.comparison.waitReductionPct}%
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-border text-[10px] uppercase text-muted-foreground">
                          <th className="py-2 pr-3">Hour</th>
                          <th className="py-2 pr-3 text-right">Arrivals</th>
                          <th className="py-2 pr-3 text-right">Queue</th>
                          <th className="py-2 pr-3 text-right">Est. Wait</th>
                          <th className="py-2 text-right">Utilization</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {result.hourlyProfile.map((pt) => (
                          <tr key={pt.hourLabel}>
                            <td className="py-1.5 pr-3 font-mono-token">{pt.hourLabel}</td>
                            <td className="py-1.5 pr-3 text-right tabular-nums">{pt.expectedArrivals}</td>
                            <td className="py-1.5 pr-3 text-right tabular-nums">{pt.projectedQueueLength}</td>
                            <td className="py-1.5 pr-3 text-right tabular-nums">{pt.expectedWaitMinutes}m</td>
                            <td className="py-1.5 text-right tabular-nums">{pt.utilizationPct}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
