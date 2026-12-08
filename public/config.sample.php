<?php
// En producción este fichero lo genera el despliegue (config.php) a partir de secretos. Nunca se sube al repositorio.
return [
  'db_driver' => 'mysql',
  'db_host'   => 'localhost',
  'db_name'   => '',
  'db_user'   => '',
  'db_pass'   => '',
  'mail_from' => 'noreply@loterias.uncutmakers.com',
  'ocr_provider' => 'none',   // none | claude | gemini
  'ocr_key'   => '',
];
