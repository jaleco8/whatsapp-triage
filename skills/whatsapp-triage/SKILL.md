---
name: "whatsapp-triage"
description: "Ejecuta un triage personal sobre WhatsApp Web, inicia sesión manual con Playwright cuando hace falta, revisa chats no leídos o recientes, clasifica prioridad, genera resumen, sugerencias de respuesta y reporte local. Úsala cuando el usuario pida revisar WhatsApp, hacer login en WhatsApp Web, correr un triage diario o escribir comandos como '/whatsapp login' o '/whatsapp triage'. No envía mensajes ni realiza acciones destructivas."
---

# WhatsApp Triage Skill

Usa esta skill cuando el usuario quiera revisar WhatsApp Web, priorizar chats o ejecutar el flujo diario de triage. El proyecto es local, manual y auditable.

## Flujo

1. Interpreta las siguientes entradas del usuario:
   - `/whatsapp login`: ejecutar `npm run login`
   - `/whatsapp triage`: ejecutar `npm run triage`
   - pedidos equivalentes como "revisa mis mensajes de WhatsApp", "haz triage de WhatsApp" o "abre WhatsApp Web para login" deben mapear al mismo flujo
2. Ejecuta `npm run login` si la sesión no está activa o si el usuario pidió login explícitamente.
3. Ejecuta `npm run triage` cuando la sesión ya está activa y el usuario pidió revisar, priorizar o resumir chats.
4. Valida que el resultado haya generado:
   - `reports/YYYY-MM-DD.md`
   - `state/runs/*.json`
5. Si falla un selector o la sesión no es válida:
   - revisar `state/screenshots/`
   - revisar `state/html/`
   - detenerse sin repetir acciones riesgosas

## Invocación desde Codex

- Si la skill está instalada en `~/.codex/skills`, el usuario puede pedirlo en lenguaje natural o escribir `$whatsapp-triage`.
- Los strings `/whatsapp login` y `/whatsapp triage` deben tratarse como atajos conversacionales, no como comandos slash nativos de la plataforma.
- Si el usuario pide una revisión recurrente, proponer o crear una automation de Codex que ejecute esta skill sobre este workspace.

## Reglas

- no enviar mensajes
- no archivar, borrar, fijar ni silenciar chats
- no abrir links, documentos, imágenes ni audios
- no salir de `https://web.whatsapp.com`
- abrir chats solo bajo la política configurada
- auditar cada chat abierto con `inspectionReason`

## Referencias

- [product-scope](references/product-scope.md)
- [selectors-strategy](references/selectors-strategy.md)
- [failure-policy](references/failure-policy.md)
- [report-template](assets/report-template.md)
