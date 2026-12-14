import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Salida standalone: imprescindible para la imagen Docker del servidor
  // del cliente (node server.js sin node_modules completo).
  output: 'standalone',
  poweredByHeader: false,
  // pdfjs-dist (legacy build) se importa EN EL SERVIDOR para el pre-procesado
  // de plantillas (aplanado + lectura de la capa de texto): se deja fuera del
  // bundle server para que su carga dinámica funcione tal cual en Node.
  serverExternalPackages: ['pdfjs-dist'],
};

export default nextConfig;
