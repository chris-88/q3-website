import type { CostJob } from './costs'

/**
 * Links into the price calculator with a job chosen (`?job=`, as the guide posts use). The words
 * say "typically costs": the calculator shows a guide, never an estimate or a quote.
 */
const NOUN: Record<CostJob, string> = {
  bathroom: 'a bathroom',
  kitchen: 'a kitchen',
  extension: 'an extension',
  attic: 'an attic conversion',
  garage: 'a garage conversion',
  whole_home: 'a whole-home renovation',
  several_rooms: 'several rooms',
}

export const CALCULATOR_PATH = '/price-calculator/'

export function jobLink(job: CostJob): { href: string; text: string } {
  const verb = job === 'several_rooms' ? 'cost' : 'costs'
  return { href: `${CALCULATOR_PATH}?job=${job}`, text: `See what ${NOUN[job]} typically ${verb}` }
}

/** A project's booking type, as the calculator job it matches (none for a workplace). */
export function jobForProjectType(type: string | null | undefined): CostJob | null {
  return type === 'Kitchen' ? 'kitchen' : type === 'Bathroom' ? 'bathroom' : null
}
