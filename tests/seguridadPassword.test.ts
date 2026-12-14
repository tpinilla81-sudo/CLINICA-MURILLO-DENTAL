import { describe, expect, it } from 'vitest';
import {
  hashearPassword,
  verificarPassword,
} from '../src/lib/seguridadPassword';

describe('contraseñas (scrypt)', () => {
  it('hashea y verifica correctamente', () => {
    const hash = hashearPassword('MiClaveSegura1');
    expect(hash).toContain(':');
    expect(hash.startsWith('MiClaveSegura1')).toBe(false);
    expect(verificarPassword('MiClaveSegura1', hash)).toBe(true);
  });

  it('rechaza la contraseña incorrecta', () => {
    const hash = hashearPassword('MiClaveSegura1');
    expect(verificarPassword('MiClaveSegura0', hash)).toBe(false);
  });

  it('rechaza hashes malformados', () => {
    expect(verificarPassword('loquesea', '')).toBe(false);
    expect(verificarPassword('loquesea', 'solo-un-pedazo')).toBe(false);
    expect(verificarPassword('loquesea', 'zz:zz')).toBe(false);
  });

  it('genera un salt distinto en cada hash (sin hashes reutilizables)', () => {
    const h1 = hashearPassword('MismaClave');
    const h2 = hashearPassword('MismaClave');
    expect(h1).not.toBe(h2);
    expect(verificarPassword('MismaClave', h1)).toBe(true);
    expect(verificarPassword('MismaClave', h2)).toBe(true);
  });
});
