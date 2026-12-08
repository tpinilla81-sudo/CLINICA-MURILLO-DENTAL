import { Pool, QueryResultRow } from 'pg';

export type SqlRow = QueryResultRow;
export type SqlTag = (
  strings: TemplateStringsArray,
  ...values: unknown[]
) => Promise<SqlRow[]>;

const globalForPg = globalThis as unknown as {
  pgPool?: Pool;
};

function obtenerPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString || !connectionString.trim()) {
    throw new Error('Falta DATABASE_URL en las variables de entorno.');
  }

  if (!globalForPg.pgPool) {
    const necesitaSsl =
      !connectionString.includes('localhost') &&
      !connectionString.includes('127.0.0.1');

    globalForPg.pgPool = new Pool({
      connectionString,
      ssl: necesitaSsl ? { rejectUnauthorized: false } : undefined,
    });
  }

  return globalForPg.pgPool;
}

export const sql: SqlTag = async (
  strings: TemplateStringsArray,
  ...values: unknown[]
): Promise<SqlRow[]> => {
  let textoSql = strings[0] ?? '';
  for (let i = 0; i < values.length; i++) {
    textoSql += `$${i + 1}${strings[i + 1] ?? ''}`;
  }

  const pool = obtenerPool();
  const resultado = await pool.query<SqlRow>(textoSql, values);
  return resultado.rows;
};
