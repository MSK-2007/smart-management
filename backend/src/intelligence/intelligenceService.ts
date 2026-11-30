import { waitingTimePredictor } from './waitingTimePredictor.js';
import { queueForecastEngine } from './queueForecastEngine.js';
import { crowdPredictionEngine } from './crowdPredictionEngine.js';
import { counterAllocationEngine } from './counterAllocationEngine.js';
import { priorityEngine } from './priorityEngine.js';
import { noShowRiskEngine } from './noShowRiskEngine.js';
import { PriorityLevel, AuthenticatedUser } from '@smart-queue/shared';

export class IntelligenceService {
  /**
   * Aggregates a comprehensive intelligence overview for a branch:
   * crowd level, demand forecasts, and counter allocation recommendations.
   */
  async getBranchIntelligenceOverview(branchId: string, orgId?: string) {
    const [crowd, forecasts, recommendations] = await Promise.all([
      crowdPredictionEngine.estimateBranchCrowd(branchId, orgId),
      queueForecastEngine.forecastBranchDemand(branchId, orgId),
      counterAllocationEngine.generateRecommendations(branchId, orgId),
    ]);

    return {
      branchId,
      crowd,
      forecasts,
      recommendations,
      generatedAt: new Date().toISOString(),
    };
  }

  async predictTicketWaitTime(
    branchId: string,
    serviceId: string,
    priorityLevel: PriorityLevel = PriorityLevel.REGULAR,
    ticketId?: string
  ) {
    return waitingTimePredictor.predictTicketWaitTime(branchId, serviceId, priorityLevel, ticketId);
  }

  async forecastDemand(branchId: string, orgId?: string) {
    return queueForecastEngine.forecastBranchDemand(branchId, orgId);
  }

  async estimateCrowd(branchId: string, orgId?: string) {
    return crowdPredictionEngine.estimateBranchCrowd(branchId, orgId);
  }

  async getCounterRecommendations(branchId: string, orgId?: string) {
    return counterAllocationEngine.generateRecommendations(branchId, orgId);
  }

  async approveRecommendation(recommendationId: string, actor: AuthenticatedUser) {
    return counterAllocationEngine.approveRecommendation(recommendationId, actor);
  }

  async dismissRecommendation(recommendationId: string, actor: AuthenticatedUser) {
    return counterAllocationEngine.dismissRecommendation(recommendationId, actor);
  }

  evaluatePriority(ticket: any) {
    return priorityEngine.evaluateTicketPriority(ticket);
  }

  async evaluateAppointmentRisk(appointmentId: string, orgId?: string) {
    return noShowRiskEngine.evaluateAppointmentRisk(appointmentId, orgId);
  }
}

export const intelligenceService = new IntelligenceService();
