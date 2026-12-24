/* EVA · Ask Eva: the shared full-page chat with Eva's agent, which does the receptionist's work
   from chat (check eligibility, look up, move, delete…). */
import { AskPage } from '../components/chat/AskPage'
import { resetAgent, runAgent } from './agent'
import { EvaNav } from './EvaNav'

const SUGGESTIONS = [
  { title: 'Check eligibility for Grace Harlow tomorrow for chest pain', hint: 'Add the visit and check the coverage' },
  { title: 'New patient, SSN 623-11-8490', hint: 'Find a walk-in and their coverage by SSN' },
  { title: 'Check eligibility for EVA-1053', hint: 'Send the 270 and read the 271' },
  { title: 'Show rejected checks', hint: 'Expired, exhausted or not eligible' },
]

export default function AskEva() {
  return <AskPage teammate="eva" name="Eva" nav={<EvaNav />} suggestions={SUGGESTIONS} role="Receptionist"
    agent={{ run: runAgent, reset: resetAgent }} />
}
