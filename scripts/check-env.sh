#!/usr/bin/env bash
# Revisa el .env sin mostrar ni una credencial en pantalla.
# Uso: pnpm check:env

[ -f .env ] || { echo "❌ No existe .env — copiá .env.example a .env"; exit 1; }

ok()  { printf '  \033[32m✓\033[0m %-32s %s\n' "$1" "$2"; }
bad() { printf '  \033[31m✗\033[0m %-32s %s\n' "$1" "$2"; }

FAIL=0
check() { # $1=var  $2=descripción de lo que se espera  $3=regex
  local val
  val=$(grep -E "^$1=" .env | head -1 | cut -d= -f2- | tr -d '"' | tr -d "'" | tr -d '\r')
  if [ -z "$val" ]; then
    bad "$1" "vacío"; FAIL=1
  elif echo "$val" | grep -q "PEGA_ACA"; then
    bad "$1" "todavía tiene el placeholder"; FAIL=1
  elif ! echo "$val" | grep -qE "$3"; then
    bad "$1" "no parece válido — se espera: $2"; FAIL=1
  else
    ok "$1" "ok (${#val} caracteres)"
  fi
}

echo
echo "Revisando .env (no se muestra ningún valor):"
echo
check DATABASE_URL                    "postgresql://...?sslmode=require"  '^postgres(ql)?://.+'
check GOOGLE_VERTEX_PROJECT           "el id del proyecto de GCP"         '^[a-z][-a-z0-9]{4,}$'
check GOOGLE_VERTEX_CREDENTIALS_B64   "el JSON del service account en base64" '^[A-Za-z0-9+/=]{200,}$'
check UPSTASH_REDIS_REST_URL          "https://....upstash.io"            '^https://.+upstash\.io'
check UPSTASH_REDIS_REST_TOKEN        "el token REST de Upstash"          '^.{20,}$'
check VEXTER_MODEL                    "un id de modelo gemini"            '^gemini-'
echo

if [ "$FAIL" = "0" ]; then
  echo "  Todo listo. Seguí con:  pnpm db:migrate && pnpm db:seed"
else
  echo "  Faltan valores. Editá .env y volvé a correr esto."
  # Aviso frecuente: confundir el token REST con la URL redis://
  if grep -qE '^UPSTASH_REDIS_REST_URL="?redis://' .env; then
    echo
    echo "  ⚠️  UPSTASH_REDIS_REST_URL arranca con redis:// — ese es el otro."
    echo "      Andá a la pestaña REST API y copiá la que empieza con https://"
  fi
  exit 1
fi
