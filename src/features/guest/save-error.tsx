/** Shown when a guest's answer could not be saved, so they can try again. */
export const SAVE_FAILED = "sorry, that didn't save. please try again."

export function SaveError({ message }: { message?: string }) {
  if (!message) return null
  return (
    <p role='alert' className='text-destructive pt-4 text-base font-medium'>
      {message}
    </p>
  )
}
