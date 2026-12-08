<?php
define('APP', 1);
require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/history.php';
require __DIR__ . '/lib/ocr.php';
require __DIR__ . '/lib/prizes.php';
require __DIR__ . '/lib/mail.php';

mb_internal_encoding('UTF-8');
$method = $_SERVER['REQUEST_METHOD'];
$r = $_GET['r'] ?? '';

// Protección CSRF: las peticiones que modifican datos deben llevar una cabecera que un formulario externo no puede enviar.
if ($method !== 'GET' && ($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'fetch') fail('Petición no válida.', 403);

try {
    switch ("$method $r") {

    case 'GET ping':
        $dbok = true;
        try { db()->query('SELECT 1'); } catch (Throwable $e) { $dbok = false; }
        out(['ok' => true, 'db' => $dbok, 'php' => PHP_VERSION, 'ocr' => ocr_enabled(),
             'history' => count(history_load()), 'gd' => function_exists('imagecreatefromjpeg'),
             'curl' => function_exists('curl_init'), 'time' => date('c')]);

    case 'GET meta':
        $ad = active_draw();
        out(['ok' => true, 'draw_year' => $ad['year'], 'draw_date' => $ad['date'], 'entries_open' => entries_open(),
             'ocr' => ocr_enabled(), 'provinces' => array_map(null, array_keys(provinces()), array_values(provinces()))]);

    case 'GET municipios':
        $p = $_GET['p'] ?? '';
        if (!isset(provinces()[$p])) fail('Provincia no válida.');
        out(['ok' => true, 'items' => municipalities($p)]);

    /* ---------- Acceso con correo y contraseña ---------- */
    case 'POST auth/register': {
        $b = body();
        $email = strtolower(trim((string)($b['email'] ?? '')));
        $pw = (string)($b['password'] ?? '');
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 190) fail('Introduce un correo válido.');
        if (strlen($pw) < 8) fail('La contraseña debe tener al menos 8 caracteres.');
        if (strlen($pw) > 72) fail('La contraseña no puede superar los 72 caracteres.');
        if (empty($b['consent'])) fail('Debes aceptar la política de privacidad para continuar.');
        if (!rate_hit('reg_ip:' . client_key(), 10, 3600)) fail('Demasiados intentos. Prueba de nuevo en un rato.', 429);
        $pdo = db();
        $s = $pdo->prepare('SELECT id FROM users WHERE email = ?');
        $s->execute([$email]);
        if ($s->fetchColumn()) fail('Ya existe una cuenta con ese correo. Prueba a iniciar sesión.');
        $pdo->prepare('INSERT INTO users (email, created_at, last_login_at, consent_at, password_hash) VALUES (?,?,?,?,?)')
            ->execute([$email, now(), now(), now(), password_hash($pw, PASSWORD_DEFAULT)]);
        create_session((int)$pdo->lastInsertId());
        out(['ok' => true, 'email' => $email], 201);
    }

    case 'POST auth/login': {
        $b = body();
        $email = strtolower(trim((string)($b['email'] ?? '')));
        $pw = (string)($b['password'] ?? '');
        if ($email === '' || $pw === '' || strlen($pw) > 200) fail('Correo o contraseña incorrectos.');
        if (!rate_hit('login_ip:' . client_key(), 30, 900) || !rate_hit('login_mail:' . hash('sha256', $email), 10, 900))
            fail('Demasiados intentos. Espera unos minutos y vuelve a probar.', 429);
        $pdo = db();
        $s = $pdo->prepare('SELECT id, password_hash FROM users WHERE email = ?');
        $s->execute([$email]);
        $row = $s->fetch();
        // Se verifica siempre contra un hash para no revelar por tiempo si el correo existe.
        $dummy = '$2y$10$w6nDZXCHzTXg9dDSDtyYjO9W8nfpCF4fwcMETUDKNZxFJ8TX.3h/q';
        $hash = ($row && $row['password_hash'] !== '') ? $row['password_hash'] : $dummy;
        $ok = password_verify($pw, $hash) && $row && $row['password_hash'] !== '';
        if (!$ok) fail('Correo o contraseña incorrectos.');
        if (password_needs_rehash($hash, PASSWORD_DEFAULT))
            $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?')->execute([password_hash($pw, PASSWORD_DEFAULT), $row['id']]);
        $pdo->prepare('UPDATE users SET last_login_at = ? WHERE id = ?')->execute([now(), $row['id']]);
        create_session((int)$row['id']);
        out(['ok' => true, 'email' => $email]);
    }

    case 'POST auth/forgot': {
        $b = body();
        $email = strtolower(trim((string)($b['email'] ?? '')));
        $generic = ['ok' => true, 'message' => 'Si ese correo tiene cuenta, te hemos enviado un enlace para crear una contraseña nueva. Caduca en 1 hora.'];
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Introduce un correo válido.');
        if (!rate_hit('forgot_ip:' . client_key(), 8, 3600)) fail('Demasiados intentos. Prueba de nuevo en un rato.', 429);
        if (!rate_hit('forgot_mail:' . hash('sha256', $email), 3, 3600)) out($generic); // sin revelar nada
        $pdo = db();
        $s = $pdo->prepare('SELECT id FROM users WHERE email = ? AND password_hash <> \'\'');
        $s->execute([$email]);
        $uid = (int)$s->fetchColumn();
        if ($uid) {
            $tok = bin2hex(random_bytes(32));
            $pdo->prepare('DELETE FROM password_resets WHERE user_id = ?')->execute([$uid]);
            $pdo->prepare('INSERT INTO password_resets (user_id, token_hash, expires_at, created_at) VALUES (?,?,?,?)')
                ->execute([$uid, hash('sha256', $tok), gmdate('Y-m-d H:i:s', time() + 3600), now()]);
            $link = rtrim((string)cfg('site_url'), '/') . '/#reset=' . $tok;
            send_mail($email, 'Crea una contraseña nueva', "Hola,\n\nHas pedido crear una contraseña nueva en Mis décimos. Abre este enlace (caduca en 1 hora):\n\n$link\n\nSi no has sido tú, ignora este mensaje: tu contraseña actual sigue igual.\n");
        }
        else usleep(random_int(250000, 700000)); // iguala el tiempo de respuesta aunque el correo no exista
        out($generic);
    }

    case 'POST auth/reset': {
        $b = body();
        $tok = (string)($b['token'] ?? ''); $pw = (string)($b['password'] ?? '');
        if (!preg_match('/^[a-f0-9]{64}$/', $tok)) fail('El enlace no es válido o ha caducado. Pide uno nuevo.');
        if (strlen($pw) < 8 || strlen($pw) > 72) fail('La contraseña debe tener entre 8 y 72 caracteres.');
        if (!rate_hit('reset_ip:' . client_key(), 20, 3600)) fail('Demasiados intentos. Prueba de nuevo en un rato.', 429);
        $pdo = db();
        $s = $pdo->prepare('SELECT id, user_id FROM password_resets WHERE token_hash = ? AND expires_at > ?');
        $s->execute([hash('sha256', $tok), now()]);
        $r = $s->fetch();
        if (!$r) fail('El enlace no es válido o ha caducado. Pide uno nuevo.');
        $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?')->execute([password_hash($pw, PASSWORD_DEFAULT), $r['user_id']]);
        $pdo->prepare('DELETE FROM password_resets WHERE user_id = ?')->execute([$r['user_id']]);
        $pdo->prepare('DELETE FROM sessions WHERE user_id = ?')->execute([$r['user_id']]);
        $em = $pdo->prepare('SELECT email FROM users WHERE id = ?'); $em->execute([$r['user_id']]);
        create_session((int)$r['user_id']);
        out(['ok' => true, 'email' => $em->fetchColumn()]);
    }

    /* Prueba de envío de correo: solo con la clave de administración (secret ADMIN_KEY). */
    case 'GET mailtest': {
        $key = (string)cfg('admin_key');
        if ($key === '' || !hash_equals($key, (string)($_GET['key'] ?? ''))) { http_response_code(404); exit; }
        if (!rate_hit('mailtest', 10, 3600)) fail('Demasiadas pruebas. Espera un rato.', 429);
        $to = (string)($_GET['to'] ?? '');
        $ok = send_mail($to, 'Prueba de correo · Mis décimos', "Si lees esto, el envío de correo funciona.\n\nModo: " . cfg('mail_mode') . "\nHora: " . date('c') . "\n");
        out(['ok' => $ok, 'mode' => cfg('mail_mode'), 'error' => $ok ? null : mail_error()]);
    }

    case 'POST account/password': {
        $u = require_user();
        $b = body();
        $new = (string)($b['new_password'] ?? '');
        if (strlen($new) < 8 || strlen($new) > 72) fail('La nueva contraseña debe tener entre 8 y 72 caracteres.');
        if (!rate_hit('pwchg:' . $u['id'], 10, 900)) fail('Demasiados intentos.', 429);
        $pdo = db();
        $s = $pdo->prepare('SELECT password_hash FROM users WHERE id = ?');
        $s->execute([$u['id']]);
        if (!password_verify((string)($b['current_password'] ?? ''), (string)$s->fetchColumn())) fail('La contraseña actual no es correcta.');
        $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?')->execute([password_hash($new, PASSWORD_DEFAULT), $u['id']]);
        $pdo->prepare('DELETE FROM sessions WHERE user_id = ? AND id <> ?')->execute([$u['id'], $u['sid']]);
        out(['ok' => true]);
    }

    case 'GET auth/me': {
        $u = current_user();
        out(['ok' => true, 'user' => $u ? ['email' => $u['email']] : null]);
    }

    case 'POST auth/logout': {
        $u = current_user();
        if ($u) db()->prepare('DELETE FROM sessions WHERE id = ?')->execute([$u['sid']]);
        set_session_cookie('', true);
        out(['ok' => true]);
    }

    /* ---------- Cuenta (RGPD) ---------- */
    case 'GET account/export': {
        $u = require_user();
        $t = db()->prepare('SELECT number, series, fraction, amount, shared_with, gift_from, bought_by, held_by, bought_at, province, locality, notes, method, draw_year, created_at FROM tickets WHERE user_id = ? ORDER BY id');
        $t->execute([$u['id']]);
        header('Content-Disposition: attachment; filename="mis-datos-decimos.json"');
        out(['email' => $u['email'], 'created_at' => $u['created_at'], 'tickets' => $t->fetchAll()]);
    }

    case 'POST account/delete': {
        $u = require_user();
        $b = body();
        if (($b['confirm'] ?? '') !== 'BORRAR') fail('Escribe BORRAR para confirmar.');
        $pdo = db();
        $p = $pdo->prepare('SELECT file FROM photos WHERE user_id = ?');
        $p->execute([$u['id']]);
        foreach ($p->fetchAll() as $ph) @unlink(cfg('uploads_dir') . '/' . basename($ph['file']));
        foreach (['tickets', 'photos', 'sessions'] as $tb) $pdo->prepare("DELETE FROM $tb WHERE user_id = ?")->execute([$u['id']]);
        $pdo->prepare('DELETE FROM login_codes WHERE email = ?')->execute([$u['email']]);
        $pdo->prepare('DELETE FROM users WHERE id = ?')->execute([$u['id']]);
        set_session_cookie('', true);
        out(['ok' => true]);
    }

    /* ---------- Escaneo de imagen ---------- */
    case 'POST scan': {
        $u = require_user();
        if (!entries_open()) fail('El plazo para añadir décimos ha terminado.');
        if (empty($_FILES['image']) || $_FILES['image']['error'] !== UPLOAD_ERR_OK) fail('No se ha recibido la imagen.');
        if ($_FILES['image']['size'] > 8 * 1024 * 1024) fail('La imagen es demasiado grande (máx. 8 MB).');
        $tmp = $_FILES['image']['tmp_name'];
        $info = @getimagesize($tmp);
        if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true)) fail('Formato de imagen no válido (usa JPG, PNG o WebP).');
        if (!rate_hit('scan_user:' . $u['id'], (int)cfg('scan_user_daily'), 86400)) fail('Has alcanzado el límite diario de escaneos. Introduce el número manualmente.', 429, ['manual' => true]);

        $dir = cfg('uploads_dir');
        if (!is_dir($dir)) @mkdir($dir, 0755, true);
        $name = hash('sha256', random_bytes(32) . $u['id'] . microtime(true)) . '.jpg';
        $path = "$dir/$name";
        $saved = false;
        if (function_exists('imagecreatefromjpeg')) {
            $img = $info[2] === IMAGETYPE_JPEG ? @imagecreatefromjpeg($tmp) : ($info[2] === IMAGETYPE_PNG ? @imagecreatefrompng($tmp) : @imagecreatefromwebp($tmp));
            if ($img) {
                $w = imagesx($img); $h = imagesy($img); $max = 1600;
                if (max($w, $h) > $max) {
                    $k = $max / max($w, $h);
                    $n = imagecreatetruecolor((int)($w * $k), (int)($h * $k));
                    imagecopyresampled($n, $img, 0, 0, 0, 0, (int)($w * $k), (int)($h * $k), $w, $h);
                    imagedestroy($img); $img = $n;
                }
                $saved = imagejpeg($img, $path, 82);
                imagedestroy($img);
            }
        }
        if (!$saved) {
            if ($info[2] !== IMAGETYPE_JPEG) fail('No se puede procesar este formato en el servidor. Usa JPG.');
            $saved = move_uploaded_file($tmp, $path);
        }
        if (!$saved) fail('No se pudo guardar la imagen.', 500);
        @chmod($path, 0644);
        // limpiar fotos huérfanas de más de un día
        $pdo = db();
        $old = $pdo->prepare('SELECT id, file FROM photos WHERE attached = 0 AND created_at < ?');
        $old->execute([gmdate('Y-m-d H:i:s', time() - 86400)]);
        foreach ($old->fetchAll() as $o) { @unlink($dir . '/' . basename($o['file'])); $pdo->prepare('DELETE FROM photos WHERE id = ?')->execute([$o['id']]); }
        $pdo->prepare('INSERT INTO photos (user_id, file, created_at, attached) VALUES (?,?,?,0)')->execute([$u['id'], $name, now()]);
        $photoId = (int)$pdo->lastInsertId();

        $resp = ['ok' => true, 'photo_id' => $photoId, 'ocr' => false];
        if (ocr_enabled()) {
            if (!rate_hit('scan_global', (int)cfg('scan_global_daily'), 86400)) {
                $resp['message'] = 'El servicio de lectura automática está saturado hoy. Introduce el número manualmente.';
                out($resp + ['manual' => true]);
            }
            $read = ocr_read($path);
            if ($read === null) {
                $resp['message'] = 'No he podido leer el décimo automáticamente. Prueba con otra foto o introdúcelo manualmente.';
                out($resp + ['manual' => true]);
            }
            $v = ocr_validate($read);
            $resp += ['ocr' => true, 'read' => $read, 'status' => $v['status'], 'message' => $v['message']];
            if ($v['status'] === 'rejected') { /* la foto se descartará sola */ }
        } else {
            $resp['local'] = true; // sin API en el servidor: el navegador lee el décimo con Tesseract
        }
        out($resp);
    }

    case 'GET photo': {
        $u = require_user();
        $s = db()->prepare('SELECT file FROM photos WHERE id = ? AND user_id = ?');
        $s->execute([(int)($_GET['id'] ?? 0), $u['id']]);
        $f = $s->fetchColumn();
        $path = $f ? cfg('uploads_dir') . '/' . basename($f) : '';
        if (!$f || !is_file($path)) { http_response_code(404); exit; }
        header('Content-Type: image/jpeg');
        header('Cache-Control: private, no-store');
        header('Content-Length: ' . filesize($path));
        readfile($path);
        exit;
    }

    /* ---------- Décimos ---------- */
    case 'GET tickets': {
        $u = require_user();
        $y = year_param('year');
        $pdo = db();
        $s = $pdo->prepare('SELECT * FROM tickets WHERE user_id = ? AND draw_year = ? ORDER BY id DESC');
        $s->execute([$u['id'], $y]);
        $ys = $pdo->prepare('SELECT draw_year y, COUNT(*) n, COALESCE(SUM(amount),0) total FROM tickets WHERE user_id = ? GROUP BY draw_year');
        $ys->execute([$u['id']]);
        $years = [];
        foreach ($ys->fetchAll() as $r) $years[(int)$r['y']] = ['year' => (int)$r['y'], 'n' => (int)$r['n'], 'total' => (float)$r['total']];
        $ay = active_draw()['year'];
        if (!isset($years[$ay])) $years[$ay] = ['year' => $ay, 'n' => 0, 'total' => 0.0];
        krsort($years);
        out(['ok' => true, 'year' => $y, 'active_year' => $ay, 'years' => array_values($years), 'items' => array_map('ticket_out', $s->fetchAll())]);
    }

    case 'POST tickets': {
        $u = require_user();
        $b = body();
        $editId = (int)($b['id'] ?? 0);
        if (!$editId && !entries_open()) fail('El plazo para añadir décimos ha terminado.');
        $number = preg_replace('/\D/', '', (string)($b['number'] ?? ''));
        if (strlen($number) !== 5) fail('El número debe tener 5 cifras.');
        $series = preg_replace('/\D/', '', (string)($b['series'] ?? ''));
        if (strlen($series) > 3) fail('La serie debe tener como máximo 3 cifras.');
        $fraction = preg_replace('/\D/', '', (string)($b['fraction'] ?? ''));
        if ($fraction !== '' && ((int)$fraction < 1 || (int)$fraction > 10)) fail('La fracción debe estar entre 1 y 10.');
        $amount = round((float)str_replace(',', '.', (string)($b['amount'] ?? 0)), 2);
        if ($amount <= 0 || $amount > 20) fail('El importe debe ser mayor que 0 y no superar 20 € por décimo.');
        $clean = fn($k, $max) => mb_substr(trim(preg_replace('/[\x00-\x1F\x7F]/u', ' ', (string)($b[$k] ?? ''))), 0, $max);
        $shared = $amount < 20 ? $clean('shared_with', 80) : '';
        $gift = $clean('gift_from', 80);
        $bought = $clean('bought_at', 120);
        $boughtBy = $clean('bought_by', 80);
        $heldBy = $clean('held_by', 80);
        $notes = $clean('notes', 500);
        $prov = (string)($b['province'] ?? '');
        $loc = $clean('locality', 100);
        if ($prov !== '' && !isset(provinces()[$prov])) fail('Provincia no válida.');
        if ($loc !== '') {
            $list = $prov !== '' ? municipalities($prov) : [];
            if (!in_array($loc, $list, true)) fail('Localidad no válida para esa provincia.');
        }
        $method = ($b['method'] ?? '') === 'scan' ? 'scan' : 'manual';
        $pdo = db();
        if ($editId) {
            $ex = $pdo->prepare('SELECT * FROM tickets WHERE id = ? AND user_id = ?');
            $ex->execute([$editId, $u['id']]);
            $old = $ex->fetch();
            if (!$old) fail('Décimo no encontrado.', 404);
            $dup = $pdo->prepare('SELECT COUNT(*) FROM tickets WHERE user_id = ? AND draw_year = ? AND number = ? AND series = ? AND fraction = ? AND id <> ?');
            $dup->execute([$u['id'], (int)$old['draw_year'], $number, $series, $fraction, $editId]);
            if ($dup->fetchColumn() > 0) fail('Ya tienes guardado este décimo' . ($series || $fraction ? ' (misma serie y fracción)' : '') . '.');
            $pdo->prepare('UPDATE tickets SET number=?, series=?, fraction=?, amount=?, shared_with=?, gift_from=?, bought_by=?, held_by=?, bought_at=?, province=?, locality=?, notes=? WHERE id=? AND user_id=?')
                ->execute([$number, $series, $fraction, $amount, $shared, $gift, $boughtBy, $heldBy, $bought, $prov, $loc, $notes, $editId, $u['id']]);
            $row = $pdo->prepare('SELECT * FROM tickets WHERE id = ?');
            $row->execute([$editId]);
            out(['ok' => true, 'ticket' => ticket_out($row->fetch()), 'updated' => true]);
        }
        $dup = $pdo->prepare('SELECT COUNT(*) FROM tickets WHERE user_id = ? AND draw_year = ? AND number = ? AND series = ? AND fraction = ?');
        $dup->execute([$u['id'], active_draw()['year'], $number, $series, $fraction]);
        if ($dup->fetchColumn() > 0) fail('Ya tienes guardado este décimo' . ($series || $fraction ? ' (misma serie y fracción)' : '') . '.');

        $photoId = null; $verified = 0;
        if ($method === 'scan' && !empty($b['photo_id'])) {
            $ph = $pdo->prepare('SELECT id FROM photos WHERE id = ? AND user_id = ? AND attached = 0');
            $ph->execute([(int)$b['photo_id'], $u['id']]);
            if ($ph->fetchColumn()) { $photoId = (int)$b['photo_id']; }
            $verified = ($b['ocr_status'] ?? '') === 'ok' ? 1 : 0;
        }
        $pdo->prepare('INSERT INTO tickets (user_id, number, series, fraction, amount, shared_with, gift_from, bought_by, held_by, bought_at, province, locality, notes, photo_id, method, verified, draw_year, created_at)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
            ->execute([$u['id'], $number, $series, $fraction, $amount, $shared, $gift, $boughtBy, $heldBy, $bought, $prov, $loc, $notes, $photoId, $method, $verified, active_draw()['year'], now()]);
        $id = (int)$pdo->lastInsertId();
        if ($photoId) $pdo->prepare('UPDATE photos SET attached = 1 WHERE id = ?')->execute([$photoId]);
        $row = $pdo->prepare('SELECT * FROM tickets WHERE id = ?');
        $row->execute([$id]);
        out(['ok' => true, 'ticket' => ticket_out($row->fetch()), 'insights' => number_insights($number, $u['id'])], 201);
    }

    case 'POST tickets/delete': {
        $u = require_user();
        $id = (int)(body()['id'] ?? 0);
        $pdo = db();
        $s = $pdo->prepare('SELECT t.id, t.photo_id, p.file FROM tickets t LEFT JOIN photos p ON p.id = t.photo_id WHERE t.id = ? AND t.user_id = ?');
        $s->execute([$id, $u['id']]);
        $t = $s->fetch();
        if (!$t) fail('Décimo no encontrado.', 404);
        if ($t['file']) @unlink(cfg('uploads_dir') . '/' . basename($t['file']));
        if ($t['photo_id']) $pdo->prepare('DELETE FROM photos WHERE id = ?')->execute([$t['photo_id']]);
        $pdo->prepare('DELETE FROM tickets WHERE id = ?')->execute([$id]);
        out(['ok' => true]);
    }

    case 'POST tickets/import': {
        $u = require_user();
        if (!entries_open()) fail('El plazo para añadir décimos ha terminado.');
        $b = body();
        $ay = active_draw()['year'];
        $from = (int)($b['from_year'] ?? 0);
        if ($from < 2000 || $from >= $ay) fail('Año de origen no válido.');
        $ids = array_map('intval', (array)($b['ids'] ?? []));
        $pdo = db();
        $src = $pdo->prepare('SELECT * FROM tickets WHERE user_id = ? AND draw_year = ? ORDER BY id LIMIT 300');
        $src->execute([$u['id'], $from]);
        $have = $pdo->prepare('SELECT COUNT(*) FROM tickets WHERE user_id = ? AND draw_year = ? AND number = ?');
        $ins = $pdo->prepare('INSERT INTO tickets (user_id, number, series, fraction, amount, shared_with, gift_from, bought_by, held_by, bought_at, province, locality, notes, photo_id, method, verified, draw_year, created_at)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
        $imported = 0; $skipped = 0;
        foreach ($src->fetchAll() as $t) {
            if ($ids && !in_array((int)$t['id'], $ids, true)) continue;
            $have->execute([$u['id'], $ay, $t['number']]);
            if ($have->fetchColumn() > 0) { $skipped++; continue; }
            // Se copian número, importe, con quién se comparte y lugar de compra. La serie y la fracción cambian cada año.
            $ins->execute([$u['id'], $t['number'], '', '', $t['amount'], $t['shared_with'], '', $t['bought_by'] ?? '', $t['held_by'] ?? '', $t['bought_at'], $t['province'], $t['locality'], $t['notes'], null, 'import', 0, $ay, now()]);
            $imported++;
        }
        out(['ok' => true, 'imported' => $imported, 'skipped' => $skipped]);
    }

    case 'GET prizes': {
        $u = require_user();
        $d = prize_draw();
        if (!$d) { $nx = active_draw(); out(['ok' => true, 'open' => false, 'date' => $nx['date'], 'starts' => strtotime($nx['date'] . ' 00:00:00')]); }
        if (!rate_hit('prizes_user:' . $u['id'], 30, 60)) fail('Demasiadas comprobaciones seguidas. Espera un minuto.', 429);
        $y = (int)$d['year'];
        $q = db()->prepare('SELECT id, number, amount FROM tickets WHERE user_id = ? AND draw_year = ? ORDER BY id LIMIT 60');
        $q->execute([$u['id'], $y]);
        $rows = $q->fetchAll();
        $res = $rows ? prizes_lookup(array_column($rows, 'number'), $y) : [];
        $div = max(1.0, (float)cfg('prizes_divisor', 10));
        $items = []; $total = 0.0; $won = 0; $final = true;
        foreach ($rows as $t) {
            $r = $res[$t['number']] ?? ['pending' => true, 'status' => 0, 'premio' => 0];
            $pending = !empty($r['pending']) || (int)$r['status'] === 0 && $r['premio'] <= 0;
            if ($pending || (int)$r['status'] < 4) $final = false;
            $per = round($r['premio'] / $div, 2);
            $prize = round($per * ((float)$t['amount'] / 20), 2);
            $state = $pending ? 'pending' : ($r['premio'] > 0 ? 'won' : 'none');
            if ($state === 'won') { $won++; $total += $prize; }
            $items[] = ['id' => (int)$t['id'], 'number' => $t['number'], 'state' => $state, 'per_decimo' => $state === 'won' ? $per : 0, 'prize' => $state === 'won' ? $prize : 0, 'provisional' => (int)$r['status'] < 4];
        }
        out(['ok' => true, 'open' => true, 'year' => $y, 'date' => $d['date'], 'items' => $items, 'won' => $won, 'total' => round($total, 2), 'final' => $final && $rows, 'checked_at' => time()]);
    }

    case 'GET insights': {
        $u = require_user();
        $n = preg_replace('/\D/', '', (string)($_GET['number'] ?? ''));
        if (strlen($n) !== 5) fail('Número no válido.');
        out(['ok' => true, 'insights' => number_insights($n, $u['id'])]);
    }

    /* ---------- Estadísticas ---------- */
    case 'GET stats': {
        $u = require_user();
        $pdo = db();
        $y = year_param('year'); $k = (int)cfg('min_k');
        $vs = isset($_GET['vs']) ? year_param('vs') : null;
        $q = function (string $sql, array $p = []) use ($pdo) { $s = $pdo->prepare($sql); $s->execute($p); return $s->fetchAll(); };
        $mine = $q('SELECT COUNT(*) n, COALESCE(SUM(amount),0) total FROM tickets WHERE user_id = ? AND draw_year = ?', [$u['id'], $y])[0];
        $mineEnd = $q('SELECT SUBSTR(number,5,1) t, COUNT(*) n FROM tickets WHERE user_id = ? AND draw_year = ? GROUP BY SUBSTR(number,5,1) ORDER BY n DESC, t', [$u['id'], $y]);
        $mineProv = $q("SELECT province p, COUNT(*) n FROM tickets WHERE user_id = ? AND draw_year = ? AND province <> '' GROUP BY province ORDER BY n DESC LIMIT 5", [$u['id'], $y]);
        $pn = provinces();

        $tot = $q('SELECT COUNT(*) n, COUNT(DISTINCT user_id) u, COALESCE(SUM(amount),0) total, COALESCE(AVG(amount),0) avg,
            SUM(CASE WHEN amount < 20 THEN 1 ELSE 0 END) shared, SUM(CASE WHEN gift_from <> \'\' THEN 1 ELSE 0 END) gifts FROM tickets WHERE draw_year = ?', [$y])[0];
        $show = (int)$tot['u'] >= $k;
        $comm = ['users' => (int)$tot['u'], 'tickets' => (int)$tot['n'], 'k' => $k, 'visible' => $show];
        if ($show) {
            $comm += ['total' => (float)$tot['total'], 'avg' => round((float)$tot['avg'], 2),
                'shared_pct' => $tot['n'] ? round(100 * $tot['shared'] / $tot['n']) : 0, 'gift_pct' => $tot['n'] ? round(100 * $tot['gifts'] / $tot['n']) : 0];
            $comm['endings1'] = $q('SELECT SUBSTR(number,5,1) t, COUNT(*) n FROM tickets WHERE draw_year = ? GROUP BY SUBSTR(number,5,1) HAVING COUNT(DISTINCT user_id) >= ? ORDER BY n DESC, t', [$y, $k]);
            $comm['endings2'] = $q('SELECT SUBSTR(number,4,2) t, COUNT(*) n FROM tickets WHERE draw_year = ? GROUP BY SUBSTR(number,4,2) HAVING COUNT(DISTINCT user_id) >= ? ORDER BY n DESC, t LIMIT 10', [$y, $k]);
            $comm['numbers'] = $q('SELECT number t, COUNT(*) n FROM tickets WHERE draw_year = ? GROUP BY number HAVING COUNT(DISTINCT user_id) >= ? ORDER BY n DESC, t LIMIT 10', [$y, $k]);
            $comm['provinces'] = array_map(fn($r) => ['t' => $pn[$r['p']] ?? $r['p'], 'n' => (int)$r['n']],
                $q("SELECT province p, COUNT(*) n FROM tickets WHERE draw_year = ? AND province <> '' GROUP BY province HAVING COUNT(DISTINCT user_id) >= ? ORDER BY n DESC LIMIT 10", [$y, $k]));
            $comm['localities'] = array_map(fn($r) => ['t' => $r['locality'] . ' (' . ($pn[$r['province']] ?? '') . ')', 'n' => (int)$r['n']],
                $q("SELECT province, locality, COUNT(*) n FROM tickets WHERE draw_year = ? AND locality <> '' GROUP BY province, locality HAVING COUNT(DISTINCT user_id) >= ? ORDER BY n DESC LIMIT 10", [$y, $k]));
        }
        $resp = ['ok' => true, 'year' => $y, 'mine' => ['n' => (int)$mine['n'], 'total' => (float)$mine['total'], 'endings' => $mineEnd,
            'provinces' => array_map(fn($r) => ['t' => $pn[$r['p']] ?? $r['p'], 'n' => (int)$r['n']], $mineProv)], 'community' => $comm];
        $resp['summary'] = year_summary($u['id'], $y, $k);
        if ($vs !== null) $resp['compare'] = ['a' => year_summary($u['id'], $y, $k), 'b' => year_summary($u['id'], $vs, $k)];
        out($resp);
    }

    default:
        fail('No encontrado.', 404);
    }
} catch (Throwable $e) {
    error_log('[loteria] ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine());
    fail('Error interno del servidor.', 500);
}

function ticket_out(array $t): array {
    $pn = provinces();
    return [
        'id' => (int)$t['id'], 'number' => $t['number'], 'series' => $t['series'], 'fraction' => $t['fraction'],
        'amount' => (float)$t['amount'], 'shared_with' => $t['shared_with'], 'gift_from' => $t['gift_from'], 'bought_by' => $t['bought_by'] ?? '', 'held_by' => $t['held_by'] ?? '',
        'bought_at' => $t['bought_at'], 'province' => $t['province'], 'province_name' => $pn[$t['province']] ?? '',
        'locality' => $t['locality'], 'notes' => $t['notes'], 'photo_id' => $t['photo_id'] ? (int)$t['photo_id'] : null,
        'method' => $t['method'], 'verified' => (bool)$t['verified'], 'draw_year' => (int)$t['draw_year'], 'created_at' => $t['created_at'] . 'Z',
    ];
}

function year_param(string $key): int {
    $v = (int)($_GET[$key] ?? 0);
    return ($v >= 2000 && $v <= 2100) ? $v : active_draw()['year'];
}

/** Resumen de un año para comparar: lo del usuario y, si hay anonimato suficiente, lo de la comunidad. */
function year_summary(int $uid, int $y, int $k): array {
    $pdo = db();
    $one = function (string $sql, array $p) use ($pdo) { $s = $pdo->prepare($sql); $s->execute($p); return $s->fetch(); };
    $cols = 'COUNT(*) n, COALESCE(SUM(amount),0) total, COALESCE(AVG(amount),0) avg,
        COALESCE(SUM(CASE WHEN gift_from <> \'\' THEN 1 ELSE 0 END),0) gifts,
        COALESCE(SUM(CASE WHEN amount < 20 THEN 1 ELSE 0 END),0) shared,
        COUNT(DISTINCT SUBSTR(number,5,1)) ends,
        COUNT(DISTINCT CASE WHEN province <> \'\' THEN province END) provs';
    $m = $one("SELECT $cols FROM tickets WHERE user_id = ? AND draw_year = ?", [$uid, $y]);
    $c = $one("SELECT $cols, COUNT(DISTINCT user_id) users FROM tickets WHERE draw_year = ?", [$y]);
    $num = fn($r) => ['n' => (int)$r['n'], 'total' => round((float)$r['total'], 2), 'avg' => round((float)$r['avg'], 2),
        'gifts' => (int)$r['gifts'], 'shared' => (int)$r['shared'], 'ends' => (int)$r['ends'], 'provs' => (int)$r['provs']];
    $out = ['year' => $y, 'mine' => $num($m), 'community' => null];
    if ((int)$c['users'] >= $k) {
        $cm = $num($c);
        $cm['users'] = (int)$c['users'];
        $cm['gift_pct'] = $cm['n'] ? round(100 * $cm['gifts'] / $cm['n']) : 0;
        $cm['shared_pct'] = $cm['n'] ? round(100 * $cm['shared'] / $cm['n']) : 0;
        $out['community'] = $cm;
    }
    return $out;
}
