import { createFileRoute, redirect } from '@tanstack/react-router'
import { trpc } from '@/lib/trpc'
import { GuestsPage } from '../views/GuestsPage'

export const Route = createFileRoute('/guests')({
  beforeLoad: async () => {
    if (!(await trpc.session.query()).userId)
      throw redirect({ to: '/auth/$path', params: { path: 'sign-in' } })
  },
  loader: () => trpc.guestsPage.query(),
  component: GuestsPage
})
