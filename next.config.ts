import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Salida standalone: imprescindible para la imagen Docker del servidor
  // del cliente (node server.js sin node_modules completo).
  output: 'standalone',
  poweredByHeader: false,
};

export default nextConfig;
