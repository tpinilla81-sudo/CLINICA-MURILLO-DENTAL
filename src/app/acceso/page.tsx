import { permanentRedirect } from 'next/navigation';

/**
 * El segundo login (/acceso → EntradaClinica) permitía entrar SIN contraseña
 * y con «usuario libre»: se elimina y se redirige al login único verificado.
 */
export default function AccesoPage() {
  permanentRedirect('/');
}
