# Releasing

Publishing runs in the package's own `.github/workflows/release.yml` (managed by sync). It uses npm trusted publishing, so no npm token is stored in GitHub, and staged publishing: the workflow stages each version, and it only goes live when a maintainer approves it on npmjs.com with 2FA. Someone with access to GitHub alone can't put a version live.

## One-time setup per package

1. Run `bin/sync.mjs` on the package and merge the result, so `release.yml` is on the default branch.
2. On npmjs.com, open the package's **Settings > Trusted publishing** and add **GitHub Actions**:
   - Organization or user: the GitHub owner, e.g. `trunkcode`
   - Repository: the repository name
   - Workflow filename: `release.yml`
   - Environment: `npm`
   - Allowed actions: leave **npm publish** and **npm dist-tag** unticked, so the workflow can only stage.
3. Publish a release within 48 hours. npm doesn't check the settings when you save them, and settings that haven't published within 48 hours expire.
4. Once a release has published, set **Publishing access** to require two-factor authentication and disallow tokens, so only the workflow can publish.

`package.json` `repository.url` must point to the same GitHub repository, or provenance fails. CI checks this.

## Each release

1. Open a release PR: bump `version` in `package.json` (and `package-lock.json`), update the changelog. Label it `maintenance`.
2. Merge it once CI passes.
3. Publish a GitHub release with the tag `vX.Y.Z`. The notes are grouped by label (`.github/release.yml`).
4. The **Release** workflow checks the tag matches `package.json`, runs the tests and stages the version. A version already on npm is skipped.
5. Approve it: on npmjs.com open the package > **Staged Packages** > **Approve**, and enter your 2FA code. Or from a terminal: `npm stage list <name>`, then `npm stage approve <stage-id>`. The run summary links to the package.
6. Check npm shows the new version.

To drop a staged version instead, reject it (`npm stage reject <stage-id>` or **Reject** on npmjs.com). A version number can't be staged twice, so fix the problem in a new patch version.

A **pre-release** publishes under the `next` dist-tag, so `npm install` keeps getting the latest stable version.

## Dry run

Run **Release** manually with a tag and **dry-run** ticked (the default). It checks the version, runs the tests and `npm publish --dry-run`. For a version already on npm, which `npm publish --dry-run` refuses, it runs `npm pack --dry-run` instead, so it still lists what the package contains. A pull request that changes `release.yml` runs a dry run too.

## If a publish fails

If staging failed, fix the cause, then run **Release** manually with the same tag and **dry-run** unticked. If the version was staged but is wrong, reject it and release a new patch version.
