import { expect, it } from 'vitest'
import { interceptors } from '../src'
import { RequestParams } from '../src/requestParams'
import { Response } from '../src/response'
import type { HttpResponse, InternalActiveVisit, Page } from '../src/types'

it('does not start applying a response cancelled while history drains', async () => {
  const params = new RequestParams({ onCancel: () => {} } as InternalActiveVisit)
  const page = { component: 'List', url: '/list', props: {} } as Page
  const result: HttpResponse = { status: 200, headers: { 'x-inertia': 'true' }, data: JSON.stringify(page) }
  const remove = interceptors.onVisitResponse(() => {
    throw new Error('Cancelled response reached the response interceptor')
  })
  try {
    const processing = Response.create(params, result, page).process()
    params.markAsCancelled({})
    await expect(processing).resolves.toBeUndefined()
  } finally {
    remove()
  }
})
