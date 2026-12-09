'use client'

import { useEffect } from 'react'
import { chatStarted, chatStopped, type ChatRole } from '@/store/chat-slice'
import { useAppDispatch } from '@/store/hooks'

// Opens the chat's live connection for a patient or the front desk (see chatRealtimeSaga). When
// it leaves the page (signed out, or the session is gone), the connection closes
export function ChatConnection({ role }: { role: ChatRole }) {
  const dispatch = useAppDispatch()

  useEffect(() => {
    dispatch(chatStarted({ role }))
    return () => {
      dispatch(chatStopped())
    }
  }, [dispatch, role])

  return null
}
