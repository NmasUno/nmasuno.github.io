# Garage N+1 — web pública

Web de las motos en venta del garage N+1 (dominio previsto: nmasuno). Es una página estática
(HTML, CSS y JS, sin compilar) que lee y escribe en el mismo Supabase que la app.

- `#/` inicio: motos en venta, filtros por tipo, vendidas y contacto por WhatsApp.
- `#/moto/<id>` ficha: fotos, precio, km, historia (services, rodadas) y botón de WhatsApp.
- `#/equipo` panel: entrar con la cuenta de la app, cargar y editar motos, subir fotos,
  cargar la historia, marcar vendidas, número de WhatsApp y equipo (solo administradores).

Base de datos: tablas `garage_bikes`, `garage_history`, `garage_team`, `garage_settings`
y bucket de fotos `garage` (migración `garage_web`). Solo el equipo puede cargar; el público
solo ve lo publicado (estado distinto de "borrador").

Publicar: subir esta carpeta tal cual a cualquier hosting estático gratis
(GitHub Pages, Cloudflare Pages o Netlify).
