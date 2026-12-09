'use client';

import React, { useEffect, useState } from 'react';

interface CuentaLogin {
  nombre: string;
  sinPassword: boolean;
}

export default function HomePage() {
  const [usuario, setUsuario] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [errorPass, setErrorPass] = useState<string | null>(null);
  const [entrando, setEntrando] = useState<boolean>(false);
  const [cuentas, setCuentas] = useState<CuentaLogin[]>([]);

  // Listado de cuentas activas (solo nombre y si tiene contraseña), para que
  // cada miembro del equipo pulse la suya. Era parte del login original de la
  // clínica; ahora viene de la base de datos vía /api/auth/cuentas.
  useEffect(() => {
    let vivo = true;
    fetch('/api/auth/cuentas')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; cuentas?: CuentaLogin[] } | null) => {
        if (vivo && data?.ok && Array.isArray(data.cuentas)) {
          setCuentas(data.cuentas);
        }
      })
      .catch(() => {
        /* Sin listado el login sigue siendo usable escribiendo el usuario. */
      });
    return () => {
      vivo = false;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorPass(null);
    setEntrando(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuario: usuario.trim(), password }),
      });

      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        usuario?: { rol: 'GESTOR' | 'PROFESIONAL' };
      };

      if (!res.ok || !data.ok) {
        setErrorPass(data.error || 'No se pudo iniciar sesión.');
        setEntrando(false);
        return;
      }

      window.location.assign(
        data.usuario?.rol === 'GESTOR' ? '/gestor' : '/inicio-profesional'
      );
    } catch {
      setErrorPass('No hay conexión con el servidor. Inténtalo de nuevo.');
      setEntrando(false);
    }
  }

  return (
    <main
      style={{
        minHeight: '100vh',
        backgroundColor: '#f3f7f8',
        padding: '28px 16px',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
      <div style={{ maxWidth: '720px', margin: '0 auto' }}>
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
            marginBottom: '24px',
          }}
        >
          <svg
            width="64"
            height="64"
            viewBox="0 0 64 64"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M16 14C10 14 7 20 9 28C11 36 16 42 18 52C19 56 23 56 25 50C27 44 29 40 32 40C35 40 37 44 39 50C41 56 45 56 46 52C48 42 53 36 55 28C57 20 54 14 48 14C42 14 38 19 32 19C26 19 22 14 16 14Z"
              fill="#b7d5dc"
            />
          </svg>
          <div>
            <div
              style={{
                fontSize: '18px',
                letterSpacing: '4px',
                color: '#6b878e',
                fontWeight: 400,
              }}
            >
              CLÍNICA DENTAL
            </div>
            <div
              style={{
                fontSize: '26px',
                lineHeight: 1.15,
                color: '#0b6d75',
                fontWeight: 500,
              }}
            >
              <span
                style={{
                  fontSize: '12px',
                  letterSpacing: '2px',
                  marginRight: '8px',
                  verticalAlign: 'middle',
                }}
              >
                DR.
              </span>
              PABLO MURILLO
            </div>
          </div>
        </header>

        <form
          onSubmit={handleSubmit}
          style={{
            maxWidth: '460px',
            backgroundColor: '#ffffff',
            border: '1px solid #d6e3e7',
            borderRadius: '14px',
            padding: '28px',
            boxShadow: '0 8px 24px rgba(14, 132, 141, 0.06)',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
          }}
        >
          <div>
            <div
              style={{
                fontSize: '11px',
                fontWeight: 700,
                letterSpacing: '2px',
                color: '#0e848d',
              }}
            >
              ACCESO A CLÍNICA
            </div>
            <h1
              style={{
                margin: '6px 0 12px',
                fontSize: '24px',
                fontWeight: 700,
                color: '#111827',
              }}
            >
              Iniciar sesión
            </h1>
            <div style={{ height: '1px', backgroundColor: '#e5e7eb' }} />
          </div>

          <label
            htmlFor="usuario-input"
            style={{ fontSize: '13px', fontWeight: 700, color: '#1f2937' }}
          >
            Usuario
            <input
              id="usuario-input"
              name="usuario"
              type="text"
              required
              autoComplete="username"
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
              placeholder="Ej. Gestor General"
              style={{
                width: '100%',
                height: '42px',
                marginTop: '6px',
                padding: '0 12px',
                fontSize: '14px',
                color: '#1f2937',
                backgroundColor: '#ffffff',
                border: '1px solid #9ca3af',
                borderRadius: '8px',
              }}
            />
          </label>

          {cuentas.length > 0 && (
            <div>
              <div
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  letterSpacing: '1px',
                  color: '#6b878e',
                  textTransform: 'uppercase',
                  marginBottom: '8px',
                }}
              >
                Cuentas activas — pulsa la tuya
              </div>
              <ul
                style={{
                  listStyle: 'none',
                  margin: 0,
                  padding: 0,
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '8px',
                }}
              >
                {cuentas.map((c) => (
                  <li key={c.nombre}>
                    <button
                      type="button"
                      onClick={() => {
                        setUsuario(c.nombre);
                        setErrorPass(null);
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '7px 12px',
                        fontSize: '13px',
                        fontWeight: 600,
                        color: usuario === c.nombre ? '#ffffff' : '#0e848d',
                        backgroundColor: usuario === c.nombre ? '#0a7e86' : '#eef7f9',
                        border: `1px solid ${usuario === c.nombre ? '#0a7e86' : '#cde2e7'}`,
                        borderRadius: '999px',
                        cursor: 'pointer',
                      }}
                    >
                      {c.nombre}
                      {c.sinPassword && (
                        <span
                          style={{
                            fontSize: '10px',
                            fontWeight: 700,
                            padding: '1px 6px',
                            borderRadius: '6px',
                            backgroundColor: usuario === c.nombre ? 'rgba(255,255,255,0.25)' : '#fef3c7',
                            color: usuario === c.nombre ? '#ffffff' : '#92400e',
                          }}
                        >
                          sin contraseña
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <label
            htmlFor="password-input"
            style={{ fontSize: '13px', fontWeight: 700, color: '#1f2937' }}
          >
            Contraseña
            <input
              id="password-input"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errorPass) setErrorPass(null);
              }}
              placeholder="Introduce tu contraseña"
              style={{
                width: '100%',
                height: '42px',
                marginTop: '6px',
                padding: '0 12px',
                fontSize: '14px',
                color: '#1f2937',
                backgroundColor: '#ffffff',
                border: `1px solid ${errorPass ? '#dc2626' : '#cbd5e1'}`,
                borderRadius: '8px',
              }}
            />
          </label>

          {errorPass && (
            <div
              style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#991b1b',
                borderRadius: '8px',
                padding: '10px 12px',
                fontSize: '13px',
                fontWeight: 500,
              }}
            >
              {errorPass}
            </div>
          )}

          <div
            style={{
              backgroundColor: '#eef7f9',
              border: '1px solid #cde2e7',
              borderRadius: '8px',
              padding: '12px 14px',
              fontSize: '13px',
              color: '#5b6b73',
            }}
          >
            El acceso y los permisos se verifican en el servidor. El gestor
            crea las cuentas en Profesionales y les asigna su contraseña; sin
            ella no se puede entrar.
          </div>

          <button
            type="submit"
            disabled={entrando}
            style={{
              width: '100%',
              height: '44px',
              marginTop: '4px',
              fontSize: '14px',
              fontWeight: 700,
              color: '#ffffff',
              backgroundColor: '#0a7e86',
              border: 'none',
              borderRadius: '8px',
              cursor: entrando ? 'wait' : 'pointer',
            }}
          >
            {entrando ? 'Entrando...' : 'Entrar'}
          </button>
        </form>
      </div>
    </main>
  );
}
