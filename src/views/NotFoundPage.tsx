import { Link } from '@tanstack/react-router'
import { plannerHome } from '@/lib/auth/safe-path'

// Guests and the couple both land here from a mistyped or outdated address,
// so each gets their own way back.
export function NotFoundPage() {
  return (
    <div className='bg-pink min-h-screen px-4 py-8 sm:px-8'>
      <header className='mx-auto flex max-w-sm items-center justify-center'>
        <Link to='/' aria-label='Big Day Planner home'>
          <img alt='' src='/logo.svg' height={56} width={122} />
        </Link>
      </header>
      <div className='mx-auto mt-8 flex w-full max-w-sm flex-col items-center gap-4 text-center sm:mt-12'>
        <h1 className='text-primary text-3xl'>This page doesn’t exist.</h1>
        <p className='text-foreground/80 font-sans text-sm'>
          Here to RSVP?{' '}
          <Link to='/' className='text-primary underline underline-offset-4'>
            Enter your invitation code
          </Link>
        </p>
        <p className='text-foreground/80 font-sans text-sm'>
          Planning the day?{' '}
          <Link
            to={plannerHome}
            className='text-primary underline underline-offset-4'
          >
            Go to your guest list
          </Link>
        </p>
      </div>
    </div>
  )
}
