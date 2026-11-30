import { WhatsAppMessagePayload } from '@smart-queue/shared';
import { WhatsAppTemplateComponent } from './whatsappTypes.js';

export interface TemplateDefinition {
  name: string;
  description: string;
  formatText: (params: WhatsAppMessagePayload['parameters']) => string;
  buildComponents: (params: WhatsAppMessagePayload['parameters']) => WhatsAppTemplateComponent[];
}

export const WHATSAPP_TEMPLATES: Record<string, TemplateDefinition> = {
  booking_confirmation: {
    name: 'booking_confirmation',
    description: 'Confirmation sent when an appointment is booked',
    formatText: (p) =>
      `Hello ${p.customerName}, your appointment at ${p.branchName || 'Smart Queue'} is confirmed for ${p.appointmentTime || 'scheduled time'}. Your ticket code will be issued on check-in.`,
    buildComponents: (p) => [
      {
        type: 'body',
        parameters: [
          { type: 'text', text: p.customerName },
          { type: 'text', text: p.branchName || 'Smart Queue' },
          { type: 'text', text: p.appointmentTime || 'Scheduled Time' },
        ],
      },
    ],
  },

  token_generated: {
    name: 'token_generated',
    description: 'Sent immediately when a queue ticket is issued',
    formatText: (p) =>
      `Hello ${p.customerName}, your token is ${p.ticketNumber} at ${p.branchName || 'Smart Queue'}. Current position in queue: ${p.position ?? 1}. Estimated wait time: ${p.estimatedWaitMinutes ?? 15} minutes.`,
    buildComponents: (p) => [
      {
        type: 'body',
        parameters: [
          { type: 'text', text: p.customerName },
          { type: 'text', text: p.ticketNumber || 'T-00' },
          { type: 'text', text: p.branchName || 'Smart Queue' },
          { type: 'text', text: String(p.position ?? 1) },
          { type: 'text', text: String(p.estimatedWaitMinutes ?? 15) },
        ],
      },
    ],
  },

  queue_position_update: {
    name: 'queue_position_update',
    description: 'Sent when the customer moves up closer to being served',
    formatText: (p) =>
      `Update for ${p.customerName}: Token ${p.ticketNumber}. You are now position #${p.position ?? 1} in line. Approximate wait: ${p.estimatedWaitMinutes ?? 5} minutes. Please be ready near the waiting lounge.`,
    buildComponents: (p) => [
      {
        type: 'body',
        parameters: [
          { type: 'text', text: p.customerName },
          { type: 'text', text: p.ticketNumber || 'T-00' },
          { type: 'text', text: String(p.position ?? 1) },
          { type: 'text', text: String(p.estimatedWaitMinutes ?? 5) },
        ],
      },
    ],
  },

  your_turn_alert: {
    name: 'your_turn_alert',
    description: 'Urgent notification when customer token is called to counter',
    formatText: (p) =>
      `🔔 IT IS YOUR TURN! Token ${p.ticketNumber} for ${p.customerName}. Please proceed immediately to ${p.counterName || 'Assigned Counter'}.`,
    buildComponents: (p) => [
      {
        type: 'body',
        parameters: [
          { type: 'text', text: p.customerName },
          { type: 'text', text: p.ticketNumber || 'T-00' },
          { type: 'text', text: p.counterName || 'Assigned Counter' },
        ],
      },
    ],
  },

  appointment_reminder: {
    name: 'appointment_reminder',
    description: 'Reminder sent before an upcoming appointment slot',
    formatText: (p) =>
      `Reminder: ${p.customerName}, your appointment at ${p.branchName || 'Smart Queue'} is scheduled for ${p.appointmentTime || 'today'}. Please arrive 10 minutes early.`,
    buildComponents: (p) => [
      {
        type: 'body',
        parameters: [
          { type: 'text', text: p.customerName },
          { type: 'text', text: p.branchName || 'Smart Queue' },
          { type: 'text', text: p.appointmentTime || 'Today' },
        ],
      },
    ],
  },

  service_completed: {
    name: 'service_completed',
    description: 'Sent when customer service completes',
    formatText: (p) =>
      `Thank you ${p.customerName}! Your service for ticket ${p.ticketNumber} at ${p.branchName || 'Smart Queue'} has been completed. Have a wonderful day!`,
    buildComponents: (p) => [
      {
        type: 'body',
        parameters: [
          { type: 'text', text: p.customerName },
          { type: 'text', text: p.ticketNumber || 'T-00' },
          { type: 'text', text: p.branchName || 'Smart Queue' },
        ],
      },
    ],
  },
};
