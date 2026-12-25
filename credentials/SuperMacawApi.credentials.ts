import type { IAuthenticateGeneric, ICredentialTestRequest, ICredentialType, INodeProperties } from 'n8n-workflow';
import { origin } from '../nodes/SuperMacaw/Records';

export class SuperMacawApi implements ICredentialType {
	name = 'superMacawApi';
	displayName = 'SuperMacaw API';
	icon = { light: 'file:../nodes/SuperMacaw/supermacaw.svg', dark: 'file:../nodes/SuperMacaw/supermacaw.dark.svg' } as const;
	documentationUrl = 'https://supermacaw.com/docs/api';
	properties: INodeProperties[] = [{
		displayName: 'Brand API Key', name: 'apiKey', type: 'string', typeOptions: { password: true },
		default: '', required: true,
		description: 'Create a key under Settings → Agent access for a live brand. Grant only the read permissions needed by this workflow.',
	}];
	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: { headers: { Authorization: '=Bearer {{$credentials.apiKey}}' } },
	};
	test: ICredentialTestRequest = {
		request: { method: 'POST', url: origin + 'whoami', body: {}, json: true, disableFollowRedirect: true },
	};
}
