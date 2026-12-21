import type { Route } from '@playwright/test'

/** A file on a message, as the backend shows it (TicketService.MessageFile). */
export interface ShownFile {
  id: string
  contentType: string
  sizeBytes: number
  name: string | null
  url: string | null
  downloadUrl?: string | null
  removed: boolean
  /** A voice message only. */
  durationSeconds?: number
}

const AUDIO: Record<string, string> = { 'audio/webm': 'weba', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/aac': 'aac' }
const AUDIO_BY_EXT = Object.fromEntries(Object.entries(AUDIO).map(([type, ext]) => [ext, type]))

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')

/**
 * Support files as the backend handles them (TicketFileService, TicketService.attach): a photo or PDF posted here, a
 * video PUT to a one-time link on the fake R2 then completed; sent with a message by id, once, by whoever sent it up.
 */
export class TicketFilesMock {
  files = new Map<string, { owner: string; contentType: string; sizeBytes: number; name: string | null; sent: boolean; durationSeconds?: number }>()
  /** How many more files this person may send up today (30 a day; past it 429 TOO_MANY_UPLOADS); null: not counted. */
  uploadsLeft: number | null = null
  /** Their storage is full (409 FILES_FULL on every upload). */
  full = false
  /** How long a recorded voice message plays (the backend reads it from the file); over 180 is refused. */
  voiceSeconds = 8
  /** What the backend reads from the next voice file instead of its real type (a test of a wrong type). */
  voiceType: string | null = null
  videos = new Map<string, { owner: string; contentType: string; sizeBytes: number; put: boolean }>()
  /** The next upload of a photo or PDF fails with this, once. */
  failNext: { status: number; code: string; message: string } | null = null
  /** The next video PUT is held this long (to see the progress). */
  putDelayMs = 0
  private n = 0

  constructor(
    private readonly api: string,
    private readonly media: string,
  ) {}

  /** Answers the support-file calls (and serves their media); false for anything else. */
  async handle(route: Route, url: URL, method: string, userId: string, cors: Record<string, string>): Promise<boolean> {
    const p = url.pathname.replace('/api/v1', '')
    const json = async (status: number, body: unknown) => {
      await route.fulfill({ status, headers: { ...cors, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      return true
    }
    if (url.origin === this.media && (p.startsWith('/ticket-media/'))) {
      const video = p.endsWith('.mp4')
      const audio = AUDIO_BY_EXT[p.split('?')[0].split('.').pop() ?? '']
      await route.fulfill({ status: 200, headers: { ...cors, 'Content-Type': audio ?? (video ? 'video/mp4' : p.endsWith('.pdf') ? 'application/pdf' : 'image/png') }, body: video || audio ? Buffer.alloc(0) : PNG })
      return true
    }
    if (url.origin !== this.api) return false
    if (method === 'POST' && (p === '/files/ticket' || p === '/files/ticket/voice' || p === '/files/ticket/videos')) {
      if (this.full) return json(409, { code: 'FILES_FULL', message: 'Your files are using all the space we can keep. Ask us to clear some.' })
      if (this.uploadsLeft !== null) {
        if (this.uploadsLeft <= 0) return json(429, { code: 'TOO_MANY_UPLOADS', message: "You've sent many files today. Try again tomorrow." })
        this.uploadsLeft -= 1
      }
    }
    if (p === '/files/ticket/voice' && method === 'POST') {
      const raw = route.request().postDataBuffer()
      const text = raw?.toString('latin1') ?? ''
      const type = this.voiceType ?? /Content-Type: (audio\/[a-z0-9]+)/i.exec(text)?.[1]?.toLowerCase() ?? 'application/octet-stream'
      const size = Math.max(0, (raw?.length ?? 0) - 200)
      if (size === 0) return json(400, { code: 'EMPTY_FILE', message: 'The recording is empty.' })
      if (!AUDIO[type]) return json(400, { code: 'UNSUPPORTED_FILE_TYPE', message: 'A voice message must be a recording from the phone.' })
      if (size > 5 * 1024 * 1024) return json(413, { code: 'FILE_TOO_LARGE', message: 'A voice message can be at most 5 MB.' })
      if (this.voiceSeconds > 180) return json(413, { code: 'VOICE_TOO_LONG', message: 'A voice message can be at most 3 minutes.' })
      const id = `tf${++this.n}`
      const name = /filename="([^"]*)"/.exec(text)?.[1] ?? null
      this.files.set(id, { owner: userId, contentType: type, sizeBytes: size, name, sent: false, durationSeconds: this.voiceSeconds })
      return json(201, { id, contentType: type, sizeBytes: size, name, durationSeconds: this.voiceSeconds })
    }
    if (p === '/files/ticket' && method === 'POST') {
      if (this.failNext) {
        const f = this.failNext
        this.failNext = null
        return json(f.status, { code: f.code, message: f.message })
      }
      const raw = route.request().postDataBuffer()?.toString('latin1') ?? ''
      const pdf = raw.includes('%PDF-') || /filename="[^"]*\.pdf"/i.test(raw)
      // As the backend: a JPEG/PNG photo (by its bytes) or a PDF is shown, anything else only downloaded
      const photo = raw.includes('\xff\xd8\xff') || raw.includes('\x89PNG')
      const name = /filename="([^"]*)"/.exec(raw)?.[1] ?? null
      const id = `tf${++this.n}`
      const f = { owner: userId, contentType: pdf ? 'application/pdf' : photo ? 'image/jpeg' : 'application/octet-stream', sizeBytes: Math.max(1000, raw.length), name, sent: false }
      this.files.set(id, f)
      return json(201, { id, contentType: f.contentType, sizeBytes: f.sizeBytes, name })
    }
    if (p === '/files/ticket/videos' && method === 'POST') {
      const body = JSON.parse(route.request().postData() ?? '{}') as { sizeBytes: number; contentType: string }
      if (!['video/mp4', 'video/quicktime', 'video/webm'].includes(body.contentType)) return json(400, { code: 'UNSUPPORTED_FILE_TYPE', message: 'The video must be MP4, MOV or WebM' })
      if (body.sizeBytes > 100 * 1024 * 1024) return json(413, { code: 'FILE_TOO_LARGE', message: 'A video can be at most 100 MB (about 2 minutes). Send a shorter one.' })
      const id = `tv${++this.n}`
      this.videos.set(id, { owner: userId, contentType: body.contentType, sizeBytes: body.sizeBytes, put: false })
      return json(201, { uploadId: id, uploadUrl: `${this.api}/__r2t/${id}.mp4?X-Amz-Signature=fake`, contentType: body.contentType, sizeBytes: body.sizeBytes, expiresAt: new Date(Date.now() + 900_000).toISOString(), expiresInSeconds: 900 })
    }
    if (p.startsWith('/__r2t/')) {
      if (method === 'OPTIONS') {
        await route.fulfill({ status: 204, headers: cors })
        return true
      }
      const id = p.split('/').pop()!.split('.')[0]
      const v = this.videos.get(id)
      if (method !== 'PUT' || !v) {
        await route.fulfill({ status: 403, headers: cors, body: '<Error>SignatureDoesNotMatch</Error>' })
        return true
      }
      if (this.putDelayMs) await new Promise((r) => setTimeout(r, this.putDelayMs))
      v.put = true
      await route.fulfill({ status: 200, headers: { ...cors, ETag: '"r2"' }, body: '' })
      return true
    }
    const done = p.match(/^\/files\/ticket\/videos\/([^/]+)\/complete$/)
    if (done && method === 'POST') {
      const v = this.videos.get(done[1])
      if (!v || v.owner !== userId) return json(404, { code: 'UPLOAD_NOT_FOUND', message: 'No such upload' })
      if (!v.put) return json(409, { code: 'UPLOAD_NOT_FINISHED', message: "The video hasn't arrived yet. Add it again." })
      const id = `tf${++this.n}`
      this.files.set(id, { owner: userId, contentType: v.contentType, sizeBytes: v.sizeBytes, name: null, sent: false })
      return json(200, { id, contentType: v.contentType, sizeBytes: v.sizeBytes, name: null })
    }
    return false
  }

  /** The files a message comes with (TicketService.attach): theirs, not sent before; else the error to answer. */
  take(ids: unknown, owner: string): ShownFile[] | { status: number; code: string; message: string } {
    const list = Array.isArray(ids) ? (ids as string[]) : []
    if (list.length > 5 || new Set(list).size !== list.length) return { status: 400, code: 'VALIDATION_FAILED', message: 'Some fields are not valid' }
    for (const id of list) {
      const f = this.files.get(id)
      if (!f || f.owner !== owner) return { status: 400, code: 'FILE_NOT_FOUND', message: 'A file you added is no longer there. Add it again.' }
      if (f.sent) return { status: 409, code: 'FILE_ALREADY_SENT', message: `"${f.name ?? 'A file'}" was sent already. Remove it and add it again to send it once more.` }
    }
    return list.map((id) => {
      const f = this.files.get(id)!
      f.sent = true
      const ext = AUDIO[f.contentType] ?? (f.contentType.startsWith('video/') ? 'mp4' : f.contentType === 'application/pdf' ? 'pdf' : f.contentType === 'application/octet-stream' ? 'bin' : 'png')
      const download = `${this.media}/ticket-media/${id}.${ext}?download=1`
      return { id, contentType: f.contentType, sizeBytes: f.sizeBytes, name: f.name, url: ext === 'bin' ? download : `${this.media}/ticket-media/${id}.${ext}`, downloadUrl: download, removed: false, ...(f.durationSeconds !== undefined ? { durationSeconds: f.durationSeconds } : {}) }
    })
  }
}
