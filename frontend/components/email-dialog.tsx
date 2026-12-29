"use client"

import type React from "react"
import { useEffect, useRef } from "react"
import { Download, X } from "lucide-react"
import { Button } from "./ui/button"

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
  formatDate: (date: string) => string
  highlight: (text: string) => React.ReactNode
}

// Shows one email in full. The native dialog element handles focus and the Escape key.
export function EmailDialog({ email, onClose, onDownload, formatDate, highlight }: EmailDialogProps) {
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
      className="m-auto w-[min(48rem,92vw)] max-h-[85vh] rounded-lg border bg-card text-card-foreground backdrop:bg-black/60"
    >
      {email && (
        <div className="flex max-h-[85vh] flex-col">
          <div className="flex items-start justify-between gap-4 border-b p-4">
            <h2 id="email-subject" className="text-lg font-semibold">
              {email.subject || "(No Subject)"}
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
              <dd className="break-all">{email.from}</dd>
              <dt className="text-muted-foreground">Date</dt>
              <dd>{formatDate(email.date)}</dd>
              {(["to", "cc", "bcc"] as const).map(
                (field) =>
                  email[field]?.length > 0 && (
                    <div key={field} className="contents">
                      <dt className="text-muted-foreground capitalize">{field}</dt>
                      <dd className="max-h-24 overflow-y-auto break-words">{email[field].join(", ")}</dd>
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
