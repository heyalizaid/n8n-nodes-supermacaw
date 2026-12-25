# Releasing the n8n connector

Releases start only from **Actions → [Release connector](https://github.com/heyalizaid/n8n-nodes-supermacaw/actions/workflows/release.yml) → Run workflow**. A push or tag alone never publishes. Use a GitHub-hosted runner with Node 24. The first release requires npm 11.15.0 or newer.

## Before dispatch

1. Review the change, run `npm ci --ignore-scripts`, `npm test`, `npm run lint` and `npm run check:package`. Test both nodes in a disposable n8n host and confirm the same commit passed CI.
2. Keep the release environment named `npm` with a required reviewer. Check the exact repository, workflow, package version, changelog, ten-file archive and requested authentication mode.
3. Tag the reviewed tip of `main` as `vX.Y.Z`. Dispatch from `main` with version `X.Y.Z` and confirmation `@supermacaw/n8n-nodes-supermacaw@X.Y.Z`. The build checks both refs and produces the archive in a job without registry credentials. The protected job verifies its SHA-512 before upload.

## First release only

Use **bootstrap** only for the first public `0.1.0` release. [Staging creates a public placeholder](https://docs.npmjs.com/staged-publishing/) immediately. The actual connector waits for separate npm approval.

1. An authorized npm maintainer creates a [one-day stage-only granular token](https://docs.npmjs.com/about-access-tokens/#about-stage-only-tokens). Select the `@supermacaw` package scope, **Read and write (stage only)**, no organization administration and no 2FA bypass. Other write operations can still be possible within the selected scope. Keep the lifetime short.
2. Add it directly to the protected [GitHub environment](https://github.com/heyalizaid/n8n-nodes-supermacaw/settings/environments) as `NPM_BOOTSTRAP_TOKEN`. Keep it out of repository files, workflow inputs, logs and messages.
3. Dispatch with **bootstrap** and review the build before authorizing the protected job. The job checks for a registry 404 and uses `npm stage publish` with provenance. A successful run means **pending npm approval**.
4. Immediately revoke the token and remove the environment secret. In npm account settings, open **Staged Packages**. Verify the scope, version, tag and SHASUM against the job output. Inspect the archive and provenance. Approve with 2FA only after matching the reviewed build. Reject discrepancies.
5. After a timeout or failure, check npm first. The registry may already contain a placeholder or pending version. Avoid repeated uploads or switching modes to get around a rejection. Investigate the pending item with an authorized maintainer.

## Subsequent releases

Use **trusted**, the default. In [package settings](https://www.npmjs.com/package/@supermacaw/n8n-nodes-supermacaw/access), configure [GitHub Actions trusted publishing](https://docs.npmjs.com/trusted-publishers/) for `heyalizaid/n8n-nodes-supermacaw`, filename `release.yml`, environment `npm`. Allow direct `npm publish` and leave dist-tag management disabled. Create the configuration within two days of its first use.

This path uses GitHub OIDC and publishes directly after GitHub environment approval. It has no token fallback. Confirm the exact release, integrity and provenance on npm after every publication. [n8n verification](https://docs.n8n.io/connect/create-nodes/deploy-your-node/submit-community-nodes/) requires a GitHub Actions release with provenance.
