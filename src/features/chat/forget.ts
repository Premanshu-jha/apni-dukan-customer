import { forgetChatDrafts } from './draft'
import { forgetOutbox } from './outbox'

/** Signed out, here or in another tab, or the session ended: on a shared phone the next person mustn't find any of it. */
export function forgetChat() {
  forgetOutbox()
  forgetChatDrafts()
}
