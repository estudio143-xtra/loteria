<?php
if (!defined('APP')) { http_response_code(403); exit; }

/** Último error de envío (sin datos sensibles) para diagnóstico. */
function mail_error(?string $set = null): string { static $e = ''; if ($set !== null) $e = $set; return $e; }

function mail_clean(string $s): string { return trim(preg_replace('/[\r\n\x00]+/', ' ', $s)); }

/** Envía un correo de texto. Modos: log | mail | smtp | brevo | resend. */
function send_mail(string $to, string $subject, string $text): bool {
    mail_error('');
    $to = mail_clean($to); $subject = mail_clean($subject);
    if (!filter_var($to, FILTER_VALIDATE_EMAIL)) { mail_error('Destinatario no válido'); return false; }
    $from = mail_clean((string)cfg('mail_from')); $name = mail_clean((string)cfg('mail_from_name'));
    switch (cfg('mail_mode')) {
        case 'log':
            file_put_contents(cfg('mail_log'), "TO: $to\nSUBJECT: $subject\n$text\n---\n", FILE_APPEND);
            return true;
        case 'smtp': return mail_smtp($to, $subject, $text, $from, $name);
        case 'brevo': {
            $r = http_post_json('https://api.brevo.com/v3/smtp/email', ['api-key: ' . cfg('mail_api_key'), 'accept: application/json'],
                ['sender' => ['name' => $name, 'email' => $from], 'to' => [['email' => $to]], 'subject' => $subject, 'textContent' => $text]);
            if (is_array($r) && isset($r['messageId'])) return true;
            mail_error('Brevo: ' . (is_array($r) ? mb_substr((string)($r['message'] ?? 'respuesta inesperada'), 0, 160) : 'sin respuesta'));
            return false;
        }
        case 'resend': {
            $r = http_post_json('https://api.resend.com/emails', ['Authorization: Bearer ' . cfg('mail_api_key')],
                ['from' => "$name <$from>", 'to' => [$to], 'subject' => $subject, 'text' => $text]);
            if (is_array($r) && isset($r['id'])) return true;
            mail_error('Resend: ' . (is_array($r) ? mb_substr((string)($r['message'] ?? 'respuesta inesperada'), 0, 160) : 'sin respuesta'));
            return false;
        }
        default: {
            $h = "From: $name <$from>\r\nReply-To: $from\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit\r\n";
            $ok = @mail($to, '=?UTF-8?B?' . base64_encode($subject) . '?=', $text, $h, '-f' . $from);
            if (!$ok) mail_error('mail() de PHP devolvió error (el hosting puede tenerlo desactivado)');
            return $ok;
        }
    }
}

/** Cliente SMTP mínimo (STARTTLS, SSL implícito o sin cifrado, AUTH LOGIN/PLAIN). */
function mail_smtp(string $to, string $subject, string $text, string $from, string $name): bool {
    $host = (string)cfg('smtp_host'); $port = (int)cfg('smtp_port'); $sec = (string)cfg('smtp_secure');
    if ($host === '') { mail_error('SMTP sin servidor configurado'); return false; }
    $ctx = stream_context_create(['ssl' => ['verify_peer' => true, 'verify_peer_name' => true]]);
    $fp = @stream_socket_client(($sec === 'ssl' ? 'ssl://' : 'tcp://') . $host . ':' . $port, $en, $es, 15, STREAM_CLIENT_CONNECT, $ctx);
    if (!$fp) { mail_error("No se pudo conectar con $host:$port ($es)"); return false; }
    stream_set_timeout($fp, 15);
    $rd = function () use ($fp) { $out = ''; while (($l = fgets($fp, 1024)) !== false) { $out .= $l; if (strlen($l) < 4 || $l[3] === ' ') break; } return $out; };
    $cmd = function (string $c, array $ok) use ($fp, $rd) { fwrite($fp, $c . "\r\n"); $r = $rd(); return in_array((int)substr($r, 0, 3), $ok, true) ? $r : false; };
    $fail = function (string $m) use ($fp) { @fwrite($fp, "QUIT\r\n"); @fclose($fp); mail_error($m); return false; };
    if ((int)substr($rd(), 0, 3) !== 220) return $fail('El servidor SMTP no respondió con 220');
    $helo = preg_replace('/[^a-z0-9.\-]/i', '', parse_url((string)cfg('site_url'), PHP_URL_HOST) ?: 'localhost');
    if (!$cmd("EHLO $helo", [250])) return $fail('EHLO rechazado');
    if ($sec === 'tls') {
        if (!$cmd('STARTTLS', [220])) return $fail('STARTTLS rechazado');
        if (!@stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) return $fail('Fallo al negociar TLS (certificado no válido o servidor sin STARTTLS)');
        if (!$cmd("EHLO $helo", [250])) return $fail('EHLO tras TLS rechazado');
    }
    $u = (string)cfg('smtp_user');
    if ($u !== '') {
        if (!$cmd('AUTH LOGIN', [334]) || !$cmd(base64_encode($u), [334]) || !$cmd(base64_encode((string)cfg('smtp_pass')), [235])) return $fail('Autenticación SMTP rechazada (usuario o contraseña)');
    }
    if (!$cmd("MAIL FROM:<$from>", [250])) return $fail('Remitente rechazado por el servidor');
    if (!$cmd("RCPT TO:<$to>", [250, 251])) return $fail('Destinatario rechazado por el servidor');
    if (!$cmd('DATA', [354])) return $fail('DATA rechazado');
    $dom = $helo;
    $msg = 'From: =?UTF-8?B?' . base64_encode($name) . "?= <$from>\r\nTo: <$to>\r\nSubject: =?UTF-8?B?" . base64_encode($subject) . "?=\r\n"
        . 'Date: ' . date('r') . "\r\nMessage-ID: <" . bin2hex(random_bytes(12)) . "@$dom>\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
        . chunk_split(base64_encode($text));
    fwrite($fp, $msg . "\r\n.\r\n");
    $r = $rd();
    $ok = (int)substr($r, 0, 3) === 250;
    @fwrite($fp, "QUIT\r\n"); @fclose($fp);
    if (!$ok) { mail_error('El servidor no aceptó el mensaje: ' . mb_substr(trim($r), 0, 120)); return false; }
    return true;
}
