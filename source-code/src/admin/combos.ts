/* One role and one demo user for every combination of the six AI teammates (63 in all). These are created roles,
   not default ones: "Reset to default" never touches them, and their permissions can be changed like any other. */
import { TEAMMATE_LABEL, TEAMMATE_MODULE, type AppUser, type DashboardConfig, type PermMatrix, type Role, type TeammateId } from './data'

const TEAM = Object.keys(TEAMMATE_MODULE) as TeammateId[]

/** Every non-empty combination: singles first, then pairs, and so on up to all six. */
export const COMBOS: TeammateId[][] = (() => {
  const pick = (size: number, from: number): TeammateId[][] =>
    size === 0 ? [[]] : TEAM.slice(from).flatMap((t, i) => pick(size - 1, from + i + 1).map((rest) => [t, ...rest]))
  return TEAM.flatMap((_, i) => pick(i + 1, 0))
})()

const NAMES = ('Amelia Shaw,Caleb Nguyen,Farah Siddiqui,Owen Blake,Priyanka Nair,Mateo Cruz,Ivy Chen,Jonas Weber,Leila Haddad,Trevor Mills,'
  + 'Anika Rao,Felix Grant,Chloe Barnes,Dmitri Volkov,Naomi Ellis,Rafael Santos,Tessa Morgan,Kwame Mensah,Elena Rossi,Simon Clarke,'
  + 'Yara Khalil,Gavin Reed,Mei Tanaka,Lucas Ferreira,Bianca Hughes,Arjun Mehta,Sadie Turner,Hugo Laurent,Imani Brooks,Patrick Doyle,'
  + 'Zara Ahmed,Colin Foster,Rosa Delgado,Nathan Price,Freya Lind,Omar Farouk,Julia Novak,Derek Hall,Keiko Mori,Adrian Popescu,'
  + 'Layla Hassan,Peter Walsh,Camila Torres,Isaac Cohen,Nina Petrova,Kofi Osei,Hazel Murphy,Rohan Gupta,Greta Jensen,Malik Johnson,'
  + 'Maja Lindgren,Stefan Bauer,Aisha Bello,Connor Hayes,Lucia Romano,Tariq Aziz,Megan Scott,Andre Silva,Sana Iqbal,Bruno Costa,'
  + 'Ruth Campbell,Kenji Sato,Olga Marin').split(',')

const nameOf = (t: TeammateId) => TEAMMATE_LABEL[t].split(' ·')[0]
const listed = (c: TeammateId[]) => (c.length === 1 ? nameOf(c[0]) : `${c.slice(0, -1).map(nameOf).join(', ')} and ${nameOf(c[c.length - 1])}`)

export const COMBO_ROLES: Role[] = COMBOS.map((c) => ({
  id: `team-${c.join('-')}`, system: false, teammates: c,
  name: c.length === 1 ? `${nameOf(c[0])} only` : c.map(nameOf).join(' + '),
  description: `Works with ${listed(c)}.`,
}))

export const COMBO_PERMISSIONS: PermMatrix = Object.fromEntries(COMBOS.map((c, i) => [COMBO_ROLES[i].id, {
  dashboard: ['view'], tasks: ['view', 'edit'], ...Object.fromEntries(c.map((t) => [TEAMMATE_MODULE[t], ['view', 'edit']])),
}])) as PermMatrix

export const COMBO_DASHBOARDS: Record<string, DashboardConfig> = Object.fromEntries(COMBO_ROLES.map((r) => [r.id, { cards: [], charts: [], widgets: ['tasks'] }]))

/** Sign-in email names the teammates, for example eva.cody@healtheon.ai. */
export const COMBO_USERS: AppUser[] = COMBOS.map((c, i) => ({
  id: `t${i + 1}`, name: NAMES[i], email: `${c.join('.')}@healtheon.ai`, roleId: COMBO_ROLES[i].id,
  status: 'Active', lastActive: '', mfa: true, branchIds: ['hq'],
}))
