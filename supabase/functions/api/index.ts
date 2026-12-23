import { observe } from '../_shared/observe.ts'
import { ownerHandler } from './handler.ts'
Deno.serve(
  observe('api', (request) =>
    ownerHandler(
      request,
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    ),
  ),
)
