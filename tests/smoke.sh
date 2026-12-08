#!/usr/bin/env bash
# Prueba de humo local con SQLite. Uso: tests/smoke.sh
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
T="$(mktemp -d)"; PORT=8765
cat > "$T/config.php" <<PHP
<?php return ['db_driver'=>'sqlite','db_name'=>'$T/t.sqlite','mail_mode'=>'log','mail_log'=>'$T/mail.log','uploads_dir'=>'$T/up','data_dir'=>'$T/data','draw_year'=>2026,'prizes_force_year'=>2026,'prizes_url'=>'http://127.0.0.1:8766/mock_prizes.php?n=','prizes_rtve_url'=>'http://127.0.0.1:8766/mock_rtve.php?b=%05d','draw_date'=>'2026-12-22','entries_close'=>'2099-01-01 00:00:00'];
PHP
mkdir -p "$T/data" "$T/up"
printf 'year,first,second,third\n2020,72897,60589,28296\n' > "$T/data/history.csv"
printf '{"28":["Madrid","Getafe"]}' > "$T/data/municipios.json"
LOTERIA_CONFIG="$T/config.php" php -S 127.0.0.1:$PORT -t "$ROOT/public" >"$T/srv.log" 2>&1 &
SRV=$!; php -S 127.0.0.1:8766 -t "$ROOT/tests" >"$T/mock.log" 2>&1 &
MOCK=$!; sleep 1
B="http://127.0.0.1:$PORT/api.php"; J="$T/jar"; H=(-H 'X-Requested-With: fetch' -H 'Content-Type: application/json')
c(){ curl -s -b "$J" -c "$J" "${H[@]}" "$@"; echo; }
ok=0; bad=0
chk(){ if echo "$2" | grep -q "$3"; then ok=$((ok+1)); echo "OK   $1"; else bad=$((bad+1)); echo "FAIL $1 -> $2"; fi; }
chk ping "$(c $B?r=ping)" '"db":true'
chk csrf "$(curl -s -X POST $B?r=auth/login)" 'no válida'
chk reg-sin-consent "$(c -X POST -d '{"email":"a@b.es","password":"claveSegura1"}' $B?r=auth/register)" 'privacidad'
chk reg-pass-corta "$(c -X POST -d '{"email":"a@b.es","password":"123","consent":true}' $B?r=auth/register)" 'al menos 8'
chk registro "$(c -X POST -d '{"email":"a@b.es","password":"claveSegura1","consent":true}' $B?r=auth/register)" '"ok":true'
chk reg-duplicado "$(c -X POST -d '{"email":"a@b.es","password":"otraClave99","consent":true}' $B?r=auth/register)" 'Ya existe'
chk me "$(c $B?r=auth/me)" 'a@b.es'
chk cookie-sesion "$(grep -c lt_s $J)" '1'
chk logout-1 "$(c -X POST -d '{}' $B?r=auth/logout)" '"ok":true'
chk sin-sesion-0 "$(c $B?r=tickets)" 'No has iniciado'
chk login-mal "$(c -X POST -d '{"email":"a@b.es","password":"incorrecta"}' $B?r=auth/login)" 'incorrectos'
chk login-sin-usuario "$(c -X POST -d '{"email":"nadie@b.es","password":"claveSegura1"}' $B?r=auth/login)" 'incorrectos'
chk login "$(c -X POST -d '{"email":"a@b.es","password":"claveSegura1"}' $B?r=auth/login)" '"ok":true'
chk cambio-pass-mal "$(c -X POST -d '{"current_password":"x","new_password":"nuevaClave22"}' $B?r=account/password)" 'no es correcta'
chk cambio-pass "$(c -X POST -d '{"current_password":"claveSegura1","new_password":"nuevaClave22"}' $B?r=account/password)" '"ok":true'
chk login-pass-nueva "$(c -X POST -d '{"email":"a@b.es","password":"nuevaClave22"}' $B?r=auth/login)" '"ok":true'
chk num-invalido "$(c -X POST -d '{"number":"123","amount":20}' $B?r=tickets)" '5 cifras'
chk importe-21 "$(c -X POST -d '{"number":"12345","amount":21}' $B?r=tickets)" 'no superar'
chk prov-loc-falsa "$(c -X POST -d '{"number":"12345","amount":20,"province":"28","locality":"Inventada"}' $B?r=tickets)" 'Localidad no válida'
R=$(c -X POST -d '{"number":"22122","series":"012","fraction":"3","amount":5,"shared_with":"Ana","gift_from":"Luis","province":"28","locality":"Getafe","bought_at":"<b>Bar</b>"}' $B?r=tickets)
chk guardar "$R" '"ok":true'; chk insight-fecha "$R" 'día del sorteo'; chk compartido "$R" '"shared_with":"Ana"'
chk duplicado "$(c -X POST -d '{"number":"22122","series":"012","fraction":"3","amount":5}' $B?r=tickets)" 'Ya tienes'
chk gordo-historico "$(c -X POST -d '{"number":"72897","amount":20,"shared_with":"x"}' $B?r=tickets)" 'ya fue el Gordo'
chk no-comparte-20 "$(c $B?r=tickets)" '"number":"72897".*"shared_with":""'
chk lista "$(c $B?r=tickets)" '22122'
chk stats "$(c $B?r=stats)" '"mine"'
chk comunidad-oculta "$(c $B?r=stats)" '"visible":false'
chk lib-bloqueada "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:$PORT/lib/core.php)" '403'
ID=$(c $B?r=tickets | grep -oE '"id":[0-9]+' | head -1 | grep -oE '[0-9]+')
chk editar "$(c -X POST -d "{\"id\":$ID,\"number\":\"72897\",\"amount\":10,\"held_by\":\"Ana\",\"bought_by\":\"Luis\"}" $B?r=tickets)" '"updated":true'
chk editado "$(c $B?r=tickets)" '"held_by":"Ana"'
chk editar-ajeno "$(c -X POST -d '{"id":99999,"number":"22122","amount":10}' $B?r=tickets)" 'no encontrado'
chk borrar "$(c -X POST -d "{\"id\":$ID}" $B?r=tickets/delete)" '"ok":true'
# ---- varios años: lista por año, importar y comparar ----
php -r 'putenv("LOTERIA_CONFIG='"$T"'/config.php"); define("APP",1); require "'"$ROOT"'/public/lib/core.php"; $p=db(); $id=$p->query("SELECT id FROM users LIMIT 1")->fetchColumn(); foreach([["11111",20,""],["22122",10,"Ana"],["33333",5,""]] as $r){ $p->prepare("INSERT INTO tickets (user_id,number,series,fraction,amount,shared_with,gift_from,bought_at,province,locality,notes,method,verified,draw_year,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")->execute([$id,$r[0],"001","2",$r[1],$r[2],"Luis","Bar","28","Getafe","nota","manual",1,2025,gmdate("Y-m-d H:i:s")]); }' >/dev/null
chk anio-2025 "$(c "$B?r=tickets&year=2025")" '"number":"33333"'
chk anio-2025-aislado "$(c "$B?r=tickets&year=2025" | grep -c '72897')" '^0$'
chk anios-lista "$(c $B?r=tickets)" '"years":\[{"year":2026.*{"year":2025,"n":3'
chk anio-activo "$(c $B?r=tickets)" '"active_year":2026'
chk import-origen-invalido "$(c -X POST -d '{"from_year":2026}' $B?r=tickets/import)" 'no válido'
chk import-salta-existente "$(c -X POST -d '{"from_year":2025}' $B?r=tickets/import)" '"imported":2,"skipped":1'
chk import-repetido "$(c -X POST -d '{"from_year":2025}' $B?r=tickets/import)" '"imported":0,"skipped":3'
R=$(c "$B?r=tickets&year=2026")
chk import-copia-lugar "$R" '"number":"11111".*"series":""'
chk import-sin-regalo "$(echo "$R" | grep -o '"number":"11111"[^}]*')" '"gift_from":""'
chk import-compartido "$R" '"shared_with":"Ana"'
chk import-no-toca-origen "$(c "$B?r=tickets&year=2025")" '"gift_from":"Luis"'
chk import-seleccion "$(c -X POST -d '{"from_year":2025,"ids":[999999]}' $B?r=tickets/import)" '"imported":0'
chk comparar "$(c "$B?r=stats&year=2026&vs=2025")" '"compare":{"a":{"year":2026.*"b":{"year":2025'
chk comparar-gastos-b "$(c "$B?r=stats&year=2026&vs=2025")" '"b":{"year":2025,"mine":{"n":3,"total":35'
chk comparar-comunidad-oculta "$(c "$B?r=stats&year=2026&vs=2025")" '"community":null'
chk sin-vs-sin-compare "$(c "$B?r=stats&year=2026" | grep -c '"compare"')" '^0$'
chk altas-en-anio-activo "$(c -X POST -d '{"number":"44444","amount":20}' $B?r=tickets)" '"ok":true'
chk borrar-otro-anio "$(c -X POST -d "{\"id\":$(c "$B?r=tickets&year=2025" | grep -oE '"id":[0-9]+' | head -1 | grep -oE '[0-9]+')}" $B?r=tickets/delete)" '"ok":true'
chk export "$(c $B?r=account/export)" 'a@b.es'
chk scan-sin-ocr "$(curl -s -b $J -H 'X-Requested-With: fetch' -F "image=@$ROOT/public/icons/icon-192.png" $B?r=scan)" '"local":true'
PR=$(c $B?r=prizes)
chk premios-abierto "$PR" '"open":true'
chk premio-ganado "$PR" '"number":"33333","state":"won","per_decimo":20,"prize":5'
chk premio-rtve-respaldo "$PR" '"number":"11111","state":"won","per_decimo":100'
chk premio-nada "$PR" '"number":"44444","state":"none"'
chk premio-total "$PR" '"won":2,"total":105'
# --- recuperación de contraseña (correo en modo log) ---
chk forgot-generico "$(c -X POST -d '{"email":"nadie@b.es"}' $B?r=auth/forgot)" 'Si ese correo tiene cuenta'
chk forgot-sin-correo-no-envia "$(grep -c 'nadie@b.es' $T/mail.log 2>/dev/null || echo 0)" '^0$'
c -X POST -d '{"email":"a@b.es"}' $B?r=auth/forgot >/dev/null
TOK=$(grep -oE 'reset=[a-f0-9]{64}' $T/mail.log | tail -1 | cut -d= -f2)
chk forgot-envia-enlace "${#TOK}" '^64$'
chk reset-token-malo "$(c -X POST -d '{"token":"abc","password":"otraClave123"}' $B?r=auth/reset)" 'no es válido'
chk reset-pass-corta "$(c -X POST -d "{\"token\":\"$TOK\",\"password\":\"123\"}" $B?r=auth/reset)" 'entre 8 y 72'
chk reset-ok "$(c -X POST -d "{\"token\":\"$TOK\",\"password\":\"resetClave77\"}" $B?r=auth/reset)" '"ok":true'
chk reset-reuso "$(c -X POST -d "{\"token\":\"$TOK\",\"password\":\"resetClave88\"}" $B?r=auth/reset)" 'no es válido'
chk login-tras-reset "$(c -X POST -d '{"email":"a@b.es","password":"resetClave77"}' $B?r=auth/login)" '"ok":true'
chk mailtest-sin-clave "$(curl -s -o /dev/null -w '%{http_code}' "$B?r=mailtest&to=a@b.es&key=x")" '404'
# --- envío SMTP real contra un servidor falso ---
python3 "$ROOT/tests/fake_smtp.py" 2526 "$T/smtp.out" >/dev/null 2>&1 &
SMTP=$!; sleep 1
cat > "$T/smtp.php" <<PHP
<?php return ['db_driver'=>'sqlite','db_name'=>'$T/t.sqlite','mail_mode'=>'smtp','smtp_host'=>'127.0.0.1','smtp_port'=>2526,'smtp_secure'=>'none','smtp_user'=>'usuario','smtp_pass'=>'clave','mail_from'=>'noreply@x.es'];
PHP
R=$(LOTERIA_CONFIG="$T/smtp.php" php -r 'define("APP",1); require "'"$ROOT"'/public/lib/core.php"; require "'"$ROOT"'/public/lib/ocr.php"; require "'"$ROOT"'/public/lib/mail.php"; var_dump(send_mail("dest@y.es","Hola ñ","Cuerpo de prueba")); echo mail_error();')
chk smtp-envio "$R" 'bool(true)'
chk smtp-rcpt "$(cat $T/smtp.out)" 'RCPT TO:<dest@y.es>'
chk smtp-cuerpo "$(cat $T/smtp.out)" 'Q3VlcnBvIGRlIHBydWViYQ=='
sed -i "s/'smtp_pass'=>'clave'/'smtp_pass'=>'mala'/" "$T/smtp.php"
R=$(LOTERIA_CONFIG="$T/smtp.php" php -r 'define("APP",1); require "'"$ROOT"'/public/lib/core.php"; require "'"$ROOT"'/public/lib/ocr.php"; require "'"$ROOT"'/public/lib/mail.php"; var_dump(send_mail("dest@y.es","x","y")); echo mail_error();')
chk smtp-credenciales-malas "$R" 'Autenticación SMTP rechazada'
kill $SMTP 2>/dev/null
chk logout-2 "$(c -X POST -d '{}' $B?r=auth/logout)" '"ok":true'
chk sin-sesion "$(c $B?r=tickets)" 'No has iniciado'
# migración v1 -> v2 sobre una base ya existente
php -r 'putenv("LOTERIA_CONFIG='"$T"'/config.php"); define("APP",1); require "'"$ROOT"'/public/lib/core.php"; $p=db(); $p->exec("UPDATE app_meta SET v=\"1\" WHERE k=\"schema\""); echo "v1 forzada\n";' >/dev/null
chk migra-v2 "$(c -X POST -d '{"email":"a@b.es","password":"resetClave77"}' $B?r=auth/login)" '"ok":true'
kill $SRV $MOCK 2>/dev/null; rm -rf "$T"
echo "== $ok correctas, $bad fallidas =="; [ $bad -eq 0 ]
