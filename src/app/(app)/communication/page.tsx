'use client'

import { useSchoolData } from '@/components/school-workspace'

import { useEffect, useState } from 'react'
import { Megaphone, Send } from 'lucide-react'

import { usePrefs } from '@/lib/i18n/provider'
import { useSession } from '@/lib/auth/session'
import { repo } from '@/lib/data/repository'
import type { Announcement } from '@/lib/data/types'
import { formatDate } from '@/lib/utils'
import {
  Badge, Button, Card, CardHeader, Field, Input, PageHeader, Progress,
  Modal, Empty, ErrorState, SearchInput, Select, Skeleton, Textarea, Toast,
} from '@/components/ui'

export default function CommunicationPage() {
  const { staff, sections } = useSchoolData()
  const { t, locale } = usePrefs()
  const { user } = useSession()

  const [items, setItems] = useState<Announcement[]>([])
  const [loading, setLoading] = useState(true)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [standard, setStandard] = useState<string>('')
  const ta = locale === 'ta'
  const [query, setQuery] = useState('')
  const [review, setReview] = useState(false)
  const [audience, setAudience] = useState('')
  const [failed, setFailed] = useState(false)
  const [revision, refresh] = useState(0)
  const [publishError, setPublishError] = useState(false)
  const standards = [...new Set(sections.map(section => section.standard))].sort((a,b) => a - b)
  const recipientCount = sections.filter(section => !standard || section.standard === Number(standard))
    .reduce((total, section) => total + section.strength, 0)
  const search = query.toLowerCase().trim()
  const history = items.filter(item =>
    (!audience || (item.standard?.toString() ?? 'school') === audience) &&
    [item.title, item.body].some(text => text.toLowerCase().includes(search))
  )
  const [sending, setSending] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    repo.getAnnouncements().then(rows => {
      if (active) setItems(rows)
    }).catch(() => { if (active) setFailed(true) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [revision])

  const canSend = title.trim().length > 2 && body.trim().length > 5 && !loading
  async function send() {
    if (!canSend || !user || sending) return
    setSending(true)
    setPublishError(false)
    try {
      const saved = await repo.sendAnnouncement({
        title: title.trim(),
        body: body.trim(),
        standard: standard ? Number(standard) : null,
        channels: ['portal'],
        sentBy: user.id,
      })
      setItems(previous => [saved, ...previous])
      setTitle('')
      setBody('')
      setQuery('')
      setAudience('')
      setToast(`${ta ? 'வெளியிடப்பட்டது' : 'Published'} · ${saved.recipients} ${t('common.students')}`)
    } catch { setPublishError(true) }
    finally { setSending(false); setReview(false) }
  }

  return (
    <>
      <PageHeader
        eyebrow={`${items.length} ${locale === 'ta' ? 'அறிவிப்புகள்' : 'announcements'}`}
        title={t('msg.title')}
        description={
          locale === 'ta'
            ? 'பெற்றோர் மற்றும் மாணவர்களுக்கு பள்ளி அல்லது வகுப்பு அறிவிப்பைப் பதிவிடவும்.'
            : 'Publish a circular to families across the school or in a selected standard.'
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(300px,360px)_minmax(0,1fr)]">
        {/* ── Composer ────────────────────────────────── */}
        <Card className="h-fit lg:sticky lg:top-20">
          <CardHeader title={t('msg.compose')} hint={t('msg.whatsappNote')} />
          <div className="space-y-3.5 p-4">
            <Field label={t('msg.subjectLine')} hint={ta ? 'குறைந்தது 3 எழுத்துகள்' : 'At least 3 characters'}>
              <Input
                value={title}
                maxLength={150}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  locale === 'ta'
                    ? 'எ.கா. தேர்வு அட்டவணை'
                    : 'e.g. Exam timetable'
                }
              />
            </Field>

            <Field label={t('msg.body')} hint={`${ta ? 'குறைந்தது 6 எழுத்துகள்' : 'At least 6 characters'} · ${body.length} / 1000`}>
              <Textarea
                rows={6}
                maxLength={1000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={
                  locale === 'ta'
                    ? 'பெற்றோருக்கான செய்தியை இங்கே எழுதுங்கள்…'
                    : 'Write the message parents will receive…'
                }
              />
            </Field>

            <Field label={t('msg.audience')}>
              <Select value={standard} onChange={(e) => setStandard(e.target.value)}>
                <option value="">{t('msg.allParents')}</option>
                {standards.map((n) => (
                  <option key={n} value={n}>
                    {t('common.class')} {n}
                  </option>
                ))}
              </Select>
            </Field>

            <div className="well flex items-center justify-between px-3.5 py-3">
              <span className="text-xs text-ink-2">{ta ? 'மாணவர்கள் (தோராயமாக)' : 'Estimated students'}</span>
              <span className="tabular font-display text-xl font-semibold text-ink">
                {recipientCount}
              </span>
            </div>

            {publishError && <p className="text-sm text-danger-ink" role="alert">{t('common.error')} · {t('common.retry')}</p>}
            <Button onClick={() => setReview(true)} disabled={!canSend} loading={sending} className="w-full">
              <Send size={15} aria-hidden />
              {ta ? 'சரிபார்த்து வெளியிடு' : 'Review and publish'}
            </Button>
          </div>
        </Card>

        {/* ── Sent history ────────────────────────────── */}
        <div className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <SearchInput label={ta ? 'அறிவிப்புகளைத் தேடு' : 'Search announcements'}
            placeholder={ta ? 'அறிவிப்பைத் தேடு' : 'Search subject or message'}
            value={query} onValueChange={setQuery} />
          <Select aria-label={ta ? 'அறிவிப்புகளை வடிகட்டு' : 'Filter announcements by audience'} value={audience} onChange={e=>setAudience(e.target.value)}>
            <option value="">{ta ? 'அனைத்து அறிவிப்புகளும்' : 'All announcements'}</option>
            <option value="school">{ta ? 'பள்ளி முழுவதும்' : 'Schoolwide'}</option>
            {standards.map(n => <option key={n} value={n}>{t('common.class')} {n}</option>)}
          </Select>
          </div>
          {failed && <ErrorState title={t('common.error')} retryLabel={t('common.retry')} onRetry={() => {
            setLoading(true); setFailed(false); refresh(n => n + 1)
          }} />}
          {loading
            ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-32" />)
            : !history.length && !failed ? <Card><Empty title={query || audience ? t('common.noResults') : (ta ? 'அறிவிப்புகள் இல்லை' : 'No announcements yet')} icon={<Megaphone size={24} />} /></Card>
            : history.map((a) => {
                const readPct = a.recipients ? (a.read / a.recipients) * 100 : 0
                const hasDeliveryData = a.delivered > 0 || a.read > 0 || a.channels.some(channel => channel !== 'portal')
                const sender = staff.find(s => s.id === a.sent_by)
                return (
                  <Card key={a.id} className="p-4">
                    <div className="flex items-start gap-3">
                      <span
                        className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-pill bg-lavender/35 text-forest-2"
                        aria-hidden
                      >
                        <Megaphone size={16} />
                      </span>
                      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold text-ink">{a.title}</h3>
                          {a.standard && (
                            <Badge tone="info">
                              {t('common.class')} {a.standard}
                            </Badge>
                          )}
                          {a.channels.map((c) => (
                            <Badge key={c} tone={c === 'whatsapp' ? 'leaf' : 'neutral'}>
                              {c === 'whatsapp' ? 'WhatsApp' : c === 'sms' ? 'SMS' : t('msg.channelPortal')}
                            </Badge>
                          ))}
                        </div>

                        <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-ink-2">{a.body}</p>

                        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-2xs text-ink-3">
                          <span>{formatDate(a.sent_at, 'long')}</span>
                          {sender && <span>{sender.name}</span>}
                          <span className="tabular">
                            {a.recipients} {t('msg.recipients')}
                          </span>
                          {hasDeliveryData && <span className="tabular text-leaf-ink">
                            {a.delivered} {t('msg.delivered')}
                          </span>}
                        </div>

                        {hasDeliveryData && <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
                          <Progress
                            value={readPct}
                            tone={readPct >= 60 ? 'leaf' : 'clay'}
                            size="sm"
                            className="flex-1"
                            label={`${a.title} — ${t('msg.read')}`}
                          />
                          <span className="tabular text-2xs font-semibold text-ink-2">
                            {Math.round(readPct)}% {t('msg.read')}
                          </span>
                        </div>}
                      </div>
                    </div>
                  </Card>
                )
              })}
        </div>
      </div>

      <Modal open={review} onClose={() => { if (!sending) setReview(false) }}
        title={ta ? 'குடும்பப் பக்கத்தில் வெளியிடவா?' : 'Publish to the family portal?'}
        footer={<>
          <Button variant="ghost" disabled={sending} onClick={() => setReview(false)}>{t('common.cancel')}</Button>
          <Button loading={sending} onClick={send}>{ta ? 'வெளியிடு' : 'Publish'}</Button>
        </>}>
        <p className="mb-4 text-sm font-semibold text-forest-ink">
          {standard ? t('common.class') + ' ' + standard : t('msg.allParents')} · {recipientCount} {t('common.students')}
        </p>
        <article className="rounded-md bg-surface-2 p-4 [overflow-wrap:anywhere]">
          <strong>{title.trim()}</strong>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink-2">{body.trim()}</p>
        </article>
      </Modal>
      {toast && <Toast message={toast} onDismiss={() => setToast(null)} />}
    </>
  )
}
