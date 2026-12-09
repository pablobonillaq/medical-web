'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { selectChatUpdates } from '@/store/chat-slice'
import { useAppSelector } from '@/store/hooks'

// Reads the page again when something changed in the chat live (a new message, a conversation
// read, closed or reopened), so a list read on the server, like the inbox, stays current
export function ChatUpdatesRefresher() {
  const router = useRouter()
  const updates = useAppSelector(selectChatUpdates)
  // The changes already shown: the page was read with them
  const shown = useRef(updates)

  useEffect(() => {
    if (updates === shown.current) return
    shown.current = updates
    router.refresh()
  }, [updates, router])

  return null
}
