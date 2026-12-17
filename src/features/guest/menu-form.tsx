import { Button } from '@/components/ui/button'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  Form,
  FormField,
  FormItem,
  FormControl,
  FormMessage,
  FormLabel
} from '@/components/ui/form'
import {
  type Pudding,
  type Main,
  type Starter,
  type Guest,
  Espoused
} from '@/server/db/schema'
import { trpc } from '@/lib/trpc'
import { useState } from 'react'
import { FieldValues, useForm } from 'react-hook-form'
import { Textarea } from '@/components/ui/textarea'
import LoadingPage from '@/components/ui/loading/loading-page'
import { SAVE_FAILED, SaveError } from './save-error'

// Form fields are named by each guest's position in the whole party, so
// guests who are not coming keep their place and are skipped.
const attending = (guest: Pick<Guest, 'rsvp' | 'rsvpAnswer'>) =>
  guest.rsvp === true && guest.rsvpAnswer === true

export function MenuForm(props: {
  guestData: Guest[]
  starters: Starter[]
  mains: Main[]
  puddings: Pudding[]
  espoused: Espoused
}) {
  const [allMenuChosen, setAllMenuChosen] = useState<boolean>(
    props.guestData
      .filter((guest) => guest.rsvp === true && guest.rsvpAnswer === true)
      .every((guest) => {
        const hasStarter = props.starters.length > 0 ? guest.starterId : true
        const hasMain = props.mains.length > 0 ? guest.mainId : true
        const hasPudding = props.puddings.length > 0 ? guest.puddingId : true

        return hasStarter && hasMain && hasPudding
      })
  )
  const [loading, setLoading] = useState<boolean>(false)

  const form = useForm({
    defaultValues: {
      ...props.guestData
    }
  })

  async function onSubmit(guests: Guest[]) {
    setLoading(true)
    try {
      for (const [_, value] of Object.entries(guests)) {
        // Only guests who are coming choose a meal.
        if (!attending(value)) continue
        await trpc.menuChoice.mutate(value)
      }
    } catch {
      form.setError('root', { message: SAVE_FAILED })
      setLoading(false)
      return
    }
    setAllMenuChosen(true)
    setLoading(false)
  }

  return (
    <>
      {loading && <LoadingPage />}
      {allMenuChosen ? (
        <p className='py-2'>thanks for submitting your menu choice</p>
      ) : (
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)}>
            <div className='grid gap-4'>
              {props.guestData.map((guest, index) =>
                !attending(guest) ? null : (
                  <div key={guest.id} className='pt-4 text-lg'>
                    <p className='text-lg'>{guest.forename.toLowerCase()}</p>
                    {props.starters.length > 0 && (
                      <article className='pt-4'>
                        <p className='text-secondary'>starter</p>
                        <FormField
                          control={form.control}
                          name={`${index}.starterId`}
                          render={({ field }) => (
                            <FormItem className='space-y-3'>
                              <FormControl>
                                <RadioGroup
                                  onValueChange={field.onChange}
                                  defaultValue={field.value ?? ''}
                                  className='flex flex-col space-y-1'
                                >
                                  {props.starters.map((starter, index) => (
                                    <div key={index}>
                                      <FormItem className='flex items-center justify-between space-y-0 space-x-3'>
                                        <FormLabel className='font-normal'>
                                          {starter.text}
                                        </FormLabel>
                                        <FormControl>
                                          <RadioGroupItem
                                            value={starter.id}
                                            className='border-2 border-black'
                                          />
                                        </FormControl>
                                      </FormItem>
                                      {index !== props.starters.length - 1 && (
                                        <p>or</p>
                                      )}
                                    </div>
                                  ))}
                                </RadioGroup>
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </article>
                    )}
                    {props.mains.length > 0 && (
                      <article className='pt-4'>
                        <p className='text-secondary'>main</p>
                        <FormField
                          control={form.control}
                          name={`${index}.mainId`}
                          render={({ field }) => (
                            <FormItem className='space-y-3'>
                              <FormControl>
                                <RadioGroup
                                  onValueChange={field.onChange}
                                  defaultValue={field.value ?? ''}
                                  className='flex flex-col space-y-1'
                                >
                                  {props.mains.map((main, index) => (
                                    <div key={index}>
                                      <FormItem
                                        key={index}
                                        className='flex items-center justify-between space-y-0 space-x-3'
                                      >
                                        <FormLabel className='font-normal'>
                                          {main.text}
                                        </FormLabel>
                                        <FormControl>
                                          <RadioGroupItem
                                            value={main.id}
                                            className='border-2 border-black'
                                          />
                                        </FormControl>
                                      </FormItem>
                                      {index !== props.mains.length - 1 && (
                                        <p>or</p>
                                      )}
                                    </div>
                                  ))}
                                </RadioGroup>
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </article>
                    )}
                    {props.puddings.length > 0 && (
                      <article className='pt-4'>
                        <p className='text-secondary'>pudding</p>
                        <FormField
                          control={form.control}
                          name={`${index}.puddingId`}
                          render={({ field }) => (
                            <FormItem className='space-y-3'>
                              <FormControl>
                                <RadioGroup
                                  onValueChange={field.onChange}
                                  defaultValue={field.value ?? ''}
                                  className='flex flex-col space-y-1'
                                >
                                  {props.puddings.map((pudding, index) => (
                                    <div key={index}>
                                      <FormItem
                                        key={index}
                                        className='flex items-center justify-between space-y-0 space-x-3'
                                      >
                                        <FormLabel className='font-normal'>
                                          {pudding.text}
                                        </FormLabel>
                                        <FormControl>
                                          <RadioGroupItem
                                            value={pudding.id}
                                            className='border-2 border-black'
                                          />
                                        </FormControl>
                                      </FormItem>
                                      {index !== props.puddings.length - 1 && (
                                        <p>or</p>
                                      )}
                                    </div>
                                  ))}
                                </RadioGroup>
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </article>
                    )}
                    <FormField
                      control={form.control}
                      name={`${index}.dietaryRequirements`}
                      render={({ field }: { field: FieldValues }) => (
                        <FormItem className='pt-4'>
                          <FormLabel
                            htmlFor='dietaryRequirements'
                            className='text-secondary'
                          >
                            dietary requirements
                          </FormLabel>
                          <FormControl>
                            <div className='items-center gap-4'>
                              <Textarea
                                {...field}
                                id='dietaryRequirements'
                                className='text-base'
                                variant='ghost'
                              />
                            </div>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                )
              )}
              <SaveError message={form.formState.errors.root?.message} />
              <Button
                type='submit'
                size='xs'
                variant='menu'
                className='float-right ml-auto w-20'
              >
                <p>submit</p>
              </Button>
            </div>
          </form>
        </Form>
      )}
    </>
  )
}
