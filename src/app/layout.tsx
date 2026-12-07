import React from 'react';
import { SidebarNav } from '@/components/SidebarNav';

const GLOBAL_STYLES = `
  :root {
    --brand: #0e848d;
    --brand-dark: #09636a;
    --brand-soft: #bddbe2;
    --brand-tint: #eef7f9;
    --bg-page: #f4f8f9;
    --surface: #ffffff;
    --surface-subtle: #f8fafc;
    --ink: #1f2937;
    --muted: #6b7280;
    --border: #d6e3e7;
    --border-strong: #b6cbd1;
    --font-sans: system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
  }

  *, *::before, *::after {
    box-sizing: border-box;
  }

  html, body {
    margin: 0;
    padding: 0;
    font-family: var(--font-sans);
    font-size: 14px;
    line-height: 1.45;
    color: var(--ink);
    background-color: var(--bg-page);
    -webkit-font-smoothing: antialiased;
  }

  a {
    color: inherit;
    text-decoration: none;
  }

  button, input, select, textarea {
    font-family: var(--font-sans);
    color: var(--ink);
  }

  .app-shell {
    display: flex;
    min-height: 100vh;
    width: 100%;
    background-color: var(--bg-page);
  }

  .app-main {
    flex: 1;
    min-width: 0;
    padding: 16px;
  }

  .sidebar {
    width: 240px;
    min-height: 100vh;
    background-color: var(--surface);
    border-right: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 16px 12px;
    transition: width 0.18s ease;
    flex-shrink: 0;
  }

  .sidebar.is-collapsed {
    width: 74px;
  }

  .sidebar-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-bottom: 14px;
    margin-bottom: 14px;
    border-bottom: 1px solid var(--border);
  }

  .sidebar-brand {
    display: flex;
    align-items: center;
    min-width: 0;
  }

  .sidebar-toggle {
    width: 28px;
    height: 28px;
    border-radius: 6px;
    border: 1px solid var(--border-strong);
    background-color: var(--surface-subtle);
    color: var(--brand);
    font-weight: 600;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .sidebar-toggle:hover {
    background-color: var(--brand-tint);
    border-color: var(--brand);
  }

  .sidebar-nav {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .sidebar-link {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 9px 11px;
    border-radius: 6px;
    font-size: 13px;
    font-weight: 500;
    color: var(--ink);
    transition: background-color 0.15s ease, color 0.15s ease;
  }

  .sidebar-link:hover {
    background-color: var(--brand-tint);
    color: var(--brand);
  }

  .sidebar-link.is-active {
    background-color: var(--brand-tint);
    color: var(--brand);
    font-weight: 600;
    border-left: 3px solid var(--brand);
    padding-left: 8px;
  }

  .sidebar-tag {
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.4px;
    text-transform: uppercase;
    padding: 2px 6px;
    border-radius: 999px;
    background-color: var(--brand-soft);
    color: var(--brand-dark);
  }

  .sidebar-footer {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-top: 12px;
    border-top: 1px solid var(--border);
    font-size: 12px;
    color: var(--muted);
  }

  .status-dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background-color: var(--brand);
    flex-shrink: 0;
  }
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <head>
        <style dangerouslySetInnerHTML={{ __html: GLOBAL_STYLES }} />
      </head>
      <body>
        <div className="app-shell">
          <SidebarNav />
          <div className="app-main">{children}</div>
        </div>
      </body>
    </html>
  );
}
