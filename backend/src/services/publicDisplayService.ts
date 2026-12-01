import { getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { PublicDisplayFeed, PublicDisplayItem, QueueTicketStatus } from '@smart-queue/shared';

export class PublicDisplayService {
  /**
   * Generates public TV display feed for a branch, completely stripped of PII.
   */
  async getDisplayData(branchId: string): Promise<PublicDisplayFeed> {
    const supabase = getSupabaseAdmin();

    // 1. Fetch branch information
    const { data: branch, error: branchError } = await supabase
      .from('branches')
      .select('id, name, code, organizations(name)')
      .eq('id', branchId)
      .single();

    if (branchError || !branch) {
      throw new AppError('Branch not found', 404);
    }

    // 2. Query active counters and their currently serving tickets
    const { data: counters } = await supabase
      .from('counters')
      .select(
        `
        id,
        name,
        number,
        status,
        current_ticket_id,
        queue_tickets!counters_current_ticket_id_fkey(
          ticket_number,
          status,
          called_at,
          services(name)
        )
      `
      )
      .eq('branch_id', branchId)
      .not('current_ticket_id', 'is', null);

    const currentlyServing: PublicDisplayItem[] = [];

    if (counters && Array.isArray(counters)) {
      for (const c of counters) {
        const ticket = Array.isArray(c.queue_tickets) ? c.queue_tickets[0] : c.queue_tickets;
        if (ticket && (ticket.status === QueueTicketStatus.CALLED || ticket.status === QueueTicketStatus.SERVING)) {
          currentlyServing.push({
            ticket_number: ticket.ticket_number,
            counter_name: c.name,
            counter_number: c.number,
            service_name: ((ticket.services as any)?.name) || 'General',
            status: ticket.status,
            called_at: ticket.called_at,
          });
        }
      }
    }

    // 3. Query recently called tickets (last 10 called or completed today)
    const { data: recentTickets } = await supabase
      .from('queue_tickets')
      .select(
        `
        ticket_number,
        status,
        called_at,
        counters!queue_tickets_counter_id_fkey(name, number),
        services(name)
      `
      )
      .eq('branch_id', branchId)
      .in('status', [QueueTicketStatus.CALLED, QueueTicketStatus.SERVING, QueueTicketStatus.COMPLETED])
      .not('called_at', 'is', null)
      .order('called_at', { ascending: false })
      .limit(8);

    const recentlyCalled: PublicDisplayItem[] = (recentTickets || []).map((t: any) => ({
      ticket_number: t.ticket_number,
      counter_name: t.counters?.name || 'Counter',
      counter_number: t.counters?.number || '-',
      service_name: t.services?.name || 'General',
      status: t.status,
      called_at: t.called_at,
    }));

    // 4. Waiting count
    const { count: waitingCount } = await supabase
      .from('queue_tickets')
      .select('id', { count: 'exact', head: true })
      .eq('branch_id', branchId)
      .eq('status', QueueTicketStatus.WAITING);

    const orgName = (branch.organizations as any)?.name || 'Smart Queue';

    return {
      branch_name: branch.name,
      branch_code: branch.code,
      organization_name: orgName,
      currently_serving: currentlyServing,
      recently_called: recentlyCalled,
      waiting_count: waitingCount || 0,
      updated_at: new Date().toISOString(),
    };
  }
}

export const publicDisplayService = new PublicDisplayService();
