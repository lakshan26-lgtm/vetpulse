import { observe } from '../_shared/observe.ts'
import { staff } from './handler.ts'
Deno.serve(
  observe('staff', (request) =>
    staff(
      request,
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    ),
  ),
)
