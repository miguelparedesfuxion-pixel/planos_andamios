# Planos de andamio

Herramienta web para generar láminas A3 de andamio multidireccional: plantas, elevaciones con rosetas, cálculo de carga por apoyo (EN 12811-1), lista de materiales, rótulo, fotos de detalle, firma y sello. Descarga en PDF (horizontal o vertical), DXF para AutoCAD y SVG. Incluye un editor CAD 2D básico.

Es una página estática: no necesita servidor ni compilación.

- `index.html` — la aplicación completa.
- `vendor/jspdf.umd.min.js` — jsPDF 2.5.1 (licencia MIT, ver `vendor/jspdf-LICENSE.txt`), para crear el PDF sin conexión.

## Uso local

Abrir `index.html` en el navegador.

## Despliegue en Vercel

Importar el repositorio en Vercel con *Framework Preset: Other*, sin comando de build y con el directorio raíz por defecto.

Los datos (medidas, fotos, firma) se guardan en el navegador de cada usuario (localStorage); no se envían a ningún servidor.
