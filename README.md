# PDF Gratis Ya — sitio estático de herramientas PDF

Sitio web gratuito, sin registro, con procesamiento 100% en el navegador (sin servidor de archivos). Preparado para alojarse gratis en GitHub + Vercel y, después de cumplir requisitos, mostrar anuncios de Google AdSense.

## Stack

- HTML + CSS + JavaScript plano (sin framework, sin compilación).
- Tema diurno/nocturno con botón superior y preferencia guardada en `localStorage`; no requiere cuenta ni servidor.
- Librerías por CDN público (jsDelivr):
  - `pdf-lib@1.17.1` — crear, combinar, rotar, proteger y numerar PDFs.
  - `pdfjs-dist@3.11.174` — renderizar páginas (PDF a imagen y compresión ligera).
  - `jspdf@2.5.2` — construir PDF desde imágenes.
- Fuentes Google: Mulish (títulos) e Instrument Sans (texto).

## Estructura

```
raíz del repositorio/
├── index.html                     # Inicio (hub de herramientas + FAQ + espacios de anuncio)
├── favicon.svg                    # Ícono del sitio
├── vercel.json                    # Encabezados de caché para assets (Vercel)
├── robots.txt                     # Permiso de rastreo y referencia al sitemap
├── sitemap.xml                    # Mapa de la página de inicio, 8 herramientas y 4 páginas legales
├── assets/
│   ├── css/styles.css             # Sistema de diseño (tokens Stitch)
│   └── js/
│       ├── common.js               # Tema diurno/nocturno, cookies, año del pie y botón de contacto
│       └── tools.js                # Lógica de las 8 herramientas
└── pages/
    ├── dividir-pdf/index.html
    ├── combinar-pdf/index.html
    ├── girar-pdf/index.html
    ├── proteger-pdf/index.html
    ├── numerar-paginas/index.html
    ├── pdf-a-imagen/index.html
    ├── imagen-a-pdf/index.html
    ├── comprimir-pdf/index.html
    ├── privacidad/index.html
    ├── terminos/index.html
    ├── contacto/index.html
    └── sobre-nosotros/index.html
```

## Ejecutar localmente

No se requiere build. Desde la carpeta que contiene `index.html`:

```bash
python -m http.server 8080        # en Windows usa `python`; en macOS/Linux `python3`
# abrir http://localhost:8080
```

También basta con abrir `index.html` en el navegador para revisar el diseño; las herramientas que usan Web Crypto o workers de PDF.js se recomiendan probar con el servidor local o en la URL pública de Vercel.

## Herramientas y estado

| Herramienta | Estado inicial | Lógica |
|---|---|---|
| Combinar PDF | Verificada en vivo: une dos o más PDFs | `initMerge` |
| Girar PDF | Verificada en vivo: 90°, 180° y 270° | `initRotate` |
| Proteger PDF | Verificada en vivo; cifrado AES-256 (R6) en el navegador; requiere `https` o `localhost` | `initLock` + módulo de cifrado |
| Imagen a PDF | Verificada en vivo; empaqueta JPG/PNG en páginas A4 | `initImagesToPdf` |
| Dividir PDF | Verificada en vivo: rangos `1-3, 5` y grupos de N páginas | `initSplit` |
| Numerar páginas | Verificada en vivo: 6 posiciones, tamaño y margen | `initNumber` |
| PDF a imagen | Verificada en vivo: PNG y JPG legibles; rasteriza páginas y avisa sobre memoria en documentos largos | `initPdfToImage` |
| Comprimir PDF (ligero) | Verificada en vivo: equilibrada 83 ppi / 86 KB; alta 108 ppi / 149 KB; avisa si un PDF de texto no reduce; el texto deja de ser seleccionable por diseño | `initCompress` |

Reglas de uso visibles en cada página: archivos muy grandes dependen de la memoria del dispositivo; la compresión ligera convierte páginas a imagen; no existe recuperación de contraseñas olvidadas.

> Nota importante: **Proteger PDF** usa la Web Crypto API (AES-256). El cifrado no se activa abriendo el archivo con doble clic (`file://`); debe probarse con el servidor local de arriba o directamente en la URL de Vercel (`https`).

## Espacios de anuncios (AdSense)

Los puntos quedan marcados como `.ad-slot` con `data-slot`, pero están ocultos con CSS (`display:none`) mientras el sitio no tenga el estado `Ready`. Después de la aprobación se puede activar `body.ads-ready` o sustituir estos contenedores por bloques reales de anuncios.

- Inicio: `home-hero`, `home-grid`, `footer-top`.
- Cada herramienta: `tool-top`, `tool-body`.

Reglas: bloque manual responsivo; nada dentro del panel de trabajo ni junto al botón de descarga; sin Auto Ads en la fase inicial; anuncios solo en páginas funcionales; banner de cookies y Política de privacidad antes de activar publicidad. El código real de AdSense y el archivo `ads.txt` con el publisher ID se insertan después de recibir el ID desde el panel de AdSense.

## Despliegue en Vercel (gratis)

1. Crear repositorio en GitHub y subir esta carpeta (raíz del proyecto).
2. Vercel → Add New Project → importar el repositorio → Framework: **Other** (static) → Deploy.
3. Verificar que las 8 páginas abren y que cada herramienta procesa un PDF de prueba.
4. Conectar dominio propio solo después, si se decide.

## Checklist previo a AdSense

- [x] HTTPS activo (lo da Vercel) y navegación validada sin enlaces rotos locales.
- [x] Páginas de Privacidad, Términos, Contacto y Sobre nosotros enlazadas del pie.
- [x] Política menciona cookies de Google AdSense/DoubleClick y enlaces de configuración de anuncios/opt-out.
- [x] Banner de cookies funcional (acepta y recuerda la elección); no sustituye un CMP certificado regional hasta que AdSense lo solicite.
- [x] Cada herramienta con instrucciones, pasos, FAQ, casos de uso y advertencias de uso.
- [x] Metadatos base: título, descripción, canonical absoluto, robots, Open Graph/Twitter y JSON-LD básico.
- [x] Placeholders de anuncios ocultos antes del estado Ready; la estructura queda lista para bloques reales.
- [x] Diseño responsive revisado en escritorio y móvil de prueba; sin desbordamiento horizontal en las páginas muestreadas.
- [x] `sitemap.xml` creado y referenciado desde `robots.txt`; 13 URLs válidas.
- [x] Propiedad de Search Console verificada con archivo HTML; conservar `google92c0344af1543025.html`.
- [x] Sitemap procesado correctamente por Search Console: 13 páginas descubiertas; indexación final pendiente de Google.
- [ ] Completar tareas de perfil de AdSense (datos personales, pago, teléfono, impuestos, según aparezcan).
- [ ] Insertar el código real de verificación/AdSense en el `<head>` de las 13 páginas públicas.
- [ ] Crear `ads.txt` en la raíz con el publisher ID real que muestre el panel; no usar IDs de ejemplo.
- [ ] Confirmar en “Indexación → Páginas” que las páginas principales empiecen a aparecer indexadas.
- [ ] Después de verificar código y `ads.txt`, pulsar Verify y Request review en AdSense.

## Orden de fases

1. Núcleo funcional + despliegue estático.
2. Prueba de las 8 herramientas y ajuste de estados (archivo inválido, demasiado grande, error).
3. Contenido SEO por herramienta y tráfico orgánico.
4. Solicitud de AdSense; expansión a audio en fases posteriores.
