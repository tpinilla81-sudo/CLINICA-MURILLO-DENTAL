import { describe, expect, it } from 'vitest';
import {
  crearTokenSesion,
  NOMBRE_COOKIE_SESION,
  verificarTokenSesion,
} from '../src/lib/firmaSesion';

function fijarEntornoTest() {
  const entorno = process.env as Record<string, string | undefined>;
  entorno.SESSION_SECRET = 'secreto-test-123';
  entorno.NODE_ENV = 'development';
}

describe('firma de sesión (HMAC)', () => {
  const payload = {
    usuarioId: 'usr-1',
    nombre: 'Gestor General',
    rol: 'GESTOR' as const,
    clinicasPermitidas: [],
    seccionesPermitidas: ['agenda' as const],
  };

  it('firma y verifica un token válido', () => {
    fijarEntornoTest();

    const { token } = crearTokenSesion(payload);
    expect(token).toContain('.');

    const sesion = verificarTokenSesion(token);
    expect(sesion).not.toBeNull();
    expect(sesion?.usuarioId).toBe('usr-1');
    expect(sesion?.rol).toBe('GESTOR');
    // Un GESTOR recibe TODAS las secciones al verificarse.
    expect(sesion?.seccionesPermitidas).toContain('clinicas');
  });

  it('rechaza un token manipulado (payload alterado)', () => {
    fijarEntornoTest();

    const { token } = crearTokenSesion(payload);
    const [, firma] = token.split('.');
    const datosManipulados = Buffer.from(
      JSON.stringify({ ...payload, rol: 'GESTOR', usuarioId: 'intruso' })
    ).toString('base64url');
    const tokenFalso = `${datosManipulados}.${firma}`;

    expect(verificarTokenSesion(tokenFalso)).toBeNull();
  });

  it('rechaza un token firmado con otro secreto', () => {
    const entorno = process.env as Record<string, string | undefined>;
    entorno.NODE_ENV = 'development';
    entorno.SESSION_SECRET = 'secreto-A';
    const { token } = crearTokenSesion(payload);

    entorno.SESSION_SECRET = 'secreto-B';
    expect(verificarTokenSesion(token)).toBeNull();
  });

  it('usa una única cookie con el nombre acordado', () => {
    expect(NOMBRE_COOKIE_SESION).toBe('clinica_session');
  });
});
