"use client"

import type React from "react"
import { useEffect, useRef, useState } from "react"
import { Download, X } from "lucide-react"
import { Button } from "./ui/button"
import { AddressLink } from "./address-link"

interface EmailDialogProps {
  email: {
    messageId: string
    date: string
    from: string
    to: string[]
    cc: string[]
    bcc: string[]
    subject: string
    body: string
  } | null
  onClose: () => void
  onDownload: (messageId: string) => void
  onSearch: (query: string) => void
  formatDate: (date: string) => string
  highlight: (text: string) => React.ReactNode
}

const PREVIEW_RECIPIENTS = 10

function Recipients({ addresses, onSearch }: { addresses: string[]; onSearch: (query: string) => void }) {
  const [showAll, setShowAll] = useState(false)
  const shown = showAll ? addresses : addresses.slice(0, PREVIEW_RECIPIENTS)

  return (
    <dd className="break-words">
      {shown.map((address, i) => (
        <span key={i}>
          {i > 0 && ", "}
          <AddressLink address={address} onSearch={onSearch} />
        </span>
      ))}
      {addresses.length > PREVIEW_RECIPIENTS && (
        <button type="button" className="ml-2 underline text-muted-foreground" onClick={() => setShowAll(!showAll)}>
          {showAll ? "Show fewer" : `Show all ${addresses.length}`}
        </button>
      )}
    </dd>
  )
}

// Shows one email in full. The native dialog element handles focus and the Escape key.
export function EmailDialog({ email, onClose, onDownload, onSearch, formatDate, highlight }: EmailDialogProps) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (email && !ref.current?.open) ref.current?.showModal()
    if (!email) ref.current?.close()
  }, [email])

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      // A click on the backdrop targets the dialog itself
      onClick={(e) => e.target === e.currentTarget && onClose()}
      aria-labelledby="email-subject"
      className="m-auto w-[min(48rem,92vw)] max-h-[85vh] overflow-hidden open:flex open:flex-col rounded-lg border bg-card text-card-foreground backdrop:bg-black/60"
    >
      {email && (
        <div className="flex min-h-0 flex-col">
          <div className="flex items-start justify-between gap-4 border-b p-4">
            <h2 id="email-subject" className="text-lg font-semibold">
              {highlight(email.subject || "(No Subject)")}
            </h2>
            <div className="flex gap-2">
              <Button variant="outline" size="icon" onClick={() => onDownload(email.messageId)} title="Download email">
                <Download className="h-4 w-4" />
                <span className="sr-only">Download</span>
              </Button>
              <Button variant="outline" size="icon" onClick={onClose} title="Close">
                <X className="h-4 w-4" />
                <span className="sr-only">Close</span>
              </Button>
            </div>
          </div>

          <div className="overflow-y-auto p-4">
            <dl className="mb-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-muted-foreground">From</dt>
              <dd className="break-all">
                <AddressLink address={email.from} onSearch={onSearch} />
              </dd>
              <dt className="text-muted-foreground">Date (UTC)</dt>
              <dd>{formatDate(email.date)}</dd>
              {(["to", "cc", "bcc"] as const).map(
                (field) =>
                  email[field]?.length > 0 && (
                    <div key={field} className="contents">
                      <dt className="text-muted-foreground capitalize">{field}</dt>
                      {/* The key collapses the list again when another email is opened */}
                      <Recipients key={email.messageId} addresses={email[field]} onSearch={onSearch} />
                    </div>
                  ),
              )}
            </dl>
            <div className="whitespace-pre-wrap break-words text-sm">{highlight(email.body)}</div>
          </div>
        </div>
      )}
    </dialog>
  )
}
