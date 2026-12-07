---
description: Proponer y arrancar el siguiente paso del plan con opciones
argument-hint: "[módulo o tarea, opcional]"
---

Tarea pedida (puede venir vacía): $ARGUMENTS

1. Ejecuta `git checkout main && git pull` y revisa el estado del repositorio.
2. Si no se indicó tarea, toma el siguiente punto de "Fase actual" en CLAUDE.md.
3. Antes de escribir código, presenta 2 o 3 opciones de cómo hacerlo (pantallas, campos, flujo),
   con pros y contras cortos y una recomendada. Usa la herramienta de preguntas con opciones.
4. Con la opción elegida: crea la rama, haz el cambio en pasos pequeños y al final ejecuta /revisar.
