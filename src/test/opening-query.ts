import { expect, vi, type MockInstance } from 'vitest'
import { act } from '@testing-library/react'
import type { queryLogs } from '../api/logs'

/*
Opening Query Logs with a logging app runs the query once by itself (deviation 58).
A test about a later step waits for that query to land, then forgets it, so its
counts and `mock.calls` are about the step it tests. The opening query must get an
immediate answer: a deferred one would be awaited here for ever.
*/
export async function afterOpeningQuery(spy: MockInstance<typeof queryLogs>) {
  await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(1))
  await act(async () => {
    await spy.mock.results[0]?.value
  })
  spy.mockClear()
}
