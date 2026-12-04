import { Request, Response } from 'express';
import { whatsappService } from '../integrations/whatsapp/whatsappService.js';
import { WHATSAPP_TEMPLATES } from '../integrations/whatsapp/whatsappTemplates.js';
import { whatsappWebhookHandler } from '../integrations/whatsapp/whatsappWebhook.js';
import { whatsappSimulatorSendSchema, updateIntegrationSettingSchema } from '@smart-queue/shared';
import { supabaseAdmin } from '../config/supabase.js';

interface AuthRequestUser {
  id?: string;
  role?: string;
  organization_id?: string;
}

const SENSITIVE_CONFIG_KEYS = new Set([
  'access_token',
  'api_token',
  'auth_token',
  'secret',
  'app_secret',
  'verify_token',
  'token',
]);

function redactConfigSecrets(config: unknown): Record<string, unknown> {
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    return {};
  }
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(config as Record<string, unknown>)) {
    if (SENSITIVE_CONFIG_KEYS.has(key.toLowerCase())) {
      sanitized[key] = value ? '***REDACTED***' : '';
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

function resolveAuthorizedOrgId(req: Request, requestedOrgId?: string): { orgId?: string; forbidden: boolean } {
  const user = (req as unknown as { user?: AuthRequestUser }).user;
  if (user?.organization_id && user.role !== 'SUPER_ADMIN') {
    if (requestedOrgId && requestedOrgId !== user.organization_id) {
      return { forbidden: true };
    }
    return { orgId: user.organization_id, forbidden: false };
  }
  return { orgId: requestedOrgId || user?.organization_id, forbidden: false };
}

export class WhatsAppController {
  public async getTemplates(req: Request, res: Response): Promise<void> {
    const templates = Object.values(WHATSAPP_TEMPLATES).map((t) => ({
      name: t.name,
      description: t.description,
      sampleText: t.formatText({
        customerName: 'Rahul Sharma',
        ticketNumber: 'A-101',
        branchName: 'Indiranagar Central',
        counterName: 'Counter 3',
        position: 2,
        estimatedWaitMinutes: 12,
        appointmentTime: '10:30 AM',
      }),
    }));

    res.json({ success: true, data: templates });
  }

  public async simulateSend(req: Request, res: Response): Promise<void> {
    const parseResult = whatsappSimulatorSendSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ success: false, error: parseResult.error.format() });
      return;
    }

    try {
      const result = await whatsappService.simulateSend(parseResult.data);
      res.json({ success: true, data: result });
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Unknown simulation error';
      res.status(500).json({ success: false, error: errorMsg });
    }
  }

  public async send(req: Request, res: Response): Promise<void> {
    const { organizationId, customerId, ticketId, payload, forceSandbox } = req.body;
    const parseResult = whatsappSimulatorSendSchema.safeParse(payload);
    if (!parseResult.success) {
      res.status(400).json({ success: false, error: parseResult.error.format() });
      return;
    }

    const { orgId, forbidden } = resolveAuthorizedOrgId(req, organizationId);
    if (forbidden) {
      res.status(403).json({ success: false, error: 'Forbidden: cannot send WhatsApp messages for another organization' });
      return;
    }
    if (!orgId) {
      res.status(400).json({ success: false, error: 'Organization ID is required' });
      return;
    }

    try {
      const result = await whatsappService.sendTemplateMessage(
        orgId,
        customerId,
        ticketId,
        parseResult.data,
        forceSandbox
      );
      res.json({ success: true, data: result });
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Unknown error';
      res.status(500).json({ success: false, error: errorMsg });
    }
  }

  public async getSettings(req: Request, res: Response): Promise<void> {
    const { orgId, forbidden } = resolveAuthorizedOrgId(req, req.query.organizationId as string | undefined);
    if (forbidden) {
      res.status(403).json({ success: false, error: 'Forbidden: cannot access another organization settings' });
      return;
    }
    if (!orgId) {
      res.status(400).json({ success: false, error: 'Organization ID is required' });
      return;
    }

    const { data, error } = await supabaseAdmin
      .from('integration_settings')
      .select('*')
      .eq('organization_id', orgId)
      .eq('channel', 'WHATSAPP')
      .maybeSingle();

    if (error) {
      res.status(500).json({ success: false, error: error.message });
      return;
    }

    res.json({
      success: true,
      data: data
        ? { ...data, config: redactConfigSecrets(data.config) }
        : {
            organization_id: orgId,
            channel: 'WHATSAPP',
            is_enabled: false,
            is_sandbox: true,
            config: {},
          },
    });
  }

  public async updateSettings(req: Request, res: Response): Promise<void> {
    const { orgId, forbidden } = resolveAuthorizedOrgId(req, req.body.organizationId as string | undefined);
    if (forbidden) {
      res.status(403).json({ success: false, error: 'Forbidden: cannot modify another organization settings' });
      return;
    }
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
          channel: 'WHATSAPP',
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

    res.json({ success: true, data: { ...data, config: redactConfigSecrets(data.config) } });
  }

  public verifyWebhook(req: Request, res: Response): void {
    whatsappWebhookHandler.verify(req, res);
  }

  public handleWebhook(req: Request, res: Response): Promise<void> {
    return whatsappWebhookHandler.handleEvent(req, res);
  }
}

export const whatsappController = new WhatsAppController();
