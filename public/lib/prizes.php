<?php
if (!defined('APP')) { http_response_code(403); exit; }

/** Sorteo cuya comprobación de premios está abierta: desde las 00:00 del día del sorteo hasta 45 días después. */
function prize_draw(): ?array {
    if ($fy = (int)cfg('prizes_force_year')) return draw_info($fy) + ['starts' => 0]; // solo pruebas
    $now = time();
    $ay = (int)active_draw()['year'];
    foreach ([$ay, $ay - 1] as $y) {
        $d = draw_info($y);
        $from = strtotime($d['date'] . ' 00:00:00');
        if ($now >= $from && $now <= $from + 45 * 86400) return $d + ['starts' => $from];
    }
    return null;
}

/** Descarga (en paralelo) la respuesta de la fuente para varios números. Devuelve [numero => array|null]. */
function prizes_http(array $numbers): array {
    $base = cfg('prizes_url', 'https://api.elpais.com/ws/LoteriaNavidadPremiados?n=');
    $res = [];
    if (function_exists('curl_multi_init')) {
        $mh = curl_multi_init(); $hs = [];
        foreach ($numbers as $n) {
            $ch = curl_init($base . $n);
            curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 8, CURLOPT_CONNECTTIMEOUT => 4, CURLOPT_USERAGENT => 'Mozilla/5.0 (compatible; MisDecimos/1.0)']);
            curl_multi_add_handle($mh, $ch); $hs[$n] = $ch;
        }
        do { $st = curl_multi_exec($mh, $run); if ($run) curl_multi_select($mh, 1); } while ($run && $st === CURLM_OK);
        foreach ($hs as $n => $ch) { $res[$n] = prizes_parse((string)curl_multi_getcontent($ch)); curl_multi_remove_handle($mh, $ch); curl_close($ch); }
        curl_multi_close($mh);
    } else {
        $ctx = stream_context_create(['http' => ['timeout' => 8, 'ignore_errors' => true, 'header' => "User-Agent: Mozilla/5.0 (compatible; MisDecimos/1.0)\r\n"]]);
        foreach ($numbers as $n) $res[$n] = prizes_parse((string)@file_get_contents($base . $n, false, $ctx));
    }
    return $res;
}

/** La fuente responde "busqueda={...}" (JavaScript). */
function prizes_parse(string $txt): ?array {
    if (!preg_match('/\{.*\}/s', $txt, $m)) return null;
    $j = json_decode($m[0], true);
    if (!is_array($j)) return null;
    if (!empty($j['error'])) return ['pending' => true, 'status' => 0, 'premio' => 0];
    return ['pending' => false, 'status' => (int)($j['status'] ?? -1), 'premio' => (float)($j['premio'] ?? 0)];
}

/** RTVE: página por tramos de 5.000 números (Loteria_00000.shtml, Loteria_05000.shtml…). Devuelve [numero => premio por serie] o null si no responde / aún sin datos. */
function rtve_page(int $block): ?array {
    static $cache = [];
    if (array_key_exists($block, $cache)) return $cache[$block];
    $url = sprintf(cfg('prizes_rtve_url', 'https://www.rtve.es/loterias/loteria-navidad/Loteria_%05d.shtml'), $block);
    $ctx = stream_context_create(['http' => ['timeout' => 8, 'ignore_errors' => true, 'header' => "User-Agent: Mozilla/5.0 (compatible; MisDecimos/1.0)\r\n"]]);
    $html = function_exists('curl_init') ? (function () use ($url) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 8, CURLOPT_CONNECTTIMEOUT => 4, CURLOPT_FOLLOWLOCATION => true, CURLOPT_USERAGENT => 'Mozilla/5.0 (compatible; MisDecimos/1.0)']);
        $r = curl_exec($ch); curl_close($ch); return $r;
    })() : @file_get_contents($url, false, $ctx);
    return $cache[$block] = rtve_parse((string)$html);
}

function rtve_parse(string $html): ?array {
    if (!preg_match_all('#<td class="n">([\d.]+)</td>\s*<td>[A-Z]*</td>\s*<td class="p">([\d.]+)[^<]*</td>#', $html, $m, PREG_SET_ORDER) || count($m) < 10) return null;
    $out = [];
    foreach ($m as $r) $out[str_pad(str_replace('.', '', $r[1]), 5, '0', STR_PAD_LEFT)] = (float)str_replace('.', '', $r[2]);
    return $out;
}

/** Respaldo con RTVE para números que la fuente principal no resuelve. Solo confirma premios; la ausencia solo cuenta como "sin premio" pasadas 36 h del sorteo. */
function prizes_rtve(string $n, int $year): ?array {
    $page = rtve_page((int)(intdiv((int)$n, 5000) * 5000));
    if ($page === null) return null;
    if (isset($page[$n])) return ['pending' => false, 'status' => 4, 'premio' => $page[$n]];
    $d = draw_info($year);
    if (time() > strtotime($d['date'] . ' 00:00:00') + 36 * 3600) return ['pending' => false, 'status' => 4, 'premio' => 0.0];
    return ['pending' => true, 'status' => 0, 'premio' => 0];
}

/** Premios manuales opcionales: data/premios.json {"24487": 4000000, ...} (mismo formato que la fuente). */
function prizes_manual(): array {
    $f = cfg('data_dir') . '/premios.json';
    $j = is_file($f) ? json_decode((string)file_get_contents($f), true) : null;
    return is_array($j) ? $j : [];
}

/** Estado de varios números con caché en base de datos. */
function prizes_lookup(array $numbers, int $year): array {
    $numbers = array_values(array_unique($numbers));
    $pdo = db(); $out = []; $stale = []; $now = time();
    $manual = prizes_manual();
    foreach ($numbers as $n) {
        if (isset($manual[$n])) { $out[$n] = ['pending' => false, 'status' => 4, 'premio' => (float)$manual[$n]]; continue; }
        $s = $pdo->prepare('SELECT status, premio, pending, fetched_at FROM prize_cache WHERE number = ? AND draw_year = ?');
        $s->execute([$n, $year]);
        $r = $s->fetch();
        if ($r) {
            $age = $now - (int)$r['fetched_at'];
            $ttl = ((int)$r['status'] >= 4 && !(int)$r['pending']) ? 3600 : 60;
            if ($age < $ttl) { $out[$n] = ['pending' => (bool)$r['pending'], 'status' => (int)$r['status'], 'premio' => (float)$r['premio']]; continue; }
        }
        $stale[] = $n;
    }
    if ($stale) {
        foreach (prizes_http($stale) as $n => $r) {
            if ($r === null || ($r['pending'] ?? false)) {
                $alt = prizes_rtve((string)$n, $year);
                if ($alt !== null && !$alt['pending']) $r = $alt;
            }
            if ($r === null) { $out[$n] = ['pending' => true, 'status' => 0, 'premio' => 0, 'error' => true]; continue; }
            $pdo->prepare('DELETE FROM prize_cache WHERE number = ? AND draw_year = ?')->execute([$n, $year]);
            $pdo->prepare('INSERT INTO prize_cache (number, draw_year, status, premio, pending, fetched_at) VALUES (?,?,?,?,?,?)')
                ->execute([$n, $year, $r['status'], $r['premio'], $r['pending'] ? 1 : 0, $now]);
            $out[$n] = $r;
        }
    }
    return $out;
}
