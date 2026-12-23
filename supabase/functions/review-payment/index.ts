import { observe } from '../_shared/observe.ts'
import { review } from './review.ts'

Deno.serve(
  observe('review-payment', (request) =>
    review(
      request,
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    ),
  ),
)
