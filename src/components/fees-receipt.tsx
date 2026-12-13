'use client'

import { useEffect, useState } from 'react'
import { Printer } from 'lucide-react'
import { useSchoolData } from '@/components/school-workspace'
import { Button, Field, Modal, Select, Skeleton } from '@/components/ui'
import { IS_DEMO, repo } from '@/lib/data/repository'
import type { ClassSection, FeePayment, FeeRecord, Student } from '@/lib/data/types'
import { usePrefs } from '@/lib/i18n/provider'
import { formatDate, formatINR } from '@/lib/utils'

export const paymentMethods: Record<string, string> = {
  UPI: 'UPI',
  Cash: 'ரொக்கம்',
  'Bank transfer': 'வங்கிப் பரிமாற்றம்',
  Cheque: 'காசோலை',
  Card: 'வங்கி அட்டை',
}

export function FeeReceipt({
  invoice,
  close,
}: {
  invoice: { record: FeeRecord; student: Student; section: ClassSection }
  close: () => void
}) {
  const { record, student, section } = invoice
  const { school } = useSchoolData()
  const { t, locale } = usePrefs()
  const ta = locale === 'ta'
  const [history, setHistory] = useState<FeePayment[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [choice, setChoice] = useState('')

  useEffect(() => {
    let active = true
    repo
      .getFeePayments(record.id)
      .then((payments) => {
        if (active) setHistory(payments)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [record.id])

  // Older term records may not have an instalment ledger. Never invent a receipt for them.
  const payment = history?.find((item) => item.id === choice) ?? history?.[0]
  const date = payment?.recorded_at ?? record.paid_on
  const method = payment?.method ?? record.method
  const remaining = payment?.balance_after ?? Number((record.amount_due - record.amount_paid).toFixed(2))

  return (
    <Modal
      open
      onClose={close}
      title={ta ? 'கட்டண விவரங்கள்' : 'Payment history'}
      wide
      footer={
        <Button disabled={!history} onClick={() => window.print()}>
          <Printer size={15} aria-hidden />
          {t('common.print')}
        </Button>
      }
    >
      {failed ? (
        <p role="alert">{t('common.errorHint')}</p>
      ) : !history ? (
        <Skeleton className="h-36" />
      ) : (
        <>
          {history.length > 0 && (
            <Field className="no-print mb-4" label={ta ? 'ரசீதைத் தேர்வு செய்க' : 'Choose a payment'}>
              <Select value={payment?.id} onChange={(event) => setChoice(event.target.value)}>
                {history.map((item) => (
                  <option value={item.id} key={item.id}>
                    P-{item.receipt_no} · {formatDate(item.recorded_at)} · {formatINR(item.amount)}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <div className="print-area rounded-md border border-line p-3 text-ink [overflow-wrap:anywhere] sm:p-5 print:text-black">
            <div className="border-b border-line pb-3 text-center">
              {IS_DEMO && (
                <p className="mb-2 text-sm font-semibold text-clay-ink print:text-black">
                  {ta ? 'மாதிரி மட்டும் · உண்மையான கட்டணச் சான்று அல்ல' : 'Demo only · Not proof of payment'}
                </p>
              )}
              <div className="font-display text-lg font-bold">{(ta && school.name_ta) || school.name}</div>
              <div className="text-xs">{school.address}</div>
              <div className="text-xs">
                {school.phone} · UDISE {school.udise_code}
              </div>
            </div>
            <h3 className="py-3 text-center font-bold">
              {payment ? t('fee.receipt') : ta ? 'பருவக் கட்டண விவரம்' : 'Term payment summary'}
            </h3>
            <dl className="grid grid-cols-1 gap-x-5 gap-y-2 text-sm sm:grid-cols-2">
              {[
                [t('fee.receipt'), payment ? 'P-' + payment.receipt_no : (record.receipt_no ?? '—')],
                [t('common.date'), date ? formatDate(date) : '—'],
                [t('common.name'), (ta && student.name_ta) || student.name],
                [t('stu.admissionNo'), student.admission_no],
                [t('common.class'), section.label],
                [
                  ta ? 'பெற்றோர் / பாதுகாவலர்' : 'Parent or guardian',
                  student.guardian_name || student.father_name || '—',
                ],
                [t('fee.term'), record.term],
                [ta ? 'முறை' : 'Method', method ? (ta ? (paymentMethods[method] ?? method) : method) : '—'],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-2 border-b border-line py-1.5">
                  <dt className="text-ink-3 print:text-black">{k}</dt>
                  <dd className="text-right font-medium">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="tabular mt-5 space-y-2 text-sm">
              <div className="flex flex-wrap justify-between gap-2">
                <span>{ta ? 'பருவக் கட்டணம்' : 'Term fee'}</span>
                <span>{formatINR(record.amount_due)}</span>
              </div>
              <div className="flex flex-wrap justify-between gap-2 border-t border-line pt-2 text-base font-bold">
                <span>{payment ? (ta ? 'இந்தத் தவணை' : 'This payment') : t('fee.paid')}</span>
                <span>{formatINR(payment?.amount ?? record.amount_paid)}</span>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <span>
                  {payment ? (ta ? 'அப்போது மீதமிருந்த தொகை' : 'Balance after payment') : t('fee.outstanding')}
                </span>
                <span>{formatINR(remaining)}</span>
              </div>
            </div>
            <div className="mt-12 text-right text-xs">
              <span className="border-t border-line pt-1">{ta ? 'அலுவலகக் கையொப்பம்' : 'Office signature'}</span>
            </div>
          </div>
        </>
      )}
    </Modal>
  )
}
