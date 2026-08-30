#!/usr/bin/env bash
# deploy.sh —— 英维尔独立站部署脚本，本机跑（不是在服务器上跑）。
#
# 用法：bash deploy/deploy.sh <user@ip> <pem私钥路径>
# 例：  bash deploy/deploy.sh ubuntu@43.132.1.2 ~/keys/inwell.pem
#
# ============ 首次部署，先在服务器上手动做完下面这些，再跑这个脚本 ============
#
# 1. 装 Caddy（Ubuntu 22.04/24.04，官方仓库，参考 caddyserver.com/docs/install）：
#      sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
#      curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
#      curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
#      sudo apt update && sudo apt install -y caddy
#
# 2. 装 Node（示例用 nodesource 22.x，够用即可，别追新）：
#      curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
#      sudo apt install -y nodejs
#
# 只更新静态产物时不必跑本脚本：用 deploy/push-dist.sh（tar over ssh + 空包守卫 +
#    原子切换）。本机没装 rsync、scp -r 又会嵌套出 dist/dist，那条路走不通。
#
# 3. 建目录，属主改成当前登录用户（方便本脚本用 rsync/scp 直接写，不用每次 sudo）：
#      sudo mkdir -p /var/www/inwell/dist /opt/inwell-inquiry
#      sudo chown -R "$USER":"$USER" /var/www/inwell /opt/inwell-inquiry
#
#    询盘日志文件要预先建好并属主给 www-data（服务用 www-data 跑，见下面第 6 步 systemd unit），
#    不然服务起来后第一次写日志会因为没权限创建文件而报错：
#      sudo touch /opt/inwell-inquiry/inquiries.log && sudo chown www-data:www-data /opt/inwell-inquiry/inquiries.log
#
# 4. 域名 inwelltex.com 已于 2026-08-30 填进两处（deploy/Caddyfile + site/astro.config.mjs 的 site）。
#    换域名时这两处必须同步改，漏一处全站 canonical/hreflang/og:url 就指到别的域名，改完要重跑本脚本（会重新 build）。
#    DNS 前置：DNSPod 里 @ 和 www 两条 A 记录都指向服务器公网 IP，解析生效后 Caddy 才签得下证书。
#    放 Caddyfile：
#      sudo cp deploy/Caddyfile /etc/caddy/Caddyfile
#      sudo systemctl reload caddy
#
# 5. 建 /opt/inwell-inquiry/.env（照 server/inquiry/.env.example 填 SMTP 五项 + MAIL_TO + PORT）
#
# 6. 建 systemd unit，路径 /etc/systemd/system/inwell-inquiry.service，内容：
#
#      [Unit]
#      Description=InWELL inquiry mail API
#      After=network.target
#
#      [Service]
#      Type=simple
#      WorkingDirectory=/opt/inwell-inquiry
#      EnvironmentFile=/opt/inwell-inquiry/.env
#      ExecStart=/usr/bin/node index.js
#      Restart=on-failure
#      User=www-data
#
#      [Install]
#      WantedBy=multi-user.target
#
#    然后：
#      sudo systemctl daemon-reload
#      sudo systemctl enable --now inwell-inquiry
#
# ============ 首次手动步骤到此结束，以下才是脚本本体（增量部署用这个） ============

set -euo pipefail

TARGET="${1:?用法: deploy.sh <user@ip> <pem路径>}"
PEM="${2:?用法: deploy.sh <user@ip> <pem路径>}"
SSH_OPTS=(-i "$PEM" -o StrictHostKeyChecking=accept-new)

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# rsync 的 -e 字符串由 rsync 自己按空格切词：认单/双引号保留空格，不认反斜杠转义
# （printf %q 产出的 \  形式对它无效）。所以逐个元素用单引号包裹。
# 已知边界：pem 路径里含单引号会挂——别用那种路径。
ssh_cmd_str() {
  local out="ssh"
  local opt
  for opt in "${SSH_OPTS[@]}"; do
    out+=" '${opt}'"
  done
  printf '%s' "$out"
}

# 同步一个目录到远端；rsync 不在就退化用 scp -r（scp 不支持增量/排除，慢一点但能用）。
sync_dir() {
  local src="$1" dst="$2" extra_args="$3"
  if command -v rsync >/dev/null 2>&1; then
    # shellcheck disable=SC2086
    rsync -avz -e "$(ssh_cmd_str)" $extra_args "$src" "$TARGET:$dst"
  else
    echo "未装 rsync，退化用 scp -r（不支持 --delete/--exclude，node_modules 较大会慢）"
    scp -r "${SSH_OPTS[@]}" "$src" "$TARGET:$dst"
  fi
}

echo "==> 本地构建前端"
npm --prefix "$ROOT_DIR/site" run build

echo "==> 同步前端构建产物到 /var/www/inwell/dist"
sync_dir "$ROOT_DIR/site/dist/" "/var/www/inwell/dist" "--delete"

echo "==> 同步询盘接口代码到 /opt/inwell-inquiry（排除 node_modules 和 .env，别覆盖服务器上已配置的密钥）"
sync_dir "$ROOT_DIR/server/inquiry/" "/opt/inwell-inquiry" "--exclude=node_modules --exclude=.env"

echo "==> 远端安装依赖并重启服务"
# sudo systemctl restart 需要免密权限（服务器上把这条命令加进 /etc/sudoers.d 走 NOPASSWD），
# 否则这里非交互 ssh 拿不到 tty 输密码，这一步会卡住/失败——退化方案是本命令改成不 sudo，
# 部署时手动跳到服务器上敲一次 `sudo systemctl restart inwell-inquiry` 输密码。
ssh "${SSH_OPTS[@]}" "$TARGET" "cd /opt/inwell-inquiry && npm i --omit=dev && sudo systemctl restart inwell-inquiry"

echo "==> 部署完成"
echo ""
echo "首次部署后务必手工验一次询盘链路（本地环境测不到真实 POST）："
echo "  curl -i -X POST https://你的域名/api/inquiry -d 'name=test&email=a@b.com&message=hello'   # 期望 200 + 收到邮件 + 服务器 inquiries.log 落一行"
echo "  curl -i -X POST https://你的域名/api/inquiry -d 'name=&email=x'                            # 期望 400"
echo "  浏览器开 https://你的域名/xxx 不存在路径                                                    # 期望品牌 404 页而非裸文本"
