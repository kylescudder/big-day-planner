import { createFileRoute, redirect } from '@tanstack/react-router'
import { trpc } from '@/lib/trpc'
import { GuestPage } from '../views/GuestPage'

export const Route = createFileRoute('/guest/$id')({
  loader: async ({ params }) => {
    const data = await trpc.guestPage.query({ id: params.id }).catch(() => null)
    const { details, espoused } = data ?? {}
    if (!data || !details || !espoused || data.guestData.length === 0) {
      throw redirect({ to: '/' })
    }
    return { ...data, details, espoused }
  },
  component: GuestPage
})
