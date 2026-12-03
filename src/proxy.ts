import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { homeRouteFor, MATRIX, routes } from './lib/auth/access'
import type { Role } from './lib/data/types'

export async function proxy(request: NextRequest) {
  if (process.env.NEXT_PUBLIC_DATA_MODE !== 'supabase') return NextResponse.next()
  let response = NextResponse.next({ request })
  const client = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookies: { name: string; value: string; options: CookieOptions }[]) {
        for (const cookie of cookies) request.cookies.set(cookie.name, cookie.value)
        response = NextResponse.next({ request })
        for (const cookie of cookies) response.cookies.set(cookie.name, cookie.value, cookie.options)
      },
    },
  })
  function redirect(path: string) {
    const result = NextResponse.redirect(new URL(path, request.url))
    for (const cookie of response.cookies.getAll()) result.cookies.set(cookie)
    result.headers.set('Cache-Control','private, no-store')
    return result
  }
  const auth = await client.auth.getUser()
  if (auth.error || !auth.data.user) return redirect('/')
  const profile = await client.from('profiles').select('role').eq('id',auth.data.user.id).eq('active',true).maybeSingle()
  const role = profile.data?.role as Role | undefined
  if (!role || !MATRIX[role]) return redirect('/')
  const [, page, id] = request.nextUrl.pathname.split('/')
  const needed = routes[page]
  if (needed && !MATRIX[role].includes(needed)) return redirect(homeRouteFor(role))
  if (page === 'report-card') {
    const student = await client.from('students').select('id').eq('id',id).maybeSingle()
    if (!student.data) return redirect(homeRouteFor(role))
  }
  response.headers.set('Cache-Control','private, no-store')
  return response
}
export const config = {
  matcher: ['/dashboard/:path*','/attendance/:path*','/homework/:path*','/communication/:path*','/leave/:path*',
    '/exams/:path*','/students/:path*','/staff/:path*','/accounts/:path*','/fees/:path*','/parent/:path*','/settings/:path*','/report-card/:path*'],
}
