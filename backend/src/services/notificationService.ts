import { getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';

export interface CreateInAppNotificationDTO {
  organizationId: string;
  customerId: string;
  ticketId?: string | null;
  eventType: string;
  title: string;
  content: string;
  dedupKey: string;
}

export interface InAppNotificationItem {
  id: string;
  organization_id: string;
  customer_id: string;
  ticket_id: string | null;
  channel: 'IN_APP';
  event_type: string;
  title: string;
  content: string;
  is_read: boolean;
  status: string;
  created_at: string;
  updated_at: string;
}

export class NotificationService {
  private formatSubject(dedupKey: string, eventType: string, title: string): string {
    return `[${dedupKey}|${eventType}] ${title}`;
  }

  private parseSubject(subject: string | null): { eventType: string; title: string } {
    if (!subject) return { eventType: 'NOTIFICATION', title: 'Update' };
    const match = subject.match(/^\[[^|\]]+\|([^\]]+)\]\s*(.*)$/);
    if (match) {
      return { eventType: match[1], title: match[2] || 'Update' };
    }
    return { eventType: 'NOTIFICATION', title: subject };
  }

  /**
   * Creates an idempotent in-app notification stored in Supabase.
   * Uses status = 'SENT' for unread and 'DELIVERED' for read.
   */
  async createInAppNotification(dto: CreateInAppNotificationDTO): Promise<InAppNotificationItem | null> {
    const supabase = getSupabaseAdmin();

    const { data: customer } = await supabase
      .from('customers')
      .select('id, user_id')
      .eq('id', dto.customerId)
      .maybeSingle();

    if (!customer) return null;

    const subject = this.formatSubject(dto.dedupKey, dto.eventType, dto.title);

    // Deduplicate: never insert the same notification twice
    let dupQuery = supabase
      .from('notifications')
      .select('id')
      .eq('customer_id', dto.customerId)
      .eq('subject', subject)
      .limit(1);

    if (dto.ticketId) {
      dupQuery = dupQuery.eq('ticket_id', dto.ticketId);
    }

    const { data: existing } = await dupQuery.maybeSingle();
    if (existing) {
      return null;
    }

    const recipient = customer.user_id ? `in-app:${customer.user_id}` : `in-app:guest:${customer.id}`;

    const { data: inserted, error } = await supabase
      .from('notifications')
      .insert({
        organization_id: dto.organizationId,
        customer_id: dto.customerId,
        ticket_id: dto.ticketId || null,
        channel: 'EMAIL',
        recipient,
        subject,
        content: dto.content,
        status: 'SENT',
      })
      .select('*')
      .single();

    if (error || !inserted) {
      console.warn(`[NotificationService] Failed to store notification: ${error?.message}`);
      return null;
    }

    return this.mapRow(inserted);
  }

  private mapRow(row: any): InAppNotificationItem {
    const parsed = this.parseSubject(row.subject);
    return {
      id: row.id,
      organization_id: row.organization_id,
      customer_id: row.customer_id,
      ticket_id: row.ticket_id ?? null,
      channel: 'IN_APP',
      event_type: parsed.eventType,
      title: parsed.title,
      content: row.content,
      is_read: row.status === 'DELIVERED',
      status: row.status,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  async listUserNotifications(userId: string, limit = 30): Promise<{
    notifications: InAppNotificationItem[];
    unreadCount: number;
  }> {
    const supabase = getSupabaseAdmin();
    const { data: customers, error: custErr } = await supabase
      .from('customers')
      .select('id')
      .eq('user_id', userId);

    if (custErr) {
      throw new AppError(`Failed to resolve customer notifications: ${custErr.message}`, 500);
    }

    const customerIds = (customers || []).map((c: { id: string }) => c.id);
    if (customerIds.length === 0) {
      return { notifications: [], unreadCount: 0 };
    }

    const [{ data: rows, error }, { count: unreadCount }] = await Promise.all([
      supabase
        .from('notifications')
        .select('*')
        .in('customer_id', customerIds)
        .like('recipient', 'in-app:%')
        .order('created_at', { ascending: false })
        .limit(limit),
      supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .in('customer_id', customerIds)
        .like('recipient', 'in-app:%')
        .eq('status', 'SENT'),
    ]);

    if (error) {
      throw new AppError(`Failed to fetch notifications: ${error.message}`, 500);
    }

    return {
      notifications: (rows || []).map((r: any) => this.mapRow(r)),
      unreadCount: unreadCount ?? 0,
    };
  }

  async markAsRead(notificationId: string, userId: string): Promise<InAppNotificationItem> {
    const supabase = getSupabaseAdmin();
    const { data: existing, error } = await supabase
      .from('notifications')
      .select('*, customers(user_id)')
      .eq('id', notificationId)
      .single();

    if (error || !existing) {
      throw new AppError('Notification not found', 404);
    }

    const ownerUserId = (existing.customers as any)?.user_id;
    if (!ownerUserId || ownerUserId !== userId) {
      throw new AppError('Forbidden: You can only mark your own notifications as read', 403);
    }

    const { data: updated, error: updateErr } = await supabase
      .from('notifications')
      .update({
        status: 'DELIVERED',
        updated_at: new Date().toISOString(),
      })
      .eq('id', notificationId)
      .select('*')
      .single();

    if (updateErr || !updated) {
      throw new AppError(`Failed to mark notification as read: ${updateErr?.message}`, 500);
    }

    return this.mapRow(updated);
  }

  async markAllAsRead(userId: string): Promise<{ updatedCount: number }> {
    const supabase = getSupabaseAdmin();
    const { data: customers } = await supabase
      .from('customers')
      .select('id')
      .eq('user_id', userId);

    const customerIds = (customers || []).map((c: { id: string }) => c.id);
    if (customerIds.length === 0) return { updatedCount: 0 };

    const { data: updated, error } = await supabase
      .from('notifications')
      .update({
        status: 'DELIVERED',
        updated_at: new Date().toISOString(),
      })
      .in('customer_id', customerIds)
      .like('recipient', 'in-app:%')
      .eq('status', 'SENT')
      .select('id');

    if (error) {
      throw new AppError(`Failed to mark notifications as read: ${error.message}`, 500);
    }

    return { updatedCount: updated?.length ?? 0 };
  }
}

export const notificationService = new NotificationService();
