#!/usr/bin/env bash
# Prueba de humo local con SQLite. Uso: tests/smoke.sh
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
T="$(mktemp -d)"; PORT=8765
cat > "$T/config.php" <<PHP
<?php return ['db_driver'=>'sqlite','db_name'=>'$T/t.sqlite','mail_mode'=>'log','mail_log'=>'$T/mail.log','uploads_dir'=>'$T/up','data_dir'=>'$T/data','entries_close'=>'2099-01-01 00:00:00'];
PHP
mkdir -p "$T/data" "$T/up"
printf 'year,first,second,third\n2020,72897,60589,28296\n' > "$T/data/history.csv"
printf '{"28":["Madrid","Getafe"]}' > "$T/data/municipios.json"
LOTERIA_CONFIG="$T/config.php" php -S 127.0.0.1:$PORT -t "$ROOT/public" >"$T/srv.log" 2>&1 &
SRV=$!; sleep 1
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
chk olvido-no-disponible "$(c -X POST -d '{"email":"a@b.es"}' $B?r=auth/forgot)" 'todavía no está disponible'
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
chk borrar "$(c -X POST -d "{\"id\":$ID}" $B?r=tickets/delete)" '"ok":true'
chk export "$(c $B?r=account/export)" 'a@b.es'
chk scan-sin-ocr "$(curl -s -b $J -H 'X-Requested-With: fetch' -F "image=@$ROOT/public/icons/icon-192.png" $B?r=scan)" 'no está activada'
chk logout-2 "$(c -X POST -d '{}' $B?r=auth/logout)" '"ok":true'
chk sin-sesion "$(c $B?r=tickets)" 'No has iniciado'
# migración v1 -> v2 sobre una base ya existente
php -r 'putenv("LOTERIA_CONFIG='"$T"'/config.php"); define("APP",1); require "'"$ROOT"'/public/lib/core.php"; $p=db(); $p->exec("UPDATE app_meta SET v=\"1\" WHERE k=\"schema\""); echo "v1 forzada\n";' >/dev/null
chk migra-v2 "$(c -X POST -d '{"email":"a@b.es","password":"nuevaClave22"}' $B?r=auth/login)" '"ok":true'
kill $SRV 2>/dev/null; rm -rf "$T"
echo "== $ok correctas, $bad fallidas =="; [ $bad -eq 0 ]
