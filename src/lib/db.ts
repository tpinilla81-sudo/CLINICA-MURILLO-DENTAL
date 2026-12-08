import { neon, NeonQueryFunction } from '@neondatabase/serverless';

type SqlTaggedClient = NeonQueryFunction<false, false>;

let clienteSql: SqlTaggedClient | null = null;

function obtenerClienteSql(): SqlTaggedClient {
  const url = process.env.DATABASE_URL;
  if (!url || !url.trim()) {
    throw new Error('Falta DATABASE_URL en las variables de entorno.');
  }

  if (!clienteSql) {
    clienteSql = neon(url);
  }

  return clienteSql;
}

export const sql: SqlTaggedClient = ((
  strings: TemplateStringsArray,
  ...values: unknown[]
) => {
  const client = obtenerClienteSql();
  return client(strings, ...values);
}) as SqlTaggedClient;
