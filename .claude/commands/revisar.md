---
description: Revisar el trabajo actual antes de entregarlo
---

Revisa los cambios de esta rama contra `main` (`git diff main...HEAD` y lo no confirmado):

1. En `web/`: `npm run typecheck`, `npm run lint` y `npm run build`. Corrige lo que falle y vuelve a correr
   solo lo que falló.
2. Revisión del código:
   - ¿Cada página llama a `exigirModulo()` y los botones respetan `puede()`?
   - ¿Toda escritura lleva `empresa_id` y valida datos en el servidor?
   - ¿Casos límite (vacíos, fechas invertidas, montos negativos, doble renta)?
   - ¿Textos en español, montos en MXN, crédito "Creado por EE Solutions" visible?
   - ¿Migraciones nuevas en lugar de editar las aplicadas?
3. Entrega un resumen de 3 a 5 líneas: qué cambió, cómo se probó, qué falta. Si encontraste mejoras
   opcionales, preséntalas como opciones, no las apliques sin preguntar.
