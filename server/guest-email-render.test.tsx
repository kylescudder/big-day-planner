import { render } from '@react-email/render'
import { expect, test } from 'bun:test'

import { EmailTemplate as MenuChoiceEmail } from '../src/components/templates/emails/menu-choice-template'
import { EmailTemplate as RsvpChoiceEmail } from '../src/components/templates/emails/rsvp-choice-template'
import { EmailTemplate as RsvpThanksEmail } from '../src/components/templates/emails/rsvp-thanks-template'
import { EmailTemplate as SongChoiceEmail } from '../src/components/templates/emails/song-choice-template'

// Guest-facing and couple-facing notification emails are rendered with
// @react-email/render before being handed to Resend. Pin the text so a
// renderer upgrade cannot silently drop a guest's name or message. Assertions
// use plain-text output, which carries the words without markup between them.

const forename = 'Alice'

test('RSVP thank-you email renders the attending and declining messages', async () => {
  const attending = await render(
    <RsvpThanksEmail forename={forename} rsvpAnswer bride='Bea' groom='Gus' />,
    { plainText: true }
  )
  expect(attending).toContain('Hey Alice! Thank you for submitting your RSVP.')
  // Plain text wraps long lines, so assert on the start of the sentence.
  expect(attending).toContain('Bea and Gus are so excited')

  const declining = await render(
    <RsvpThanksEmail
      forename={forename}
      rsvpAnswer={false}
      bride='Bea'
      groom='Gus'
    />,
    { plainText: true }
  )
  expect(declining).toContain('We are really sorry')
  expect(declining).not.toContain('so excited to see you there')
})

test('RSVP and menu notification emails include the guest name and choices', async () => {
  const rsvp = await render(
    <RsvpChoiceEmail forename={forename} rsvpAnswer />,
    { plainText: true }
  )
  expect(rsvp).toContain('Alice')

  const menu = await render(
    <MenuChoiceEmail
      forename={forename}
      starter='Soup'
      main='Lamb'
      pudding='Tart'
      dietaryRequirements='Nut allergy'
    />,
    { plainText: true }
  )
  expect(menu).toContain('Alice')
  expect(menu).toContain('Soup')
  expect(menu).toContain('Lamb')
  expect(menu).toContain('Tart')
  expect(menu).toContain('Nut allergy')
})

test('song choice email names the song and artist in HTML and plain text', async () => {
  const element = (
    <SongChoiceEmail forename={forename} song='Dancing Queen' artist='ABBA' />
  )
  const sentence =
    'Alice has just submitted Dancing Queen by ABBA as their song choice!'

  const html = await render(element)
  expect(html).toContain('<!DOCTYPE html')
  expect(html).toContain('Dancing Queen')
  expect(html).toContain('ABBA')

  const text = await render(element, { plainText: true })
  expect(text).toContain(sentence)
})
