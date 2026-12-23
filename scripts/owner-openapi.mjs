import { writeFileSync } from 'node:fs'
import {
  ownerRoutes,
  ownerId,
  ownerError,
  jsonSchema,
} from '../packages/validation/src/owner.ts'
const schema = (z) => {
  const value = jsonSchema(z)
  delete value.$schema
  return value
}
const json = (s) => ({ 'application/json': { schema: s } })
const id = schema(ownerId)
const paths = {}
const errors = {
  400: 'Invalid request',
  401: 'Missing or invalid bearer',
  403: 'Owner, verification or entitlement required',
  404: 'Hidden or missing',
  405: 'Unsupported method',
  409: 'Version, key or availability conflict',
  429: 'Rate limited',
  500: 'Response contract failure',
  503: 'Upstream unavailable',
}
for (const [operationId, r] of Object.entries(ownerRoutes)) {
  const path = '/api/v1/owner/' + r.path.replace(':id', '{id}')
  const parameters = []
  if (path.includes('{id}'))
    parameters.push({ name: 'id', in: 'path', required: true, schema: id })
  const input = schema(r.input)
  const write = r.method !== 'GET'
  if (write)
    parameters.push({
      name: 'Idempotency-Key',
      in: 'header',
      required: true,
      schema: id,
    })
  else
    for (const [name, s] of Object.entries(input.properties))
      parameters.push({ name, in: 'query', schema: s })
  const responses = Object.fromEntries(
    Object.entries(errors).map(([code, description]) => [
      code,
      { description, content: json({ $ref: '#/components/schemas/Error' }) },
    ]),
  )
  responses[r.method === 'POST' ? 201 : 200] = {
    description: 'Success',
    content: json({
      type: 'object',
      required: ['requestId', 'data'],
      properties: { requestId: id, data: schema(r.output) },
    }),
  }
  paths[path] ??= {}
  paths[path][r.method.toLowerCase()] = {
    operationId,
    parameters,
    ...(write ? { requestBody: { required: true, content: json(input) } } : {}),
    responses,
  }
}
const doc = {
  openapi: '3.1.0',
  info: {
    title: 'VetPulse verified owner API',
    version: '1.0.0',
    description:
      'Requires a confirmed OWNER and active verified scope. Tenant writes require a current term. Use original updatedAt values and a fresh UUID per mutation.',
  },
  servers: [
    {
      url: 'https://{project}.supabase.co/functions/v1',
      variables: { project: { default: 'project-ref' } },
    },
    { url: 'http://127.0.0.1:54321/functions/v1' },
  ],
  security: [{ session: [], apikey: [] }],
  components: {
    securitySchemes: {
      session: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      apikey: { type: 'apiKey', in: 'header', name: 'apikey' },
    },
    schemas: { Error: schema(ownerError) },
  },
  paths,
}
writeFileSync('docs/openapi.yaml', JSON.stringify(doc, null, 2) + '\n')
