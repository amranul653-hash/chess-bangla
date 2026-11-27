import crypto from 'crypto';

const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

export function getServerConfig() {
  const adminEmails = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  return {
    appUrl: process.env.APP_URL || process.env.VITE_APP_URL || 'http://localhost:3000',
    sessionSecret: process.env.SESSION_SECRET || EPHEMERAL_SESSION_SECRET,
    supabaseUrl: process.env.VITE_SUPABASE_URL || '',
    supabaseAnonKey: process.env.VITE_SUPABASE_ANON_KEY || '',
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
    stripeSecretKey: process.env.STRIPE_SECRET_KEY || '',
    stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
    stripePrices: {
      proMonthly: process.env.STRIPE_PRICE_ID_PRO_MONTHLY || '',
      proYearly: process.env.STRIPE_PRICE_ID_PRO_YEARLY || '',
      masterMonthly: process.env.STRIPE_PRICE_ID_MASTER_MONTHLY || '',
      masterYearly: process.env.STRIPE_PRICE_ID_MASTER_YEARLY || '',
    },
    adminEmails,
    sentryDsn: process.env.SENTRY_DSN || '',
  };
}

export function isStripeConfigured(): boolean {
  const cfg = getServerConfig();
  return Boolean(cfg.stripeSecretKey && cfg.stripePrices.proMonthly);
}

export function isSupabaseServerConfigured(): boolean {
  const cfg = getServerConfig();
  return Boolean(cfg.supabaseUrl && cfg.supabaseServiceRoleKey);
}
