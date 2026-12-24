/**
 * Zod schema for the grounded War Room chat (POST /api/ask).
 * Mirrors app/api/schemas/chat.py (a serialized chat_platform Answer).
 */
import { z } from 'zod'

export const zAskAnswer = z
  .object({
    teammate: z.string(),
    text: z.string(),
    citations: z.array(z.string()).default([]),
    strategy: z.string().default(''), // sql | semantic | hybrid
    intent: z.string().default(''),
    patient: z.string().nullable().optional(),
    abstained: z.boolean().default(false),
    fallback: z.boolean().default(false),
    llm_used: z.boolean().default(false),
    rows: z.array(z.record(z.string(), z.any())).default([]),
    chunks: z.array(z.record(z.string(), z.any())).default([]),
    sql_preview: z.string().default(''),
    // True when the turn asked WHICH entity was meant instead of answering. The reference
    // was ambiguous and the demo data refused to guess a patient — render it as a question.
    clarification: z.boolean().default(false),
    // Conversation-memory provenance: { thread_id, resolution, standalone_question,
    // active_patient, messages, degraded }. `standalone_question` is what actually got
    // planned, so it shows when an answer relied on inherited context.
    memory: z.record(z.string(), z.any()).default({}),
    inspector: z.record(z.string(), z.any()).default({}),
  })
  .passthrough()

export type AskAnswer = z.infer<typeof zAskAnswer>
