import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

function buildPoolConfig(): PoolConfig {
  const host = (process.env['SQL_HOST'] ?? '').trim();
  const isUnixSocket = host.startsWith('/');
  const poolMax = Number(process.env['SQL_POOL_MAX'] || 5);
  const safeMax = Number.isFinite(poolMax) && poolMax >= 1 && poolMax <= 50 ? Math.floor(poolMax) : 5;
  const portRaw = Number(process.env['SQL_PORT'] || 5432);
  const port = Number.isFinite(portRaw) && portRaw > 0 ? portRaw : 5432;
  const useSsl = !isUnixSocket && process.env['SQL_SSL'] === 'true';

  return {
    host: host || undefined,
    port: isUnixSocket ? undefined : port,
    user: process.env['SQL_USER'],
    password: process.env['SQL_PASSWORD'],
    database: process.env['SQL_DB_NAME'],
    ssl: useSsl ? { rejectUnauthorized: true } : undefined,
    max: safeMax,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000,
    allowExitOnIdle: false,
  };
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();
export const db = drizzle(pool, { schema });

export async function closePool(): Promise<void> {
  if (global._postgresPool) {
    await global._postgresPool.end();
    global._postgresPool = undefined;
  }
}
