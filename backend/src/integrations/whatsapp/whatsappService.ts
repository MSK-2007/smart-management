import { supabaseAdmin } from '../../config/supabase.js';
import { WhatsAppMessagePayload, NotificationChannel, NotificationStatus } from '@smart-queue/shared';
import { WHATSAPP_TEMPLATES } from './whatsappTemplates.js';
import { whatsappClient, WhatsAppClientResult } from './whatsappClient.js';
import { logger } from '../../utils/logger.js';

export interface WhatsAppSendResult extends WhatsAppClientResult {
  notificationId?: string;
  renderedText: string;
  skippedReason?: string;
}

export class WhatsAppService {
  /**
   * Check if customer has opted in for WhatsApp notifications
   */
  public async checkCustomerConsent(customerId: string): Promise<boolean> {
    try {
      const { data, error } = await supabaseAdmin
        .from('customer_preferences')
        .select('whatsapp_notifications')
        .eq('customer_id', customerId)
        .maybeSingle();

      if (error || !data) {
        // Default to true if preferences not explicitly found
        return true;
      }
      return data.whatsapp_notifications !== false;
    } catch {
      return true;
    }
  }

  /**
   * Get integration setting for an organization
   */
  public async getOrgSetting(organizationId: string): Promise<{ isEnabled: boolean; isSandbox: boolean }> {
    try {
      const { data } = await supabaseAdmin
        .from('integration_settings')
        .select('is_enabled, is_sandbox')
        .eq('organization_id', organizationId)
        .eq('channel', 'WHATSAPP')
        .maybeSingle();

      if (!data) {
        // Default to disabled live, enabled sandbox
        return { isEnabled: true, isSandbox: true };
      }
      return { isEnabled: data.is_enabled, isSandbox: data.is_sandbox };
    } catch {
      return { isEnabled: true, isSandbox: true };
    }
  }

  /**
   * Send a template message to a customer with logging and consent check
   */
  public async sendTemplateMessage(
    organizationId: string,
    customerId: string | undefined,
    ticketId: string | undefined,
    payload: WhatsAppMessagePayload,
    forceSandbox?: boolean
  ): Promise<WhatsAppSendResult> {
    const template = WHATSAPP_TEMPLATES[payload.templateName];
    if (!template) {
      throw new Error(`Unsupported WhatsApp template: ${payload.templateName}`);
    }

    const renderedText = template.formatText(payload.parameters);

    // Consent check
    if (customerId) {
      const hasConsent = await this.checkCustomerConsent(customerId);
      if (!hasConsent) {
        logger.warn(`[WhatsApp] Customer ${customerId} has opted out of WhatsApp notifications.`);
        return {
          success: false,
          messageId: '',
          isSimulated: true,
          status: 'failed',
          renderedText,
          skippedReason: 'Customer opted out of WhatsApp messages',
        };
      }
    }

    // Determine sandbox vs live
    const orgSetting = await this.getOrgSetting(organizationId);
    const useSandbox = forceSandbox !== undefined ? forceSandbox : orgSetting.isSandbox || !orgSetting.isEnabled;

    const components = template.buildComponents(payload.parameters);
    const clientResult = await whatsappClient.sendMessage(
      {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: payload.to,
        type: 'template',
        template: {
          name: template.name,
          language: { code: payload.languageCode || 'en' },
          components,
        },
      },
      useSandbox
    );

    // Persist to notifications and notification_logs tables
    let notificationId: string | undefined;
    try {
      const { data: notifData } = await supabaseAdmin
        .from('notifications')
        .insert({
          organization_id: organizationId,
          customer_id: customerId || '00000000-0000-0000-0000-000000000000',
          ticket_id: ticketId || null,
          channel: NotificationChannel.WHATSAPP,
          recipient: payload.to,
          subject: template.name,
          content: renderedText,
          status: clientResult.success ? NotificationStatus.DELIVERED : NotificationStatus.FAILED,
          retry_count: 0,
        })
        .select('id')
        .single();

      if (notifData) {
        notificationId = notifData.id;
        await supabaseAdmin.from('notification_logs').insert({
          notification_id: notificationId,
          channel: NotificationChannel.WHATSAPP,
          status: clientResult.success ? NotificationStatus.DELIVERED : NotificationStatus.FAILED,
          response_payload: (clientResult.rawResponse as Record<string, unknown>) || { simulated: clientResult.isSimulated },
          error_message: clientResult.error || null,
        });
      }
    } catch (dbErr) {
      logger.error('[WhatsApp DB Logging Error]:', dbErr);
    }

    return {
      ...clientResult,
      notificationId,
      renderedText,
    };
  }

  /**
   * Admin UI Simulator action
   */
  public async simulateSend(payload: WhatsAppMessagePayload): Promise<WhatsAppSendResult> {
    const template = WHATSAPP_TEMPLATES[payload.templateName];
    if (!template) {
      throw new Error(`Unsupported template: ${payload.templateName}`);
    }

    const renderedText = template.formatText(payload.parameters);
    const components = template.buildComponents(payload.parameters);

    const clientResult = await whatsappClient.sendMessage(
      {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: payload.to,
        type: 'template',
        template: {
          name: template.name,
          language: { code: payload.languageCode || 'en' },
          components,
        },
      },
      true // Force simulation
    );

    return {
      ...clientResult,
      renderedText,
    };
  }
}

export const whatsappService = new WhatsAppService();
