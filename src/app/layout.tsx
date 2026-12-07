import type { ReactNode } from "react";

export const metadata = {
  title: "Clínica Murillo Dental",
  description: "Gestión de agenda, pacientes, presupuestos y operativa",
};

const styles = `
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f4f6f9; color: #1e293b; line-height: 1.45; }
  a { color: inherit; text-decoration: none; }
  .topbar { background: #0f172a; color: #ffffff; border-bottom: 1px solid #1e293b; position: sticky; top: 0; z-index: 20; }
  .topbar-inner { max-width: 1280px; margin: 0 auto; padding: 0 20px; height: 58px; display: flex; align-items: center; justify-content: space-between; gap: 16px; }
  .brand { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 15px; letter-spacing: -0.01em; }
  .brand-dot { width: 10px; height: 10px; border-radius: 999px; background: #14b8a6; }
  .nav { display: flex; align-items: center; gap: 6px; overflow-x: auto; }
  .nav a { padding: 7px 12px; border-radius: 7px; font-size: 13.5px; font-weight: 500; color: #cbd5e1; transition: background 0.15s, color 0.15s; white-space: nowrap; }
  .nav a:hover { background: #1e293b; color: #ffffff; }
  .page-wrap { max-width: 1280px; margin: 0 auto; padding: 24px 20px 48px; }
  .page-wrap h1 { margin: 0 0 6px; font-size: 24px; font-weight: 700; letter-spacing: -0.02em; color: #0f172a; }
  .page-wrap > p { margin: 0 0 20px; color: #64748b; font-size: 14px; }
  section { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px 20px; margin-bottom: 20px; box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04); }
  h2 { margin: 0 0 14px; font-size: 16px; font-weight: 600; color: #0f172a; }
  label { display: inline-flex; flex-direction: column; gap: 5px; font-size: 12.5px; font-weight: 600; color: #475569; margin-right: 12px; margin-bottom: 10px; }
  input, select { height: 36px; padding: 0 10px; border: 1px solid #cbd5e1; border-radius: 7px; background: #ffffff; color: #0f172a; font-size: 13.5px; }
  input[type="checkbox"] { width: 16px; height: 16px; margin-right: 6px; vertical-align: middle; }
  button { height: 36px; padding: 0 14px; border: 1px solid #0f766e; border-radius: 7px; background: #0d9488; color: #ffffff; font-size: 13.5px; font-weight: 600; cursor: pointer; }
  button:hover { background: #0f766e; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 13.5px; }
  th { text-align: left; padding: 10px 12px; background: #f8fafc; color: #475569; font-weight: 600; font-size: 12px; text-transform: uppercase; letter-spacing: 0.03em; border-bottom: 1px solid #e2e8f0; }
  td { padding: 11px 12px; border-bottom: 1px solid #f1f5f9; vertical-align: top; }
  tr:hover td { background: #f8fafc; }
`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>
        <style dangerouslySetInnerHTML={{ __html: styles }} />
        <header className="topbar">
          <div className="topbar-inner">
            <a href="/agenda" className="brand">
              <span className="brand-dot" />
              <span>Clínica Murillo Dental</span>
            </a>
            <nav className="nav" aria-label="Navegación principal">
              <a href="/agenda">Agenda</a>
              <a href="/presupuestos">Presupuestos</a>
              <a href="/operativa">Operativa</a>
              <a href="/pacientes/cmwxwvzmt000czsusoc73p2el">Pacientes</a>
            </nav>
          </div>
        </header>
        <main className="page-wrap">{children}</main>
      </body>
    </html>
  );
}
