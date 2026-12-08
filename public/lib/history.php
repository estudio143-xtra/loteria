<?php
if (!defined('APP')) { http_response_code(403); exit; }

/** Histórico de premios mayores: data/history.csv con cabecera year,first,second,third */
function history_load(): array {
    static $h = null;
    if ($h !== null) return $h;
    $h = [];
    $f = cfg('data_dir') . '/history.csv';
    if (!is_file($f)) return $h;
    foreach (file($f, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $i => $line) {
        if ($i === 0 || $line === '' || $line[0] === '#') continue;
        $c = str_getcsv($line);
        $y = (int)($c[0] ?? 0);
        if ($y < 1812) continue;
        $row = ['year' => $y];
        foreach (['first' => 1, 'second' => 2, 'third' => 3] as $k => $ix) {
            $v = trim($c[$ix] ?? '');
            $row[$k] = preg_match('/^\d{1,5}$/', $v) ? str_pad($v, 5, '0', STR_PAD_LEFT) : null;
        }
        $h[$y] = $row;
    }
    ksort($h);
    return $h;
}

function valid_dm(int $d, int $m): bool {
    if ($m < 1 || $m > 12 || $d < 1) return false;
    $max = [1 => 31, 2 => 29, 3 => 31, 4 => 30, 5 => 31, 6 => 30, 7 => 31, 8 => 31, 9 => 30, 10 => 31, 11 => 30, 12 => 31];
    return $d <= $max[$m];
}

/** Curiosidades sobre el número. Cada elemento: ['icon'=>, 'text'=>, 'kind'=>] */
function number_insights(string $n, ?int $excludeUser = null): array {
    $out = [];
    $add = function (string $icon, string $text, string $kind = 'info') use (&$out) { $out[] = compact('icon', 'text', 'kind'); };
    $labels = ['first' => 'el Gordo (1.er premio)', 'second' => 'el 2.º premio', 'third' => 'el 3.er premio'];

    /* --- Histórico real (solo si hay datos cargados) --- */
    $hist = history_load();
    $hasHist = count($hist) > 0;
    $hit = false;
    foreach ($hist as $y => $r) {
        foreach ($labels as $k => $lab) {
            if ($r[$k] === $n) { $add('🏆', "¡Este número ya fue $lab en $y!", 'win'); $hit = true; }
        }
    }
    if ($hasHist && !$hit) {
        $ys = array_keys($hist);
        $add('📜', 'No ha salido entre los tres premios mayores en ningún sorteo registrado (' . min($ys) . '–' . max($ys) . ').');
    }
    if ($hasHist) {
        $withFirst = array_filter($hist, fn($r) => $r['first'] !== null);
        $tot = count($withFirst);
        if ($tot >= 20) {
            $e1 = count(array_filter($withFirst, fn($r) => substr($r['first'], -1) === substr($n, -1)));
            $e2 = count(array_filter($withFirst, fn($r) => substr($r['first'], -2) === substr($n, -2)));
            $add('🔚', "Terminación " . substr($n, -1) . ": ha acabado $e1 de $tot Gordos registrados. Terminación " . substr($n, -2) . ": $e2 de $tot.");
        }
    }

    /* --- Patrones del número --- */
    $d = str_split($n);
    if (count(array_unique($d)) === 1) $add('🎯', 'Número con las cinco cifras iguales.', 'rare');
    elseif ($n === strrev($n)) $add('🪞', 'Es capicúa: se lee igual al revés.', 'rare');
    $asc = true; $desc = true;
    for ($i = 1; $i < 5; $i++) {
        if ((int)$d[$i] !== ((int)$d[$i - 1] + 1) % 10) $asc = false;
        if ((int)$d[$i] !== ((int)$d[$i - 1] + 9) % 10) $desc = false;
    }
    if ($asc) $add('📈', 'Escalera ascendente de cifras consecutivas.', 'rare');
    if ($desc) $add('📉', 'Escalera descendente de cifras consecutivas.', 'rare');
    if ($n !== '00000' && substr($n, -3) === '000') $add('🔟', 'Número redondo: termina en 000.');
    elseif ($n !== '00000' && substr($n, -2) === '00') $add('🔟', 'Termina en 00.');
    if ((int)$n < 1000) $add('🥇', 'Número bajo: está entre los primeros 1.000 del bombo.');
    if ((int)$n >= 99000) $add('🔝', 'Número alto: está entre los últimos 1.000 del bombo.');

    $dateNames = ['2212' => 'el día del sorteo', '2412' => 'Nochebuena', '2512' => 'Navidad', '3112' => 'Nochevieja',
        '0101' => 'Año Nuevo', '0601' => 'Reyes', '2812' => 'los Santos Inocentes'];
    foreach (['empieza' => substr($n, 0, 4), 'termina' => substr($n, 1, 4)] as $where => $w) {
        $dd = (int)substr($w, 0, 2); $mm = (int)substr($w, 2, 2);
        if (valid_dm($dd, $mm)) {
            $fecha = sprintf('%02d/%02d', $dd, $mm);
            $name = $dateNames[$w] ?? null;
            if ($name) $add('📅', ($where === 'empieza' ? 'Empieza' : 'Termina') . " como el $fecha, $name.", 'rare');
            elseif ($where === 'empieza') $add('📅', "Empieza como una fecha: $fecha (día/mes).");
            else $add('📅', "Termina como una fecha: $fecha (día/mes).");
            break;
        }
    }
    foreach (['empieza' => substr($n, 0, 4), 'termina' => substr($n, 1, 4)] as $where => $w) {
        $yr = (int)$w;
        if ($yr >= 1800 && $yr <= (int)active_draw()['year']) {
            if ($yr === 1812) $add('🏛️', 'Contiene 1812, el año del primer sorteo de Navidad.', 'rare');
            elseif ($yr === (int)active_draw()['year']) $add('🗓️', 'Contiene el año del sorteo actual (' . $yr . ').');
            else $add('🗓️', "Contiene el año $yr.");
            break;
        }
    }

    /* --- Comunidad (agregado y anónimo) --- */
    try {
        $s = db()->prepare('SELECT COUNT(DISTINCT user_id) FROM tickets WHERE number = ? AND draw_year = ?' . ($excludeUser ? ' AND user_id <> ?' : ''));
        $s->execute($excludeUser ? [$n, active_draw()['year'], $excludeUser] : [$n, active_draw()['year']]);
        $c = (int)$s->fetchColumn();
        // k-anonimato: solo se muestra si hay al menos k personas distintas (igual que las estadísticas de comunidad)
        if ($c >= (int)cfg('min_k')) $add('👥', "Otras $c personas de la app también juegan este número.");
    } catch (Throwable $e) { /* sin comunidad */ }

    if (!$out) $add('🍀', 'Un número normal y corriente. ¡Como todos los que han sido Gordo!');
    return ['items' => $out, 'history_loaded' => $hasHist];
}
