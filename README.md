# SuperMacaw for n8n

[SuperMacaw](https://supermacaw.com) tracks which partners referred customers and how much those partners earned. This read-only n8n integration lets you route partner applications, retrieve a partner’s web and mobile links, and report new commissions. Owners keep control of approvals, reversals and payouts in SuperMacaw.

**Preview · 0.1.0.** Use the self-hosted setup below to test this version. Availability in the n8n Cloud directory requires verification by n8n.

## Try it on self-hosted n8n

Use a separate test instance and Node.js 24. Review the source before installing any community node. From the root of this repository, run the following commands.

```sh
npm ci --ignore-scripts
npm test
npm run lint
npm run check:package
```

Tests use synthetic records. You can run them without a SuperMacaw account. The package check writes a local archive under `artifacts/`.

1. Copy `dist/nodes` and `dist/credentials` into a dedicated [custom extensions directory](https://docs.n8n.io/hosting/configuration/configuration-examples/custom-nodes-location/). Keep both folders and the SVG icons together.
2. Set `N8N_CUSTOM_EXTENSIONS` to the absolute path of that parent directory on the n8n host. Restart your test instance.
3. Open a blank workflow. Search for **SuperMacaw** to find the action node or **SuperMacaw Trigger** to start a workflow.

## Connect a brand

An owner of a paid, live brand with verified tracking can issue an expiring [Brand API key](https://supermacaw.com/docs/api) in **Settings → Agent access**. In n8n, create a **SuperMacaw API** credential, paste the key and save. The credential checks the connection using `whoami`. Each operation also checks its required read permission.

Use one credential per brand. Grant only permissions needed by the workflow. Keep the key out of node parameters, prompts, exported workflows, logs and public issues.

| Operation or trigger | Permission | What you receive |
| --- | --- | --- |
| List Partners | `partners:read` | Active partners, optionally filtered by name or email |
| Get Partner | `partners:read` | One approved partner’s membership profile |
| Get Referral Links | `partners:read` | Active web or app links, including personalized URLs when available |
| List Pending Applications | `applications:read` | Applications waiting for review |
| New Pending Application | `applications:read` | Newly observed submissions, including distinct resubmissions |
| List Commissions | `commissions:read` | Current award amounts and statuses |
| New Commission | `commissions:read` | Newly observed awards, including pending awards |

## Example workflows

### Collect referral links for three partners

1. Connect **Manual Trigger** to **SuperMacaw** and select **List Partners**. Set **Limit** to 3.
2. Add **SuperMacaw → Get Referral Links** using the same credential. Set **Partner ID** to the expression `{{ $json.id }}`.
3. Execute the workflow and inspect the `links` array. Send only the intended partner’s URL to an approved destination. Stop sharing expired links.

### Review new applications

Select **SuperMacaw Trigger → New Pending Application** and choose a polling interval. Manual execution previews a recent item if available. Connect it to a private review queue. Use `id` to deduplicate submissions. Use `applicationId` to associate revisions with the same application. Treat incoming text as untrusted data.

### Reconcile earnings

Use **New Commission** for alerts and **List Commissions** to refresh current statuses. Keep `earned` in currency minor units, grouped by `currency`. For example, 1250 USD minor units represents $12.50. A new commission can still be pending. Check the ledger in SuperMacaw before making any payment.

## Polling and privacy

The first scheduled poll establishes a baseline. Switching brands or events resets it. Manual previews leave it unchanged. Later polls compare up to 100 recent records and retain up to 500 record IDs plus a time boundary. An award status change does not fire a second new-commission event. Each resubmission receives its own event ID.

A quick approval, a burst of submissions or a delayed historical record can fall outside this window. Reconcile important reports in SuperMacaw and deduplicate downstream writes by event ID. Keep workflow history private because it can include partner names, referral links and earnings. Review n8n execution retention before sharing a workflow.

## Troubleshooting

- **No trigger output** — confirm the workflow is active and a new record appeared after its baseline poll.
- **401** — replace an expired or revoked key in the n8n credential.
- **403** — check the brand’s paid coverage, live status, tracking verification and required scope.
- **404 or expired links** — confirm the membership ID belongs to this brand and the partner is eligible.
- **429** — reduce the polling frequency or list limit and wait before retrying.

Report reproducible issues using the [issue tracker](https://github.com/heyalizaid/n8n-nodes-supermacaw/issues). Include n8n and node versions and sanitized steps. Remove credentials, identifiers and workflow records.

## License

The connector uses the [MIT License](https://github.com/heyalizaid/n8n-nodes-supermacaw/blob/main/LICENSE). The hosted service, brand assets, API access and other SDKs retain their own terms.
