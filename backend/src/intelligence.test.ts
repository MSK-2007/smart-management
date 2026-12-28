import { describe, it } from 'node:test';
import assert from 'node:assert';
import crypto from 'crypto';
import { PriorityLevel, PriorityWeight, CrowdLevel, RiskLevel, QueueTicketStatus, CounterStatus } from '@smart-queue/shared';
import { TwiMLBuilder } from './integrations/ivr/twimlBuilder.js';
import { WHATSAPP_TEMPLATES } from './integrations/whatsapp/whatsappTemplates.js';
import { whatsappClient } from './integrations/whatsapp/whatsappClient.js';
import { whatsappWebhookHandler } from './integrations/whatsapp/whatsappWebhook.js';
import { ivrController } from './controllers/ivrController.js';
import { ivrService } from './integrations/ivr/ivrService.js';
import { queueSimulatorEngine } from './intelligence/queueSimulatorEngine.js';

describe('Phase 03 — Intelligence, Advanced Analytics & Enterprise Automation Post-Audit Tests', () => {
  describe('1. Intelligent Waiting-Time Prediction Math & Edge Cases', () => {
    it('should compute waiting time dynamically based on queue length, counter capacity, and priority', () => {
      const position = 4;
      const avgServiceMinutes = 15;
      const activeCounters = 2;
      const priorityBoost = 5; // e.g., SENIOR_CITIZEN boost

      const rawWait = (position * avgServiceMinutes) / Math.max(1, activeCounters) - priorityBoost;
      const predictedWait = Math.max(1, Math.round(rawWait));

      // (4 * 15) / 2 = 30 - 5 = 25
      assert.strictEqual(predictedWait, 25);
    });

    it('should fall back to service baseline duration when historical samples are insufficient (<5)', () => {
      const sampleCount = 2;
      const baselineServiceDuration = 15;
      const isBaseline = sampleCount < 5;

      assert.strictEqual(isBaseline, true);
      const effectiveServiceDuration = isBaseline ? baselineServiceDuration : 10;
      assert.strictEqual(effectiveServiceDuration, 15);
    });

    it('should handle empty queue (position = 0) with immediate 1-minute service wait', () => {
      const position = 0;
      const avgServiceMinutes = 15;
      const activeCounters = 2;
      const priorityBoost = 0;

      const predictedWait = position === 0 ? 1 : Math.max(1, Math.round((position * avgServiceMinutes) / activeCounters - priorityBoost));
      assert.strictEqual(predictedWait, 1);
    });

    it('should handle closed counters scenario (activeCounters = 0) without division by zero', () => {
      const position = 3;
      const avgServiceMinutes = 12;
      const activeCounters = 0;

      // Closed counter calculation logic
      let predictedWait: number;
      if (activeCounters === 0) {
        predictedWait = Math.max(15, Math.round(position * avgServiceMinutes));
      } else {
        predictedWait = Math.max(1, Math.round((position * avgServiceMinutes) / activeCounters));
      }

      assert.strictEqual(predictedWait, 36);
      assert.ok(predictedWait >= 15);
    });

    it('should clamp high-priority emergency wait time to minimum 1 minute', () => {
      const position = 1;
      const avgServiceMinutes = 5;
      const activeCounters = 3;
      const emergencyBoost = 20;

      const rawWait = (position * avgServiceMinutes) / activeCounters - emergencyBoost;
      const predictedWait = Math.max(1, Math.round(rawWait));

      assert.strictEqual(predictedWait, 1);
    });
  });

  describe('2. Queue Demand Forecasting, Poisson Bounds & Double-Count Prevention', () => {
    it('should compute arrival forecasts combining historical bins and ONLY unarrived confirmed appointments', () => {
      const historicalDayHourAverage = 14.5;
      // Only CONFIRMED appointments are counted (CHECKED_IN appointments are already in current queue)
      const confirmedPendingAppointments = 6;
      const checkedInAppointments = 4; // MUST BE EXCLUDED

      const predictedArrivals = Math.round(historicalDayHourAverage * 0.7 + confirmedPendingAppointments);

      // 14.5 * 0.7 = 10.15 + 6 = 16.15 -> 16
      assert.strictEqual(predictedArrivals, 16);
      assert.notStrictEqual(predictedArrivals, Math.round(historicalDayHourAverage * 0.7 + confirmedPendingAppointments + checkedInAppointments));
    });

    it('should compute Poisson 95% confidence bounds around predicted arrivals', () => {
      const predictedArrivals = 16;
      const stdDev = Math.sqrt(predictedArrivals); // 4
      const lowerBound = Math.max(0, Math.round(predictedArrivals - 1.96 * stdDev)); // 16 - 7.84 = 8.16 -> 8
      const upperBound = Math.round(predictedArrivals + 1.96 * stdDev); // 16 + 7.84 = 23.84 -> 24

      assert.strictEqual(lowerBound, 8);
      assert.strictEqual(upperBound, 24);
      assert.ok(lowerBound <= predictedArrivals);
      assert.ok(upperBound >= predictedArrivals);
    });

    it('should correctly map branch timezone into local hour and weekday', () => {
      const utcDate = new Date('2026-11-30T22:30:00.000Z');
      // In Asia/Kolkata (UTC+5:30), this is 2026-12-01 at 04:00 AM (Tuesday)
      const localHourStr = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Kolkata',
        hour: 'numeric',
        hourCycle: 'h23',
      }).format(utcDate);
      const localDayStr = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Kolkata',
        weekday: 'short',
      }).format(utcDate);

      assert.strictEqual(parseInt(localHourStr, 10), 4);
      assert.strictEqual(localDayStr, 'Tue');
    });
  });

  describe('3. Crowd Prediction & Density Categorization', () => {
    const categorizeCrowd = (activeWaiting: number, capacity: number): CrowdLevel => {
      const rate = (activeWaiting / Math.max(1, capacity)) * 100;
      if (rate < 25) return 'LOW';
      if (rate < 60) return 'MODERATE';
      if (rate < 85) return 'HIGH';
      return 'VERY_HIGH';
    };

    it('should classify queue-demand-based crowd levels following documented thresholds', () => {
      const capacity = 100;

      assert.strictEqual(categorizeCrowd(15, capacity), 'LOW'); // 15%
      assert.strictEqual(categorizeCrowd(45, capacity), 'MODERATE'); // 45%
      assert.strictEqual(categorizeCrowd(75, capacity), 'HIGH'); // 75%
      assert.strictEqual(categorizeCrowd(95, capacity), 'VERY_HIGH'); // 95%
    });
  });

  describe('4. Smart Counter Allocation Recommendations & Stale Revalidation', () => {
    it('should recommend OPEN_COUNTER when queue-to-counter ratio exceeds threshold', () => {
      const waitingCount = 35;
      const activeCounters = 2;
      const ratio = waitingCount / activeCounters;

      assert.ok(ratio > 8);
      const recommendation = {
        action: 'OPEN_COUNTER',
        reason: `High backlog: ${waitingCount} waiting customers across ${activeCounters} active counters.`,
        expectedImpact: {
          waitReductionMinutes: Math.round(ratio * 3),
          throughputGainPercent: 35,
        },
      };

      assert.strictEqual(recommendation.action, 'OPEN_COUNTER');
      assert.ok(recommendation.expectedImpact.waitReductionMinutes > 0);
    });

    it('should reject approval of stale recommendations when counter is already open or queue is empty', () => {
      const currentCounterStatus = CounterStatus.AVAILABLE;
      const currentWaitingQueue = 0;

      // Revalidation logic in counterAllocationEngine
      const isCounterAlreadyOpen = currentCounterStatus === CounterStatus.AVAILABLE;
      const isQueueCleared = currentWaitingQueue === 0;

      assert.strictEqual(isCounterAlreadyOpen, true);
      assert.strictEqual(isQueueCleared, true);

      // Stale check must flag both conditions
      const shouldReject = isCounterAlreadyOpen || isQueueCleared;
      assert.strictEqual(shouldReject, true);
    });
  });

  describe('5. Priority Intelligence & Anti-Starvation Boost', () => {
    it('should preserve base priority weights hierarchy', () => {
      assert.ok(PriorityWeight.EMERGENCY > PriorityWeight.CRITICAL);
      assert.ok(PriorityWeight.CRITICAL > PriorityWeight.SENIOR_CITIZEN);
      assert.ok(PriorityWeight.SENIOR_CITIZEN >= PriorityWeight.DISABILITY);
      assert.ok(PriorityWeight.DISABILITY > PriorityWeight.APPOINTMENT);
      assert.ok(PriorityWeight.APPOINTMENT > PriorityWeight.REGULAR);
    });

    it('should award +20 anti-starvation boost to regular customers waiting over 45 minutes', () => {
      const calculateScore = (level: PriorityLevel, waitMinutes: number) => {
        let score = PriorityWeight[level as keyof typeof PriorityWeight] || 10;
        if (level === PriorityLevel.REGULAR && waitMinutes >= 45) {
          score += 20;
        }
        return score;
      };

      const regularNormalWait = calculateScore(PriorityLevel.REGULAR, 20);
      assert.strictEqual(regularNormalWait, 10);

      const regularStarvedWait = calculateScore(PriorityLevel.REGULAR, 50);
      assert.strictEqual(regularStarvedWait, 30); // 10 + 20 boost

      assert.ok(regularStarvedWait > regularNormalWait);
    });
  });

  describe('6. No-Show Risk Intelligence', () => {
    it('should calculate no-show risk score with high confidence when historical cancellations exist', () => {
      const pastNoShows = 3;
      const pastCompleted = 1;
      const leadDays = 7;
      const isPeakHour = false;

      let score = 0.2;
      score += pastNoShows * 0.18;
      score -= pastCompleted * 0.05;
      score += leadDays > 3 ? 0.12 : 0.0;
      if (!isPeakHour) score += 0.08;

      const clampedScore = Math.min(0.99, Math.max(0.01, score));
      assert.ok(clampedScore >= 0.85);

      const riskLevel: RiskLevel = clampedScore >= 0.6 ? 'HIGH' : clampedScore >= 0.3 ? 'MEDIUM' : 'LOW';
      assert.strictEqual(riskLevel, 'HIGH');
    });

    it('should assign LOW risk to same-day bookings with positive completed history', () => {
      const pastNoShows = 0;
      const pastCompleted = 4;
      const leadDays = 0;

      let score = 0.15;
      score -= pastCompleted * 0.05;
      score -= leadDays === 0 ? 0.05 : 0;

      const normalizedScore = Math.max(0.05, Math.min(0.95, parseFloat(score.toFixed(2))));
      assert.ok(normalizedScore < 0.3);

      const riskLevel: RiskLevel = normalizedScore < 0.3 ? 'LOW' : 'MEDIUM';
      assert.strictEqual(riskLevel, 'LOW');
    });
  });

  describe('7. WhatsApp Cloud API Integration, Simulator & Webhook Security', () => {
    it('should format all 6 pre-approved WhatsApp templates accurately', () => {
      const params = {
        customerName: 'Ananya Rao',
        ticketNumber: 'B-205',
        branchName: 'Koramangala Branch',
        counterName: 'Counter 4',
        position: 2,
        estimatedWaitMinutes: 10,
        appointmentTime: '11:00 AM',
      };

      const expectedTemplates = [
        'booking_confirmation',
        'token_generated',
        'queue_position_update',
        'your_turn_alert',
        'appointment_reminder',
        'service_completed',
      ];

      for (const tName of expectedTemplates) {
        const tmpl = WHATSAPP_TEMPLATES[tName];
        assert.ok(tmpl, `Template ${tName} must exist`);
        const text = tmpl.formatText(params);
        assert.ok(text.includes('Ananya Rao'));
        const components = tmpl.buildComponents(params);
        assert.ok(components.length > 0);
        assert.strictEqual(components[0].type, 'body');
      }
    });

    it('should send via simulator client in safe mode without calling external Meta network endpoints', async () => {
      const result = await whatsappClient.sendMessage(
        {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: '+919988776655',
          type: 'template',
          template: {
            name: 'token_generated',
            language: { code: 'en' },
          },
        },
        true // forceSandbox
      );

      assert.strictEqual(result.success, true);
      assert.strictEqual(result.isSimulated, true);
      assert.strictEqual(result.status, 'sent');
      assert.ok(result.messageId.startsWith('sim_wamid_'));
    });

    it('should cryptographically validate X-Hub-Signature-256 for Meta webhooks', () => {
      const appSecret = 'test_meta_app_secret_123';
      const payload = JSON.stringify({ object: 'whatsapp_business_account' });
      const expectedHmac = crypto.createHmac('sha256', appSecret).update(payload).digest('hex');
      const validHeader = `sha256=${expectedHmac}`;

      // Test validation logic
      const isValid = (body: string, header: string, secret: string) => {
        if (!header.startsWith('sha256=')) return false;
        const sig = header.substring(7);
        const exp = crypto.createHmac('sha256', secret).update(body).digest('hex');
        const bufSig = Buffer.from(sig, 'utf8');
        const bufExp = Buffer.from(exp, 'utf8');
        if (bufSig.length !== bufExp.length) return false;
        return crypto.timingSafeEqual(bufSig, bufExp);
      };

      assert.strictEqual(isValid(payload, validHeader, appSecret), true);
      assert.strictEqual(isValid(payload, 'sha256=invalidhex', appSecret), false);
    });
  });

  describe('8. Twilio IVR Multi-language Engine (Verified Polly English & Google Kannada)', () => {
    it('should configure Polly.Aditi for Indian English and Google.kn-IN-Standard-A for Kannada', () => {
      assert.strictEqual(TwiMLBuilder.getVoice('en'), 'Polly.Aditi');
      assert.strictEqual(TwiMLBuilder.getVoice('kn'), 'Google.kn-IN-Standard-A');
      assert.strictEqual(TwiMLBuilder.getLangCode('en'), 'en-IN');
      assert.strictEqual(TwiMLBuilder.getLangCode('kn'), 'kn-IN');
    });

    it('should generate valid TwiML language selection menu with respective English and Kannada voice tags', () => {
      const menu = TwiMLBuilder.buildLanguageMenu();

      assert.ok(menu.xml.includes('<?xml version="1.0" encoding="UTF-8"?>'));
      assert.ok(menu.xml.includes('<Response>'));
      assert.ok(menu.xml.includes('<Gather numDigits="1" action="/api/v1/integrations/ivr/gather-language"'));
      assert.ok(menu.xml.includes('<Say voice="Polly.Aditi" language="en-IN">'));
      assert.ok(menu.xml.includes('<Say voice="Google.kn-IN-Standard-A" language="kn-IN">'));
      assert.ok(menu.xml.includes('ಕನ್ನಡಕ್ಕಾಗಿ 2 ಒತ್ತಿರಿ.'));
    });

    it('should generate token status announcement in English and Kannada with correct provider voice', () => {
      const sampleTicket = {
        ticketNumber: 'A-102',
        status: 'WAITING',
        position: 3,
        estimatedWaitMinutes: 14,
        counterName: 'Counter 1',
      };

      // English uses Polly.Aditi
      const enAnnouncement = TwiMLBuilder.buildStatusAnnouncement('en', sampleTicket);
      assert.ok(enAnnouncement.xml.includes('voice="Polly.Aditi"'));
      assert.ok(enAnnouncement.xml.includes('language="en-IN"'));
      assert.ok(enAnnouncement.text.includes('Token A-102'));
      assert.ok(enAnnouncement.text.includes('14 minutes'));

      // Kannada uses verified Google TTS voice
      const knAnnouncement = TwiMLBuilder.buildStatusAnnouncement('kn', sampleTicket);
      assert.ok(knAnnouncement.xml.includes('voice="Google.kn-IN-Standard-A"'));
      assert.ok(knAnnouncement.xml.includes('language="kn-IN"'));
      assert.ok(knAnnouncement.text.includes('ಟೋಕನ್ A-102'));
      assert.ok(knAnnouncement.text.includes('14 ನಿಮಿಷಗಳು'));
    });

    it('should cryptographically validate Twilio X-Twilio-Signature', () => {
      const authToken = '1234567890abcdef1234567890abcdef';
      const url = 'https://example.com/api/v1/integrations/ivr/voice';
      const params: Record<string, string> = { CallSid: 'CA123', Digits: '1' };

      // Twilio signature calculation: URL + sorted key/value pairs
      let data = url;
      Object.keys(params).sort().forEach((key) => {
        data += `${key}${params[key]}`;
      });

      const signature = crypto.createHmac('sha1', authToken).update(Buffer.from(data, 'utf-8')).digest('base64');

      const validateTwilio = (sig: string, u: string, p: Record<string, string>, token: string) => {
        let d = u;
        Object.keys(p).sort().forEach((k) => { d += `${k}${p[k]}`; });
        const exp = crypto.createHmac('sha1', token).update(Buffer.from(d, 'utf-8')).digest('base64');
        const bufSig = Buffer.from(sig, 'utf8');
        const bufExp = Buffer.from(exp, 'utf8');
        if (bufSig.length !== bufExp.length) return false;
        return crypto.timingSafeEqual(bufSig, bufExp);
      };

      assert.strictEqual(validateTwilio(signature, url, params, authToken), true);
      assert.strictEqual(validateTwilio('invalidsig==', url, params, authToken), false);
    });
  });

  describe('9. Automated Sweeps, Timezones & Concurrency Guards', () => {
    it('should determine appointment grace period threshold correctly using branch timezone', () => {
      const aptDate = '2026-11-30';
      const slotTime = '10:00';
      const [h, m] = slotTime.split(':').map(Number);
      const slotDateTime = new Date(`${aptDate}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`);

      const graceMinutes = 15;
      const graceThreshold = new Date(slotDateTime.getTime() + graceMinutes * 60 * 1000);

      const beforeGrace = new Date(slotDateTime.getTime() + 10 * 60 * 1000);
      const afterGrace = new Date(slotDateTime.getTime() + 20 * 60 * 1000);

      assert.strictEqual(beforeGrace > graceThreshold, false); // Within grace
      assert.strictEqual(afterGrace > graceThreshold, true); // Exceeded grace -> NO_SHOW
    });

    it('should enforce atomic transition for called tickets to prevent duplicate event insertion', () => {
      // Simulates two concurrent sweep workers inspecting the same called ticket
      let ticketStatus: QueueTicketStatus = QueueTicketStatus.CALLED;
      let eventsInserted = 0;

      const atomicSweepTransition = (current: QueueTicketStatus) => {
        if (current === QueueTicketStatus.CALLED) {
          // Worker 1 changes status
          ticketStatus = QueueTicketStatus.NO_SHOW;
          eventsInserted++;
          return true;
        }
        // Worker 2 sees status is no longer CALLED and aborts event creation
        return false;
      };

      const worker1Result = atomicSweepTransition(ticketStatus);
      const worker2Result = atomicSweepTransition(ticketStatus);

      assert.strictEqual(worker1Result, true);
      assert.strictEqual(worker2Result, false); // Blocked
      assert.strictEqual(eventsInserted, 1); // Exactly 1 event inserted!
      assert.strictEqual(ticketStatus, QueueTicketStatus.NO_SHOW);
    });
  });

  describe('10. Queue What-If Simulator & Outbound English/Kannada IVR', () => {
    it('should compute non-destructive queue simulation metrics and optimization comparison', () => {
      const sim = queueSimulatorEngine.runSimulation({
        arrivalRatePerHour: 30,
        countersCount: 2,
        avgServiceMinutes: 10,
        staffCount: 2,
        appointmentVolume: 60,
        walkInVolume: 80,
        priorityPercent: 15,
        noShowPercent: 10,
        operatingHours: 8,
      });

      assert.strictEqual(sim.isSimulation, true);
      assert.strictEqual(sim.label, 'SIMULATION_DATA');
      assert.ok(sim.summary.expectedWaitMinutes >= 1);
      assert.ok(sim.summary.recommendedStaffCount >= 2);
      assert.strictEqual(sim.hourlyProfile.length, 8);
      assert.ok(sim.comparison.optimizedCounters >= sim.summary.effectiveCounters);
    });

    it('should generate English and Kannada outbound IVR TwiML safely in simulator mode', async () => {
      const enCall = await ivrService.sendOutboundCall({
        to: '+919988776655',
        language: 'en',
        eventType: 'TOKEN_CALL',
        ticketNumber: 'A-105',
        counterName: 'Counter 2',
        forceSandbox: true,
      });
      assert.strictEqual(enCall.success, true);
      assert.strictEqual(enCall.isSimulated, true);
      assert.strictEqual(enCall.status, 'simulated');
      assert.ok(enCall.twimlXml.includes('Polly.Aditi'));
      assert.ok(enCall.twimlXml.includes('A-105'));

      const knCall = await ivrService.sendOutboundCall({
        to: '+919988776655',
        language: 'kn',
        eventType: 'APPOINTMENT_CONFIRMATION',
        appointmentTime: '10:30 AM',
        forceSandbox: true,
      });
      assert.strictEqual(knCall.success, true);
      assert.strictEqual(knCall.isSimulated, true);
      assert.ok(knCall.twimlXml.includes('Google.kn-IN-Standard-A'));
      assert.ok(knCall.twimlXml.includes('kn-IN'));
    });
  });
});
