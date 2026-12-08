<?php
// Simula una página de RTVE (tramos de 5.000 números). Solo trae premio para 11111; el resto, relleno para pasar el mínimo de filas.
$b = (int)($_GET['b'] ?? 0);
header('Content-Type: text/html; charset=windows-1252');
echo '<table id="millares"><tbody>';
for ($i = 0; $i < 12; $i++) { $n = $b + 2 + $i * 10; echo '<tr><td class="n">' . number_format($n, 0, '', '.') . '</td><td>T</td><td class="p">200' . "\x80" . '</td></tr>'; }
if ($b === 10000) echo '<tr><td class="n">11.111</td><td>P</td><td class="p">1.000' . "\x80" . '</td></tr>';
echo '</tbody></table>';
