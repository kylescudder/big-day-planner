/// <reference types="vite/client" />
import { createRootRoute } from '@tanstack/react-router'
import '@/styles/globals.css'
import { NotFoundPage } from '../views/NotFoundPage'
import { RootComponent, RootDocument } from '../views/RootLayout'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Big Day Planner' },
      { name: 'description', content: 'Plan your big day!' }
    ],
    links: [{ rel: 'icon', href: '/favicon.ico', sizes: 'any' }]
  }),
  component: RootComponent,
  shellComponent: RootDocument,
  notFoundComponent: NotFoundPage
})
