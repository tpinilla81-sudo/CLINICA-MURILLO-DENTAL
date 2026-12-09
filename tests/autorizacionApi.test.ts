import { beforeAll, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { autorizarPeticionApi } from '../src/lib/autorizacionApi';
import { crearTokenSesion, NOMBRE_COOKIE_SESION } from '../src/lib/firmaSesion';

function peticionSinSesion(): NextRequest {
  return new NextRequest('http://localhost:3000/api/citas', { method: 'GET' });
}

function peticionConSesion(payload: {
  usuarioId: string;
  nombre: string;
  rol: 'GESTOR' | 'PROFESIONAL';
  clinicasPermitidas: string[];
  seccionesPermitidas: ('agenda' | 'pacientes' | 'presupuestos' | 'operativa' | 'clinicas')[];
}): NextRequest {
  const { token } = crearTokenSesion(payload);
  return new NextRequest('http://localhost:3000/api/citas', {
    method: 'GET',
    headers: { cookie: `${NOMBRE_COOKIE_SESION}=${token}` },
  });
}

describe('autorización de peticiones API', () => {
  beforeAll(() => {
    const entorno = process.env as Record<string, string | undefined>;
    entorno.SESSION_SECRET = 'secreto-test-123';
    entorno.NODE_ENV = 'development';
  });

  it('sin sesión → 401 (antes se convertía en GESTOR automático)', async () => {
    const auth = await autorizarPeticionApi(peticionSinSesion());
    expect(auth.ok).toBe(false);
    if (!auth.ok) expect(auth.respuesta.status).toBe(401);
  });

  it('cookie manipulada → 401', async () => {
    const req = new NextRequest('http://localhost:3000/api/citas', {
      method: 'GET',
      headers: { cookie: `${NOMBRE_COOKIE_SESION}=payload.falsificado` },
    });
    const auth = await autorizarPeticionApi(req);
    expect(auth.ok).toBe(false);
    if (!auth.ok) expect(auth.respuesta.status).toBe(401);
  });

  it('PROFESIONAL no puede ejecutar acciones de GESTOR', async () => {
    const req = peticionConSesion({
      usuarioId: 'usr-doc',
      nombre: 'Dra. Patricia',
      rol: 'PROFESIONAL',
      clinicasPermitidas: ['clinica-zgc'],
      seccionesPermitidas: ['agenda', 'pacientes'],
    });
    const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
    expect(auth.ok).toBe(false);
    if (!auth.ok) expect(auth.respuesta.status).toBe(403);
  });

  it('PROFESIONAL sin la sección requerida → 403', async () => {
    const req = peticionConSesion({
      usuarioId: 'usr-doc',
      nombre: 'Dra. Patricia',
      rol: 'PROFESIONAL',
      clinicasPermitidas: ['clinica-zgc'],
      seccionesPermitidas: ['agenda', 'pacientes'],
    });
    const auth = await autorizarPeticionApi(req, { seccionRequerida: 'operativa' });
    expect(auth.ok).toBe(false);
    if (!auth.ok) expect(auth.respuesta.status).toBe(403);
  });

  it('PROFESIONAL con la sección requerida → permitido', async () => {
    const req = peticionConSesion({
      usuarioId: 'usr-doc',
      nombre: 'Dra. Patricia',
      rol: 'PROFESIONAL',
      clinicasPermitidas: ['clinica-zgc'],
      seccionesPermitidas: ['agenda', 'pacientes'],
    });
    const auth = await autorizarPeticionApi(req, { seccionRequerida: 'agenda' });
    expect(auth.ok).toBe(true);
  });

  it('PROFESIONAL no puede solicitar una clínica sin permiso', async () => {
    const req = peticionConSesion({
      usuarioId: 'usr-doc',
      nombre: 'Dra. Patricia',
      rol: 'PROFESIONAL',
      clinicasPermitidas: ['clinica-zgc'],
      seccionesPermitidas: ['agenda'],
    });
    const auth = await autorizarPeticionApi(req, {
      seccionRequerida: 'agenda',
      clinicaIdSolicitada: 'clinica-zgm',
    });
    expect(auth.ok).toBe(false);
    if (!auth.ok) expect(auth.respuesta.status).toBe(403);
  });

  it('GESTOR pasa cualquier sección y clínica', async () => {
    const req = peticionConSesion({
      usuarioId: 'usr-gestor',
      nombre: 'Gestor General',
      rol: 'GESTOR',
      clinicasPermitidas: [],
      seccionesPermitidas: [],
    });
    const auth = await autorizarPeticionApi(req, {
      seccionRequerida: 'operativa',
      clinicaIdSolicitada: 'clinica-zgm',
    });
    expect(auth.ok).toBe(true);
    if (auth.ok) expect(auth.clinicaIdEfectiva).toBe('clinica-zgm');
  });
});
