#!/bin/bash
# Stamp the Tonnetz page's footer: the X_eTaL commit its WebAssembly was built
# from and build(<host> <short-SHA> <timestamp>), the SHA being this repo's
# HEAD. Run by build-tonnetz.sh; run it alone to restamp without rebuilding.
set -euo pipefail
cd "$(dirname "$0")/.."
pages=(pages/tonnetz/index.html pages/tonnetz/compose.html)
host=$(hostname -s)
sha=$(git rev-parse --short HEAD)
when=$(date +%Y%m%dT%H%M)
xsha=$(git -C ../X_eTaL rev-parse HEAD)
sed -i '' -E \
  -e "s|<span class=\"build\" data-sha=\"[^\"]*\">build\([^)]*\)</span>|<span class=\"build\" data-sha=\"$sha\">build($host $sha $when)</span>|" \
  -e "s|(X_eTaL <a href=\"https://github.com/softwarewrighter/X_eTaL/commit/)[0-9a-f]*(\">)[0-9a-f]*(</a>)|\1$xsha\2${xsha:0:7}\3|" \
  "${pages[@]}"
grep -o 'build([^)]*)' "${pages[@]}"
