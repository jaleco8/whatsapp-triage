# WhatsApp Triage

Asistente personal de triage para WhatsApp Web usando Playwright, TypeScript y un adaptador LLM opcional. El flujo es manual, auditable y listo para integrarse después con una automation de Codex.

## Qué hace

- abre WhatsApp Web con un perfil persistente local
- detecta chats no leídos o recientes
- calcula `score`, `category` y `confidence`
- abre chats ambiguos con una inspección mínima controlada
- genera resumen, acción sugerida y borrador opcional
- guarda snapshot JSON y reporte diario Markdown

## Qué no hace

- no envía mensajes
- no archiva ni borra chats
- no abre links ni adjuntos
- no usa APIs de WhatsApp

## Requisitos

- Node.js 20+
- `npm`
- `npx playwright install chromium`
- iniciar sesión manualmente en WhatsApp Web la primera vez

## Instalación

```bash
npm install
npx playwright install chromium
```

## Configuración

Archivos principales:

- `config/app.config.json`
- `config/triage-rules.json`
- `config/contacts-priority.example.json`
- `config/contacts-priority.json` (local, ignorado por git)

`config/contacts-priority.json` ahora acepta dos formatos:

- formato simple por listas, recomendado
- formato legacy por patrón -> regla, todavía soportado

Comportamiento de carga:

- si existe `config/contacts-priority.json`, se usa ese archivo local
- si no existe, el proyecto usa `config/contacts-priority.example.json` como fallback seguro
- `config/contacts-priority.json` está ignorado por git para no subir datos sensibles

Ejemplo simple:

```json
{
  "familia": ["Mama", "Papá", "Hijo", "Hija"],
  "trabajo": ["Jefe", "Boss", "Daily", "Equipo Producto"],
  "cliente": ["Cliente", "ACME"],
  "reclutador": ["Recruiter"],
  "amigo": [],
  "overrides": {
    "Grupo Dirección": { "tier": "trabajo", "scoreOverride": 30 }
  }
}
```

Notas:

- si dejas las listas vacías, el sistema sigue funcionando igual y simplemente no aplica prioridad manual
- un grupo configurado explícitamente como prioritario recibe una penalización menor que un grupo normal
- un chat no leído con keywords urgentes o con coincidencia en la lista prioritaria recibe un boost adicional
- puedes partir de `config/contacts-priority.example.json` para crear tu archivo local `config/contacts-priority.json`

Variables opcionales:

- `OPENAI_API_KEY`: habilita resúmenes y borradores con LLM
- `OPENAI_MODEL`: override del modelo. Default: `gpt-4.1-mini`

## Uso manual

Primer login:

```bash
npm run login
```

Esto abre Chromium usando `state/auth/profile/`. Escanea el QR o completa el login y espera a que cargue la UI principal.

La primera vez, o después de mucho tiempo sin abrir WhatsApp Web, puede quedarse unos segundos o minutos en la splash screen mientras sincroniza la barra lateral. El triage espera esa sincronización antes de dar la sesión por fallida.

Triage:

```bash
npm run triage
```

## Uso desde Codex

La integración actual se apoya en una skill, no en comandos slash nativos registrados por la UI.

Puedes invocarla de tres maneras:

- lenguaje natural: `revisa mis mensajes de WhatsApp`
- referencia explícita a la skill: `$whatsapp-triage`
- atajos conversacionales: `/whatsapp login` y `/whatsapp triage`

Esos dos strings con `/whatsapp ...` se interpretan como intención de usuario y se mapean a:

- `/whatsapp login` -> `npm run login`
- `/whatsapp triage` -> `npm run triage`

Si quieres que Codex la descubra fuera de este repo, instala o enlaza la skill en `~/.codex/skills/whatsapp-triage`.

Outputs:

- reporte diario: `reports/YYYY-MM-DD.md`
- snapshot por corrida: `state/runs/YYYYMMDDTHHMMSS.json`
- registro de procesados: `state/processed_chats.json`
- último escaneo: `state/last_scan.json`

## Política de seguridad

- navega solo a `https://web.whatsapp.com`
- no hace clicks fuera de filas de chats
- no abre links ni media
- inspección limitada a mensajes recientes visibles
- si falla un selector, guarda screenshot y HTML y aborta

## Modo de inspección

Default: `open_when_needed`

Flujo:

1. escanea sidebar
2. calcula score y confidence inicial
3. abre solo chats con `score >= inspectionThreshold` y `confidence != high`
4. relee score/confidence con hasta `maxMessagesOnInspect` mensajes visibles

## Automations de Codex

La primera entrega no crea una automation real por sí sola, pero queda lista para ello. Una automation puede ejecutar esta skill a una hora fija sobre este workspace.

- Nombre: `Daily WhatsApp Triage`
- Frecuencia: diaria, 7:00 p.m. hora local
- Prompt:

```text
Ejecuta $whatsapp-triage. Revisa WhatsApp Web, detecta chats no leídos y recientes relevantes, clasifícalos, genera resumen ejecutivo breve, sugiere respuesta para los 3 más relevantes si aplica y guarda el reporte del día en /reports/YYYY-MM-DD.md. No envíes mensajes ni ejecutes acciones destructivas.
```

## Testing

```bash
npm run typecheck
npm run test
```
