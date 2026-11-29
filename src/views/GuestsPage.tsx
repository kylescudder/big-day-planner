import { getRouteApi } from '@tanstack/react-router'
import { ThemeProvider } from 'next-themes'
import { Toaster } from '@/components/ui/sonner'
import Guests from '@/features/guests/guests'
import TopBar from '@/features/guests/top-bar'

const routeApi = getRouteApi('/guests')

export function GuestsPage() {
  const data = routeApi.useLoaderData()
  return (
    <ThemeProvider
      attribute='class'
      defaultTheme='system'
      enableSystem
      disableTransitionOnChange
    >
      <div>
        <TopBar authed={true} />
        <div className='flex items-center justify-center'>
          <div className='h-full w-full min-w-0 px-4 py-6 font-sans sm:p-8 md:max-w-7xl'>
            <div>
              <Guests {...data} />
            </div>
            <Toaster />
          </div>
        </div>
      </div>
    </ThemeProvider>
  )
}
