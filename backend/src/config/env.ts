import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const optionalString = () =>
  z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), z.string().optional());

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.string().default('5000').transform((val) => parseInt(val, 10) || 5000),
  SUPABASE_URL: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().url('SUPABASE_URL must be a valid URL').default('https://mock-project.supabase.co')
  ),
  SUPABASE_ANON_KEY: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().min(1, 'SUPABASE_ANON_KEY is required').default('mock-anon-key-placeholder')
  ),
  SUPABASE_SERVICE_ROLE_KEY: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().min(1, 'SUPABASE_SERVICE_ROLE_KEY is required').default('mock-service-role-key-placeholder')
  ),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  API_PREFIX: z.string().default('/api/v1'),
  RATE_LIMIT_MAX: z.string().default('200').transform((val) => parseInt(val, 10) || 200),
  RATE_LIMIT_WINDOW_MS: z.string().default('900000').transform((val) => parseInt(val, 10) || 900000),
  // WhatsApp Cloud API Integration (Optional - simulator fallback when omitted)
  WHATSAPP_API_TOKEN: optionalString(),
  WHATSAPP_PHONE_NUMBER_ID: optionalString(),
  WHATSAPP_BUSINESS_ACCOUNT_ID: optionalString(),
  WHATSAPP_APP_SECRET: optionalString(),
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: z.string().default('smart_queue_wa_verify_token'),
  // Twilio IVR Integration (Optional - simulator fallback when omitted)
  TWILIO_ACCOUNT_SID: optionalString(),
  TWILIO_AUTH_TOKEN: optionalString(),
  TWILIO_PHONE_NUMBER: optionalString(),
  // Vercel Cron Secret (Required to authorize scheduled automation sweeps)
  CRON_SECRET: optionalString(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Environment validation failed:', parsed.error.format());
  // In production throw error, in dev/test with mock variables fallback
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Invalid environment variables');
  }
}

export const env = parsed.success ? parsed.data : envSchema.parse({});
