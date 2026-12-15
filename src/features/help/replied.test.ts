import { beforeEach, describe, expect, it } from 'vitest'
import type { MyRequest } from '../../api/types'
import { hasUnreadReply, markReplySeen } from './replied'

const req = (lastReplyAt: string): MyRequest =>
  ({ id: 't1', number: 'CLZ-1001', subject: 'Help', status: 'WAITING', createdAt: '2026-12-11T09:00:00Z', lastMessageAt: lastReplyAt, lastReplyAt }) as MyRequest

describe('a reply read or not', () => {
  beforeEach(() => localStorage.clear())

  it('a reply later in the same millisecond is still new (times compared as the backend writes them, not by Date.parse)', () => {
    markReplySeen('u1', 't1', '2026-12-11T10:00:00.120Z')
    expect(hasUnreadReply('u1', [req('2026-12-11T10:00:00.120456Z')])).toBe(true)
    markReplySeen('u1', 't1', '2026-12-11T10:00:00.120456Z')
    expect(hasUnreadReply('u1', [req('2026-12-11T10:00:00.120Z')])).toBe(false)
    expect(hasUnreadReply('u1', [req('2026-12-11T10:00:00.120456Z')])).toBe(false)
  })
})
