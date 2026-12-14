#!/usr/bin/env bash
set -euo pipefail
host=pickyla-coaching.xbalancedtech.top
url="https://${host}/"
mode="${1:-public}"
echo "Checking ${host} (mode=${mode})"
if command -v dig >/dev/null 2>&1; then
  for resolver in system 1.1.1.1 8.8.8.8; do
    echo "DNS resolver: ${resolver}"
    args=()
    if [[ "$resolver" != system ]]; then args=("@$resolver"); fi
    dig "${args[@]}" +time=3 +tries=1 "$host" CNAME +noall +comments +answer || true
    dig "${args[@]}" +time=3 +tries=1 "$host" A +noall +comments +answer || true
  done
fi
if node -e 'require("node:dns").lookup(process.argv[1],{all:true},(err,ips)=>{if(err){console.error(err.code,err.message);process.exitCode=1}else console.log(JSON.stringify(ips))})' "$host"; then
  echo "DNS_MODE=public"
  echo "PICKYLA_DNS_MODE=public" >> "${GITHUB_ENV:-/dev/null}"
  if [[ "$mode" == public ]]; then
    curl --fail --silent --show-error --max-time 20 --output /dev/null "$url"
    echo "Public DNS and HTTPS check succeeded."
  fi
  exit 0
fi
if [[ "$mode" == public ]]; then
  echo "::error::Public hostname cannot be resolved by the GitHub runner. No DNS override was attempted."
  exit 1
fi
echo "::warning::Public DNS failed. Trying official GitHub Pages IPs for this ephemeral runner only."
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
for ip in 185.199.108.153 185.199.109.153 185.199.110.153 185.199.111.153; do
  echo "Checking GitHub Pages endpoint $ip with normal HTTPS certificate verification."
  if curl --noproxy '*' --fail --silent --show-error --connect-timeout 6 --max-time 12 --resolve "$host:443:$ip" "$url" --output "$tmp" && grep -Fq 'id="publicProgramGrid"' "$tmp" && grep -iq 'pickyla' "$tmp"; then
    printf '%s %s\n' "$ip" "$host" | sudo tee -a /etc/hosts >/dev/null
    echo "PICKYLA_DNS_MODE=runner-only-github-pages-fallback" >> "${GITHUB_ENV:-/dev/null}"
    echo "Verified HTTPS Pickyla response from $ip; temporary runner host mapping enabled."
    echo "::warning::Browser results use a runner-only DNS override. They do not verify public DNS."
    exit 0
  fi
done
echo "::error::Neither public DNS nor verified direct GitHub Pages HTTPS access worked. Browser test cannot reach the live site."
exit 1
