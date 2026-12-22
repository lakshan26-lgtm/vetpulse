import { review } from './review.ts'

Deno.serve((request) =>
  review(
    request,
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  ),
)
