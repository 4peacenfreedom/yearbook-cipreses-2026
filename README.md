# Anuario Generación 2026 · Escuela de Cipreses

Sitio estático (HTML + CSS + JS, sin build).

## Ver en local

```bash
npm run dev        # http://localhost:3000
# o: python3 -m http.server 4173
```

Hace falta un servidor: abrir `index.html` con doble clic no carga el JSON.

## Agregar graduados

Edite `data/students.json`. Cada persona:

```json
{
  "id": "valeria-mora",
  "nombre": "Valeria Mora Solís",
  "genero": "f",
  "foto_graduacion": "https://res.cloudinary.com/<cuenta>/image/upload/v123/grad/valeria.jpg",
  "foto_nino": "https://res.cloudinary.com/<cuenta>/image/upload/v123/ninos/valeria.jpg"
}
```

- `id`: se usa en el enlace directo (`/#valeria-mora` abre su presentación).
- `genero`: `"f"` muestra "Graduada", cualquier otro valor "Graduado".
- `subtitulo` (opcional): reemplaza el texto pequeño bajo el nombre.
- Si una foto está vacía o falla, se muestra un marcador con las iniciales.
- Las URLs de Cloudinary se optimizan solas (`f_auto,q_auto`, recorte 4:5 centrado en la cara).

## Logo

- `assets/escudo-cipreses-oscuro.svg`: versión para fondo oscuro (textos crema, contorno y ramas dorados, bandera con sus colores originales). Es la que usa el sitio.
- `assets/escudo-cipreses.svg`: escudo a todo color (favicon).
- `assets/logoVectorizado.svg` y `assets/logo-cipreses.jpg`: originales.
