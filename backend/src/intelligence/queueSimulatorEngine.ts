import { z } from 'zod';

export const queueSimulationInputSchema = z.object({
  arrivalRatePerHour: z.number().min(1).max(500),
  countersCount: z.number().int().min(1).max(100),
  avgServiceMinutes: z.number().min(1).max(180),
  staffCount: z.number().int().min(1).max(200),
  appointmentVolume: z.number().int().min(0).max(2000),
  walkInVolume: z.number().int().min(0).max(2000),
  priorityPercent: z.number().min(0).max(100),
  noShowPercent: z.number().min(0).max(100),
  operatingHours: z.number().min(1).max(24).default(8),
});

export type QueueSimulationInput = z.infer<typeof queueSimulationInputSchema>;

export interface SimulationHourlyPoint {
  hourLabel: string;
  expectedArrivals: number;
  projectedQueueLength: number;
  expectedWaitMinutes: number;
  utilizationPct: number;
}

export interface QueueSimulationResult {
  isSimulation: true;
  label: 'SIMULATION_DATA';
  inputs: QueueSimulationInput;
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
  hourlyProfile: SimulationHourlyPoint[];
}

// Typical healthcare arrival weights across an 8-hour shift
const HOURLY_WEIGHTS = [0.1, 0.14, 0.16, 0.15, 0.11, 0.13, 0.12, 0.09];

export class QueueSimulatorEngine {
  public runSimulation(input: QueueSimulationInput): QueueSimulationResult {
    const effectiveCounters = Math.max(1, Math.min(input.countersCount, input.staffCount));
    const effectiveAppointments = Math.round(input.appointmentVolume * (1 - input.noShowPercent / 100));
    const effectiveDailyDemand = effectiveAppointments + input.walkInVolume;

    const serviceRatePerCounterPerHour = 60 / input.avgServiceMinutes;
    const capacityPerHour = Number((effectiveCounters * serviceRatePerCounterPerHour).toFixed(2));

    // Blend configured arrivalRatePerHour with daily volume spread
    const volumeBasedHourly = effectiveDailyDemand / input.operatingHours;
    const blendedArrivalPerHour = Number(
      (0.6 * input.arrivalRatePerHour + 0.4 * volumeBasedHourly).toFixed(2)
    );

    const rawUtilization = blendedArrivalPerHour / Math.max(0.01, capacityPerHour);
    const counterUtilizationPct = Number(Math.min(150, rawUtilization * 100).toFixed(1));

    // Priority weighting reduces effective wait slightly for priority tier while regular absorbs queue
    const priorityFactor = 1 - (input.priorityPercent / 100) * 0.12;

    // M/M/c-inspired wait approximation with overload handling
    let expectedWaitMinutes: number;
    let projectedQueueLength: number;
    if (rawUtilization < 0.95) {
      const rho = rawUtilization;
      const baseQueue = (rho * rho) / Math.max(0.05, 1 - rho);
      projectedQueueLength = Math.max(0, Math.round(baseQueue * effectiveCounters * 0.5));
      expectedWaitMinutes = Math.max(
        1,
        Math.round(((projectedQueueLength + 0.5) / Math.max(0.1, capacityPerHour)) * 60 * priorityFactor)
      );
    } else {
      // Saturated queue growth over shift
      const excessPerHour = Math.max(1, blendedArrivalPerHour - capacityPerHour);
      projectedQueueLength = Math.round(excessPerHour * (input.operatingHours / 2) + effectiveCounters * 2);
      expectedWaitMinutes = Math.max(
        input.avgServiceMinutes,
        Math.round((projectedQueueLength / Math.max(0.1, capacityPerHour)) * 60 * priorityFactor)
      );
    }

    const customerThroughputPerHour = Number(
      Math.min(blendedArrivalPerHour, capacityPerHour).toFixed(1)
    );

    const peakHourCongestion: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL' =
      counterUtilizationPct >= 100
        ? 'CRITICAL'
        : counterUtilizationPct >= 85
          ? 'HIGH'
          : counterUtilizationPct >= 65
            ? 'MODERATE'
            : 'LOW';

    // Target 75% utilization for healthy healthcare SLA
    const recommendedStaffCount = Math.max(
      1,
      Math.ceil((blendedArrivalPerHour * 1.15) / (0.75 * serviceRatePerCounterPerHour))
    );
    const staffingGap = Math.max(0, recommendedStaffCount - input.staffCount);

    // Comparison: adding counters to meet recommended staffing (capped sensibly)
    const optimizedCounters = Math.max(effectiveCounters + 1, recommendedStaffCount);
    const optCapPerHour = optimizedCounters * serviceRatePerCounterPerHour;
    const optRho = Math.min(0.9, blendedArrivalPerHour / Math.max(0.01, optCapPerHour));
    const optQueue = Math.max(0, Math.round(((optRho * optRho) / Math.max(0.1, 1 - optRho)) * optimizedCounters * 0.4));
    const optimizedWaitMinutes = Math.max(
      1,
      Math.round(((optQueue + 0.3) / Math.max(0.1, optCapPerHour)) * 60)
    );
    const waitReductionPct =
      expectedWaitMinutes > 0
        ? Math.max(0, Math.round(((expectedWaitMinutes - optimizedWaitMinutes) / expectedWaitMinutes) * 100))
        : 0;

    const hoursCount = Math.min(12, Math.max(1, Math.round(input.operatingHours)));
    const hourlyProfile: SimulationHourlyPoint[] = [];
    let backlog = 0;

    for (let h = 0; h < hoursCount; h++) {
      const weight = HOURLY_WEIGHTS[h % HOURLY_WEIGHTS.length] * (8 / hoursCount);
      const arrivals = Math.max(1, Math.round(blendedArrivalPerHour * (weight * hoursCount)));
      backlog = Math.max(0, backlog + arrivals - Math.round(capacityPerHour));
      const util = Number(Math.min(150, (arrivals / Math.max(0.01, capacityPerHour)) * 100).toFixed(1));
      const wait = Math.max(
        1,
        Math.round(((backlog + arrivals * 0.25) / Math.max(0.1, capacityPerHour)) * 60)
      );
      const startHour = 9 + h;
      hourlyProfile.push({
        hourLabel: `${String(startHour).padStart(2, '0')}:00`,
        expectedArrivals: arrivals,
        projectedQueueLength: backlog,
        expectedWaitMinutes: wait,
        utilizationPct: util,
      });
    }

    return {
      isSimulation: true,
      label: 'SIMULATION_DATA',
      inputs: input,
      summary: {
        effectiveCounters,
        effectiveDailyDemand,
        capacityPerHour,
        counterUtilizationPct,
        expectedWaitMinutes,
        projectedQueueLength,
        customerThroughputPerHour,
        peakHourCongestion,
        recommendedStaffCount,
        staffingGap,
      },
      comparison: {
        currentWaitMinutes: expectedWaitMinutes,
        optimizedCounters,
        optimizedWaitMinutes,
        waitReductionPct,
      },
      hourlyProfile,
    };
  }
}

export const queueSimulatorEngine = new QueueSimulatorEngine();
