import { neon } from '@neondatabase/serverless';

type QueryFn = (strings: TemplateStringsArray, ...values: unknown[]) => Promise<unknown>;

let clienteSql: QueryFn | null = null;

function obtenerCliente(): QueryFn {
  const url = process.env.DATABASE_URL;
  if (!url || !url.trim()) {
    throw new Error('Falta DATABASE_URL en las variables de entorno.');
  }
  if (!clienteSql) {
    clienteSql = neon(url) as unknown as QueryFn;
  }
  return clienteSql;
}

export const sql = ((strings: TemplateStringsArray, ...values: unknown[]) => {
  return obtenerCliente()(strings, ...values);
}) as unknown as ReturnType<typeof neon>;
