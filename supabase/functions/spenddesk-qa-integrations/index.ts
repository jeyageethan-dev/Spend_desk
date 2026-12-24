import { handleIntegrations } from './handler.ts';

Deno.serve(request => handleIntegrations(request,'qa'));
