<?php
if (!defined('APP')) { http_response_code(403); exit; }

function ocr_enabled(): bool { return in_array(cfg('ocr_provider'), ['claude', 'gemini'], true) && cfg('ocr_key') !== ''; }

function ocr_prompt(): string {
    return <<<TXT
Eres un lector de décimos de la Lotería Nacional de España. Analiza la imagen y responde SOLO con un JSON, sin texto adicional:
{"number":"5 dígitos del número jugado o null","series":"serie (1-3 dígitos) o null","fraction":"fracción (1-10) o null","lottery":"navidad|nino|jueves|sabado|otro|ilegible","draw_date":"fecha del sorteo en formato YYYY-MM-DD o null","confidence":"alta|media|baja"}
Reglas: "number" es el número grande de 5 cifras del décimo, no un código de barras ni el precio. Si el texto dice "Sorteo Extraordinario de Navidad" usa "navidad"; "El Niño" -> "nino". Si no es un décimo o no se lee, usa null/"ilegible". No inventes cifras.
TXT;
}

function http_post_json(string $url, array $headers, array $payload): ?array {
    $json = json_encode($payload);
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $json, CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => array_merge(['Content-Type: application/json'], $headers), CURLOPT_TIMEOUT => 40]);
        $res = curl_exec($ch);
        curl_close($ch);
    } else {
        $ctx = stream_context_create(['http' => ['method' => 'POST', 'timeout' => 40, 'ignore_errors' => true,
            'header' => implode("\r\n", array_merge(['Content-Type: application/json'], $headers)), 'content' => $json]]);
        $res = @file_get_contents($url, false, $ctx);
    }
    $j = json_decode($res ?: '', true);
    return is_array($j) ? $j : null;
}

/** Devuelve ['number','series','fraction','lottery','draw_date','confidence'] o null si falla el servicio. */
function ocr_read(string $jpegPath): ?array {
    if (!ocr_enabled()) return null;
    $b64 = base64_encode(file_get_contents($jpegPath));
    $text = null;
    if (cfg('ocr_provider') === 'claude') {
        $model = cfg('ocr_model') ?: 'claude-haiku-5-5';
        $r = http_post_json('https://api.anthropic.com/v1/messages',
            ['x-api-key: ' . cfg('ocr_key'), 'anthropic-version: 2023-06-01'],
            ['model' => $model, 'max_tokens' => 300, 'messages' => [['role' => 'user', 'content' => [
                ['type' => 'image', 'source' => ['type' => 'base64', 'media_type' => 'image/jpeg', 'data' => $b64]],
                ['type' => 'text', 'text' => ocr_prompt()]]]]]);
        $text = $r['content'][0]['text'] ?? null;
    } else {
        $model = cfg('ocr_model') ?: 'gemini-2.5-flash';
        $r = http_post_json("https://generativelanguage.googleapis.com/v1beta/models/$model:generateContent",
            ['x-goog-api-key: ' . cfg('ocr_key')],
            ['contents' => [['parts' => [['inline_data' => ['mime_type' => 'image/jpeg', 'data' => $b64]], ['text' => ocr_prompt()]]]],
             'generationConfig' => ['temperature' => 0, 'responseMimeType' => 'application/json']]);
        $text = $r['candidates'][0]['content']['parts'][0]['text'] ?? null;
    }
    if (!$text || !preg_match('/\{.*\}/s', $text, $m)) return null;
    $j = json_decode($m[0], true);
    if (!is_array($j)) return null;
    $num = isset($j['number']) ? preg_replace('/\D/', '', (string)$j['number']) : '';
    $ser = isset($j['series']) ? preg_replace('/\D/', '', (string)$j['series']) : '';
    $fra = isset($j['fraction']) ? preg_replace('/\D/', '', (string)$j['fraction']) : '';
    return [
        'number' => strlen($num) === 5 ? $num : null,
        'series' => ($ser !== '' && strlen($ser) <= 3) ? $ser : null,
        'fraction' => ($fra !== '' && (int)$fra >= 1 && (int)$fra <= 10) ? (string)(int)$fra : null,
        'lottery' => in_array($j['lottery'] ?? '', ['navidad', 'nino', 'jueves', 'sabado', 'otro', 'ilegible'], true) ? $j['lottery'] : 'ilegible',
        'draw_date' => (isset($j['draw_date']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)$j['draw_date'])) ? $j['draw_date'] : null,
        'confidence' => $j['confidence'] ?? 'baja',
    ];
}

/** Valida lo leído contra el sorteo en curso. status: ok | unverified | rejected */
function ocr_validate(array $r): array {
    $draw = active_draw()['date'];
    if (in_array($r['lottery'], ['nino', 'jueves', 'sabado', 'otro'], true)) {
        return ['status' => 'rejected', 'message' => 'Este décimo no parece del Sorteo Extraordinario de Navidad.'];
    }
    if ($r['draw_date'] && $r['draw_date'] !== $draw) {
        return ['status' => 'rejected', 'message' => 'La fecha del décimo (' . date('d/m/Y', strtotime($r['draw_date'])) . ') no es la del sorteo de Navidad de ' . active_draw()['year'] . ' (' . date('d/m/Y', strtotime($draw)) . ').'];
    }
    if ($r['lottery'] === 'navidad' && $r['draw_date'] === $draw && $r['number'] !== null) {
        return ['status' => 'ok', 'message' => null];
    }
    return ['status' => 'unverified', 'message' => 'No he podido confirmar del todo que sea el sorteo de Navidad ' . active_draw()['year'] . '. Revisa los datos antes de guardar.'];
}
