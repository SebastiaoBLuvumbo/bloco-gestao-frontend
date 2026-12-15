#!/usr/bin/env bash
#
# deploy-windows.sh: o deploy.sh desta pasta, a correr no Windows (Git Bash).
#
# Uso, no Git Bash, dentro desta pasta (as opções são as do deploy.sh):
#   ./deploy-windows.sh                  envia o código, constrói uma versão nova e faz o deploy
#   ./deploy-windows.sh --check          só verifica os ficheiros no PC (não liga à VPS)
#   ./deploy-windows.sh --status         mostra o estado e as versões que existem na VPS
#   ./deploy-windows.sh --rollback TAG   volta a uma versão que já foi construída na VPS
#   ./deploy-windows.sh --help           ajuda completa do deploy.sh desta pasta
#
# Os passos e as verificações são os do deploy.sh (este ficheiro é igual em todos os projetos
# e corre o deploy.sh da sua pasta). Muda só o que o Windows não tem:
#   - rsync: o código vai comprimido com tar por SSH e, na VPS, o rsync --delete aplica as
#     mesmas exclusões (apaga o que já não existe no PC, não mexe nos ficheiros excluídos).
#     Um ficheiro solto (o mapa .pbf da localiza_app_api) só é enviado se o SHA-256 mudou;
#   - SSH com uma só ligação (ControlMaster): não funciona no Windows, por isso cada passo
#     liga de novo. Sem chave SSH seria pedida a password a cada passo: na primeira vez o
#     script oferece-se para instalar a chave deste PC na VPS (pede a password uma vez);
#   - dig: o DNS é consultado por HTTPS na Cloudflare (1.1.1.1).
#
# Precisa só do Git for Windows (Git Bash): traz bash, ssh, tar, curl e sha256sum.
# Não precisa de rsync, WSL nem Docker no PC.

set -euo pipefail
cd "$(dirname "$0")"

win_step() { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
win_ok()   { printf '\033[1;32m✔\033[0m %s\n' "$*"; }
win_warn() { printf '\033[1;33m⚠\033[0m %s\n' "$*"; }
win_fail() { printf '\033[1;31m✘ %s\033[0m\n' "$*" >&2; exit 1; }

[ -f deploy.sh ] || win_fail "Falta o deploy.sh nesta pasta: o deploy-windows.sh só o adapta ao Windows."
for tool in ssh tar gzip curl; do
  command -v "$tool" >/dev/null 2>&1 || win_fail "Falta o comando $tool. Corre este script no Git Bash (Git for Windows)."
done

is_windows() { case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) return 0 ;; *) return 1 ;; esac; }

# O deploy.sh, sem fins de linha do Windows e com as mensagens a apontar para este script.
deploy_source() {
  tr -d '\r' < deploy.sh | sed \
    -e 's#\./deploy\.sh#./deploy-windows.sh#g' \
    -e "s#':!deploy\.sh'#':!deploy.sh' ':!deploy-windows.sh'#g" \
    -e 's#Terminal do Mac#Git Bash do Windows#g' \
    -e 's#deste Mac#deste PC#g' \
    -e 's# no Mac# no PC#g'
}

# ----------------------------------------------------------------------------- ssh sem ControlMaster
# Tira as opções Control* (ligação partilhada) e ignora "ssh -O exit": no Windows cada
# comando abre a sua ligação.
ssh() {
  local args=()
  while [ $# -gt 0 ]; do
    case "$1" in
      -O) return 0 ;;
      -oControl*) shift; continue ;;
      -o)
        case "${2:-}" in Control*) shift 2; continue ;; esac
        args+=("$1" "${2:-}"); shift 2; continue ;;
    esac
    args+=("$1"); shift
  done
  command ssh ${args[@]+"${args[@]}"}
}

# ----------------------------------------------------------------------------- rsync com tar por SSH
file_sha256() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1
  else shasum -a 256 "$1" | cut -d' ' -f1; fi
}

# Aceita a forma usada pelos deploy.sh: rsync [-az] [--delete] [--exclude P]... [-e "ssh OPÇÕES"] ORIGEM HOST:DESTINO
rsync() {
  local delete=0 ssh_cmd="ssh" src="" dst="" excludes=()
  while [ $# -gt 0 ]; do
    case "$1" in
      --delete) delete=1 ;;
      --exclude) excludes+=("$2"); shift ;;
      --exclude=*) excludes+=("${1#--exclude=}") ;;
      -e) ssh_cmd="$2"; shift ;;
      --*) win_fail "rsync (Windows): a opção $1 não é suportada pelo deploy-windows.sh." ;;
      -*) ;; # -a, -z, -az: o tar guarda permissões e datas e comprime
      *) if [ -z "$src" ]; then src="$1"; else dst="$1"; fi ;;
    esac
    shift
  done
  case "$dst" in
    *:*) ;;
    *) win_fail "rsync (Windows): só envia do PC para a VPS (destino HOST:PASTA), recebi '$dst'." ;;
  esac
  local host="${dst%%:*}" path="${dst#*:}" ssh_opts=()
  read -r -a ssh_opts <<< "${ssh_cmd#ssh}"

  if [ -d "$src" ]; then
    # "pasta/" envia o conteúdo; "pasta" envia a própria pasta para dentro do destino (como o rsync).
    case "$src" in */) ;; *) path="${path%/}/$(basename "$src")" ;; esac
    local local_excl=(--exclude=deploy-windows.sh) remote_excl=" --exclude=deploy-windows.sh" pattern
    for pattern in ${excludes[@]+"${excludes[@]}"}; do
      local_excl+=("--exclude=$pattern")
      remote_excl+=" --exclude=$(printf '%q' "$pattern")"
    done
    local del="" mode
    [ "$delete" = 1 ] && del=" --delete"
    # Como o rsync -a, a pasta de destino fica com as permissões da pasta do PC.
    mode="$(stat -c '%a' "$src" 2>/dev/null || command stat -f '%Lp' "$src" 2>/dev/null || echo 755)"
    case "$mode" in ''|*[!0-7]*) mode=755 ;; esac
    local remote_cmd
    remote_cmd="set -e; t=\$(mktemp -d /tmp/deploy-upload.XXXXXX); trap 'rm -rf \"\$t\"' EXIT"
    remote_cmd+="; tar -xzf - --no-same-owner -C \"\$t\"; chmod $mode \"\$t\""
    remote_cmd+="; command -v rsync >/dev/null 2>&1 || { apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq rsync >/dev/null; }"
    remote_cmd+="; mkdir -p $(printf '%q' "${path%/}")"
    remote_cmd+="; rsync -a$del$remote_excl \"\$t\"/ $(printf '%q' "${path%/}")/"
    tar -czf - ${local_excl[@]+"${local_excl[@]}"} -C "$src" . \
      | ssh ${ssh_opts[@]+"${ssh_opts[@]}"} "$host" "$remote_cmd"
    return
  fi

  [ -f "$src" ] || win_fail "rsync (Windows): não encontro $src."
  local target="$path" local_sum remote_sum size_mb
  case "$target" in */) target="$target$(basename "$src")" ;; esac
  local_sum="$(file_sha256 "$src")"
  remote_sum="$(ssh ${ssh_opts[@]+"${ssh_opts[@]}"} "$host" "sha256sum $(printf '%q' "$target") 2>/dev/null | cut -d' ' -f1" || true)"
  if [ "$local_sum" = "$remote_sum" ]; then
    printf '   %s já está na VPS (sem alterações)\n' "$(basename "$src")"
    return 0
  fi
  size_mb=$(( $(wc -c < "$src") / 1048576 ))
  printf '   a enviar %s (%s MB)...\n' "$(basename "$src")" "$size_mb"
  ssh ${ssh_opts[@]+"${ssh_opts[@]}"} "$host" \
    "mkdir -p $(printf '%q' "$(dirname "$target")") && cat > $(printf '%q' "$target.part") && mv -f $(printf '%q' "$target.part") $(printf '%q' "$target")" \
    < "$src"
}

# ----------------------------------------------------------------------------- dig por HTTPS
if ! command -v dig >/dev/null 2>&1; then
  # Só a forma usada pelos deploy.sh: dig +short NOME [TIPO] [@servidor]
  dig() {
    local name="" type="A" arg
    for arg in "$@"; do
      case "$arg" in
        +*|@*) ;;
        A|AAAA|CNAME|MX|NS|TXT) type="$arg" ;;
        *) name="$arg" ;;
      esac
    done
    [ -n "$name" ] || return 1
    # Só a secção "Answer": um nome inexistente traz o SOA em "Authority", que não é resposta.
    curl -s --max-time 10 -H 'accept: application/dns-json' \
      "https://cloudflare-dns.com/dns-query?name=$name&type=$type" \
      | sed -n 's/.*"Answer":\[\([^]]*\)\].*/\1/p' \
      | grep -o '"data":"[^"]*"' | sed -E 's/^"data":"//; s/"$//'
  }
fi

# ----------------------------------------------------------------------------- permissões no Windows
if is_windows; then
  # O "stat -f" do Mac, no Git Bash, mostra o sistema de ficheiros: falha como no Linux. E o
  # chmod 600 não se aplica no NTFS, mas a pasta do utilizador do Windows já é só dele.
  stat() {
    if [ "${1:-}" = "-f" ] && [ "${2:-}" = "%Lp" ]; then return 1; fi
    if [ "${1:-}" = "-c" ] && [ "${2:-}" = "%a" ] && [ "${3:-}" = "${VPS_PASSWORD_FILE:-$HOME/.localiza_vps_password}" ]; then
      echo 600; return 0
    fi
    command stat "$@"
  }
fi

# ----------------------------------------------------------------------------- verificações do PC
check_line_endings() {
  # Um script de shell com CRLF falha dentro do contentor ("/bin/sh^M: not found").
  local bad
  # (O deploy.sh e este ficheiro não contam: não vão para a VPS e o CRLF do deploy.sh é tirado acima.)
  bad="$(grep -rlI $'\r' --include='*.sh' --include='Dockerfile' --exclude=deploy.sh --exclude=deploy-windows.sh \
    --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=dist . 2>/dev/null | head -n 5 || true)"
  [ -z "$bad" ] && return 0
  win_warn "Estes ficheiros têm fins de linha do Windows (CRLF) e podem falhar na VPS:"
  printf '     %s\n' $bad
  win_warn "Corrige com: git config core.autocrlf input   e volta a obter os ficheiros do git"
  win_warn "(ou, no VS Code, clica em CRLF na barra de baixo e escolhe LF)."
}

# Destino SSH, como o deploy.sh o calcula (VPS=..., ou o "user:" do ficheiro da password).
vps_target() {
  local target pwfile user
  target="${VPS:-$(deploy_source | sed -nE 's/^VPS="\$\{VPS:-([^}]+)\}".*/\1/p' | head -n 1)}"
  pwfile="${VPS_PASSWORD_FILE:-$HOME/.localiza_vps_password}"
  if [ -n "$target" ] && [ -f "$pwfile" ]; then
    user="$(sed -nE 's/^[[:space:]]*[Uu][Ss][Ee][Rr][[:space:]]*:[[:space:]]*//p' "$pwfile" | head -n 1 | tr -d '\r' | sed -E 's/[[:space:]]+$//')"
    [ -n "$user" ] && target="$user@${target#*@}"
  fi
  printf '%s' "$target"
}

ssh_key_works() {
  command ssh -o BatchMode=yes -o ConnectTimeout=15 "$1" true 2>&1 >/dev/null
}

install_key() {
  local target="$1" key="" answer candidate
  win_warn "A VPS ainda não aceita a chave SSH deste PC. Sem ela, a password é pedida em cada passo do deploy."
  read -r -p "   Instalar a chave SSH deste PC na VPS? Pede a password da VPS uma vez. [S/n] " answer || answer="n"
  case "$answer" in
    [nN]*) win_warn "Continua sem chave: escreve a password da VPS sempre que for pedida."; return 0 ;;
  esac
  for candidate in "$HOME/.ssh/id_ed25519" "$HOME/.ssh/id_ecdsa" "$HOME/.ssh/id_rsa"; do
    if [ -f "$candidate.pub" ]; then key="$candidate"; break; fi
  done
  if [ -z "$key" ]; then
    key="$HOME/.ssh/id_ed25519"
    mkdir -p "$HOME/.ssh"
    ssh-keygen -q -t ed25519 -N "" -C "deploy $(whoami)@$(hostname)" -f "$key"
    win_ok "Chave nova em $key (sem frase-passe; fica na pasta do teu utilizador do Windows)"
  fi
  command ssh -o ConnectTimeout=15 "$target" \
    'umask 077; mkdir -p ~/.ssh; touch ~/.ssh/authorized_keys; read -r k; grep -qxF "$k" ~/.ssh/authorized_keys || printf "%s\n" "$k" >> ~/.ssh/authorized_keys' \
    < "$key.pub" || win_fail "Não consegui instalar a chave na VPS."
  ssh_key_works "$target" >/dev/null \
    || win_fail "A chave foi copiada mas a VPS continua a recusá-la (vê PubkeyAuthentication em /etc/ssh/sshd_config)."
  win_ok "Chave instalada: os próximos deploys já não pedem password"
}

prepare_ssh() {
  local target err pwfile
  target="$(vps_target)"
  [ -n "$target" ] || return 0
  win_step "A preparar o SSH para $target"
  if err="$(ssh_key_works "$target")"; then win_ok "A VPS aceita a chave SSH deste PC"; return 0; fi

  if printf '%s' "$err" | grep -qiE 'host key verification failed|host key is known'; then
    # Primeira ligação deste PC: o ssh mostra a impressão digital da VPS e pede para confirmar.
    win_warn "Primeira ligação a $target a partir deste PC: confirma a impressão digital da VPS (yes)."
    command ssh -o ConnectTimeout=15 -o PubkeyAuthentication=no -o PasswordAuthentication=no \
      -o KbdInteractiveAuthentication=no -o GSSAPIAuthentication=no "$target" true 2>/dev/null || true
    if err="$(ssh_key_works "$target")"; then win_ok "A VPS aceita a chave SSH deste PC"; return 0; fi
    printf '%s' "$err" | grep -qiE 'host key verification failed' \
      && win_fail "A impressão digital da VPS não foi aceite: não é seguro continuar."
  fi
  if printf '%s' "$err" | grep -qiE 'timed out|could not resolve|connection refused|unreachable|no route'; then
    win_fail "Não consegui ligar a $target: $err"
  fi

  pwfile="${VPS_PASSWORD_FILE:-$HOME/.localiza_vps_password}"
  if [ -f "$pwfile" ]; then
    win_ok "Sem chave SSH: a password vem de $pwfile em cada ligação"
    return 0
  fi
  install_key "$target"
}

# ----------------------------------------------------------------------------- início
case "${1:-}" in
  -h|--help)
    deploy_source | awk 'NR > 2 && /^#/ { sub(/^# ?/, ""); print; next } NR > 2 { exit }'
    echo
    echo "No Windows (deploy-windows.sh):"
    awk 'NR > 11 && /^#/ { sub(/^# ?/, ""); print; next } NR > 11 { exit }' "$0"
    exit 0 ;;
  --status|--rollback) prepare_ssh ;;
  -*) ;; # --check não liga à VPS; uma opção desconhecida é recusada pelo deploy.sh
  *) prepare_ssh ;;
esac
check_line_endings

# Corre o deploy.sh (com as funções acima no lugar do rsync, ssh e dig).
eval "$(deploy_source)"
