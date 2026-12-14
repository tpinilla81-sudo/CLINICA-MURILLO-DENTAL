import type { Metadata } from 'next';
import React from 'react';
import { SidebarNav } from '@/components/SidebarNav';
import { GuardiaPermisos } from '@/components/GuardiaPermisos';
import { ProveedorSesion } from '@/hooks/useSesion';

export const metadata: Metadata = {
  title: 'Clínica Dental Dr. Pablo Murillo',
  description: 'Gestión clínica, agenda, pacientes, presupuestos y operativa multiclínica.',
};

const GLOBAL_CSS = `
  *, *::before, *::after { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    font-family: system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
    font-size: 13px;
    line-height: 1.45;
    color: #1f2937;
    background-color: #f4f8f9;
    -webkit-font-smoothing: antialiased;
  }
  a { color: #0e848d; text-decoration: none; }
  button, input, select, textarea { font-family: inherit; color: #1f2937; }
  .app-shell { display: flex; min-height: 100vh; width: 100%; background-color: #f4f8f9; }
  .sidebar {
    width: 248px;
    min-width: 248px;
    background-color: #ffffff;
    border-right: 1px solid #d6e3e7;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 14px 12px;
    transition: width 0.18s ease, min-width 0.18s ease;
  }
  .sidebar.is-collapsed { width: 72px; min-width: 72px; padding: 14px 8px; }
  .sidebar-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding-bottom: 12px;
    margin-bottom: 12px;
    border-bottom: 1px solid #d6e3e7;
  }
  .sidebar-brand { display: flex; align-items: center; min-width: 0; flex: 1; }
  .sidebar-toggle {
    width: 28px;
    height: 28px;
    border-radius: 6px;
    border: 1px solid #b6cbd1;
    background-color: #eef7f9;
    color: #0e848d;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .sidebar-toggle:hover { background-color: #bddbe2; color: #09636a; }
  .sidebar-nav { display: flex; flex-direction: column; gap: 4px; }
  .sidebar-link {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 9px 10px;
    border-radius: 6px;
    font-size: 13px;
    font-weight: 500;
    color: #1f2937;
    transition: background-color 0.15s ease, color 0.15s ease;
  }
  .sidebar-link:hover { background-color: #eef7f9; color: #0e848d; }
  .sidebar-link.is-active { background-color: #0e848d; color: #ffffff; font-weight: 600; }
  .sidebar-tag {
    font-size: 10px;
    font-weight: 600;
    padding: 2px 6px;
    border-radius: 999px;
    background-color: #eef7f9;
    color: #0e848d;
    border: 1px solid #bddbe2;
  }
  .sidebar-link.is-active .sidebar-tag {
    background-color: rgba(255, 255, 255, 0.2);
    color: #ffffff;
    border-color: transparent;
  }
  .sidebar-footer {
    padding-top: 10px;
    border-top: 1px solid #d6e3e7;
    font-size: 11px;
    color: #6b7280;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .status-dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background-color: #0e848d;
    flex-shrink: 0;
  }
  .main-content { flex: 1; min-width: 0; padding: 18px 20px; }
  /* Kiosco de firma: la tablet es una pantalla de paciente; el componente
     ModoTabletFirma marca <body> con esta clase y se deshace del marco de la
     app (columnas del shell y padding) para ocupar toda la pantalla. */
  body.modo-tablet-firma .app-shell { display: block; }
  body.modo-tablet-firma .main-content { padding: 0; }
  @media (max-width: 768px) {
    .app-shell { flex-direction: column; }
    .sidebar, .sidebar.is-collapsed { width: 100%; min-width: 100%; border-right: none; border-bottom: 1px solid #d6e3e7; }
    .main-content { padding: 12px; }
  }
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <head>
        <style dangerouslySetInnerHTML={{ __html: GLOBAL_CSS }} />
      </head>
      <body>
        <ProveedorSesion>
          <div className="app-shell">
            <SidebarNav />
            <main className="main-content">
              <GuardiaPermisos>{children}</GuardiaPermisos>
            </main>
          </div>
        </ProveedorSesion>
      </body>
    </html>
  );
}
