import type { IExecuteFunctions, IPollFunctions } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { origin, problem, type Query } from './Records';

export function transport(ctx: IExecuteFunctions | IPollFunctions): Query {
	return async (tool, body) => {
		try {
			return await ctx.helpers.httpRequestWithAuthentication.call(ctx, 'superMacawApi', {
				method: 'POST', url: origin + tool, body, json: true, disableFollowRedirect: true, timeout: 10000,
			});
		} catch (error) {
			const e = error as { httpCode?: number; statusCode?: number; response?: { status?: number } };
			throw new NodeOperationError(ctx.getNode(), problem(Number(e?.httpCode ?? e?.statusCode ?? e?.response?.status)));
		}
	};
}
