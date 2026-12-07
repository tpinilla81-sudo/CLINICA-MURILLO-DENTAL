import type { ReactNode } from "react";
import { SidebarNav } from "@/components/SidebarNav";

export const metadata = {
  title: "Clínica Murillo Dental",
  description: "Gestión de agenda, pacientes, presupuestos y operativa",
};

const styles = `
  *, *::before, *::after { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    background: #f4f6f9;
    color: #1e293b;
    line-height: 1.45;
  }
  a { color: inherit; text-decoration: none; }

  .app-shell {
    min-height: 100vh;
    display: flex;
    background: #f4f6f9;
  }

  .sidebar {
    width: 256px;
    flex-shrink: 0;
    background: #ffffff;
    border-right: 1px solid #e2e8f0;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    position: sticky;
    top: 0;
    height: 100vh;
    transition: width 0.18s ease;
    z-index: 20;
  }
  .sidebar.is-collapsed { width: 84px; }

  .sidebar-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 14px 14px;
    border-bottom: 1px solid #e2e8f0;
  }
  .sidebar-brand {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .sidebar-logo {
    height: 36px;
    width: auto;
    max-width: 148px;
    object-fit: contain;
    flex-shrink: 0;
  }
  .sidebar.is-collapsed .sidebar-logo {
    max-width: 44px;
    height: 32px;
  }
  .sidebar-brand-text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .sidebar-brand-text strong {
    font-size: 13.5px;
    font-weight: 700;
    color: #0f172a;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .sidebar-brand-text small {
    font-size: 11px;
    color: #64748b;
  }

  .sidebar-toggle {
    width: 30px;
    height: 30px;
    padding: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: #f8fafc;
    color: #334155;
    border: 1px solid #cbd5e1;
    border-radius: 7px;
    font-size: 13px;
    flex-shrink: 0;
  }
  .sidebar-toggle:hover {
    background: #f1f5f9;
    color: #0f172a;
  }

  .sidebar-nav {
    padding: 12px 10px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    flex: 1;
    overflow-y: auto;
  }
  .sidebar-link {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 12px;
    border-radius: 8px;
    font-size: 13.5px;
    font-weight: 500;
    color: #475569;
    transition: background 0.15s, color 0.15s;
  }
  .sidebar-link:hover {
    background: #f8fafc;
    color: #0f172a;
  }
  .sidebar-link.is-active {
    background: #f0fdfa;
    color: #0f766e;
    font-weight: 600;
    border: 1px solid #99f6e4;
  }
  .sidebar.is-collapsed .sidebar-link {
    justify-content: center;
    padding: 10px 8px;
  }
  .sidebar-tag {
    font-size: 11px;
    font-weight: 600;
    padding: 2px 7px;
    border-radius: 999px;
    background: #ccfbf1;
    color: #0f766e;
  }

  .sidebar-footer {
    padding: 12px 16px;
    border-top: 1px solid #e2e8f0;
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    color: #64748b;
  }
  .status-dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: #0d9488;
    flex-shrink: 0;
  }

  .page-wrap {
    flex: 1;
    min-width: 0;
    max-width: 1280px;
    margin: 0 auto;
    padding: 24px 24px 48px;
  }
  .page-wrap h1 {
    margin: 0 0 6px;
    font-size: 24px;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: #0f172a;
  }
  .page-wrap > p {
    margin: 0 0 20px;
    color: #64748b;
    font-size: 14px;
  }
  section {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    padding: 18px 20px;
    margin-bottom: 20px;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
  }
  h2 {
    margin: 0 0 14px;
    font-size: 16px;
    font-weight: 600;
    color: #0f172a;
  }
  label {
    display: inline-flex;
    flex-direction: column;
    gap: 5px;
    font-size: 12.5px;
    font-weight: 600;
    color: #475569;
    margin-right: 12px;
    margin-bottom: 10px;
  }
  input, select {
    height: 36px;
    padding: 0 10px;
    border: 1px solid #cbd5e1;
    border-radius: 7px;
    background: #ffffff;
    color: #0f172a;
    font-size: 13.5px;
  }
  input[type="checkbox"] {
    width: 16px;
    height: 16px;
    margin-right: 6px;
    vertical-align: middle;
  }
  button {
    height: 36px;
    padding: 0 14px;
    border: 1px solid #0f766e;
    border-radius: 7px;
    background: #0d9488;
    color: #ffffff;
    font-size: 13.5px;
    font-weight: 600;
    cursor: pointer;
  }
  button:hover { background: #0f766e; }
  table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 10px;
    font-size: 13.5px;
  }
  th {
    text-align: left;
    padding: 10px 12px;
    background: #f8fafc;
    color: #475569;
    font-weight: 600;
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    border-bottom: 1px solid #e2e8f0;
  }
  td {
    padding: 11px 12px;
    border-bottom: 1px solid #f1f5f9;
    vertical-align: top;
  }
  tr:hover td { background: #f8fafc; }

  @media (max-width: 768px) {
    .app-shell { flex-direction: column; }
    .sidebar {
      width: 100%;
      height: auto;
      position: static;
      border-right: none;
      border-bottom: 1px solid #e2e8f0;
    }
    .sidebar.is-collapsed { width: 100%; }
    .sidebar-nav {
      flex-direction: row;
      flex-wrap: wrap;
      padding: 8px 12px;
    }
    .sidebar-footer { display: none; }
    .page-wrap { padding: 18px 14px 36px; }
  }
`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>
        <style dangerouslySetInnerHTML={{ __html: styles }} />
        <div className="app-shell">
          <SidebarNav />
          <main className="page-wrap">{children}</main>
        </div>
      </body>
    </html>
  );
}
