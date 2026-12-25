import type { IExecuteFunctions, INodeExecutionData, INodeType, INodeTypeDescription } from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { directory, referralLinks, validId, fields, project } from './Records';
import { transport } from './Transport';

export class SuperMacaw implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'SuperMacaw', name: 'superMacaw', usableAsTool: true,
		icon: { light: 'file:supermacaw.svg', dark: 'file:supermacaw.dark.svg' },
		group: ['transform'], version: 1, subtitle: '={{$parameter["operation"]}}',
		description: 'Read partner applications, commissions and referral links',
		defaults: { name: 'SuperMacaw' },
		inputs: [NodeConnectionTypes.Main], outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'superMacawApi', required: true }],
		properties: [
			{
				displayName: 'Operation', name: 'operation', type: 'options', noDataExpression: true,
				options: [
					{ name: 'Get Partner', value: 'partner', action: 'Get a partner', description: 'Look up one approved partner by membership ID' },
					{ name: 'Get Referral Links', value: 'links', action: 'Get referral links', description: 'Get web and app links for an active partner' },
					{ name: 'List Commissions', value: 'commissions', action: 'List commissions', description: 'Read current amounts in currency minor units' },
					{ name: 'List Partners', value: 'partners', action: 'List partners', description: 'Search active partners by name or email' },
					{ name: 'List Pending Applications', value: 'applications', action: 'List pending applications', description: 'Get partner applications awaiting owner review' },
				], default: 'partners',
			},
			{
				displayName: 'Partner ID', name: 'memberId', type: 'string', required: true, default: '',
				description: 'Membership ID from List Partners or a commission’s partnerId',
				displayOptions: { show: { operation: ['partner', 'links'] } },
			},
			{
				displayName: 'Additional Options', name: 'options', type: 'collection', default: {},
				placeholder: 'Add Option',
				displayOptions: { show: { operation: ['partners'] } },
				options: [{
					displayName: 'Search', name: 'q', type: 'string', default: '', placeholder: 'e.g. Taylor',
					description: 'Filter active partners by name or email',
				}],
			},
			{
				displayName: 'Limit', name: 'limit', type: 'number', default: 50, typeOptions: { minValue: 1, maxValue: 100 },
				description: 'Max number of results to return',
				displayOptions: { show: { operation: ['partners', 'applications', 'commissions'] } },
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const inputs = this.getInputData();
		const out: INodeExecutionData[] = [];
		const read = transport(this);
		for (let i = 0; i < inputs.length; i++) {
			try {
				const operation = this.getNodeParameter('operation', i);
				if (operation === 'partner' || operation === 'links') {
					const memberId = String(this.getNodeParameter('memberId', i)).trim();
					if (!validId(memberId)) throw new NodeOperationError(this.getNode(), 'Use the 24-character membership ID from List Partners.');
					const json = operation === 'links'
						? await referralLinks(read, memberId)
						: project(await read('partners_get', { memberId }), fields.partners_list);
					out.push({ json, pairedItem: { item: i } });
				} else {
					const limit = Number(this.getNodeParameter('limit', i));
					const options = operation === 'partners' ? this.getNodeParameter('options', i, {}) as { q?: string } : {};
					const q = String(options.q ?? '').trim();
					if (q.length > 100) throw new NodeOperationError(this.getNode(), 'Search text must be 100 characters or fewer.');
					const rows = operation === 'applications' ? await directory(read, 'applications_list', limit, { status: 'pending' })
						: operation === 'commissions' ? await directory(read, 'commissions_list', limit)
						: await directory(read, 'partners_list', limit, q ? { q } : {});
					for (const json of rows) out.push({ json, pairedItem: { item: i } });
				}
			} catch (error) {
				const message = error instanceof Error ? error.message : 'Could not read this item.';
				if (!this.continueOnFail()) throw new NodeOperationError(this.getNode(), message, { itemIndex: i });
				out.push({ json: { error: message }, pairedItem: { item: i } });
			}
		}
		return [out];
	}
}
