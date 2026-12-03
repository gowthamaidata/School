import { SchoolWorkspace } from '@/components/school-workspace'

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <SchoolWorkspace>{children}</SchoolWorkspace>
}
