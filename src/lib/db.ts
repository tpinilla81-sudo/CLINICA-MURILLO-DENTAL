import { neon } from '@neondatabase/serverless';

type SqlRow = Record<string, unknown>;
type SqlTagged = (
  strings: TemplateStringsArray,
  ...values: unknown[]
) => Promise<SqlRow[]>;

let clienteSql: SqlTagged | null = null;

function obtenerSql(): SqlTagged {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString || !connectionString.trim()) {
    throw new Error('Falta DATABASE_URL en las variables de entorno.');
  }

  if (!clienteSql) {
    clienteSql = neon(connectionString) as unknown as SqlTagged;
  }

  return clienteSql;
}

export const sql: SqlTagged = (
  strings: TemplateStringsArray,
  ...values: unknown[]
) => {
  return obtenerSql()(strings, ...values);
};
