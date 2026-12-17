export interface Config {
  port: number;
  databaseUrl?: string;
  pgliteDir?: string;
  cookieSecure: boolean;
  trustProxy: boolean;
  anthropicApiKey?: string;
  aiModel: string;
  webDist?: string;
  publicUrl: string;
  seedDemo: boolean;
  profileImageStorage?: { url: string; serviceKey: string; bucket: string };
  /** 'test' lets creators switch to Premium without paying (development only). 'disabled' until a payment provider is connected. */
  billingMode: 'disabled' | 'test';
}
export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const storageUrl = env.SUPABASE_URL?.trim();
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return {
    port: Number(env.PORT ?? 8787),
    databaseUrl: env.DATABASE_URL || undefined,
    pgliteDir: env.PGLITE_DIR || undefined,
    cookieSecure: env.COOKIE_SECURE === 'true',
    trustProxy: env.TRUST_PROXY === 'true',
    anthropicApiKey: env.ANTHROPIC_API_KEY || undefined,
    aiModel: env.AI_MODEL ?? 'claude-sonnet-4-6',
    webDist: env.WEB_DIST || undefined,
    publicUrl: (env.PUBLIC_URL ?? (env.VERCEL_URL ? `https://${env.VERCEL_URL}` : 'http://localhost:8787')).replace(/\/$/, ''),
    seedDemo: env.SEED_DEMO !== 'false',
    profileImageStorage: storageUrl && serviceKey ? { url: storageUrl, serviceKey, bucket: env.SUPABASE_PROFILE_BUCKET?.trim() || 'profile-images' } : undefined,
    billingMode: env.BILLING_MODE === 'test' ? 'test' : 'disabled',
  };
}
