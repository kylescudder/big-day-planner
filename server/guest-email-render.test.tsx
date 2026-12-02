import { render } from '@react-email/render'
import { expect, test } from 'bun:test'
import type { ReactElement } from 'react'

import { EmailTemplate as MenuChoiceEmail } from '../src/components/templates/emails/menu-choice-template'
import { EmailTemplate as RsvpChoiceEmail } from '../src/components/templates/emails/rsvp-choice-template'
import { EmailTemplate as RsvpThanksEmail } from '../src/components/templates/emails/rsvp-thanks-template'
import { EmailTemplate as SongChoiceEmail } from '../src/components/templates/emails/song-choice-template'

// Guest-facing and couple-facing notification emails are rendered with
// @react-email/render before being handed to Resend. Pin the markup and text
// so a renderer upgrade cannot silently drop a guest's name or message.

const forename = 'Alice'

// React's SSR output splits adjacent text with <!-- --> comments; drop them so
// assertions match the rendered sentence rather than the markup between words.
const visibleText = (markup: string) => markup.replace(/<!--[\s\S]*?-->/g, '')

test('RSVP thank-you email renders the attending and declining messages', async () => {
  const attending = await render(
    <RsvpThanksEmail forename={forename} rsvpAnswer bride='Bea' groom='Gus' />
  )
  expect(attending).toContain('<!DOCTYPE html')
  expect(visibleText(attending)).toContain(
    'Hey Alice! Thank you for submitting your RSVP.'
  )
  expect(visibleText(attending)).toContain(
    'Bea and Gus are so excited to see you there!'
  )

  const declining = await render(
    <RsvpThanksEmail
      forename={forename}
      rsvpAnswer={false}
      bride='Bea'
      groom='Gus'
    />
  )
  expect(visibleText(declining)).toContain('We are really sorry')
  expect(visibleText(declining)).not.toContain('so excited to see you there')
})

test('RSVP and menu notification emails include the guest name and choices', async () => {
  const rsvp = await render(<RsvpChoiceEmail forename={forename} rsvpAnswer />)
  expect(visibleText(rsvp)).toContain('Alice')

  const menu = await render(
    <MenuChoiceEmail
      forename={forename}
      starter='Soup'
      main='Lamb'
      pudding='Tart'
      dietaryRequirements='Nut allergy'
    />
  )
  expect(visibleText(menu)).toContain('<!DOCTYPE html')
  expect(visibleText(menu)).toContain('Alice')
  expect(visibleText(menu)).toContain('Soup')
  expect(visibleText(menu)).toContain('Lamb')
  expect(visibleText(menu)).toContain('Tart')
  expect(visibleText(menu)).toContain('Nut allergy')
})

test('song choice email names the song and artist and survives plain-text rendering', async () => {
  const element: ReactElement = (
    <SongChoiceEmail forename={forename} song='Dancing Queen' artist='ABBA' />
  )
  const html = await render(element)
  expect(visibleText(html)).toContain(
    'Alice has just submitted Dancing Queen by ABBA as their song choice!'
  )

  const text = await render(element, { plainText: true })
  expect(visibleText(text)).toContain(
    'Alice has just submitted Dancing Queen by ABBA as their song choice!'
  )
})
