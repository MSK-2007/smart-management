import { env } from '../../config/env.js';
import { WhatsAppSendMessageRequest, WhatsAppSendMessageResponse } from './whatsappTypes.js';
import { logger } from '../../utils/logger.js';

export interface WhatsAppClientResult {
  success: boolean;
  messageId: string;
  isSimulated: boolean;
  status: 'sent' | 'failed';
  error?: string;
  rawResponse?: unknown;
}

export class WhatsAppClient {
  private apiToken?: string;
  private phoneNumberId?: string;

  constructor() {
    this.apiToken = env.WHATSAPP_API_TOKEN;
    this.phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID;
  }

  public async sendMessage(
    payload: WhatsAppSendMessageRequest,
    forceSandbox = true
  ): Promise<WhatsAppClientResult> {
    const isSandboxMode = forceSandbox || !this.apiToken || !this.phoneNumberId;

    if (isSandboxMode) {
      // Safe simulator mode: No external HTTP calls made
      const mockMessageId = `sim_wamid_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      logger.info(`[WhatsApp Simulator] Message sent to ${payload.to}: Template [${payload.template.name}] (Mock ID: ${mockMessageId})`);

      return {
        success: true,
        messageId: mockMessageId,
        isSimulated: true,
        status: 'sent',
        rawResponse: {
          messaging_product: 'whatsapp',
          contacts: [{ input: payload.to, wa_id: payload.to.replace(/\D/g, '') }],
          messages: [{ id: mockMessageId, message_status: 'accepted' }],
        },
      };
    }

    try {
      const url = `https://graph.facebook.com/v20.0/${this.phoneNumberId}/messages`;
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = (await response.json()) as WhatsAppSendMessageResponse & { error?: { message: string } };

      if (!response.ok) {
        logger.error(`[WhatsApp API Error] HTTP ${response.status}:`, data.error || data);
        return {
          success: false,
          messageId: '',
          isSimulated: false,
          status: 'failed',
          error: data.error?.message || `HTTP ${response.status} failed`,
          rawResponse: data,
        };
      }

      const messageId = data.messages?.[0]?.id || `wa_${Date.now()}`;
      return {
        success: true,
        messageId,
        isSimulated: false,
        status: 'sent',
        rawResponse: data,
      };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Unknown network error';
      logger.error('[WhatsApp Network Error]:', err);
      return {
        success: false,
        messageId: '',
        isSimulated: false,
        status: 'failed',
        error: errorMsg,
      };
    }
  }
}

export const whatsappClient = new WhatsAppClient();
