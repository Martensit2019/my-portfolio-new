import { defineEventHandler, getRouterParam, type H3Event } from 'h3'
import { z } from 'zod'
import { httpError, privateHeaders } from './http'
import { requireAdmin } from './admin-auth'
import { ServiceError } from './errors'
export function routeId(event: H3Event, key = 'id') {
  const id = getRouterParam(event, key)
  if (!z.uuid().safeParse(id).success) throw new ServiceError(422, 'INVALID_ID', 'Некорректный идентификатор.')
  return id!
}
export function adminRoute<T>(handler: (event: H3Event) => Promise<T>) {
  return defineEventHandler(async event => {
    privateHeaders(event)
    try {
      // Protect the handler independently of the spelling/encoding used by the router.
      event.context.admin ||= await requireAdmin(event)
      return await handler(event)
    } catch (error) { httpError(error) }
  })
}
