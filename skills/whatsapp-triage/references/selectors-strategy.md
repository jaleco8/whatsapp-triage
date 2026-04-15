# Selectors Strategy

- Priorizar selectores por `data-*`, `role` y atributos estables visibles.
- Mantener listas de fallback por superficie: sidebar, filas, panel, mensajes.
- Si un selector primario falla, probar fallbacks del mismo grupo.
- Si ningún selector funciona, capturar evidencia y abortar.
- Nunca usar selectores que impliquen click en links o media.
