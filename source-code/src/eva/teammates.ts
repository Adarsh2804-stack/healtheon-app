/* EVA's linked teammates: the patient's doctor notes in Cody and prior-auth requests in Ari. */
import type { TeammateLink } from '../cody/coding'
import type { Appointment } from './frontdesk'
import { linksFor } from '../pipeline/links'

export function evaTeammates(a: Pick<Appointment, 'id'>): TeammateLink[] {
  // only what this visit has really reached: a draft or a failed check has no other teammates yet
  return linksFor('eva', a.id)
}
