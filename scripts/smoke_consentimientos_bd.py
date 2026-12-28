#!/usr/bin/env python3
"""Smoke test E2E de la SECCIÓN AISLADA «CONSENTIMIENTOS» (BD COMÚN de la EMPRESA).

Cubre el flujo completo pedido por el cliente:
  1. Conversor: subida DOCX (y PDF real) → extracción de texto → detección de
     identidad de la clínica de origen → reemplazo por la identidad ÚNICA de
     la empresa (todas las clínicas son de la misma) → guardado.
  2. BD común: versionado (v1 → v2), estados (BORRADOR → VIGENTE → ARCHIVADO
     automático de la versión anterior), enlace por tratamiento y TICKS por
     clínica (en qué clínicas sirve cada versión).
  3. Trazabilidad: quién adaptó/cuándo, cambios de identidad registrados,
     descarga del original y VÍNCULO PREPARADO paciente/cita.
  4. Permisos: sección «consentimientos» (401/403 correctos); un profesional
     solo ve las versiones que sirven en alguna de SUS clínicas (los tics
     filtran); la identidad de la empresa solo la edita el gestor.
"""
import base64
import io
import json
import time
import urllib.request
import urllib.error
import http.cookiejar
import zipfile
from datetime import date, timedelta

BASE = 'http://localhost:3005'
fallos = []
ok_count = 0


def peticion(metodo, ruta, cuerpo=None, usar_cookies=True, opener_actual=None):
    req = urllib.request.Request(BASE + ruta, method=metodo)
    req.add_header('Content-Type', 'application/json')
    data = json.dumps(cuerpo).encode() if cuerpo is not None else None
    if data:
        req.data = data
    if opener_actual is not None:
        abridor = opener_actual
    elif usar_cookies:
        abridor = opener
    else:
        abridor = urllib.request.build_opener(
            urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar())
        )
    try:
        with abridor.open(req, data=data) as res:
            cuerpo_txt = res.read().decode()
            return res.status, json.loads(cuerpo_txt) if cuerpo_txt.startswith(('{', '[')) else cuerpo_txt
    except urllib.error.HTTPError as err:
        cuerpo_txt = err.read().decode()
        try:
            return err.code, json.loads(cuerpo_txt)
        except json.JSONDecodeError:
            return err.code, cuerpo_txt


def verificar(nombre, condicion, detalle=''):
    global ok_count
    if condicion:
        ok_count += 1
        print(f'  OK  {nombre}')
    else:
        fallos.append(f'  FALLO {nombre} :: {detalle}')
        print(f'  FALLO {nombre} :: {detalle}')


def abrir_sesion():
    jar = http.cookiejar.CookieJar()
    return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))


# ---------------------------------------------------------------- DOCX de prueba
XML_DOCX = (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
    '<w:p><w:r><w:t>Clínica Dental Sonrisa Feliz S.L.</w:t></w:r></w:p>'
    '<w:p><w:r><w:t>CIF: B-87654321</w:t></w:r></w:p>'
    '<w:p><w:r><w:t>Calle del Sol 45, 28001 Madrid</w:t></w:r></w:p>'
    '<w:p><w:r><w:t>Teléfono: 915 555 666 · info@clinicasonrisa.es</w:t></w:r></w:p>'
    '<w:p><w:r><w:t /></w:r></w:p>'
    '<w:p><w:r><w:t>CONSENTIMIENTO INFORMADO: EXODONCIA DE CORDALES</w:t></w:r></w:p>'
    '<w:p><w:r><w:t>El/la paciente ha sido informado/a de los riesgos de la extracción'
    ' quirúrgica de las muelas del juicio: infección, lesión nerviosa y sangrado.</w:t></w:r></w:p>'
    '<w:p><w:r><w:t>Firma del paciente: ____________</w:t></w:r></w:p>'
    '</w:body></w:document>'
)


def construir_docx() -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('word/document.xml', XML_DOCX)
        z.writestr('[Content_Types].xml', '<Types />')
    return buffer.getvalue()


# ============================================================ 0. Login GESTOR
jar = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))

cod, res = peticion('POST', '/api/auth/login', {'usuario': 'Gestor General', 'password': 'Clinica2026!'})
verificar('login gestor → 200', cod == 200 and res.get('usuario', {}).get('rol') == 'GESTOR', str(res)[:200])

cod, res = peticion('GET', '/api/consentimientos/bd', usar_cookies=False)
verificar('API sin sesión → 401 (middleware)', cod == 401, f'codigo={cod}')

cod, res = peticion('GET', '/api/clinicas')
clinicas = res.get('clinicas', [])
zgm = next((c for c in clinicas if 'Zaragoza - Madrid' in c['nombre']), None)
crt = next((c for c in clinicas if 'Cortés' in c['nombre']), None)
zgc = next((c for c in clinicas if 'Cadena' in c['nombre']), None)
verificar('clínicas de la empresa disponibles (las 3 del seed)', zgm is not None and crt is not None and zgc is not None, str(clinicas)[:200])

# ============================================================ 1. Identidad de la EMPRESA
cod, res = peticion('PATCH', '/api/consentimientos/bd/identidad', {
    'nombre': '', 'razonSocial': '', 'cif': '', 'direccion': '', 'ciudad': '',
    'telefono': '', 'email': '', 'logoUrl': '',
})
verificar('PATCH identidad de la empresa (vaciar para la prueba, solo gestor)', cod == 200, str(res)[:150])

cod, res = peticion('GET', '/api/consentimientos/bd')
docs_previos = [d for d in res.get('documentos', []) if not d['nombre'].startswith('Extracción cordales E2E')]
verificar('GET bd (gestor) → 200 con catálogo, las 3 clínicas y BD limpia de pruebas',
          cod == 200 and res.get('ok') and len(res.get('tratamientos', [])) > 40
          and len(res.get('clinicas', [])) == 3 and len(docs_previos) == 0, str(res)[:250])
identidad = res.get('identidad', {})
verificar('identidad de la empresa inicialmente vacía (tras el vaciado)',
          identidad.get('razonSocial', 'x') == '' and identidad.get('cif', 'x') == '', str(identidad))

cod, res = peticion('GET', '/api/consentimientos/bd/identidad')
verificar('GET identidad (sin parámetros: es única para toda la empresa)',
          cod == 200 and res.get('ok') and 'clinicaId' not in res.get('identidad', {}), str(res)[:150])

cod, res = peticion('PATCH', '/api/consentimientos/bd/identidad', {
    'nombre': 'Clínica Dental Dr. Pablo Murillo',
    'razonSocial': 'Murillo Dental Zaragoza S.L.P.',
    'cif': 'B-99123456',
    'direccion': 'Calle Mayor 12',
    'ciudad': 'Zaragoza',
    'telefono': '976 111 222',
    'email': 'clinica@murillo.es',
    'logoUrl': '/logo-clinica.svg',
})
verificar('PATCH identidad (gestor) → todos los datos de la empresa guardados',
          cod == 200 and res.get('identidad', {}).get('cif') == 'B-99123456'
          and res.get('identidad', {}).get('razonSocial') == 'Murillo Dental Zaragoza S.L.P.'
          and res.get('identidad', {}).get('nombre') == 'Clínica Dental Dr. Pablo Murillo', str(res)[:250])

# ============================================================ 2. Conversor DOCX
docx_bytes = construir_docx()
docx_b64 = base64.b64encode(docx_bytes).decode()

cod, res = peticion('POST', '/api/consentimientos/bd/analizar', {
    'archivoBase64': docx_b64,
    'archivoNombre': 'consentimiento-cordales-externo.docx',
})
verificar('POST analizar DOCX → 200 (sin clinicaId: identidad de la empresa)', cod == 200 and res.get('ok'), str(res)[:300])
campos = [p['campo'] for p in res.get('propuestas', [])]
verificar('extrae el texto clínico del DOCX', 'EXODONCIA DE CORDALES' in res.get('textoOriginal', ''), res.get('textoOriginal', '')[:120])
verificar('detecta CIF de origen', 'cif' in campos and any(p['original'] == 'B-87654321' for p in res['propuestas']), str(campos))
verificar('detecta teléfono, email, dirección y razón social',
          {'telefono', 'email', 'direccion', 'razonSocial'}.issubset(set(campos)), str(campos))
verificar('propone los datos de la EMPRESA',
          any(p.get('reemplazo') == 'B-99123456' for p in res['propuestas'] if p['campo'] == 'cif')
          and any(p.get('reemplazo') == '976 111 222' for p in res['propuestas'] if p['campo'] == 'telefono'), str(res.get('propuestas'))[:300])

# Texto adaptado (mismo cálculo que la UI: reemplazos activos, texto clínico intacto)
texto_original = res['textoOriginal']
propuestas_analisis = res['propuestas']
texto_adaptado = texto_original
for p in propuestas_analisis:
    if p['activa'] and p['reemplazo']:
        texto_adaptado = texto_adaptado.replace(p['original'], p['reemplazo'])
verificar('el texto clínico no se altera al adaptar',
          'EXODONCIA DE CORDALES' in texto_adaptado and 'riesgos de la extracción' in texto_adaptado
          and 'B-87654321' not in texto_adaptado and '915 555 666' not in texto_adaptado, texto_adaptado[:200])

# ============================================================ 3. Conversor PDF real
with open('/home/z/my-project/download/CI-CORDALES_original_limpio.pdf', 'rb') as f:
    pdf_b64 = base64.b64encode(f.read()).decode()
cod, res = peticion('POST', '/api/consentimientos/bd/analizar', {
    'archivoBase64': pdf_b64,
    'archivoNombre': 'CI-CORDALES_original_limpio.pdf',
})
verificar('POST analizar PDF real → 200 con texto extraído',
          cod == 200 and res.get('ok') and len(res.get('textoOriginal', '')) > 100, str(res)[:200])

# ============================================================ 4. Alta en la BD común (con tics)
ts = str(int(time.time()))
nombre_doc = f'Extracción cordales E2E {ts}'
cod, res = peticion('GET', '/api/consentimientos/bd')
tratamientos = res.get('tratamientos', [])
cordal_quirurgica = next(t for t in tratamientos if 'quirúrgica' in t['nombre'])
cordal_simple = next(t for t in tratamientos if 'erupcionado' in t['nombre'])

cod, res = peticion('POST', '/api/consentimientos/bd', {
    'nombre': nombre_doc,
    'descripcion': 'Adaptado de un documento externo: BD común de la empresa',
    'estado': 'BORRADOR',
    'archivoBase64': docx_b64,
    'archivoNombre': 'consentimiento-cordales-externo.docx',
    'textoOriginal': texto_original,
    'textoAdaptado': texto_adaptado,
    'cambios': [
        {'campo': p['campo'], 'original': p['original'], 'reemplazo': p['reemplazo'], 'ocurrencias': p['ocurrencias']}
        for p in propuestas_analisis if p['activa'] and p['reemplazo']
    ],
    'tratamientosIds': [cordal_quirurgica['id'], cordal_simple['id']],
    'clinicasIds': [zgm['id'], crt['id']],
})
verificar('POST alta → 201 versión 1 BORRADOR (sin clinicaId: BD común)', cod == 201 and res.get('documento', {}).get('version') == 1 and res['documento']['estado'] == 'BORRADOR', str(res)[:300])
doc1 = res['documento']
verificar('trazabilidad: adaptadoPor y adaptadoAt rellenos', doc1.get('adaptadoPorId') and doc1.get('adaptadoAt'), str(doc1)[:200])
verificar('tratamientos enlazados en el alta', len(doc1.get('tratamientos') or []) == 2, str(doc1.get('tratamientos')))
tics = doc1.get('clinicas') or []
verificar('TICS por clínica guardados (sirve en ZGM y CRT, no en ZGC)',
          len(tics) == 2 and {t['id'] for t in tics} == {zgm['id'], crt['id']}, str(tics))
verificar('el snapshot de tics lleva codigo y nombre de clínica',
          all(t.get('codigo') and t.get('nombre') for t in tics), str(tics))

cod, res = peticion('POST', '/api/consentimientos/bd', {
    'nombre': nombre_doc, 'archivoBase64': docx_b64,
    'archivoNombre': 'x.docx', 'textoOriginal': texto_original, 'textoAdaptado': texto_adaptado,
})
verificar('alta con nombre repetido → 409 (usa «Nueva versión»)', cod == 409, f'codigo={cod}')

cod, res = peticion('POST', '/api/consentimientos/bd', {
    'nombre': 'Tics inválidos E2E', 'archivoBase64': docx_b64, 'archivoNombre': 'x.docx',
    'textoOriginal': texto_original, 'textoAdaptado': texto_adaptado,
    'clinicasIds': [zgm['id'], 'clinica-borrada'],
})
verificar('alta con un tic de clínica inexistente → 400', cod == 400, f'codigo={cod} {str(res)[:120]}')

# ============================================================ 5. Estados, versionado y tics
id_doc = doc1['id']
cod, res = peticion('PATCH', f'/api/consentimientos/bd/{id_doc}', {'estado': 'VIGENTE'})
verificar('BORRADOR → VIGENTE', cod == 200 and res['documento']['estado'] == 'VIGENTE', str(res)[:200])

cod, res = peticion('PATCH', f'/api/consentimientos/bd/{id_doc}', {'estado': 'ARCHIVADO'})
verificar('VIGENTE → ARCHIVADO', cod == 200 and res['documento']['estado'] == 'ARCHIVADO', str(res)[:200])

cod, res = peticion('PATCH', f'/api/consentimientos/bd/{id_doc}', {'estado': 'VIGENTE'})
verificar('ARCHIVADO → VIGENTE rechazado (transición inválida)', cod == 400, f'codigo={cod}')

cod, res = peticion('PATCH', f'/api/consentimientos/bd/{id_doc}', {'estado': 'BORRADOR'})
verificar('ARCHIVADO → BORRADOR (recuperar)', cod == 200, str(res)[:150])

cod, res = peticion('PATCH', f'/api/consentimientos/bd/{id_doc}', {'estado': 'VIGENTE'})
verificar('v1 publicada de nuevo VIGENTE', cod == 200, str(res)[:150])

cod, res = peticion('PATCH', f'/api/consentimientos/bd/{id_doc}', {'clinicasIds': [crt['id']]})
verificar('PATCH tics → ahora solo sirve en CRT', cod == 200 and {t['id'] for t in (res['documento'].get('clinicas') or [])} == {crt['id']}, str(res)[:200])

cod, res = peticion('PATCH', f'/api/consentimientos/bd/{id_doc}', {'clinicasIds': [zgm['id'], crt['id']]})
verificar('PATCH tics → vuelve a ZGM + CRT', cod == 200 and len(res['documento'].get('clinicas') or []) == 2, str(res)[:200])

cod, res = peticion('POST', f'/api/consentimientos/bd/{id_doc}/nueva-version')
verificar('nueva versión → v2 BORRADOR', cod == 201 and res['documento']['version'] == 2 and res['documento']['estado'] == 'BORRADOR', str(res)[:200])
doc2 = res['documento']
verificar('v2 hereda archivo, tratamientos y TICS de clínicas',
          doc2['archivoNombre'] == doc1['archivoNombre'] and len(doc2.get('tratamientos') or []) == 2
          and {t['id'] for t in (doc2.get('clinicas') or [])} == {zgm['id'], crt['id']}, str(doc2)[:250])

cod, res = peticion('PATCH', f'/api/consentimientos/bd/{doc2["id"]}', {'estado': 'VIGENTE'})
verificar('v2 → VIGENTE', cod == 200, str(res)[:150])

cod, res = peticion('GET', '/api/consentimientos/bd')
docs = res.get('documentos', [])
v1 = next((d for d in docs if d['version'] == 1 and d['nombre'] == nombre_doc), None)
v2 = next((d for d in docs if d['version'] == 2 and d['nombre'] == nombre_doc), None)
verificar('al publicar v2, la v1 se ARCHIVA sola', v1 is not None and v1['estado'] == 'ARCHIVADO' and v2 is not None and v2['estado'] == 'VIGENTE', str([(d['version'], d['estado']) for d in docs]))

cod, res = peticion('GET', f'/api/consentimientos/bd/{doc2["id"]}')
verificar('GET detalle + historial (2 versiones)', cod == 200 and len(res.get('historial', [])) == 2, str(res)[:200])

# ============================================================ 6. Vínculo paciente/cita
manana = (date.today() + timedelta(days=1)).isoformat()
cod, res = peticion('POST', '/api/pacientes', {
    'nombre': 'Prueba', 'apellidos': f'Consentimientos E2E', 'telefono': f'61099{ts[-4:]}',
    'clinicaId': zgm['id'],
})
paciente_id = res.get('paciente', {}).get('id')
verificar('paciente de prueba creado', cod == 201 and paciente_id, str(res)[:150])

# Se busca un hueco libre en el gabinete de la clínica (re-ejecuciones).
cita_id = None
for hora in ('11:00', '12:00', '13:00', '16:00', '17:00', '18:00', '09:00', '10:00'):
    cod, res = peticion('POST', '/api/citas', {
        'clinicaId': zgm['id'], 'pacienteId': paciente_id, 'fecha': manana, 'hora': hora,
        'duracionMinutos': 30, 'motivo': 'Extracción cordales', 'sillonId': zgm.get('despachos', [{}])[0].get('id'),
    })
    if cod == 201 and res.get('cita', {}).get('id'):
        cita_id = res['cita']['id']
        break
verificar('cita de prueba creada (hueco libre)', cita_id is not None, str(res)[:150])

cod, res = peticion('GET', f'/api/consentimientos/bd/{doc2["id"]}/vinculo?pacienteId={paciente_id}')
verificar('GET citas del paciente para el vínculo', cod == 200 and len(res.get('citas', [])) >= 1, str(res)[:200])

cod, res = peticion('POST', f'/api/consentimientos/bd/{doc2["id"]}/vinculo', {
    'pacienteId': paciente_id, 'citaId': cita_id,
})
vinculo = res.get('vinculo', {})
verificar('POST vínculo preparado → snapshot pendiente anotado',
          cod == 200 and vinculo.get('snapshotPendiente') is True and vinculo.get('pacienteNombre', '').startswith('Prueba'), str(res)[:250])

cod, res = peticion('POST', f'/api/consentimientos/bd/{doc1["id"]}/vinculo', {'pacienteId': paciente_id})
verificar('vínculo sobre BORRADOR/ARCHIVADO rechazado (solo VIGENTE)', cod == 400, f'codigo={cod}')

cod, res = peticion('POST', f'/api/consentimientos/bd/{doc2["id"]}/vinculo', {'pacienteId': 'no-existe'})
verificar('vínculo con paciente inexistente → 404', cod == 404, f'codigo={cod}')

# ============================================================ 7. Descarga del original
req = urllib.request.Request(BASE + f'/api/consentimientos/bd/{doc2["id"]}/archivo')
with opener.open(req) as r:
    cuerpo = r.read()
    verificacion_descarga = r.status == 200 and len(cuerpo) == len(docx_bytes) and 'wordprocessingml' in r.headers.get('Content-Type', '')
verificar('descarga del archivo original (mismos bytes, MIME docx)', verificacion_descarga, f'status bytes={len(cuerpo)}')

# ============================================================ 8. Permisos: sección + tics que filtran
cod, res = peticion('POST', '/api/usuarios', {
    'nombre': f'Recepción Consentimientos {ts}', 'apellidos': 'E2E', 'email': f'recepcion-permiso-{ts}@clinica.local',
    'password': 'Clave123!', 'rol': 'PROFESIONAL', 'activo': True,
    'clinicasPermitidas': [zgm['id']], 'seccionesPermitidas': ['agenda'],
})
verificar('profesional SIN sección consentimientos creado', cod in (200, 201), str(res)[:200])

cod, res = peticion('POST', '/api/usuarios', {
    'nombre': f'Auxiliar Consentimientos {ts}', 'apellidos': 'E2E', 'email': f'auxiliar-consent-{ts}@clinica.local',
    'password': 'Clave123!', 'rol': 'PROFESIONAL', 'activo': True,
    'clinicasPermitidas': [crt['id']], 'seccionesPermitidas': ['agenda', 'consentimientos'],
})
verificar('profesional CON sección (clínica CRT, con tic) creado', cod in (200, 201), str(res)[:200])

cod, res = peticion('POST', '/api/usuarios', {
    'nombre': f'Cadena Consentimientos {ts}', 'apellidos': 'E2E', 'email': f'cadena-consent-{ts}@clinica.local',
    'password': 'Clave123!', 'rol': 'PROFESIONAL', 'activo': True,
    'clinicasPermitidas': [zgc['id']], 'seccionesPermitidas': ['agenda', 'consentimientos'],
})
verificar('profesional CON sección (clínica ZGC, SIN tic) creado', cod in (200, 201), str(res)[:200])

jar_rece = http.cookiejar.CookieJar()
opener_rece = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar_rece))
cod, res = peticion('POST', '/api/auth/login', {'usuario': f'Recepción Consentimientos {ts}', 'password': 'Clave123!'}, opener_actual=opener_rece)
verificar('login recepción', cod == 200, str(res)[:150])
cod, res = peticion('GET', '/api/consentimientos/bd', opener_actual=opener_rece)
verificar('recepción sin sección → 403', cod == 403, f'codigo={cod}')
cod, res = peticion('PATCH', '/api/consentimientos/bd/identidad', {'cif': 'B-00000000'}, opener_actual=opener_rece)
verificar('PATCH identidad de la empresa por profesional → 403 (solo gestor)', cod == 403, f'codigo={cod}')

jar_aux = http.cookiejar.CookieJar()
opener_aux = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar_aux))
cod, res = peticion('POST', '/api/auth/login', {'usuario': f'Auxiliar Consentimientos {ts}', 'password': 'Clave123!'}, opener_actual=opener_aux)
verificar('login auxiliar (CRT)', cod == 200, str(res)[:150])
cod, res = peticion('GET', '/api/consentimientos/bd', opener_actual=opener_aux)
docs_aux = res.get('documentos', [])
ve_e2e = any(d['nombre'] == nombre_doc for d in docs_aux)
verificar('auxiliar de CRT (con tic) → 200 y VE el consentimiento de la BD común',
          cod == 200 and ve_e2e, f'codigo={cod} docs={len(docs_aux)}')

jar_zgc = http.cookiejar.CookieJar()
opener_zgc = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar_zgc))
cod, res = peticion('POST', '/api/auth/login', {'usuario': f'Cadena Consentimientos {ts}', 'password': 'Clave123!'}, opener_actual=opener_zgc)
verificar('login profesional de ZGC', cod == 200, str(res)[:150])
cod, res = peticion('GET', '/api/consentimientos/bd', opener_actual=opener_zgc)
docs_zgc = res.get('documentos', [])
verificar('profesional de ZGC (sin tic) → 200 pero NO ve el consentimiento (los tics filtran)',
          cod == 200 and not any(d['nombre'] == nombre_doc for d in docs_zgc), f'codigo={cod} docs={len(docs_zgc)}')

# ============================================================ 9. Auditoría
cod, res = peticion('GET', '/api/auditoria?q=CONSENT_BD')
acciones = [e.get('accion') for e in res.get('eventos', [])]
verificar('auditoría registra las acciones CONSENT_BD_*',
          cod == 200 and any(a == 'CONSENT_BD_CREADO' for a in acciones) and any(a == 'CONSENT_BD_VINCULO_PREPARADO' for a in acciones),
          str(acciones)[:300])

# ============================================================ Resumen
print()
if fallos:
    print(f'RESULTADO: {len(fallos)} FALLO(S) / {ok_count} OK')
    print('\n'.join(fallos))
    raise SystemExit(1)
print(f'RESULTADO: TODO OK ({ok_count} comprobaciones)')
