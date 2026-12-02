# Resultados · Arturo (2035) Especulación

Web pública de resultados de trading. **Solo porcentajes y ratios: nunca importes ni capital.**

## Cómo funciona
1. GitHub Actions (`.github/workflows/actualizar.yml`) se ejecuta cada día de mercado, dos veces.
2. `generar-snapshot.mjs` descarga la Bitácora, calcula las métricas del año y escribe `snapshot.json`.
3. Se publica en GitHub Pages `web/index.html` + `snapshot.json`.

El snapshot no se guarda en el repositorio: solo existe en la web publicada (sin historial público).

## Datos privados
El secret `CONFIG_PRIVADA` (Settings › Secrets and variables › Actions) es un JSON con:
`positions` y `spy` (URL de los CSV publicados), `capital` (`ACTIVE`, `RETIREMENT`) y `excluir` (REF ocultas).
Nada de eso está en el código. Los registros de Actions no imprimen importes ni URL.

## Motor de cálculo
`motor/` es una copia literal del núcleo de la Plataforma Trading v2 (`utils`, `sheets`, `metrics`, `exclusions`),
con las mismas fórmulas validadas contra la hoja Métricas. Se regenera con `node tools/sincronizar-motor.mjs`
desde la copia local (`TRADER/Plataforma Trading/tarjeta-publica`). `tests/paridad-v1.mjs` compara el resultado
con Compartir.html sobre el mismo CSV.
