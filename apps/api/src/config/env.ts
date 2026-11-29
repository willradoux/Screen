import { z } from 'zod';
import { snowflake } from '@screem/shared';

/** Variáveis de ambiente. Ver docs/backend/variaveis-de-ambiente.md */
/** Variável vazia no .env (`FOO=`) vale como ausente. */
const optional = <T extends z.ZodTypeAny>(inner: T) =>
  z.preprocess((v) => (v === '' ? undefined : v), inner.optional());

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  PUBLIC_API_URL: z.string().url().default('http://localhost:3000'),
  WEB_URL: z.string().url().default('http://localhost:5173'),
  CORS_ORIGINS: z.string().optional(),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  TIMEZONE: z.string().default('America/Sao_Paulo'),
  /** Quantos proxies confiáveis há na frente (Caddy = 1). Sem isto, o limite de requisições enxerga só o IP do proxy. */
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  /** Porta interna das métricas Prometheus. 0 = desligado. Nunca publique esta porta. */
  /** Onde ficam os arquivos das gravações (precisa ser um volume compartilhado com o Egress). */
  RECORDINGS_DIR: z.string().min(1).default('./recordings'),
  /** A mesma pasta, vista de dentro do container do Egress. */
  RECORDINGS_EGRESS_DIR: z.string().min(1).default('/out'),
  /** Dias que o admin tem para baixar uma gravação antes de ela ser apagada. */
  RECORDING_RETENTION_DAYS: z.coerce.number().int().min(1).max(60).default(10),
  METRICS_PORT: z.coerce.number().int().min(0).max(65535).default(0),
  MONGODB_URI: z.string().min(1).default('mongodb://localhost:27017/screem'),

  // Discord OAuth2
  DISCORD_CLIENT_ID: snowflake,
  DISCORD_CLIENT_SECRET: z.string().min(1),
  DISCORD_GUILD_ID: snowflake,
  DISCORD_REDIRECT_URI: z.string().url(),
  BOOTSTRAP_ADMIN_IDS: z.string().optional(),
  /**
   * Admins gerais (donos do Screen), IDs Discord separados por vírgula: sempre ADMIN e podem
   * moderar qualquer pessoa, inclusive outros admins (mas não um ao outro).
   */
  OWNER_IDS: z.string().optional(),
  /** IDs de cargos (separados por vírgula) que sempre são ADMIN, além dos de /config cargo-admin. */
  ADMIN_ROLE_IDS: z.string().optional(),
  /** Sem o token o bot não inicia (a API sobe normalmente). Obrigatório em produção. */
  DISCORD_BOT_TOKEN: optional(z.string().min(1)),
  /**
   * Modo de desenvolvimento: Discord de mentira (login com pessoas fixas e bot simulado, ver
   * src/dev). Roda o Screen inteiro sem Discord. Só vale com NODE_ENV=development.
   */
  DEV_FAKE_DISCORD: optional(z.enum(['true', 'false'])),
  /** Cargo marcado nos avisos de reunião. Vazio = não marca ninguém. */
  MEETING_MENTION_ROLE_ID: optional(snowflake),

  // Regras de negócio
  EMPTY_LIVE_END_SECONDS: z.coerce.number().int().min(5).default(60),
  /** Reunião aberta e vazia por tanto tempo é encerrada. */
  EMPTY_MEETING_END_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
  /** De quanto em quanto tempo o agendador de reuniões verifica. */
  SCHEDULER_INTERVAL_SECONDS: z.coerce.number().int().min(1).max(300).default(15),

  // LiveKit (servidor de mídia)
  /** URL interna, usada pela API para falar com o LiveKit. */
  LIVEKIT_URL: z.string().url(),
  /** URL pública (wss://) que o navegador usa para conectar. */
  LIVEKIT_PUBLIC_URL: z.string().url(),
  LIVEKIT_API_KEY: z.string().min(1),
  LIVEKIT_API_SECRET: z.string().min(1),
  JOIN_TOKEN_TTL_SECONDS: z.coerce.number().int().min(30).max(3600).default(600),

  // Sessão e criptografia
  COOKIE_SECRET: z.string().min(32, 'use 32 ou mais caracteres'),
  TOKEN_ENCRYPTION_KEY: z.string().min(1),
  SESSION_COOKIE_DOMAIN: z.string().optional(),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(7),
});

export type Env = z.infer<typeof schema> & {
  corsOrigins: string[];
  /** Chave AES-256 já decodificada (32 bytes). */
  encryptionKey: Buffer;
  bootstrapAdminIds: string[];
  /** Admins gerais (ver OWNER_IDS). */
  ownerIds: string[];
  /** Discord de mentira (modo dev). */
  devFakeDiscord: boolean;
  adminRoleIds: string[];
};

/** Discord de mentira do modo dev (ver src/dev/personas.ts). */
const DEV_DEFAULTS: Record<string, string> = {
  DISCORD_CLIENT_ID: '900000000000000001',
  DISCORD_CLIENT_SECRET: 'dev-client-secret',
  DISCORD_GUILD_ID: '900000000000000000',
  DISCORD_REDIRECT_URI: 'http://localhost:3000/api/v1/auth/discord/callback',
  // O Will de mentira é admin geral (dono), para testar as telas e regras de dono.
  OWNER_IDS: '910000000000000001',
};

/** Valores fixos e inofensivos aplicados somente quando NODE_ENV=test. */
const TEST_DEFAULTS: Record<string, string> = {
  DISCORD_CLIENT_ID: '111111111111111111',
  DISCORD_CLIENT_SECRET: 'test-client-secret',
  DISCORD_GUILD_ID: '222222222222222222',
  DISCORD_REDIRECT_URI: 'http://localhost:3000/api/v1/auth/discord/callback',
  LIVEKIT_URL: 'http://localhost:7880',
  LIVEKIT_PUBLIC_URL: 'ws://localhost:7880',
  LIVEKIT_API_KEY: 'devkey',
  LIVEKIT_API_SECRET: 'devsecret-devsecret-devsecret-0123',
  COOKIE_SECRET: 'test-cookie-secret-test-cookie-secret',
  TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
};

/**
 * Painéis como o Coolify podem entregar o valor com espaços nas pontas ou entre aspas
 * (`FOO=" "`, `FOO=\"123\"`). Tira isso antes de validar; senão um campo "vazio" falha como inválido.
 */
function clean(source: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {};
  for (const [key, raw] of Object.entries(source)) {
    if (raw === undefined) continue;
    let value = raw.trim();
    // Aspas iguais nas duas pontas ("x" ou 'x').
    const q = value[0];
    if (value.length >= 2 && (q === '"' || q === "'") && value.endsWith(q)) {
      value = value.slice(1, -1).trim();
    }
    out[key] = value;
  }
  return out;
}

/** Valores dos .env.example e da documentação (`troque-...`, `secret`) e os fixos de teste/dev. */
function isExampleSecret(value: string): boolean {
  const known = [
    TEST_DEFAULTS.COOKIE_SECRET,
    TEST_DEFAULTS.LIVEKIT_API_SECRET,
    'secret',
    'devsecret',
  ];
  return /^troque/i.test(value) || known.includes(value);
}

export function loadEnv(rawSource: NodeJS.ProcessEnv = process.env): Env {
  const source = clean(rawSource);

  // Detalhe cosmético (quem é marcado nos avisos): valor inválido não pode derrubar a API.
  // Ignora, avisa nos logs com o valor recebido (é um ID de cargo, não um segredo) e segue sem marcar ninguém.
  const mention = source.MEETING_MENTION_ROLE_ID;
  if (mention && !snowflake.safeParse(mention).success) {
    console.warn(
      `[env] MEETING_MENTION_ROLE_ID ignorado: recebi ${JSON.stringify(mention.slice(0, 40))}, mas precisa ser só o ID numérico do cargo (17 a 20 dígitos). Os avisos não vão marcar ninguém.`,
    );
    delete source.MEETING_MENTION_ROLE_ID;
  }
  // Modo dev: o "Discord" é de mentira, então os dados do app do Discord têm valores fixos.
  const devFake = source.DEV_FAKE_DISCORD === 'true';
  const base = source.NODE_ENV === 'test' ? TEST_DEFAULTS : devFake ? DEV_DEFAULTS : {};
  // Vazio no .env (`FOO=`) vale como não preenchido: não apaga o valor padrão.
  const filled = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== ''));
  const input = { ...base, ...filled };
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Variáveis de ambiente inválidas:\n${problems}`);
  }
  const env = parsed.data;

  const encryptionKey = Buffer.from(env.TOKEN_ENCRYPTION_KEY, 'base64');
  if (encryptionKey.length !== 32) {
    throw new Error(
      'Variáveis de ambiente inválidas:\nTOKEN_ENCRYPTION_KEY: deve ser 32 bytes em base64 (openssl rand -base64 32)',
    );
  }

  const list = (value: string | undefined) =>
    (value ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  if (env.DEV_FAKE_DISCORD === 'true' && env.NODE_ENV !== 'development') {
    throw new Error(
      `Variáveis de ambiente inválidas:${String.fromCharCode(10)}DEV_FAKE_DISCORD: só pode ser ligado com NODE_ENV=development`,
    );
  }
  if (env.NODE_ENV === 'production' && !env.DISCORD_BOT_TOKEN) {
    throw new Error('Variáveis de ambiente inválidas:\nDISCORD_BOT_TOKEN: obrigatório em produção');
  }
  if (env.NODE_ENV === 'production') {
    // Copiar o .env.example pra produção deixaria segredos públicos (estão no repositório).
    const copied = (['COOKIE_SECRET', 'LIVEKIT_API_SECRET'] as const).find((name) =>
      isExampleSecret(env[name]),
    );
    if (copied) {
      throw new Error(
        `Variáveis de ambiente inválidas:\n${copied}: ainda é o valor de exemplo; gere um novo (openssl rand -base64 32)`,
      );
    }
  }

  const bootstrapAdminIds = list(env.BOOTSTRAP_ADMIN_IDS);
  const badId = bootstrapAdminIds.find((id) => !snowflake.safeParse(id).success);
  if (badId) {
    throw new Error(
      `Variáveis de ambiente inválidas:\nBOOTSTRAP_ADMIN_IDS: ID inválido "${badId}"`,
    );
  }

  const ownerIds = list(env.OWNER_IDS);
  const badOwner = ownerIds.find((id) => !snowflake.safeParse(id).success);
  if (badOwner) {
    throw new Error(`Variáveis de ambiente inválidas:
OWNER_IDS: ID inválido "${badOwner}"`);
  }

  const adminRoleIds = list(env.ADMIN_ROLE_IDS);
  const badRole = adminRoleIds.find((id) => !snowflake.safeParse(id).success);
  if (badRole) {
    throw new Error(`Variáveis de ambiente inválidas:
ADMIN_ROLE_IDS: ID inválido "${badRole}"`);
  }

  return {
    ...env,
    // CORS_ORIGINS vazio (como o compose entrega quando não definida) vale como ausente: usa a WEB_URL.
    // Sem a barra final: o navegador manda a origem sem ela e a comparação é exata.
    corsOrigins: list(env.CORS_ORIGINS?.trim() || env.WEB_URL).map((o) => o.replace(/\/+$/, '')),
    encryptionKey,
    // Os admins gerais são sempre ADMIN (mesmo sem cargo no Discord e com o bot fora do ar).
    bootstrapAdminIds: [...new Set([...bootstrapAdminIds, ...ownerIds])],
    ownerIds,
    devFakeDiscord: env.DEV_FAKE_DISCORD === 'true',
    adminRoleIds,
  };
}
