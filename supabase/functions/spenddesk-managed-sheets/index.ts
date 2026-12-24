import { handleIntegrations } from '../spenddesk-qa-integrations/handler.ts';

Deno.serve(request => handleIntegrations(request,'managed-sheets'));
