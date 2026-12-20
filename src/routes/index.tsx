import { createFileRoute } from '@tanstack/react-router'
import { trpc } from '@/lib/trpc'
import { HomePage } from '../views/HomePage'

export const Route = createFileRoute('/')({
  loader: () => trpc.home.query(),
  component: HomePage
})
