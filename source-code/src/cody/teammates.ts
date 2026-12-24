/* The other teammates working on a Cody record. Kept out of coding.ts on purpose: the links read Ari, Clara,
   Remy and Victor, which all read coding.ts, so importing them there would load the stores in a circle. */
import type { NoteRecord, TeammateLink } from './coding'
import { linksFor } from '../pipeline/links'

export function teammatesOf(r: NoteRecord): TeammateLink[] {
  return linksFor('cody', r.id)
}
