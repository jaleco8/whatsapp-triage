# Failure Policy

- Si no hay sesión activa, abrir login manual y salir.
- Si la UI cambia, guardar screenshot y snapshot HTML.
- Si un click abre un panel inesperado o intenta salir del dominio permitido, abortar.
- Si la inspección produce efectos laterales visibles, registrarlo en el reporte como limitación conocida.
- No reintentar automáticamente acciones dudosas.
