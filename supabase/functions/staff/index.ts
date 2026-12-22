import { staff } from './handler.ts'
Deno.serve((request) =>
  staff(
    request,
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  ),
)
