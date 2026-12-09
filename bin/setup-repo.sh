#!/usr/bin/env bash
#
# Applies the shared repository settings to a package's GitHub repository.
#
#   bin/setup-repo.sh OWNER/REPO [package-dir]
#
# Runs brand-kit's setup-repo.sh (BRAND_KIT, or ../brand-kit next to this
# repository), then reminds you to set up trusted publishing on npm (skipped for
# private packages). With a package-dir, the About details come from its
# .brand-kit.json.
#
set -euo pipefail

REPO="${1:-}"
if [[ -z "$REPO" || "$REPO" != */* ]]; then
	echo "Usage: $0 OWNER/REPO [package-dir]" >&2
	exit 1
fi

TOOLS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BRAND_KIT="${BRAND_KIT:-$TOOLS_DIR/../brand-kit}"
if [[ ! -x "$BRAND_KIT/bin/setup-repo.sh" ]]; then
	echo "brand-kit not found at $BRAND_KIT. Clone it next to npm-package-tools:" >&2
	echo "  git clone https://github.com/trunkcode/brand-kit.git" >&2
	exit 1
fi

"$BRAND_KIT/bin/setup-repo.sh" "$@"

# Private packages are never published.
if [[ -n "${2:-}" ]] && node -e "process.exit(require(require('path').resolve(process.argv[1], 'package.json')).private ? 0 : 1)" "$2" 2> /dev/null; then
	exit 0
fi
echo "  Reminder: on npmjs.com, open the package's Settings > Trusted publishing and add GitHub Actions:"
echo "    repository ${REPO}, workflow release.yml, environment npm, both allowed actions unticked."
