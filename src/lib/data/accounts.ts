import { IS_DEMO, demoRepo } from './repository'
import { getSupabase } from './supabase-client'
import type { Role, SessionUser } from './types'

export interface Account {
  id: string
  full_name: string
  role: Role
  active: boolean
}
export function canManage(actor: SessionUser, target: Account) {
  if (actor.id === target.id || target.role === 'correspondent') return false
  return actor.role === 'correspondent' || (actor.role === 'admin' && target.role !== 'admin' && target.role !== 'principal')
}
export async function accounts(query: string, page: number): Promise<Account[]> {
  if (IS_DEMO) {
    const disabled: string[] = JSON.parse(sessionStorage.getItem('palli.demo.inactive') ?? '[]')
    return (await demoRepo.getDemoUsers()).filter(row => row.name.toLowerCase().includes(query.toLowerCase()))
      .map(row => ({ id: row.id, full_name: row.name, role: row.role, active: !disabled.includes(row.id) }))
  }
  let q = getSupabase().from('profiles').select('id, full_name, role, active').order('full_name').order('id')
  if (query) q = q.ilike('full_name', '%' + query.replace(/[%_]/g, '') + '%')
  const { data, error } = await q.range(page * 25, page * 25 + 24)
  if (error) throw error
  return data ?? []
}
export async function changeAccount(actor: SessionUser, target: Account, operation: 'reset' | 'activate' | 'deactivate') {
  if (!canManage(actor,target)) throw new Error('Unavailable')
  if (IS_DEMO) {
    if (operation === 'reset') return
    const disabled = new Set<string>(JSON.parse(sessionStorage.getItem('palli.demo.inactive') ?? '[]'))
    if (operation === 'activate') disabled.delete(target.id)
    else disabled.add(target.id)
    sessionStorage.setItem('palli.demo.inactive', JSON.stringify([...disabled]))
    return
  }
  const { data, error } = await getSupabase().rpc('manage_school_account', { target_id: target.id, operation })
  if (error) throw error
  if (operation === 'reset') {
    const result = await getSupabase().auth.resetPasswordForEmail(data)
    if (result.error) throw result.error
  }
}
