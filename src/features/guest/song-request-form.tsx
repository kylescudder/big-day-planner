import { Button } from '@/components/ui/button'
import {
  Form,
  FormField,
  FormItem,
  FormControl,
  FormMessage
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Espoused, type Guest } from '@/server/db/schema'
import { trpc } from '@/lib/trpc'
import { useState } from 'react'
import { useForm, type FieldValues } from 'react-hook-form'
import { SAVE_FAILED, SaveError } from './save-error'

export function SongRequestForm(props: { guest: Guest; espoused: Espoused }) {
  const [song, setSong] = useState<string>(props.guest.song)

  const form = useForm({
    defaultValues: {
      ...props.guest
    }
  })

  async function onSubmit(values: Guest) {
    const guest = {
      ...values,
      updatedAt: new Date()
    }
    try {
      await trpc.songChoice.mutate(guest)
    } catch {
      form.setError('root', { message: SAVE_FAILED })
      return
    }
    setSong(guest.song)
  }

  return song !== '' ? (
    <p className='pb-3'>
      Thanks for submitting your song request {props.guest.forename}, we will
      share the finished playlist with you once you have everyone&apos;s
      suggestions!
    </p>
  ) : (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)}>
        <div className='grid gap-4'>
          <p className='text-lg'>{props.guest.forename}</p>
          <FormField
            control={form.control}
            name='artist'
            render={({ field }: { field: FieldValues }) => (
              <FormItem>
                <FormControl>
                  <div className='items-center gap-4'>
                    <Input
                      {...field}
                      id='artist'
                      className='text-base'
                      placeholder='artist'
                      variant='default'
                    />
                  </div>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name='song'
            render={({ field }: { field: FieldValues }) => (
              <FormItem>
                <FormControl>
                  <div className='items-center gap-4'>
                    <Input
                      {...field}
                      id='song'
                      placeholder='song title'
                      className='text-base'
                      variant='default'
                    />
                  </div>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <SaveError message={form.formState.errors.root?.message} />
          <Button
            type='submit'
            size='xs'
            variant='songrequest'
            className='float-right ml-auto w-20'
          >
            <p>submit</p>
          </Button>
        </div>
      </form>
    </Form>
  )
}
