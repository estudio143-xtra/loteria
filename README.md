# Mis décimos · Lotería de Navidad

PWA (HTML/JS sin dependencias) + API en PHP + MySQL. Sitio: https://loterias.uncutmakers.com

## Despliegue
Cada push a `main` o a ramas `claude/**` ejecuta `.github/workflows/deploy.yml`:
lint PHP → pruebas de humo (`tests/smoke.sh`, SQLite) → genera `public/config.php` desde los *secrets* → sube `public/` por FTP → comprueba `api.php?r=ping`.

Secrets de GitHub usados: `UN_DBNAME`, `UN_DBUSER`, `UN_DBPASS`, `UN_FTPHOST`, `UN_FTPUSER`, `UN_FTPPASS`.
Lectura de fotos: por defecto se hace en el navegador con Tesseract.js (carpeta `public/vendor/tesseract`, sin coste). Opcional, para mayor precisión: `OCR_PROVIDER` (`claude` o `gemini`) y `OCR_API_KEY`.

Las tablas se crean solas en la primera petición (`public/lib/core.php`, `migrate()`).

## Datos externos
- `public/data/history.csv` (`year,first,second,third`): premios mayores históricos. Sin él solo se muestran curiosidades del propio número.
- `public/data/municipios.json` (`{"28":["Madrid","Getafe",…]}`): 8.132 municipios por código de provincia INE, generado a partir del dataset abierto `codeforspain/ds-organizacion-administrativa` (datos del INE) con los artículos reordenados («Coruña, A» → «A Coruña»).

## Pruebas locales
```bash
tests/smoke.sh
```

## Ajustes (en `lib/core.php`, `cfg()`)
`draw_date`, `entries_close` (cierre de altas), `min_k` (mínimo de personas para mostrar estadísticas de comunidad), `scan_user_daily`, `scan_global_daily`.
