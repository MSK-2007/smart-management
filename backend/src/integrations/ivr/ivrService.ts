import { supabaseAdmin } from '../../config/supabase.js';
import { env } from '../../config/env.js';
import { IVRLanguage, IVRSimulateRequest, IVRSimulateResponse } from './ivrTypes.js';
import { TwiMLBuilder } from './twimlBuilder.js';
import { QueueTicketStatus } from '@smart-queue/shared';
import { waitingTimePredictor } from '../../intelligence/waitingTimePredictor.js';
import { logger } from '../../utils/logger.js';

export class IVRService {
  /**
   * Look up ticket by user-entered digits (e.g. '101' matches 'A-101' or daily_sequence 101)
   */
  public async lookupTicketByDigits(digits: string): Promise<{
    ticketNumber: string;
    status: string;
    position: number;
    estimatedWaitMinutes: number;
    counterName?: string;
  } | null> {
    const cleanDigits = digits.trim().replace(/\D/g, '');
    if (!cleanDigits) return null;

    try {
      // Find today's tickets
      const today = new Date().toISOString().split('T')[0];
      const { data: tickets, error } = await supabaseAdmin
        .from('queue_tickets')
        .select(`
          id,
          ticket_number,
          daily_sequence,
          priority_level,
          status,
          service_id,
          branch_id,
          counter_id,
          issued_at
        `)
        .gte('issued_at', `${today}T00:00:00.000Z`)
        .order('issued_at', { ascending: false });

      if (error) {
        logger.error('[IVR Ticket Lookup DB Error]:', error.message);
        return null;
      }
      if (!tickets || tickets.length === 0) {
        return null;
      }

      // Match either daily sequence or ticket number substring
      const matched = tickets.find((t: { daily_sequence: number; ticket_number: string }) => {
        const seqMatch = String(t.daily_sequence) === cleanDigits;
        const numClean = t.ticket_number.replace(/\D/g, '');
        return seqMatch || numClean === cleanDigits || t.ticket_number.endsWith(cleanDigits);
      });

      if (!matched) {
        return null;
      }

      // Calculate position among waiting tickets for same service/branch
      let position = 1;
      let estimatedWaitMinutes = 15;

      if (matched.status === QueueTicketStatus.WAITING) {
        const { count } = await supabaseAdmin
          .from('queue_tickets')
          .select('*', { count: 'exact', head: true })
          .eq('branch_id', matched.branch_id)
          .eq('service_id', matched.service_id)
          .eq('status', QueueTicketStatus.WAITING)
          .lt('issued_at', matched.issued_at);

        position = (count || 0) + 1;

        // Use predictor
        const prediction = await waitingTimePredictor.predictTicketWaitTime(
          matched.branch_id,
          matched.service_id,
          (matched as any).priority_level,
          matched.id
        );
        estimatedWaitMinutes = prediction.predictedWaitMinutes;
      }

      let counterName: string | undefined;
      if (matched.counter_id) {
        const { data: counterRow } = await supabaseAdmin
          .from('counters')
          .select('name')
          .eq('id', matched.counter_id)
          .maybeSingle();
        counterName = counterRow?.name || undefined;
      }

      return {
        ticketNumber: matched.ticket_number,
        status: matched.status,
        position,
        estimatedWaitMinutes,
        counterName,
      };
    } catch (err) {
      logger.error('[IVR Ticket Lookup Error]:', err);
      return null;
    }
  }

  /**
   * Run IVR Simulator flow for interactive admin console test
   */
  public async simulateCall(req: IVRSimulateRequest): Promise<IVRSimulateResponse> {
    const callSid = `CA_sim_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const language: IVRLanguage = req.language || 'en';

    if (req.action === 'INCOMING_CALL') {
      const menu = TwiMLBuilder.buildLanguageMenu();
      return {
        callSid,
        step: 'LANGUAGE_SELECTION',
        language: 'en',
        spokenText: menu.text,
        twimlXml: menu.xml,
      };
    }

    if (req.action === 'SELECT_LANGUAGE') {
      const prompt = TwiMLBuilder.buildTokenPrompt(language);
      return {
        callSid,
        step: 'TOKEN_INPUT',
        language,
        spokenText: prompt.text,
        twimlXml: prompt.xml,
      };
    }

    if (req.action === 'QUERY_TOKEN') {
      const tokenNumber = req.tokenNumber || '101';
      const ticket = await this.lookupTicketByDigits(tokenNumber);

      if (ticket) {
        const announcement = TwiMLBuilder.buildStatusAnnouncement(language, ticket);
        return {
          callSid,
          step: 'STATUS_ANNOUNCEMENT',
          language,
          spokenText: announcement.text,
          twimlXml: announcement.xml,
          ticketFound: true,
          ticketDetails: ticket,
        };
      } else {
        // Fallback for simulation if no live ticket in DB
        const fallbackTicket = {
          ticketNumber: req.tokenNumber || 'A-101',
          status: 'WAITING',
          position: 2,
          estimatedWaitMinutes: 12,
          counterName: 'Counter 2',
        };
        const announcement = TwiMLBuilder.buildStatusAnnouncement(language, fallbackTicket);
        return {
          callSid,
          step: 'STATUS_ANNOUNCEMENT_SIMULATED',
          language,
          spokenText: announcement.text,
          twimlXml: announcement.xml,
          ticketFound: true,
          ticketDetails: fallbackTicket,
        };
      }
    }

    // Default welcome
    const menu = TwiMLBuilder.buildLanguageMenu();
    return {
      callSid,
      step: 'WELCOME',
      language: 'en',
      spokenText: menu.text,
      twimlXml: menu.xml,
    };
  }

  /**
   * Initiate an outbound voice notification call via Twilio REST API.
   * Uses simulator mode when Twilio credentials are not configured or forceSandbox=true.
   */
  public async sendOutboundCall(params: {
    to: string;
    language: IVRLanguage;
    eventType: 'APPOINTMENT_CONFIRMATION' | 'APPOINTMENT_REMINDER' | 'TOKEN_CALL' | 'QUEUE_STATUS' | 'MISSED_APPOINTMENT';
    ticketNumber?: string;
    counterName?: string;
    appointmentTime?: string;
    forceSandbox?: boolean;
  }): Promise<{
    success: boolean;
    callSid: string;
    isSimulated: boolean;
    status: 'queued' | 'simulated' | 'failed';
    twimlXml: string;
    spokenText: string;
    error?: string;
  }> {
    const voice = TwiMLBuilder.getVoice(params.language);
    const langCode = TwiMLBuilder.getLangCode(params.language);

    let spokenText = '';
    if (params.eventType === 'TOKEN_CALL') {
      spokenText =
        params.language === 'kn'
          ? `ಸ್ಮಾರ್ಟ್ ಕ್ಯೂ ಪ್ರಕಟಣೆ. ಟೋಕನ್ ${params.ticketNumber || ''}, ದಯವಿಟ್ಟು ${params.counterName || 'ಕೌಂಟರ್'} ಗೆ ತೆರಳಿ.`
          : `Smart Queue alert. Token ${params.ticketNumber || ''}, please proceed to ${params.counterName || 'your assigned counter'}.`;
    } else if (params.eventType === 'APPOINTMENT_CONFIRMATION') {
      spokenText =
        params.language === 'kn'
          ? `ನಿಮ್ಮ ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ${params.appointmentTime || ''} ಕ್ಕೆ ದೃಢೀಕರಿಸಲ್ಪಟ್ಟಿದೆ. ಧನ್ಯವಾದಗಳು.`
          : `Your Smart Queue appointment is confirmed for ${params.appointmentTime || 'your scheduled time'}. Thank you.`;
    } else if (params.eventType === 'APPOINTMENT_REMINDER') {
      spokenText =
        params.language === 'kn'
          ? `ನೆನಪು: ನಿಮ್ಮ ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ${params.appointmentTime || ''} ಕ್ಕೆ ನಿಗದಿಯಾಗಿದೆ.`
          : `Reminder: Your Smart Queue appointment is scheduled for ${params.appointmentTime || 'today'}.`;
    } else if (params.eventType === 'MISSED_APPOINTMENT') {
      spokenText =
        params.language === 'kn'
          ? `ನಿಮ್ಮ ನಿಗದಿತ ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ಸಮಯ ಮೀರಿದೆ. ದಯವಿಟ್ಟು ಆಸ್ಪತ್ರೆಯ ರಿಸೆಪ್ಷನ್ ಅನ್ನು ಸಂಪರ್ಕಿಸಿ.`
          : `You missed your scheduled Smart Queue appointment window. Please contact reception to reschedule.`;
    } else {
      spokenText =
        params.language === 'kn'
          ? `ನಿಮ್ಮ ಟೋಕನ್ ${params.ticketNumber || ''} ಕ್ಯೂನಲ್ಲಿ ಸಕ್ರಿಯವಾಗಿದೆ.`
          : `Your Smart Queue token ${params.ticketNumber || ''} is currently active in the queue.`;
    }

    const twimlXml = `<?xml version="1.0" encoding="UTF-8"?>\n<Response>\n  <Say voice="${voice}" language="${langCode}">${spokenText}</Say>\n  <Hangup/>\n</Response>`;

    const isSandbox =
      params.forceSandbox ||
      !env.TWILIO_ACCOUNT_SID ||
      !env.TWILIO_AUTH_TOKEN ||
      !env.TWILIO_PHONE_NUMBER;

    if (isSandbox) {
      const simSid = `CA_sim_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      logger.info(`[IVR Simulator] Outbound ${params.eventType} (${params.language}) prepared for ${params.to} (Sim SID: ${simSid})`);
      return {
        success: true,
        callSid: simSid,
        isSimulated: true,
        status: 'simulated',
        twimlXml,
        spokenText,
      };
    }

    try {
      const url = `https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Calls.json`;
      const authHeader = Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString('base64');
      const form = new URLSearchParams({
        To: params.to,
        From: env.TWILIO_PHONE_NUMBER!,
        Twiml: twimlXml,
      });

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      });

      const data = (await response.json().catch(() => ({}))) as { sid?: string; message?: string };
      if (!response.ok) {
        return {
          success: false,
          callSid: '',
          isSimulated: false,
          status: 'failed',
          twimlXml,
          spokenText,
          error: data.message || `Twilio HTTP ${response.status}`,
        };
      }

      return {
        success: true,
        callSid: data.sid || `CA_${Date.now()}`,
        isSimulated: false,
        status: 'queued',
        twimlXml,
        spokenText,
      };
    } catch (err: unknown) {
      return {
        success: false,
        callSid: '',
        isSimulated: false,
        status: 'failed',
        twimlXml,
        spokenText,
        error: err instanceof Error ? err.message : 'Twilio network error',
      };
    }
  }
}

export const ivrService = new IVRService();
