import { z } from 'zod'

export const zUser = z.object({
  id: z.number(),
  email: z.string().email(),
  full_name: z.string().nullable().optional(),
  created_at: z.string(),
})

export const zAuthResponse = z.object({
  access_token: z.string(),
  token_type: z.string(),
  user: zUser,
})

export type User = z.infer<typeof zUser>
export type AuthResponse = z.infer<typeof zAuthResponse>
