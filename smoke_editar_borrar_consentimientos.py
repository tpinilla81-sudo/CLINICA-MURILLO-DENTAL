#!/usr/bin/env python3
"""Smoke test E2E de las NUEVAS funciones del listado de consentimientos:

  · LÁPIZ (✎) → ventana emergente de edición → PATCH con:
      - nombre (renombra la CADENA completa, rechaza colisiones)
      - descripcion, estado, clinicasIds, tratamientosIds, textoAdaptado
  · X (✕) → confirmación → DELETE que borra la cadena ENTERA
    (todas las versiones) + auditoría.
"""
import json
import io
import urllib.request
import urllib.error
import http.cookiejar
import zipfile
import base64

BASE = 'http://localhost:3005'
fallos = []
ok_count = 0


def peticion(metodo, ruta, cuerpo=None, usar_cookies=True):
    req = urllib.request.Request(BASE + ruta, method=metodo)
    req.add_header('Content-Type', 'application/json')
    data = json.dumps(cuerpo).encode() if cuerpo is not None else None
    if data:
        req.data = data
    abridor = opener if usar_cookies else urllib.request.build_opener(
        urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar())
    )
    try:
        with abridor.open(req, data=data) as res:
            txt = res.read().decode()
            return res.status, json.loads(txt) if txt.startswith(('{', '[')) else txt
    except urllib.error.HTTPError as err:
        txt = err.read().decode()
        try:
            return err.code, json.loads(txt)
        except json.JSONDecodeError:
            return err.code, txt


def verificar(nombre, condicion, detalle=''):
    global ok_count
    if condicion:
        ok_count += 1
        print(f'  OK  {nombre}')
    else:
        fallos.append(f'  FALLO {nombre} :: {detalle}')
        print(f'  FALLO {nombre} :: {detalle}')


def docx_minimo() -> str:
    """DOCX válido mínimo para el archivo original obligatorio."""
    xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
        '<w:p><w:r><w:t>Clínica Dental Sonrisa Feliz S.L.</w:t></w:r></w:p>'
        '<w:p><w:r><w:t>CONSENTIMIENTO INFORMADO: EXODONCIA DE CORDALES</w:t></w:r></w:p>'
        '<w:p><w:r><w:t>El/la paciente ha sido informado/a de los riesgos.</w:t></w:r></w:p>'
        '</w:body></w:document>'
    )
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('word/document.xml', xml)
        z.writestr('[Content_Types].xml', '<Types />')
    return base64.b64encode(buffer.getvalue()).decode()


ARCHIVO = docx_minimo()


# ============================================================ 0. Login GESTOR
jar = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))

cod, res = peticion('POST', '/api/auth/login', {'usuario': 'Gestor General', 'password': 'Clinica2026!'})
verificar('login gestor → 200', cod == 200 and res.get('usuario', {}).get('rol') == 'GESTOR', str(res)[:150])

cod, res = peticion('GET', '/api/consentimientos/bd', usar_cookies=False)
verificar('BD sin sesión → 401', cod == 401, f'codigo={cod}')

# ============================================================ 1. Semilla de prueba
SUFIJO = int(__import__('time').time()) % 100000000
NOMBRE = f'Consentimiento E2E Edición {SUFIJO}'

cod, res = peticion('POST', '/api/consentimientos/bd', {
    'nombre': NOMBRE,
    'descripcion': 'Descripción original',
    'archivoNombre': 'prueba.docx',
    'archivoBase64': ARCHIVO,
    'textoOriginal': 'Clínica Dental Sonrisa Feliz S.L. CIF: B-87654321\nTEXTO CLÍNICO ORIGINAL',
    'textoAdaptado': 'TEXTO ADAPTADO v1 de prueba',
})
verificar('crear consentimiento v1 (BORRADOR)', cod in (200, 201) and res.get('ok'), str(res)[:200])
doc1 = res.get('documento', {})
verificar('v1 en BORRADOR', doc1.get('estado') == 'BORRADOR', str(doc1)[:200])

# v2 con "nueva versión" → la cadena tendrá 2 versiones
cod, res = peticion('POST', f"/api/consentimientos/bd/{doc1['id']}/nueva-version")
verificar('nueva versión → v2', cod in (200, 201) and res.get('documento', {}).get('version') == 2, str(res)[:200])
doc2 = res.get('documento', {})

# Publicar v2 → VIGENTE (para probar después transiciones desde VIGENTE)
cod, res = peticion('PATCH', f"/api/consentimientos/bd/{doc2['id']}", {'estado': 'VIGENTE'})
verificar('publicar v2 → VIGENTE', res.get('documento', {}).get('estado') == 'VIGENTE', str(res)[:200])

# ============================================================ 2. RENAME de la cadena (✎)
NOMBRE_NUEVO = f'Consentimiento E2E Renombrado {SUFIJO}'
cod, res = peticion('PATCH', f"/api/consentimientos/bd/{doc2['id']}", {'nombre': NOMBRE_NUEVO})
verificar('PATCH nombre → 200', cod == 200 and res.get('ok'), str(res)[:250])

cod, res = peticion('GET', '/api/consentimientos/bd')
docs = [d for d in res.get('documentos', []) if d['id'] in (doc1['id'], doc2['id'])]
verificar('rename arrastra a TODAS las versiones (v1 y v2)',
          len(docs) == 2 and all(d['nombre'] == NOMBRE_NUEVO for d in docs),
          str([(d['nombre'], d['version']) for d in docs])[:250])

# Colisión de nombre: crear otra cadena y renombrarla a la existente → 409
NOMBRE_OTRO = f'Otro Consentimiento {SUFIJO}'
cod, res = peticion('POST', '/api/consentimientos/bd', {
    'nombre': NOMBRE_OTRO,
    'archivoNombre': 'otro.docx',
    'archivoBase64': ARCHIVO,
    'textoOriginal': 'origen',
    'textoAdaptado': 'texto del otro',
})
doc_otro = res.get('documento', {})
cod, res = peticion('PATCH', f"/api/consentimientos/bd/{doc_otro['id']}", {'nombre': NOMBRE_NUEVO})
verificar('rename a nombre existente → 409', cod == 409, f'codigo={cod} :: {str(res)[:150]}')

# Nombre vacío → 400
cod, res = peticion('PATCH', f"/api/consentimientos/bd/{doc_otro['id']}", {'nombre': '   '})
verificar('rename a vacío → 400', cod == 400, f'codigo={cod}')

# ============================================================ 3. Edición múltiple (✎ modal)
cod, res = peticion('GET', '/api/clinicas')
clinicas = res.get('clinicas', [])
ids_clinicas = [c['id'] for c in clinicas[:2]]

cuerpo_edicion = {
    'nombre': f'Consentimiento E2E Final {SUFIJO}',
    'descripcion': 'Descripción editada desde la ventana emergente',
    'clinicasIds': ids_clinicas,
    'textoAdaptado': 'TEXTO ADAPTADO v2 EDITADO en la ventana emergente',
}
cod, res = peticion('PATCH', f"/api/consentimientos/bd/{doc2['id']}", cuerpo_edicion)
d = res.get('documento', {})
verificar('PATCH múltiple (nombre+desc+clínicas+texto) → 200',
          cod == 200 and d.get('descripcion') == 'Descripción editada desde la ventana emergente'
          and len(d.get('clinicas') or []) == 2
          and 'EDITADO' in (d.get('textoAdaptado') or ''), str(res)[:300])
doc2 = d or doc2

# Rename + publicar en el MISMO PATCH (edge case del orden en la transacción)
cod, res = peticion('POST', f"/api/consentimientos/bd/{doc2['id']}/nueva-version")
doc3 = res.get('documento', {})
cod, res = peticion('PATCH', f"/api/consentimientos/bd/{doc3['id']}", {
    'nombre': f'Consentimiento E2E Final {SUFIJO}',
    'estado': 'VIGENTE',
})
verificar('rename + publicar v3 en un PATCH → VIGENTE y v2 auto-archivada',
          res.get('documento', {}).get('estado') == 'VIGENTE', str(res)[:250])

cod, res = peticion('GET', '/api/consentimientos/bd')
docs = [x for x in res.get('documentos', []) if x['id'] == doc2['id']]
verificar('la v2 quedó ARCHIVADA automáticamente al publicar v3',
          docs and docs[0]['estado'] == 'ARCHIVADO', str(docs)[:200])

# ============================================================ 4. DELETE (✕)
cod, res = peticion('DELETE', f"/api/consentimientos/bd/{doc2['id']}")
verificar('DELETE sobre la cadena → 200', cod == 200 and res.get('ok') and res.get('borradas') == 3, str(res)[:200])

cod, res = peticion('GET', '/api/consentimientos/bd')
restantes = [x for x in res.get('documentos', [])
             if NOMBRE in x['nombre'] or f'Consentimiento E2E Final {SUFIJO}' in x['nombre']]
verificar('la cadena desaparece COMPLETA del listado', len(restantes) == 0, str(restantes)[:200])

cod, res = peticion('GET', f"/api/consentimientos/bd/{doc2['id']}")
verificar('GET del documento borrado → 404', cod == 404, f'codigo={cod}')

# DELETE sin sesión → 401
cod, res = peticion('DELETE', f"/api/consentimientos/bd/{doc_otro['id']}", usar_cookies=False)
verificar('DELETE sin sesión → 401', cod == 401, f'codigo={cod}')

# Limpieza de la cadena auxiliar
peticion('DELETE', f"/api/consentimientos/bd/{doc_otro['id']}")

# ============================================================ 5. Auditoría del borrado
cod, res = peticion('GET', '/api/auditoria?accion=CONSENT_BD_ELIMINADO')
eventos = res.get('eventos', []) if isinstance(res, dict) else []
verificar('auditoría registra CONSENT_BD_ELIMINADO (catálogo + filtro válido)',
          cod == 200 and any('borrado con TODAS sus versiones' in (e.get('detalle') or '') for e in eventos),
          f'codigo={cod} :: {str(res)[:200]}')

print()
if fallos:
    print(f'RESULTADO: {len(fallos)} FALLO(S) de {len(fallos) + ok_count}')
    for f in fallos:
        print(f)
    raise SystemExit(1)
print(f'RESULTADO: TODO OK ({ok_count} comprobaciones)')
