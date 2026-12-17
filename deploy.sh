#!/usr/bin/env bash
#
# deploy.sh: põe o frontend da Gestão (localiza_bo) a correr na VPS (Docker Swarm + Traefik),
# em https://localiza-bo.yugagents.ao, com a Cloudflare à frente. O nginx da imagem
# reencaminha /api para a localiza_bo_api (publicada com ../localiza_bo_api/deploy.sh).
#
# Uso, no Terminal do Mac, dentro desta pasta:
#   ./deploy.sh                  envia o código, constrói uma versão nova e faz o deploy
#   ./deploy.sh 1.2              o mesmo, mas a versão chama-se "1.2" (em vez da data e hora)
#   ./deploy.sh --check          só verifica os ficheiros no Mac (não liga à VPS)
#   ./deploy.sh --status         mostra o estado da stack e as versões que existem na VPS
#   ./deploy.sh --rollback TAG   volta a uma versão que já foi construída na VPS
#
# Vai para a VPS o que está nesta pasta, incluindo alterações ainda sem commit.
#
# A ligação usa a chave SSH deste Mac. Se a VPS pedir password, é pedida uma só vez:
# a ligação SSH fica aberta até o script terminar. Se existir o ficheiro
# ~/.localiza_vps_password (ou o indicado em VPS_PASSWORD_FILE), a password é lida dele.
# O ficheiro, só para si (chmod 600), tem as linhas "user: root" (opcional) e
# "password: a-password", ou só a password na primeira linha.

set -euo pipefail

# ----------------------------------------------------------------------------- configuração
VPS="${VPS:-root@77.216.205.204}"
STACK="localiza_bo_web"
SERVICE="web"
IMAGE="localiza-bo-web"
COMPOSE="docker-compose.vps.yml"
REMOTE_DIR="/root/apps/docker/localizacao/localiza_bo"
TRAEFIK_NETWORK="vpsnet"
DOMAIN="localiza-bo.yugagents.ao"
SITE_URL="https://$DOMAIN"
API_SERVICE="localiza_bo_api"   # serviço Swarm da API, para onde o nginx manda /api
CHECK_PATHS="/ /login /api/health"
WAIT_SECONDS=240   # tempo máximo à espera que o site arranque
KEEP_IMAGES=5      # versões antigas guardadas na VPS para --rollback

cd "$(dirname "$0")"

# ----------------------------------------------------------------------------- mensagens
step() { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
ok()   { printf '\033[1;32m✔\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m⚠\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31m✘ %s\033[0m\n' "$*" >&2; exit 1; }

# ----------------------------------------------------------------------------- SSH com uma só ligação
SOCKET="/tmp/localiza-bo-web-deploy-$$"
SSH_OPTS="-o ControlMaster=auto -o ControlPath=$SOCKET -o ControlPersist=15m -o ServerAliveInterval=30"
VPS_PASSWORD_FILE="${VPS_PASSWORD_FILE:-$HOME/.localiza_vps_password}"
ASKPASS_SCRIPT=""
remote()    { ssh $SSH_OPTS "$VPS" "$1"; }
close_ssh() {
  ssh $SSH_OPTS -O exit "$VPS" >/dev/null 2>&1 || true
  [ -n "$ASKPASS_SCRIPT" ] && rm -f "$ASKPASS_SCRIPT"
  return 0
}
trap close_ssh EXIT

# Password num ficheiro (opcional, a chave SSH tem prioridade): o ssh pede-a a um pequeno
# script (SSH_ASKPASS) que a lê do ficheiro. Nunca aparece no ecrã nem no histórico.
use_password_file() {
  [ -f "$VPS_PASSWORD_FILE" ] || return 0
  local perms user
  perms="$(stat -f '%Lp' "$VPS_PASSWORD_FILE" 2>/dev/null || stat -c '%a' "$VPS_PASSWORD_FILE" 2>/dev/null || echo '?')"
  case "$perms" in
    600|400) ;;
    *) warn "$VPS_PASSWORD_FILE pode ser lido por outros utilizadores (permissões $perms). Corra: chmod 600 $VPS_PASSWORD_FILE" ;;
  esac
  user="$(sed -nE 's/^[[:space:]]*[Uu][Ss][Ee][Rr][[:space:]]*:[[:space:]]*//p' "$VPS_PASSWORD_FILE" | head -n 1 | tr -d '\r' | sed -E 's/[[:space:]]+$//')"
  if [ -n "$user" ]; then VPS="$user@${VPS#*@}"; fi
  ASKPASS_SCRIPT="$(mktemp "/tmp/localiza-bo-web-askpass.XXXXXX")"
  {
    printf '#!/bin/sh\n'
    printf 'f=%q\n' "$VPS_PASSWORD_FILE"
    cat <<'ASKPASS'
if grep -qiE '^[[:space:]]*password[[:space:]]*:' "$f"; then
  sed -nE 's/^[[:space:]]*[Pp][Aa][Ss][Ss][Ww][Oo][Rr][Dd][[:space:]]*:[[:space:]]*//p' "$f" | head -n 1
else
  head -n 1 "$f"
fi | tr -d '\r' | sed -E 's/[[:space:]]+$//'
ASKPASS
  } > "$ASKPASS_SCRIPT"
  chmod 700 "$ASKPASS_SCRIPT"
  export SSH_ASKPASS="$ASKPASS_SCRIPT" SSH_ASKPASS_REQUIRE=force
  # uma só tentativa: a mesma password errada repetida pode bloquear o IP na VPS
  SSH_OPTS="$SSH_OPTS -o NumberOfPasswordPrompts=1"
  ok "Password da VPS lida de $VPS_PASSWORD_FILE (só usada se a chave SSH não funcionar)"
}

# ----------------------------------------------------------------------------- verificações no Mac
check_dns() {
  # Sem o registo DNS, o Let's Encrypt não consegue emitir o certificado (e falhas
  # repetidas bloqueiam novos pedidos durante uma hora).
  command -v dig >/dev/null 2>&1 || { warn "Sem o comando dig: não verifiquei o DNS de $DOMAIN."; return 0; }
  local ips
  ips="$(dig +short "$DOMAIN" A @1.1.1.1 2>/dev/null | grep -E '^[0-9.]+$' | tr '\n' ' ' || true)"
  if [ -z "$ips" ]; then
    fail "$DOMAIN ainda não existe no DNS.
   Na Cloudflare (yugagents.ao → DNS → Records → Add record):
     Type CNAME · Name localiza-bo · Target vps.yugagents.ao · Proxy status Proxied (nuvem laranja)
   Espera 1 minuto e volta a correr ./deploy.sh"
  fi
  ok "DNS de $DOMAIN: $ips"
}

check_local() {
  step "A verificar os ficheiros no Mac"
  local f changes api_url
  for f in Dockerfile .dockerignore package.json package-lock.json angular.json \
           deploy/nginx.conf.template src/environments/environment.ts "$COMPOSE"; do
    [ -f "$f" ] || fail "Falta o ficheiro $f nesta pasta."
  done
  grep -Eq "^[[:space:]]*image:[[:space:]]*$IMAGE(:|[[:space:]]*\$)" "$COMPOSE" \
    || fail "O $COMPOSE não tem nenhuma linha 'image: $IMAGE...'."
  grep -q "$TRAEFIK_NETWORK" "$COMPOSE" \
    || fail "O $COMPOSE não usa a rede do Traefik ($TRAEFIK_NETWORK)."
  grep -q "tls.certresolver=letsencryptresolver" "$COMPOSE" \
    || fail "O $COMPOSE não usa o resolvedor de certificados da VPS (letsencryptresolver)."
  grep -q "Host(\`$DOMAIN\`)" "$COMPOSE" \
    || fail "O $COMPOSE não responde por $DOMAIN."
  if command -v docker >/dev/null 2>&1; then
    docker compose -f "$COMPOSE" config --quiet 2>/dev/null \
      || fail "O $COMPOSE tem erros. Vê quais com: docker compose -f $COMPOSE config"
  fi
  # O nginx só reencaminha /api: um apiUrl absoluto (Render, outro domínio) passava ao lado dele.
  api_url="$(sed -nE "s/^[[:space:]]*apiUrl:[[:space:]]*['\"]([^'\"]*)['\"].*/\1/p" src/environments/environment.ts | head -n 1)"
  if [ "$api_url" != "/api" ]; then
    warn "environment.ts tem apiUrl '$api_url': o site vai chamar esse endereço e não a API da VPS (devia ser '/api')."
  else
    ok "environment.ts: apiUrl '/api' (reencaminhado pelo nginx para a localiza_bo_api)"
  fi
  if command -v git >/dev/null 2>&1 && git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    git fetch --quiet origin 2>/dev/null || true
    if [ -n "$(git rev-parse --abbrev-ref '@{u}' 2>/dev/null)" ] && [ "$(git rev-list --count 'HEAD..@{u}' 2>/dev/null || echo 0)" != "0" ]; then
      warn "Esta pasta está $(git rev-list --count 'HEAD..@{u}') commit(s) atrás do GitHub: corre 'git pull' para publicar a versão mais recente."
    fi
    changes="$(git status --porcelain -- . ':!Dockerfile' ':!.dockerignore' ':!deploy.sh' ':!deploy' ':!docker-compose.vps.yml' ':!*.code-workspace' ':!src/app/core/models/*.code-workspace' | wc -l | tr -d ' ')"
    if [ "$changes" != "0" ]; then
      warn "Há $changes ficheiro(s) do código alterados sem commit: vão na mesma para a VPS (último commit: $(git log -1 --format='%h %s'))."
    else
      ok "Código igual ao commit $(git log -1 --format='%h %s')"
    fi
  fi
  check_dns
  ok "Ficheiros prontos"
}

# ----------------------------------------------------------------------------- verificações na VPS
check_remote() {
  use_password_file
  step "A ligar à VPS ($VPS)"
  remote true || fail "Não consegui ligar por SSH a $VPS."
  ok "Ligado"

  local state others
  state="$(remote "docker info --format '{{.Swarm.LocalNodeState}}'" 2>/dev/null || true)"
  [ "$state" = "active" ] || fail "O Docker Swarm não está ativo na VPS (estado: '${state:-sem Docker}')."
  remote "docker network inspect $TRAEFIK_NETWORK >/dev/null 2>&1" \
    || fail "A rede $TRAEFIK_NETWORK não existe na VPS."
  if ! remote "command -v rsync >/dev/null 2>&1"; then
    warn "O rsync não está instalado na VPS. A instalar..."
    remote "apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq rsync" \
      || fail "Não consegui instalar o rsync na VPS."
  fi
  # Outro serviço a responder pelo mesmo domínio faria conflito no Traefik.
  others="$(remote "for s in \$(docker service ls --format '{{.Name}}'); do [ \"\$s\" = '${STACK}_${SERVICE}' ] && continue; \
    docker service inspect \$s --format '{{range \$k,\$v := .Spec.Labels}}{{\$v}} {{end}}' | grep -qF 'Host(\`$DOMAIN\`)' && echo \$s; done; true")"
  [ -z "$others" ] || fail "Estes serviços já respondem por $DOMAIN e entram em conflito: $others"
  if remote "docker service inspect '$API_SERVICE' >/dev/null 2>&1"; then
    ok "API encontrada na VPS ($API_SERVICE)"
  else
    warn "A API ($API_SERVICE) ainda não está na VPS: o site abre, mas /api dá 502 até correres ../localiza_bo_api/deploy.sh"
  fi
  ok "Docker Swarm ativo e rede $TRAEFIK_NETWORK encontrada"
}

# ----------------------------------------------------------------------------- passos do deploy
sync_files() {
  step "A enviar o código para $REMOTE_DIR"
  remote "mkdir -p '$REMOTE_DIR'"
  # --delete apaga na VPS o que já não existe no Mac (ficheiros excluídos ficam intactos).
  rsync -az --delete \
    --exclude node_modules --exclude dist --exclude .angular --exclude .vscode --exclude .git \
    --exclude '.env*' --exclude deploy.sh --exclude '*.log' --exclude .DS_Store \
    -e "ssh $SSH_OPTS" ./ "$VPS:$REMOTE_DIR/"
  ok "Código enviado"
}

build_image() {
  step "A construir a imagem $IMAGE:$TAG na VPS (a primeira vez demora uns minutos)"
  remote "cd '$REMOTE_DIR' && DOCKER_BUILDKIT=1 docker build -t '$IMAGE:$TAG' -t '$IMAGE:latest' ."
  ok "Imagem $IMAGE:$TAG construída"
}

deploy_stack() {
  step "A fazer o deploy da stack '$STACK' com a versão $TAG"
  remote "docker image inspect '$IMAGE:$TAG' >/dev/null 2>&1" \
    || fail "A versão $TAG não existe na VPS. Vê as que existem com: ./deploy.sh --status"
  # Gera .deploy.yml: uma cópia do compose com esta versão nas linhas "image:".
  # O docker-compose.vps.yml original não é alterado.
  remote "cd '$REMOTE_DIR' \
    && sed -E 's#^([[:space:]]*image:[[:space:]]*)$IMAGE(:[^[:space:]]*)?[[:space:]]*\$#\\1$IMAGE:$TAG#' '$COMPOSE' > .deploy.yml \
    && docker stack deploy -c .deploy.yml '$STACK'"
  ok "Stack enviada para o Swarm"
}

wait_service() {
  step "A esperar que o site arranque com a versão $TAG (até $((WAIT_SECONDS / 60)) min)"
  local waited=0 line img cur
  while [ "$waited" -lt "$WAIT_SECONDS" ]; do
    line="$(remote "docker service ps '${STACK}_${SERVICE}' --filter desired-state=running --format '{{.Image}}|{{.CurrentState}}'" 2>/dev/null | head -n 1 || true)"
    img="${line%%|*}"; img="${img%%@*}"; cur="${line#*|}"
    if [ "$img" = "$IMAGE:$TAG" ]; then
      case "$cur" in Running*) ok "Site a correr ($cur)"; return 0 ;; esac
    fi
    printf '   %s\n' "${line:-à espera do Swarm...}"
    sleep 5
    waited=$((waited + 5))
  done
  warn "O site não ficou pronto em $WAIT_SECONDS s. Últimas tarefas e logs:"
  remote "docker service ps '${STACK}_${SERVICE}' --no-trunc --format '{{.Image}}  {{.CurrentState}}  {{.Error}}' | head -n 5; echo; docker service logs --tail 40 '${STACK}_${SERVICE}' 2>&1" || true
  fail "Deploy incompleto. Corrige o erro acima e volta a correr ./deploy.sh"
}

check_public() {
  local p code all_ok=1 i
  for p in $CHECK_PATHS; do
    step "A testar $SITE_URL$p"
    code=""
    for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
      # curl verifica o certificado: um certificado inválido conta como erro.
      code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 10 "$SITE_URL$p" 2>/dev/null || true)"
      [ "$code" = "200" ] && break
      sleep 5
    done
    if [ "$code" = "200" ]; then
      ok "$SITE_URL$p responde 200"
    else
      all_ok=0
      case "$p:$code" in
        /api/*:502|/api/*:504) warn "$SITE_URL$p dá $code: o nginx não chega à API ($API_SERVICE). Publica-a com ../localiza_bo_api/deploy.sh" ;;
        /api/*)                warn "$SITE_URL$p não responde 200 (código ${code:-sem resposta}): o site abre, mas não chega à API." ;;
        *:526)                 warn "$SITE_URL$p dá 526: a Cloudflare ainda não aceita o certificado da VPS (o Let's Encrypt pode estar a emiti-lo)." ;;
        *)                     warn "$SITE_URL$p não responde 200 (último código: ${code:-erro de ligação ou certificado})." ;;
      esac
    fi
  done
  if [ "$all_ok" = 0 ]; then
    warn "Tenta daqui a 1 minuto: ./deploy.sh --status   (logs do Traefik: ssh $VPS docker service logs --tail 50 traefik_traefik)"
  fi
}

# O Swarm guarda os contentores parados das versões anteriores. Se alguém os iniciar
# à mão (por exemplo "Start" no Portainer), ficam várias versões a correr ao lado
# da atual. Removemos da stack tudo o que não pertence a uma tarefa em execução.
remove_old_containers() {
  remote "atual=\$(docker stack ps '$STACK' --filter desired-state=running --no-trunc --format '{{.Name}}.{{.ID}}') || exit 1; \
    [ -n \"\$atual\" ] || exit 1; \
    for c in \$(docker ps -a --filter label=com.docker.stack.namespace=$STACK --format '{{.Names}}'); do \
      echo \"\$atual\" | grep -qxF \"\$c\" || docker rm -f \"\$c\" >/dev/null; done" \
    || warn "Não consegui remover os contentores das versões anteriores."
}

prune_images() {
  # Guarda as $KEEP_IMAGES versões mais recentes; as imagens em uso nunca são apagadas.
  remote "docker image ls '$IMAGE' --format '{{.Tag}}' | grep -vx latest | tail -n +$((KEEP_IMAGES + 1)) \
    | while read -r t; do docker image rm '$IMAGE':\$t >/dev/null 2>&1 && echo \"   versão antiga removida: \$t\"; done; true"
}

summary() {
  step "Concluído: versão $TAG"
  remote "docker stack services '$STACK'"
  echo
  echo "Endereço:       $SITE_URL"
  echo "Voltar atrás:   ./deploy.sh --rollback <versão>   (lista: ./deploy.sh --status)"
  echo "Logs do site:   ssh $VPS docker service logs -f ${STACK}_${SERVICE}"
}

show_status() {
  step "Estado da stack $STACK"
  remote "docker stack services '$STACK' 2>&1; echo; echo 'Tarefa atual do site:'; \
    docker service ps '${STACK}_${SERVICE}' --filter desired-state=running --format '  {{.Image}}  {{.CurrentState}}' 2>&1; \
    echo; echo 'Versões na VPS (para --rollback):'; docker image ls '$IMAGE' --format '  {{.Tag}}  ({{.CreatedSince}})'"
  check_public
}

# ----------------------------------------------------------------------------- início
MODE="deploy"
TAG=""
case "${1:-}" in
  -h|--help)  awk 'NR > 2 && /^#/ { sub(/^# ?/, ""); print; next } NR > 2 { exit }' "$0"; exit 0 ;;
  --check)    MODE="check" ;;
  --status)   MODE="status" ;;
  --rollback) MODE="rollback"; TAG="${2:-}"
              [ -n "$TAG" ] || fail "Indica a versão: ./deploy.sh --rollback TAG (lista: ./deploy.sh --status)" ;;
  -*)         fail "Opção desconhecida: $1 (ajuda: ./deploy.sh --help)" ;;
  "")         TAG="$(date +%Y%m%d-%H%M%S)" ;;
  *)          TAG="$1" ;;
esac
tag_re='^[A-Za-z0-9][A-Za-z0-9._-]*$'
if [ -n "$TAG" ] && ! [[ $TAG =~ $tag_re ]]; then
  fail "Versão inválida: '$TAG' (usa só letras, números, ponto, hífen ou _)."
fi

case "$MODE" in
  check)    check_local ;;
  status)   check_remote; show_status ;;
  rollback) check_remote; deploy_stack; wait_service; check_public; remove_old_containers; summary ;;
  deploy)   check_local; check_remote; sync_files; build_image; deploy_stack; wait_service; check_public; prune_images; remove_old_containers; summary ;;
esac
