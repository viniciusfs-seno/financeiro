import {handleMuse} from '../_shared/muse-api.ts';

// Public HTTPS bridge for the Muse assistant. Authentication is the person's integration key,
// not a Supabase JWT, so verify_jwt is off for this function in supabase/config.toml.
Deno.serve({hostname: Deno.env.get('FINANCEIRO_EDGE_BIND') ?? '0.0.0.0'}, request => handleMuse(request, {
  url: Deno.env.get('SUPABASE_URL') ?? '',
  serviceKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
}));
