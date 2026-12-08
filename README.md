# Mis décimos · Lotería de Navidad

PWA (HTML/JS sin dependencias) + API en PHP + MySQL. Sitio: https://loterias.uncutmakers.com

## Despliegue
Cada push a `main` o a ramas `claude/**` ejecuta `.github/workflows/deploy.yml`:
lint PHP → pruebas de humo (`tests/smoke.sh`, SQLite) → genera `public/config.php` desde los *secrets* → sube `public/` por FTP → comprueba `api.php?r=ping`.

Secrets de GitHub usados: `UN_DBNAME`, `UN_DBUSER`, `UN_DBPASS`, `UN_FTPHOST`, `UN_FTPUSER`, `UN_FTPPASS`.
Lectura de fotos: por defecto se hace en el navegador con Tesseract.js (carpeta `public/vendor/tesseract`, sin coste). Opcional, para mayor precisión: `OCR_PROVIDER` (`claude` o `gemini`) y `OCR_API_KEY`.

Las tablas se crean solas en la primera petición (`public/lib/core.php`, `migrate()`).

## Datos externos
- `public/data/history.csv` (`year,first,second,third`): premios mayores 2000–2025, extraídos de elgordo.net. Sin él solo se muestran curiosidades del propio número.
- `public/data/municipios.json` (`{"28":["Madrid","Getafe",…]}`): 8.132 municipios por código de provincia INE, generado a partir del dataset abierto `codeforspain/ds-organizacion-administrativa` (datos del INE) con los artículos reordenados («Coruña, A» → «A Coruña»).

## Pruebas locales
```bash
tests/smoke.sh
```

## Ajustes (en `lib/core.php`, `cfg()`)
`draw_date`, `entries_close` (cierre de altas), `min_k` (mínimo de personas para mostrar estadísticas de comunidad), `scan_user_daily`, `scan_global_daily`.

## Comprobación de premios
Desde las 00:00 del día del sorteo y durante 45 días, la lista consulta cada minuto la fuente de resultados (`api.elpais.com/ws/LoteriaNavidadPremiados?n=NÚMERO`, con caché de 60 s en la tabla `prize_cache`) y marca los décimos premiados.
- El importe que devuelve la fuente se divide entre `prizes_divisor` (por defecto 10, es decir, por serie de 10 décimos) y se multiplica por lo jugado / 20. **Hay que confirmarlo el día del sorteo** con un premio real y ajustar `prizes_divisor` si hiciera falta.
- Segunda fuente (respaldo): páginas de RTVE `Loteria_00000.shtml`, `Loteria_05000.shtml`… (tramos de 5.000 números; importes por serie, igual que la fuente principal). Se usa solo si la principal falla o no responde; confirma premios y da "sin premio" pasadas 36 h del sorteo.
- Respaldo manual: `public/data/premios.json` con `{"24487": 4000000}` (mismo formato que la fuente) tiene prioridad sobre la fuente.
- Pruebas: `prizes_force_year` y `prizes_url` en la configuración.

## Correo (recuperar contraseña)

El despliegue usa la función `mail()` de PHP (sin SMTP). Secrets opcionales: `MAIL_FROM` (remitente, p. ej. `noreply@loterias.uncutmakers.com`) y `ADMIN_KEY`.
Para que no caiga en spam, el dominio del remitente necesita SPF (y DKIM/DMARC si el hosting lo ofrece).
Prueba real: `https://loterias.uncutmakers.com/api.php?r=mailtest&to=TU_CORREO&key=ADMIN_KEY`.
Otros modos disponibles en `config.php` (`mail_mode`): `smtp`, `brevo`, `resend`, `log`.
