# npm-package-tools

Shared CI, release and repository tooling for npm packages. One place to update the workflows every package uses, in the same way [wp-plugin-tools](https://github.com/samiahmedsiddiqui/wp-plugin-tools) does for WordPress plugins. Community files, labels and repository settings come from [brand-kit](https://github.com/trunkcode/brand-kit).

## What a package gets

| File | What it does |
|---|---|
| `.github/workflows/ci.yml` | Calls the shared CI: `lint`, `test:types` and `test` (each only if the package has it) on every Node.js version and runner in `.npm-package-tools.json`, then checks what `npm pack` would publish: every entry point is included, no tests or repository files, and `repository`, `license`, `description` and `engines.node` are set. |
| `.github/workflows/release.yml` | Stages the package on npm when a GitHub release is published, with trusted publishing; it goes live once you approve it on npmjs.com with 2FA. See [releasing](docs/releasing.md). |
| `.github/dependabot.yml` | Monthly updates for GitHub Actions and npm, grouped. |
| `.npm-package-tools.json` | The package's settings (below). Created on the first sync. |
| `.brand-kit.json` | Product details for brand-kit, created from `package.json` on the first sync. |
| Community files | `SECURITY.md`, `SUPPORT.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, issue forms, PR template, `CODEOWNERS`, release note categories and a licence, from brand-kit. Created only if missing. |

Managed files are replaced on every sync; don't edit them in the package.

## Usage

Clone this repository and brand-kit side by side, then:

```bash
node bin/sync.mjs ../my-package
```

Review the changes, delete any workflow it lists as replaced, and commit. Run it again whenever the tooling changes. `--dry-run` shows what would change; `--brand-kit <dir>` (or `BRAND_KIT`) points to brand-kit elsewhere.

Then apply the repository settings (labels, About, merge settings, security, CodeQL, rulesets) once CI has passed on the default branch:

```bash
bin/setup-repo.sh OWNER/REPO ../my-package
```

## Settings

`.npm-package-tools.json`:

```json
{
	"nodeVersions": [ "20", "22", "24" ],
	"os": [ "ubuntu-latest" ]
}
```

| Key | Meaning |
|---|---|
| `nodeVersions` | Node.js versions CI tests on. Defaults to the LTS lines `engines.node` allows. |
| `os` | Runners CI tests on, e.g. add `windows-latest` and `macos-latest` for packages that touch the file system. |
| `defaultBranch` | Optional. The branch CI runs on; defaults to the remote's default branch, or `main`. |

## Versions

Packages call the shared CI at `@v1`. Changes that keep working for every package move `v1`; breaking changes get `v2`.

## License

[MIT](LICENSE)
