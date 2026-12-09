# Releasing

Publishing runs in the package's own `.github/workflows/release.yml` (managed by sync). It uses npm trusted publishing: no npm token is stored in GitHub, and each version gets a provenance statement linking it to the commit and workflow that built it.

## One-time setup per package

1. Run `bin/sync.mjs` on the package and merge the result, so `release.yml` is on the default branch.
2. On npmjs.com, open the package's **Settings > Trusted publishing** and add **GitHub Actions**:
   - Organization or user: the GitHub owner, e.g. `trunkcode`
   - Repository: the repository name
   - Workflow filename: `release.yml`
   - Environment: `npm`
3. Publish a release within 48 hours. npm doesn't check the settings when you save them, and settings that haven't published within 48 hours expire.
4. Once a release has published, set **Publishing access** to require two-factor authentication and disallow tokens, so only the workflow can publish.

`package.json` `repository.url` must point to the same GitHub repository, or provenance fails. CI checks this.

## Each release

1. Open a release PR: bump `version` in `package.json` (and `package-lock.json`), update the changelog. Label it `maintenance`.
2. Merge it once CI passes.
3. Publish a GitHub release with the tag `vX.Y.Z`. The notes are grouped by label (`.github/release.yml`).
4. The **Release** workflow checks the tag matches `package.json`, runs the tests and publishes. A version already on npm is skipped.

A **pre-release** publishes under the `next` dist-tag, so `npm install` keeps getting the latest stable version.

## Dry run

Run **Release** manually with a tag and **dry-run** ticked (the default). It checks the version and runs `npm publish --dry-run`. A pull request that changes `release.yml` runs a dry run too.

## If a publish fails

Fix the cause, then run **Release** manually with the same tag and **dry-run** unticked.
