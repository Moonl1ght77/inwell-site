#!/usr/bin/env bash
# 只推静态产物到线上（不 build、不碰询盘服务）。deploy.sh 走 rsync/scp，
# 本机两条路都不好使——没装 rsync，scp -r 又会嵌套出 dist/dist——所以走 tar over ssh。
#
#   bash deploy/push-dist.sh ubuntu@101.32.218.211 E:/英维尔服务器密钥/inwell_msi
#
# 跑之前先 (cd site && npm run build)。
#
# **空包守卫**（2026-08-31 加，血的教训）：有一次在 site/ 目录里执行，`site/dist`
# 路径不存在，tar 打了个空包并报错，但管道右侧的 ssh 命令照常执行，服务器把空的
# dist.new 切成了正式目录——线上 404 了两分钟。所以：本地先确认产物在，服务器端
# 解包后数文件数，少于 MIN_FILES 直接拒绝切换。
set -euo pipefail

TARGET="${1:?用法: push-dist.sh <user@host> <pem 路径>}"
PEM="${2:?用法: push-dist.sh <user@host> <pem 路径>}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIST="$ROOT/site/dist"
REMOTE_DIR=/var/www/inwell
MIN_FILES=200

[ -f "$DIST/index.html" ] || { echo "本地 $DIST 不完整（没有 index.html），先跑 npm run build"; exit 1; }
echo "本地产物 $(find "$DIST" -type f | wc -l) 个文件，开始上传…"

tar czf - -C "$DIST" . | ssh -i "$PEM" -o BatchMode=yes "$TARGET" "
  set -e
  rm -rf $REMOTE_DIR/dist.new
  mkdir -p $REMOTE_DIR/dist.new
  tar xzf - -C $REMOTE_DIR/dist.new
  n=\$(find $REMOTE_DIR/dist.new -type f | wc -l)
  echo \"服务器收到 \$n 个文件\"
  if [ \"\$n\" -lt $MIN_FILES ]; then
    rm -rf $REMOTE_DIR/dist.new
    echo '包太小，判定为传输失败，不做切换（线上保持原样）'
    exit 1
  fi
  # 原子切换：上一版留成 dist.old，出事一条命令回滚
  #   mv dist dist.bad && mv dist.old dist
  rm -rf $REMOTE_DIR/dist.old
  mv $REMOTE_DIR/dist $REMOTE_DIR/dist.old
  mv $REMOTE_DIR/dist.new $REMOTE_DIR/dist
  echo DEPLOY-OK
"
