import { QueryClient } from '@tanstack/react-query'
import { chatApi, chatKeys, type Chat, type ChatRequest } from '../../api/chat'
import { useSession } from '../../store/session'
import { forgetOutbox, openOutbox, queueMessage } from './outbox'

const request = (number: string, status: ChatRequest['status']): ChatRequest => ({ id: number, number, status, dueBy: null, resolvedAt: null, writingReopens: false })
const answer = (number: string, status: ChatRequest['status']) => ({
  outcome: 'STARTED' as const, request: request(number, status),
  message: { seq: 5, fromSupport: false, supportName: null, body: 'x', at: '2026-12-23T05:30:00Z', files: [], requestNumber: number, topic: null, visit: null, seen: false },
})
const words = { text: 'x', topic: null, visit: null, about: null, tellMe: null, files: [] }

// What the chat reads next puts it right; until then "We've got your message" would stand under the wrong one
describe('the request her next message goes to, right after sending', () => {
  let qc: QueryClient
  const now = () => qc.getQueryData<Chat>(chatKeys.messages('u1'))
  beforeEach(() => {
    useSession.setState({ status: 'signedIn' })
    qc = new QueryClient()
    qc.setQueryData<Chat>(chatKeys.messages('u1'), { messages: [], events: [], request: request('CLZ-1', 'OPEN'), hasOlder: false })
    openOutbox(qc, 'u1')
  })
  afterEach(() => {
    forgetOutbox()
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('isn’t "Tell me when one opens near me": that is a request of its own', async () => {
    vi.spyOn(chatApi, 'send').mockResolvedValue(answer('CLZ-2', 'WAITING'))
    queueMessage({ ...words, about: 'salons/tell-me', tellMe: { lat: 17.5, lng: 78.5 }, readyWords: true })
    await vi.waitFor(() => expect(now()?.messages).toHaveLength(1))
    expect(now()?.request?.number).toBe('CLZ-1')
  })

  it('is the one an ordinary message went to', async () => {
    vi.spyOn(chatApi, 'send').mockResolvedValue(answer('CLZ-2', 'OPEN'))
    queueMessage(words)
    await vi.waitFor(() => expect(now()?.request?.number).toBe('CLZ-2'))
  })
})
