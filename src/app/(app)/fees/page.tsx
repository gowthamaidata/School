'use client'

import { FeeReceipt, paymentMethods } from '@/components/fees-receipt'
import { useSchoolData } from '@/components/school-workspace'

import { useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { ListFilter, Phone, Printer, Receipt, Wallet } from 'lucide-react'

import { usePrefs } from '@/lib/i18n/provider'
import { repo } from '@/lib/data/repository'
import type { ClassSection, FeeRecord, Student } from '@/lib/data/types'
import { cn, formatDate, formatINR, formatNumber, pct } from '@/lib/utils'
import {
  Badge, Button, Card, CardHeader, Empty, ErrorState, Field, Input, Modal, PageHeader, Pagination,
  Progress, SearchInput, Segmented, Select, Skeleton, Table, Td, Th, Toast, type Tone,
} from '@/components/ui'

type Row = { record: FeeRecord; student: Student; section: ClassSection }

const STATUS_TONE: Record<FeeRecord['status'], Tone> = {
  paid: 'leaf',
  partial: 'clay',
  pending: 'neutral',
  overdue: 'danger',
}

const PAGE_SIZE = 30

function balance(record: FeeRecord) {
  return Number((record.amount_due - record.amount_paid).toFixed(2))
}

export default function FeesPage() {
  return <Suspense fallback={<Skeleton className="h-48" />}><FeeSearch /></Suspense>
}

function FeeSearch() {
  const params = useSearchParams()
  return <Ledger key={params.toString()} initialQuery={params.get('q') ?? ''} unpaid={params.get('status') === 'unpaid'} />
}

function Ledger({initialQuery, unpaid}: {initialQuery: string; unpaid: boolean}) {
  const { school, sections } = useSchoolData()
  const { t, locale } = usePrefs()
  const ta = locale === 'ta'

  const [rows, setRows] = useState<Row[]>([])
  const [revision, refresh] = useState(0)
  const [failed, setFailed] = useState(false)
  const [order, setOrder] = useState(unpaid ? 'balance' : 'name')
  const [loading, setLoading] = useState(true)
  const [term, setTerm] = useState(school.current_term)
  const [status, setStatus] = useState<'all' | 'unpaid' | 'paid'>(unpaid ? 'unpaid' : 'all')
  const [sectionId, setSectionId] = useState('')
  const [query, setQuery] = useState(initialQuery)
  const [page, setPage] = useState(0)

  const [payRow, setPayRow] = useState<Row | null>(null)
  const [payAmount, setPayAmount] = useState('')
  const [payError, setPayError] = useState<string | null>(null)
  const [requestId, setRequestId] = useState('')
  const saving = useRef(false)
  const [payMethod, setPayMethod] = useState('UPI')
  const [receipt, setReceipt] = useState<Row | null>(null)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<{ msg: string; tone?: Tone } | null>(null)

  useEffect(() => {
    let active = true
    repo.getFeeRecords({ term }).then(data => {
      if (active) {
        setRows(data)
        setLoading(false)
      }
    }).catch(() => {
      if (active) {
        setFailed(true)
        setLoading(false)
      }
    })
    return () => { active = false }
  }, [term, revision])

  function reload() {
    setFailed(false)
    setLoading(true)
    setPage(0)
    refresh(n => n + 1)
  }

  const visible = useMemo(() => {
    const search = query.trim().toLowerCase()
    const digits = /^[+0-9 ()-]+$/.test(search) ? search.replace(/\D/g, '') : ''
    const collator = new Intl.Collator(locale === 'ta' ? 'ta-IN' : 'en-IN', {numeric:true})
    return rows.filter(({ student, section, record }) =>
      (!sectionId || section.id === sectionId) &&
      (status === 'all' || (status === 'paid') === (record.status === 'paid')) &&
      (!search || [student.name, student.name_ta, student.admission_no, record.receipt_no]
        .some(field => field?.toLowerCase().includes(search)) ||
       Boolean(digits && student.guardian_phone?.replace(/\D/g, '').includes(digits)))
    ).sort((a, b) => {
      if (order === 'balance') return balance(b.record) - balance(a.record)
      if (order === 'date') return a.record.due_date.localeCompare(b.record.due_date)
      return collator.compare(locale === 'ta' ? a.student.name_ta : a.student.name,
        locale === 'ta' ? b.student.name_ta : b.student.name)
    })
  }, [rows, sectionId, status, query, order, locale])

  const totals = useMemo(() => {
    const due = rows.reduce((s, r) => s + Math.round(r.record.amount_due * 100), 0) / 100
    const paid = rows.reduce((s, r) => s + Math.round(r.record.amount_paid * 100), 0) / 100
    const unpaidCount = rows.filter((r) => r.record.status !== 'paid').length
    return { due, paid, outstanding: Number((due - paid).toFixed(2)), unpaidCount }
  }, [rows])

  const filteredBalance = useMemo(() => visible.reduce((sum, { record }) =>
    sum + Math.round(record.amount_due * 100) - Math.round(record.amount_paid * 100), 0) / 100, [visible])
  const pageRows = useMemo(
    () => visible.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
    [visible, page],
  )

  const filtered = Boolean(query || sectionId || status !== 'all')

  function openPayment(r: Row) {
    setPayMethod('UPI')
    setRequestId(crypto.randomUUID())
    setPayRow(r)
    setPayError(null)
    setPayAmount(String(balance(r.record)))
  }

  async function submitPayment() {
    if (!payRow || saving.current) return
    const amount = Number(payAmount)
    const outstanding = balance(payRow.record)
    if (!Number.isFinite(amount) || amount <= 0 || amount !== Number(amount.toFixed(2))) {
      setPayError(
        locale === 'ta' ? 'செல்லுபடியாகும் தொகையை உள்ளிடவும்.' : 'Enter a valid payment amount.',
      )
      return
    }
    if (amount > outstanding) {
      setPayError(
        locale === 'ta'
          ? `நிலுவைத் தொகையை (${formatINR(outstanding)}) விட அதிகமாக இருக்கக் கூடாது.`
          : `Cannot exceed the outstanding balance of ${formatINR(outstanding)}.`,
      )
      return
    }
    saving.current = true
    setBusy(true)
    try {
      await repo.recordPayment({ feeId: payRow.record.id, amount, method: payMethod, requestId })
      const name = locale === 'ta' ? payRow.student.name_ta : payRow.student.name
      setPayRow(null)
      setPayAmount('')
      setToast({ msg: `${t('common.saved')} · ${formatINR(amount)} — ${name}` })
      reload()
    } catch (err) {
      console.error('[fees] payment failed', err)
      setPayError(ta
        ? 'பதிவை உறுதிசெய்ய முடியவில்லை. இங்கே மீண்டும் முயலலாம். புதிய பதிவுக்கு முன் ரசீதுகளைச் சரிபார்க்கவும்.'
        : 'Payment unconfirmed. Retry here with the same details, or check receipts before starting another payment.')
    } finally {
      saving.current = false
      setBusy(false)
    }
  }

  /* One row's money story, reused by the table and the mobile cards. */
  function paidRatio(r: Row) {
    return r.record.amount_due ? (r.record.amount_paid / r.record.amount_due) * 100 : 0
  }

  return (
    <>
      <PageHeader
        eyebrow={`${t('fee.term')} ${term} · ${school.academic_year}`}
        title={t('fee.title')}
        description={
          locale === 'ta'
            ? 'கட்டண நிலையைப் பார்க்கவும், பணத்தைப் பதிவு செய்யவும், நிலுவைத் தொகையைச் சரிபார்க்கவும்.'
            : 'See who has paid, record a payment, and check outstanding balances.'
        }
        action={
          <Button disabled={loading || failed || totals.unpaidCount === 0} onClick={() => {
            setPage(0)
            setOrder('balance')
            setStatus('unpaid')
            document.getElementById('fee-rows')?.scrollIntoView({ block: 'start' })
          }}>
            <ListFilter size={15} aria-hidden />
            {locale === 'ta' ? 'நிலுவையைப் பார்க்க' : 'Review balances'}
          </Button>
        }
      />

      {/* ── Summary ─────────────────────────────────────── */}
      {failed ? <ErrorState title={t('common.error')} hint={t('common.errorHint')} retryLabel={t('common.retry')} onRetry={reload} /> :
      loading ? <Skeleton className="h-36" /> :
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line xl:grid-cols-4">
        {[
          {label: t('dash.feeCollected'), amount: formatINR(totals.paid),
            hint: pct(totals.paid, totals.due) + '% ' + t('fee.collectionRate').toLowerCase()},
          {label: t('fee.outstanding'), amount: formatINR(totals.outstanding),
            hint: formatNumber(totals.unpaidCount) + ' ' + t('common.records')},
          {label: ta ? 'மொத்தக் கட்டணம்' : 'Total billed', amount: formatINR(totals.due),
            hint: formatNumber(rows.length) + ' ' + t('common.records')},
          {label: t('fee.dueDate'), amount: !rows.length ? '—'
            : rows.every(r => r.record.due_date === rows[0].record.due_date) ? formatDate(rows[0].record.due_date)
            : ta ? 'பல தேதிகள்' : 'Varies', hint: t('fee.term') + ' ' + term},
        ].map(({label, amount, hint}, index) =>
          <div key={label} className="min-w-0 bg-surface p-3 sm:p-5">
            <dt className="text-xs font-medium text-ink-2 sm:text-sm">{label}</dt>
            <dd className={cn('tabular my-1 text-base font-bold tracking-tight [overflow-wrap:anywhere] sm:text-2xl',
              index === 1 && totals.outstanding > 0 ? 'text-danger-ink' : 'text-ink')}>{amount}</dd>
            <dd className="text-xs text-ink-2">{hint}</dd>
          </div>)}
      </dl>}

      {/* ── Filters: the two that get used constantly are visible controls,
             the rarer ones stay as selects. ───────────────── */}
      <Card className="mt-4">
        <div className="flex flex-col gap-3 p-3.5 xl:flex-row xl:items-center">
          <SearchInput
            value={query}
            onValueChange={value => { setPage(0); setQuery(value) }}
            label={t('common.search')}
            placeholder={
              locale === 'ta' ? 'பெயர், எண், கைபேசி' : 'Name, ID or phone'
            }
            className="min-w-0 flex-1 xl:min-w-64"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              label={t('common.status')}
              value={status}
              className="w-full max-w-full flex-wrap justify-evenly rounded-lg sm:w-auto max-sm:[&>button]:flex-1 max-sm:[&>button]:justify-center max-sm:[&>button]:px-1"
              onChange={value => { setPage(0); setStatus(value) }}
              options={[
                { value: 'all', label: t('common.all') },
                { value: 'unpaid', label: t('fee.pending') },
                { value: 'paid', label: ta ? 'செலுத்தியவை' : t('fee.paid') },
              ]}
            />
            <Select
              value={term}
              onChange={(e) => { setTerm(Number(e.target.value)); reload() }}
              aria-label={t('fee.term')}
              className="min-w-32 flex-1 sm:w-32 sm:flex-none"
            >
              {[1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  {t('fee.term')} {n}
                </option>
              ))}
            </Select>
            <Select
              value={sectionId}
              onChange={(e) => { setPage(0); setSectionId(e.target.value) }}
              aria-label={t('att.selectClass')}
              className="min-w-40 flex-1 sm:w-40 sm:flex-none"
            >
              <option value="">
                {ta ? 'அனைத்தும்' : 'All classes'}
              </option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {t('common.class')} {s.label}
                </option>
              ))}
            </Select>
            {filtered && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setQuery('')
                  setSectionId('')
                  setPage(0); setStatus('all')
                }}
              >
                {t('common.clearFilters')}
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* ── Records ─────────────────────────────────────── */}
      {!failed && <Card id="fee-rows" className="mt-4 scroll-mt-24 overflow-hidden">
        <CardHeader className="flex-wrap"
          action={<Select value={order} aria-label={locale === 'ta' ? 'வரிசை' : 'Sort records'} onChange={event => { setOrder(event.target.value); setPage(0) }}>
            <option value="name">{locale === 'ta' ? 'பெயர் வரிசை' : 'Name A–Z'}</option>
            <option value="balance">{locale === 'ta' ? 'அதிக நிலுவை' : 'Largest balance'}</option>
            <option value="date">{locale === 'ta' ? 'முந்தைய தேதி' : 'Earliest due'}</option>
          </Select>}
          icon={<Wallet size={15} />}
          title={`${t('fee.term')} ${term}`}
          hint={loading ? t('common.loading') :
            <span role="status">{visible.length} / {rows.length} {t('common.records')}
              {filtered && filteredBalance > 0 && <span className="block font-semibold text-ink-2">
                {formatINR(filteredBalance)} {ta ? 'மொத்த நிலுவை' : 'outstanding in these results'}
              </span>}
            </span>}
        />
        {loading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <Empty
            title={t('common.noResults')}
            hint={
              locale === 'ta'
                ? 'வடிகட்டியை மாற்றி அல்லது நீக்கிப் பாருங்கள்.'
                : 'Try a different search, or clear the filters.'
            }
            icon={<Receipt size={26} />}
            action={
              filtered ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setQuery('')
                    setSectionId('')
                    setPage(0); setStatus('all')
                  }}
                >
                  {t('common.clearFilters')}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            {/* Mobile: one card per family, money first. */}
            <ul className="divide-y divide-line lg:hidden">
              {pageRows.map((r) => (
                <li key={r.record.id} className="px-4 py-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="break-words text-sm font-semibold text-ink">
                        {ta && r.student.name_ta || r.student.name}
                      </div>
                      <div className="truncate text-2xs text-ink-3">
                        {t('common.class')} {r.section.label} ·{' '}
                        <span className="font-mono">{r.student.admission_no}</span>
                      </div>
                    </div>
                    <Badge tone={STATUS_TONE[r.record.status]} dot>
                      {t(`fee.${r.record.status}`)}
                    </Badge>
                  </div>
                  <div className="tabular mt-2.5 flex flex-wrap gap-1 items-baseline justify-between text-sm">
                    <span className="font-semibold text-ink">
                      {formatINR(r.record.amount_paid)}
                      <span className="text-ink-3"> / {formatINR(r.record.amount_due)}</span>
                    </span>
                    {r.record.amount_paid < r.record.amount_due && (
                      <span className="text-xs font-semibold text-danger-ink">
                        {formatINR(balance(r.record))}{' '}
                        {t('fee.outstanding').toLowerCase()}
                      </span>
                    )}
                  </div>
                  <Progress
                    value={paidRatio(r)}
                    tone={r.record.status === 'paid' ? 'leaf' : 'clay'}
                    size="sm"
                    className="mt-2"
                    label={`${r.student.name} ${t('fee.paid')}`}
                  />
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-2">
                    <span>{t('fee.dueDate')} · {formatDate(r.record.due_date)}</span>
                    <Contact student={r.student} />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {r.record.status !== 'paid' && (
                      <Button size="sm" variant="outline" onClick={() => openPayment(r)}>
                        {t('fee.collectPayment')}
                      </Button>
                    )}
                    {r.record.amount_paid > 0 && (
                      <Button size="sm" variant="ghost" onClick={() => setReceipt(r)}>
                        <Printer size={14} aria-hidden />
                        {t('fee.receipt')}
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>

            <div className="hidden lg:block">
              <Table caption={t('fee.title')}>
                <thead>
                  <tr>
                    <Th>{t('common.name')}</Th>
                    <Th>{t('common.class')}</Th>
                    <Th>{ta ? 'செலுத்தியது / மீதம்' : 'Paid / Balance'}</Th>
                    <Th align="right">{t('common.amount')}</Th>
                    <Th>{t('common.status')}</Th>
                    <Th align="right">{t('common.actions')}</Th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((r) => (
                    <tr key={r.record.id} className="transition-colors hover:bg-surface-2/70">
                      <Td>
                        <div className="font-medium text-ink">
                          {ta && r.student.name_ta || r.student.name}
                        </div>
                        <div className="font-mono text-2xs text-ink-3">
                          {r.student.admission_no} <Contact student={r.student} />
                        </div>
                      </Td>
                      <Td>
                        <span className="font-mono text-xs">{r.section.label}</span>
                      </Td>
                      {/* Paid-vs-due as a bar: the ratio is the thing people
                          are actually scanning for, and two currency columns
                          made them do the arithmetic themselves. */}
                      <Td className="w-56">
                        <div className="tabular flex items-baseline justify-between text-xs">
                          <span
                            className={cn(
                              'font-semibold',
                              r.record.amount_paid > 0 ? 'text-ink' : 'text-ink-3',
                            )}
                          >
                            {r.record.amount_paid > 0 ? formatINR(r.record.amount_paid) : '—'}
                          </span>
                          {r.record.amount_paid < r.record.amount_due && (
                            <span className="text-danger-ink">
                              <span className="sr-only">{t('fee.outstanding')} </span>{formatINR(balance(r.record))}
                            </span>
                          )}
                        </div>
                        {/* Only part-paid rows get a bar. A full green bar on
                            every settled row is ink that says nothing the
                            status pill has not already said. */}
                        {r.record.status !== 'paid' && (
                          <Progress
                            value={paidRatio(r)}
                            tone="clay"
                            size="sm"
                            className="mt-1.5"
                            label={`${r.student.name} ${t('fee.paid')}`}
                          />
                        )}
                      </Td>
                      <Td align="right" className="tabular font-medium text-ink">
                        {formatINR(r.record.amount_due)}
                        <div className="text-xs font-normal text-ink-2">{t('fee.dueDate')} · {formatDate(r.record.due_date)}</div>
                      </Td>
                      <Td>
                        <Badge tone={STATUS_TONE[r.record.status]} dot>
                          {t(`fee.${r.record.status}`)}
                        </Badge>
                      </Td>
                      <Td align="right">
                        <div className="flex justify-end gap-1.5">
                          {r.record.status !== 'paid' && (
                            <Button size="sm" variant="outline" onClick={() => openPayment(r)}>
                              {t('fee.collectPayment')}
                            </Button>
                          )}
                          {r.record.amount_paid > 0 && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setReceipt(r)}
                              aria-label={`${t('fee.receipt')} — ${r.student.name}`}
                            >
                              <Printer size={14} aria-hidden />
                            </Button>
                          )}
                        </div>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>

            <Pagination
              page={page}
              pageSize={PAGE_SIZE}
              total={visible.length}
              onPage={setPage}
              labels={{
                previous: t('common.previous'),
                next: t('common.next'),
                showing: (a, b, n) => t('common.showingOf', { a, b, n }),
              }}
            />
          </>
        )}
      </Card>}

      {/* ── Record payment ──────────────────────────────── */}
      <Modal
        open={Boolean(payRow)}
        onClose={() => { if (!busy) setPayRow(null) }}
        title={t('fee.collectPayment')}
        description={payRow ? `${t('common.class')} ${payRow.section.label}` : undefined}
        footer={
          <>
            <Button variant="ghost" disabled={busy} onClick={() => setPayRow(null)}>
              {t('common.cancel')}
            </Button>
            <Button onClick={submitPayment} loading={busy}>
              {t('common.save')}
            </Button>
          </>
        }
      >
        {payRow && (
          <div className="space-y-4">
            <div className="well p-3.5">
              <div className="font-semibold text-ink">
                {locale === 'ta' ? payRow.student.name_ta : payRow.student.name}
              </div>
              <div className="font-mono text-2xs text-ink-3">
                {payRow.student.admission_no} · {t('common.class')} {payRow.section.label}
              </div>
              <div className="tabular mt-3 flex items-baseline justify-between border-t border-line pt-2.5 text-sm">
                <span className="text-ink-2">{t('fee.outstanding')}</span>
                <span className="font-display text-lg font-semibold text-danger">
                  {formatINR(balance(payRow.record))}
                </span>
              </div>
            </div>

            <Field label={t('common.amount')} error={payError ?? undefined} htmlFor="pay-amount">
              <Input
                id="pay-amount"
                type="number"
                inputMode="decimal"
                disabled={busy}
                step="0.01"
                min={0.01}
                max={balance(payRow.record)}
                invalid={Boolean(payError)}
                value={payAmount}
                onChange={(e) => {
                  setPayAmount(e.target.value)
                  setPayError(null)
                }}
              />
            </Field>

            <Field label={locale === 'ta' ? 'செலுத்தும் முறை' : 'Payment method'} htmlFor="pay-method">
              <Select disabled={busy} id="pay-method" value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                {Object.entries(paymentMethods).map(([method, tamil]) =>
                  <option key={method} value={method}>{ta ? tamil : method}</option>)}
              </Select>
            </Field>
          </div>
        )}
      </Modal>

      {receipt && <FeeReceipt invoice={receipt} close={() => setReceipt(null)} />}

      {toast && (
        <Toast message={toast.msg} tone={toast.tone} onDismiss={() => setToast(null)} />
      )}
    </>
  )
}


function Contact({ student }: { student: Student }) {
  const number = student.guardian_phone?.replace(/[^+0-9]/g, '')
  if (!number) return null
  return <a className="inline-flex min-h-10 items-center gap-1 rounded text-xs text-forest ring-focus hover:underline"
    href={'tel:' + number}><Phone size={13} aria-hidden />{student.guardian_phone}</a>
}
