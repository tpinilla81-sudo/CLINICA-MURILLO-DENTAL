import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Salida standalone: imprescindible para la imagen Docker del servidor
  // del cliente (node server.js sin node_modules completo). En VERCEL se
  // desactiva: la plataforma despliega con su propio runtime y el modo
  // standalone ahí sobra (y ha dado despliegues rotos con assets).
  ...(process.env.VERCEL ? {} : { output: 'standalone' as const }),
  poweredByHeader: false,
  // pdfjs-dist (legacy build) se importa EN EL SERVIDOR para el pre-procesado
  // de plantillas (aplanado + lectura de la capa de texto): se deja fuera del
  // bundle server para que su carga dinámica funcione tal cual en Node.
  serverExternalPackages: ['pdfjs-dist'],
};

export default nextConfig;
