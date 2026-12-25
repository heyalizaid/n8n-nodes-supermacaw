import type { IDataObject, INodeExecutionData, INodeType, INodeTypeDescription, IPollFunctions } from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { directory } from './Records';
import { transport } from './Transport';

export class SuperMacawTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'SuperMacaw Trigger', name: 'superMacawTrigger',
		icon: { light: 'file:supermacaw.svg', dark: 'file:supermacaw.dark.svg' },
		group: ['trigger'], version: 1, subtitle: '={{$parameter["event"]}}',
		description: 'Watch pending applications or newly observed commission records',
		defaults: { name: 'SuperMacaw Trigger' },
		inputs: [], outputs: [NodeConnectionTypes.Main], polling: true,
		credentials: [{ name: 'superMacawApi', required: true }],
		properties: [{
			displayName: 'Trigger On', name: 'event', type: 'options', required: true, default: 'application',
			options: [
				{ name: 'New Commission', value: 'commission', description: 'A commission first appears, regardless of approval or payout status' },
				{ name: 'New Pending Application', value: 'application', description: 'A partner application or resubmission is awaiting review when polled' },
			],
		}],
	};

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const event = this.getNodeParameter('event') as string;
		const read = transport(this);
		const { programId } = await read('whoami', {});
		if (typeof programId !== 'string' || !programId) throw new NodeOperationError(this.getNode(), 'Check the selected brand.');
		const applications = event === 'application';
		const rows = applications ? await directory(read, 'applications_list', 100, { status: 'pending' })
			: await directory(read, 'commissions_list', 100);
		if (this.getMode() === 'manual') return rows.length ? [[{ json: rows[0] }]] : null;

		const state = this.getWorkflowStaticData('node');
		const key = programId + '/' + event;
		const known = state.key === key && Array.isArray(state.ids) ? state.ids as string[] : null;
		const time = (row: IDataObject) => Date.parse(String(applications ? row.createdAt : row.date));
		if (rows.some(row => !Number.isFinite(time(row)))) throw new NodeOperationError(this.getNode(), 'Invalid record date.');
		const floor = known ? Number(state.floor || 0) : 0;
		const seen = new Set(known);
		const fresh = known ? rows.filter(row => !seen.has(String(row.id)) && time(row) >= floor) : [];
		// Keep IDs only. An older pending item can resurface after a review frees a slot.
		state.key = key;
		state.ids = [...new Set([...rows.map(row => String(row.id)), ...seen])].slice(0, 500);
		state.floor = Math.max(floor, rows.length === 100 ? time(rows[rows.length - 1]) : 0);
		return fresh.length ? [fresh.reverse().map(json => ({ json }))] : null;
	}
}
