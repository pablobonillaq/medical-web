import { CLINIC_TIME_ZONE } from '@/config/clinic'
import type { Locale } from '@/i18n/config'

// When a message was sent, at the clinic: "26 nov 2026, 9:40" or "Nov 26, 2026, 9:40 AM"
export const messageTime = (createdAt: string, locale: Locale) =>
  new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: CLINIC_TIME_ZONE,
  }).format(new Date(createdAt))
