// Public read contract. Project explicitly so new service fields stay private by default.
import type { IDataObject } from 'n8n-workflow';

export type Directory = 'applications_list' | 'commissions_list' | 'partners_list';
export type Tool = Directory | 'whoami' | 'partners_get' | 'links_list';
export type Query = (tool: Tool, body: IDataObject) => Promise<IDataObject>;
export const origin = 'https://api.supermacaw.com/api/v1/tools/';
export const fields = {
	partners_list: ['id', 'name', 'membershipStatus', 'group', 'createdAt', 'reviewedAt', 'leads', 'orderCount'],
	applications_list: ['id', 'name', 'createdAt', 'reviewVersion', 'status'],
	commissions_list: ['id', 'partnerId', 'name', 'date', 'type', 'status', 'earned', 'currency'],
} as const;

export function problem(status: number): string {
	switch (status) {
		case 401: return 'The brand key expired or was revoked. Replace it in the connection.';
		case 403: return 'Check required read permissions, paid coverage and verified live tracking for this brand.';
		case 404: return 'No matching record for this brand. Confirm the partner is active.';
		case 422: return 'Check the partner ID, query and filters.';
		case 429: return 'Rate limit reached. Wait a minute before retrying and reduce the polling frequency.';
		default: return 'Could not read SuperMacaw. Check the connection and try again later.';
	}
}

export function project(source: IDataObject, keys: readonly string[]): IDataObject {
	const output: IDataObject = {};
	for (const key of keys) {
		const value = source[key];
		if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') output[key] = value;
	}
	return output;
}

export function validId(id: unknown): id is string {
	return typeof id === 'string' && /^[a-f0-9]{24}$/.test(id);
}

export async function directory(query: Query, tool: Directory, limit: number, filters: IDataObject = {}): Promise<IDataObject[]> {
	if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error('Use a limit between 1 and 100.');
	const rows = new Map<string, IDataObject>();
	for (let page = 1; page <= Math.ceil(limit / 10); page++) {
		const result = await query(tool, { ...filters, page });
		if (!Array.isArray(result.records) || typeof result.total !== 'number' || result.pageSize !== 10 || result.page !== page) {
			throw new Error('Unexpected directory response.');
		}
		for (const entry of result.records as IDataObject[]) {
			if (!entry || !validId(entry.id)) throw new Error('Missing record ID.');
			const row = project(entry, fields[tool]);
			// A reapplication keeps its membership ID. Each submitted revision is distinct.
			if (tool === 'applications_list') {
				row.applicationId = entry.id;
				row.id = entry.id + '-' + Number(entry.reviewVersion || 1);
			}
			if (!rows.has(String(row.id))) rows.set(String(row.id), row);
			if (rows.size === limit) break;
		}
		if (!result.records.length || page * 10 >= result.total || rows.size >= limit) break;
	}
	return [...rows.values()];
}

export async function referralLinks(query: Query, memberId: string): Promise<IDataObject> {
	if (!validId(memberId)) throw new Error('Enter the 24-character partner membership ID.');
	const {links, expiresAt} = await query('links_list', { memberId });
	if (expiresAt && (!Number.isFinite(Date.parse(String(expiresAt))) || Date.parse(String(expiresAt)) <= Date.now())) {
		throw new Error('This program’s links have expired. Ask the brand owner to review the expiry.');
	}
	if (!Array.isArray(links) || !links.length) throw new Error('No active links found.');
	return {
		id: memberId,
		...(expiresAt ? { expiresAt: String(expiresAt) } : {}),
		links: (links as IDataObject[]).map(link => {
			if (!link || typeof link.url !== 'string' || !/^https?:\/\//i.test(link.url)) throw new Error('Invalid referral URL.');
			return project(link, ['label', 'url', 'personalizedUrl', 'mobileAppId', 'ios', 'android']);
		}),
	};
}
