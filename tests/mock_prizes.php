<?php
// Simula la fuente de resultados para las pruebas.
$n = $_GET['n'] ?? '';
header('Content-Type: application/x-javascript');
if ($n === '24487') echo 'busqueda={"timestamp":1,"status":4,"numero":"24487","premio":4000000,"error":0}';
elseif ($n === '33333') echo 'busqueda={"timestamp":1,"status":4,"numero":"33333","premio":200,"error":0}';
elseif ($n === '11111') echo 'busqueda={"error":1}';
else echo 'busqueda={"timestamp":1,"status":4,"numero":"' . $n . '","premio":0,"error":0}';
