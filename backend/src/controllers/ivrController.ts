import { Request, Response } from 'express';
import crypto from 'crypto';
import { env } from '../config/env.js';
import { ivrService } from '../integrations/ivr/ivrService.js';
import { TwiMLBuilder } from '../integrations/ivr/twimlBuilder.js';
import { IVRLanguage } from '../integrations/ivr/ivrTypes.js';
import { ivrSimulatorCallSchema, updateIntegrationSettingSchema } from '@smart-queue/shared';
import { supabaseAdmin } from '../config/supabase.js';
import { logger } from '../utils/logger.js';

export class IVRController {
  /**
   * Validates Twilio X-Twilio-Signature header
   */
  public validateSignature(req: Request): boolean {
    if (!env.TWILIO_AUTH_TOKEN) {
      if (env.NODE_ENV === 'production') {
        logger.error('[IVR Webhook] TWILIO_AUTH_TOKEN is not set in production; rejecting webhook');
        return false;
      }
      // In simulator/development mode without auth token, permit with warning
      return true;
    }

    const signature = req.headers['x-twilio-signature'] as string | undefined;
    if (!signature) return false;

    // Build data string for signature: full URL + sorted POST params
    const protocol = req.headers['x-forwarded-proto'] || req.protocol;
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    const url = `${protocol}://${host}${req.originalUrl}`;

    let data = url;
    if (req.body && typeof req.body === 'object') {
      const keys = Object.keys(req.body).sort();
      for (const key of keys) {
        data += `${key}${req.body[key]}`;
      }
    }

    const expected = crypto
      .createHmac('sha1', env.TWILIO_AUTH_TOKEN)
      .update(Buffer.from(data, 'utf-8'))
      .digest('base64');

    const sigBuffer = Buffer.from(signature, 'utf8');
    const expectedBuffer = Buffer.from(expected, 'utf8');
    if (sigBuffer.length !== expectedBuffer.length) {
      return false;
    }
    return crypto.timingSafeEqual(sigBuffer, expectedBuffer);
  }

  /**
   * Twilio Inbound Voice Webhook
   */
  public handleInboundCall(req: Request, res: Response): void {
    if (env.TWILIO_AUTH_TOKEN && !this.validateSignature(req)) {
      logger.warn('[IVR Webhook] Unauthorized call signature');
      res.status(403).type('text/xml').send('<Response><Reject/></Response>');
      return;
    }

    const lang = (req.query.lang as IVRLanguage) || undefined;

    if (lang && (lang === 'en' || lang === 'kn')) {
      const prompt = TwiMLBuilder.buildTokenPrompt(lang);
      res.type('text/xml').send(prompt.xml);
      return;
    }

    const menu = TwiMLBuilder.buildLanguageMenu();
    res.type('text/xml').send(menu.xml);
  }

  /**
   * Language selection callback from Twilio <Gather>
   */
  public handleGatherLanguage(req: Request, res: Response): void {
    if (env.TWILIO_AUTH_TOKEN && !this.validateSignature(req)) {
      logger.warn('[IVR Webhook] Unauthorized gather-language signature');
      res.status(403).type('text/xml').send('<Response><Reject/></Response>');
      return;
    }

    const digits = (req.body?.Digits || req.query?.Digits || '').toString().trim();
    if (digits !== '1' && digits !== '2') {
      const invalid = TwiMLBuilder.buildInvalidInput('en', '/api/v1/integrations/ivr/voice');
      res.type('text/xml').send(invalid.xml);
      return;
    }

    const selectedLang: IVRLanguage = digits === '2' ? 'kn' : 'en';

    const prompt = TwiMLBuilder.buildTokenPrompt(selectedLang);
    res.type('text/xml').send(prompt.xml);
  }

  /**
   * Token lookup callback from Twilio <Gather>
   */
  public async handleGatherToken(req: Request, res: Response): Promise<void> {
    if (env.TWILIO_AUTH_TOKEN && !this.validateSignature(req)) {
      logger.warn('[IVR Webhook] Unauthorized gather-token signature');
      res.status(403).type('text/xml').send('<Response><Reject/></Response>');
      return;
    }

    const digits = (req.body?.Digits || req.query?.Digits || '').toString().trim();
    const lang: IVRLanguage = (req.query?.lang as IVRLanguage) === 'kn' ? 'kn' : 'en';

    if (!digits || !/^\d+$/.test(digits)) {
      const invalid = TwiMLBuilder.buildInvalidInput(lang, `/api/v1/integrations/ivr/voice?lang=${lang}`);
      res.type('text/xml').send(invalid.xml);
      return;
    }

    try {
      const ticket = await ivrService.lookupTicketByDigits(digits);

      if (!ticket) {
        const notFound = TwiMLBuilder.buildNotFound(lang, digits);
        res.type('text/xml').send(notFound.xml);
        return;
      }

      const announcement = TwiMLBuilder.buildStatusAnnouncement(lang, ticket);
      res.type('text/xml').send(announcement.xml);
    } catch (err) {
      logger.error('[IVR Webhook] Error looking up token:', err instanceof Error ? err.message : 'Unknown error');
      const errTwiml = TwiMLBuilder.buildError(lang);
      res.type('text/xml').send(errTwiml.xml);
    }
  }

  /**
   * Interactive Simulator endpoint (JSON)
   */
  public async simulate(req: Request, res: Response): Promise<void> {
    const parseResult = ivrSimulatorCallSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ success: false, error: parseResult.error.format() });
      return;
    }

    try {
      const result = await ivrService.simulateCall(parseResult.data);
      res.json({ success: true, data: result });
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Unknown IVR simulation error';
      res.status(500).json({ success: false, error: errorMsg });
    }
  }

  public async initiateOutboundCall(req: Request, res: Response): Promise<void> {
    const { to, language, eventType, ticketNumber, counterName, appointmentTime, forceSandbox } = req.body || {};
    if (!to || typeof to !== 'string') {
      res.status(400).json({ success: false, error: 'Recipient phone number (to) is required' });
      return;
    }
    try {
      const result = await ivrService.sendOutboundCall({
        to: to.trim(),
        language: language === 'kn' ? 'kn' : 'en',
        eventType: eventType || 'QUEUE_STATUS',
        ticketNumber,
        counterName,
        appointmentTime,
        forceSandbox: forceSandbox !== false,
      });
      res.json({ success: true, data: result });
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Outbound IVR call failed';
      res.status(500).json({ success: false, error: errorMsg });
    }
  }

  /**
   * Get Twilio IVR Settings
   */
  public async getSettings(req: Request, res: Response): Promise<void> {
    const orgId = (req as unknown as { user?: { organization_id?: string } }).user?.organization_id || req.query.organizationId as string;
    if (!orgId) {
      res.status(400).json({ success: false, error: 'Organization ID is required' });
      return;
    }

    const { data, error } = await supabaseAdmin
      .from('integration_settings')
      .select('*')
      .eq('organization_id', orgId)
      .eq('channel', 'TWILIO_IVR')
      .maybeSingle();

    if (error) {
      res.status(500).json({ success: false, error: error.message });
      return;
    }

    res.json({
      success: true,
      data: data || {
        organization_id: orgId,
        channel: 'TWILIO_IVR',
        is_enabled: false,
        is_sandbox: true,
        config: {},
      },
    });
  }

  /**
   * Update Twilio IVR Settings
   */
  public async updateSettings(req: Request, res: Response): Promise<void> {
    const orgId = (req as unknown as { user?: { organization_id?: string } }).user?.organization_id || req.body.organizationId;
    if (!orgId) {
      res.status(400).json({ success: false, error: 'Organization ID is required' });
      return;
    }

    const parseResult = updateIntegrationSettingSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ success: false, error: parseResult.error.format() });
      return;
    }

    const { isEnabled, isSandbox, config } = parseResult.data;

    const { data, error } = await supabaseAdmin
      .from('integration_settings')
      .upsert(
        {
          organization_id: orgId,
          channel: 'TWILIO_IVR',
          is_enabled: isEnabled,
          is_sandbox: isSandbox,
          config,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'organization_id,channel' }
      )
      .select()
      .single();

    if (error) {
      res.status(500).json({ success: false, error: error.message });
      return;
    }

    res.json({ success: true, data });
  }
}

export const ivrController = new IVRController();
