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
      let resolvedCustomerId = customerId;
      if (!resolvedCustomerId) {
        const { data: custRow } = await supabaseAdmin
          .from('customers')
          .select('id')
          .eq('organization_id', organizationId)
          .eq('phone', payload.to)
          .maybeSingle();
        resolvedCustomerId = custRow?.id;
      }

      if (resolvedCustomerId) {
        const initialStatus = clientResult.success ? NotificationStatus.SENT : NotificationStatus.FAILED;
        const { data: notifData, error: notifErr } = await supabaseAdmin
          .from('notifications')
          .insert({
            organization_id: organizationId,
            customer_id: resolvedCustomerId,
            ticket_id: ticketId || null,
            channel: NotificationChannel.WHATSAPP,
            recipient: payload.to,
            subject: template.name,
            content: renderedText,
            status: initialStatus,
            retry_count: 0,
          })
          .select('id')
          .single();

        if (notifErr) {
          logger.error('[WhatsApp DB Notification Insert Error]:', notifErr.message);
        } else if (notifData) {
          notificationId = notifData.id;
          const basePayload =
            clientResult.rawResponse && typeof clientResult.rawResponse === 'object'
              ? (clientResult.rawResponse as Record<string, unknown>)
              : {};
          await supabaseAdmin.from('notification_logs').insert({
            notification_id: notificationId,
            channel: NotificationChannel.WHATSAPP,
            status: initialStatus,
            response_payload: {
              ...basePayload,
              simulated: clientResult.isSimulated,
            },
            error_message: clientResult.error || null,
          });
        }
      } else {
        logger.debug(`[WhatsApp DB Logging] Skipping notification insert; no customer record for phone ${payload.to}`);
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
