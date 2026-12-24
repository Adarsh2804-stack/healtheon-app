/* Cody · Ask Cody: the shared full-page chat with Cody's agent (check notes, code the next one,
   pull from the EHR, show codes or why a note failed). */
import { AskPage } from '../components/chat/AskPage'
import { resetCodyAgent, runCodyAgent } from './agent'
import { CodyNav } from './CodyHome'

const SUGGESTIONS = [
  { title: 'Code the next note', hint: 'Check the oldest Pending note' },
  { title: 'Run the final check', hint: 'Finish CPT coding after Ari\'s approval' },
  { title: 'Send the next coded note to Clara', hint: 'Builds the CMS-1500 / 837P claim' },
  { title: 'Pull new notes from the EHR', hint: 'Bring in doctor notes' },
]

export default function AskCody() {
  return <AskPage teammate="cody" name="Cody" nav={<CodyNav />} suggestions={SUGGESTIONS} role="Medical Coder"
    intro="Tell me what to do with doctor notes (code, final check, e-sign, send to Clara) or ask a coding question. Type it or tap the mic and say it."
    agent={{ run: runCodyAgent, reset: resetCodyAgent }} />
}
