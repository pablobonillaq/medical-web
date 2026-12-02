import { lang } from 'next/root-params'
import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import BookForPatientPage, { generateMetadata, instant } from './page'

// Outside a Next.js request: the language of the URL is set by hand
vi.mock('next/root-params', () => ({ lang: vi.fn(async () => 'es') }))

const page = () =>
  BookForPatientPage({
    params: Promise.resolve({ lang: 'es', id: 'patient-1' }),
    searchParams: Promise.resolve({}),
  })

describe('BookForPatientPage', () => {
  it('has its heading in the static shell and the steps streaming in', async () => {
    vi.mocked(lang).mockResolvedValue('en')
    const container = document.createElement('div')

    container.innerHTML = renderToStaticMarkup(await page())

    expect(container.querySelector('h1')?.textContent).toBe('Book an appointment')
    expect(container.querySelector('[aria-busy="true"]')?.textContent).toContain('Loading…')
  })

  it('writes the booking texts for the front desk: the appointment is the patient’s', async () => {
    vi.mocked(lang).mockResolvedValue('es')

    // The steps, inside <Suspense>, get the texts of the front desk
    const suspense = (await page()).props.children[1] as ReactElement<{
      children: ReactElement<{ labels: { booked: string; errors: { slotTaken: string } } }>
    }>
    const { labels } = suspense.props.children.props

    expect(labels.booked).toBe('Agendamos la cita.')
    expect(labels.errors.slotTaken).toMatch(/el paciente ya tiene una cita/)
  })

  it('names the page', async () => {
    vi.mocked(lang).mockResolvedValue('es')

    expect(await generateMetadata()).toEqual({ title: 'Agendar cita' })
  })

  it('opts out of the static shell check: its URL is only known at request time', () => {
    expect(instant).toBe(false)
  })
})
