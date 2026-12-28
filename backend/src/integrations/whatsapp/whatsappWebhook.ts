import { Request, Response } from 'express';
import crypto from 'crypto';
import { env } from '../../config/env.js';
import { WhatsAppWebhookPayload } from './whatsappTypes.js';
import { logger } from '../../utils/logger.js';
import { supabaseAdmin } from '../../config/supabase.js';
import { NotificationStatus } from '@smart-queue/shared';

export class WhatsAppWebhookHandler {
  // Deduplication set for recent webhook status events
  private processedStatuses = new Set<string>();

  /**
   * Validates Meta X-Hub-Signature-256 header against raw payload
   */
  public validateSignature(rawBody: string | Buffer, signatureHeader?: string): boolean {
    if (!env.WHATSAPP_APP_SECRET) {
      if (env.NODE_ENV === 'production') {
        logger.error('[WhatsApp Webhook] WHATSAPP_APP_SECRET is not set in production; rejecting webhook');
        return false;
      }
      // In development/test mode without app secret, allow with warning
      return true;
    }

    if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
      return false;
    }

    const signature = signatureHeader.substring(7);
    const expectedSignature = crypto
      .createHmac('sha256', env.WHATSAPP_APP_SECRET)
      .update(rawBody)
      .digest('hex');

    const sigBuffer = Buffer.from(signature, 'utf8');
    const expectedBuffer = Buffer.from(expectedSignature, 'utf8');
    if (sigBuffer.length !== expectedBuffer.length) {
      return false;
    }
    return crypto.timingSafeEqual(sigBuffer, expectedBuffer);
  }

  /**
   * Meta Webhook Verification (GET)
   */
  public verify(req: Request, res: Response): void {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (mode === 'subscribe' && token === env.WHATSAPP_WEBHOOK_VERIFY_TOKEN) {
      logger.info('[WhatsApp Webhook] Verification successful');
      res.status(200).send(challenge);
      return;
    }

    logger.warn('[WhatsApp Webhook] Verification token mismatch');
    res.status(403).send('Forbidden');
  }

  /**
   * Meta Webhook Events (POST)
   */
  public async handleEvent(req: Request, res: Response): Promise<void> {
    try {
      // Verify signature if secret configured
      const signatureHeader = req.headers['x-hub-signature-256'] as string | undefined;
      const rawPayload = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);

      if (env.WHATSAPP_APP_SECRET && !this.validateSignature(rawPayload, signatureHeader)) {
        logger.warn('[WhatsApp Webhook] Invalid X-Hub-Signature-256 received');
        res.status(401).json({ error: 'Invalid webhook signature' });
        return;
      }

      const body = req.body as WhatsAppWebhookPayload;

      if (body.object === 'whatsapp_business_account') {
        for (const entry of body.entry || []) {
          for (const change of entry.changes || []) {
            const value = change.value;
            if (value && value.statuses) {
              for (const statusObj of value.statuses) {
                // Idempotency: prevent reprocessing exact same message status event
                const dedupeKey = `${statusObj.id}:${statusObj.status}:${statusObj.timestamp}`;
                if (this.processedStatuses.has(dedupeKey)) {
                  logger.debug(`[WhatsApp Webhook] Duplicate status skipped: ${dedupeKey}`);
                  continue;
                }
                this.processedStatuses.add(dedupeKey);
                // Clean up set if large
                if (this.processedStatuses.size > 5000) {
                  this.processedStatuses.clear();
                }

                logger.info(`[WhatsApp Webhook Status] Message ${statusObj.id} status is now: ${statusObj.status}`);

                // Map to NotificationStatus
                let mappedStatus = NotificationStatus.PENDING;
                if (statusObj.status === 'sent') mappedStatus = NotificationStatus.SENT;
                if (statusObj.status === 'delivered') mappedStatus = NotificationStatus.DELIVERED;
                if (statusObj.status === 'read') mappedStatus = NotificationStatus.DELIVERED;
                if (statusObj.status === 'failed') mappedStatus = NotificationStatus.FAILED;

                try {
                  const { data: matchedLogs, error: logLookupError } = await supabaseAdmin
                    .from('notification_logs')
                    .select('notification_id')
                    .contains('response_payload', { messages: [{ id: statusObj.id }] });

                  if (logLookupError) {
                    logger.warn(`[WhatsApp Status Update]: Failed looking up notification_logs for ${statusObj.id}: ${logLookupError.message}`);
                  } else if (matchedLogs && matchedLogs.length > 0) {
                    const notificationIds = Array.from(
                      new Set(matchedLogs.map((row: { notification_id: string }) => row.notification_id).filter(Boolean))
                    );

                    if (notificationIds.length > 0) {
                      const { error: updateErr } = await supabaseAdmin
                        .from('notifications')
                        .update({
                          status: mappedStatus,
                          updated_at: new Date().toISOString(),
                        })
                        .in('id', notificationIds);

                      if (updateErr) {
                        logger.warn(`[WhatsApp Status Update]: Failed updating notifications for ${statusObj.id}: ${updateErr.message}`);
                      } else {
                        for (const notifId of notificationIds) {
                          await supabaseAdmin.from('notification_logs').insert({
                            notification_id: notifId,
                            channel: 'WHATSAPP',
                            status: mappedStatus,
                            response_payload: statusObj as unknown as Record<string, unknown>,
                            error_message:
                              statusObj.status === 'failed'
                                ? statusObj.errors?.[0]?.title || statusObj.errors?.[0]?.message || 'Delivery failed'
                                : null,
                          });
                        }
                      }
                    }
                  }
                } catch (err) {
                  logger.debug('[WhatsApp Status Update]: Could not update DB for message id', statusObj.id, err);
                }
              }
            }

            if (value && value.messages) {
              for (const inboundMsg of value.messages) {
                logger.info(`[WhatsApp Webhook Inbound] Received ${inboundMsg.type} message (${inboundMsg.id})`);
              }
            }
          }
        }
      }

      res.status(200).send('EVENT_RECEIVED');
    } catch (err) {
      logger.error('[WhatsApp Webhook Handler Error]:', err);
      res.status(500).json({ error: 'Webhook processing error' });
    }
  }
}

export const whatsappWebhookHandler = new WhatsAppWebhookHandler();
