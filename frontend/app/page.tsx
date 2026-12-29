"use client"

import type React from "react"

import { useState, useEffect, useMemo, useRef } from "react"
import { Search, Download, Mail, ChevronLeft, ChevronRight, RefreshCw, ArrowDown, ArrowUp } from "lucide-react"
import { Input } from "../components/ui/input"
import { Button } from "../components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "../components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/table"
import { Skeleton } from "../components/ui/skeleton"
import { ThemeToggle } from "../components/theme-toggle"
import { EmailDialog } from "../components/email-dialog"
import { AddressLink } from "../components/address-link"

// Interface matching the actual email data structure from the database
interface EmailResult {
  _id: string
  messageId: string
  date: string
  from: string
  to: string[] // Updated to be an array
  cc: string[]
  bcc: string[]
  subject: string
  body: string
  processedAt: {
    $date: string
  }
  indexed: boolean
}

// Some emails have hundreds of recipients, so each row only lists the first few
const MAX_RECIPIENTS = 3
// Longer subjects are cut off in the list; the opened email shows them in full
const MAX_SUBJECT_LENGTH = 80

const shortenSubject = (subject: string) =>
  subject.length > MAX_SUBJECT_LENGTH ? `${subject.substring(0, MAX_SUBJECT_LENGTH).trimEnd()}...` : subject

type SortOrder = "newest" | "oldest"

// The same email is often saved in several folders. Show it once and count the copies.
const groupCopies = (emails: EmailResult[]) => {
  const groups = new Map<string, { email: EmailResult; copies: number }>()

  for (const email of emails) {
    const key = JSON.stringify([email.from, email.date, email.subject, email.body, email.to, email.cc, email.bcc])
    const group = groups.get(key)
    if (group) group.copies++
    else groups.set(key, { email, copies: 1 })
  }

  return [...groups.values()]
}

// Stored dates are "yyyy-MM-dd HH:mm:ss", so they sort as text. Unreadable dates go last.
const compareDates = (a: string, b: string, order: SortOrder) => {
  const aValid = /^\d{4}-/.test(a)
  const bValid = /^\d{4}-/.test(b)
  if (!aValid || !bValid) return Number(bValid) - Number(aValid)
  return order === "newest" ? b.localeCompare(a) : a.localeCompare(b)
}

export default function Home() {
  const [searchQuery, setSearchQuery] = useState("")
  // The query behind the results on screen, which can differ from what is being typed
  const [submittedQuery, setSubmittedQuery] = useState("")
  const [openEmail, setOpenEmail] = useState<EmailResult | null>(null)
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest")
  const [isSearching, setIsSearching] = useState(false)
  const [results, setResults] = useState<EmailResult[]>([])
  const [hasSearched, setHasSearched] = useState(false)
  const [totalResults, setTotalResults] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [mounted, setMounted] = useState(false)

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 100 // Fixed page size of 100
  const [isChangingPage, setIsChangingPage] = useState(false)

  // One row per distinct email, sorted across all pages
  const rows = useMemo(
    () => groupCopies(results).sort((a, b) => compareDates(a.email.date, b.email.date, sortOrder)),
    [results, sortOrder],
  )

  // Fix hydration issues by only rendering after component is mounted
  useEffect(() => {
    setMounted(true)
  }, [])

  const API_BASE_URL = "http://localhost:5284/api"

  // Counts searches, so a slow response can't overwrite a newer one
  const latestSearch = useRef(0)

  const runSearch = async (query: string) => {
    const search = ++latestSearch.current

    setOpenEmail(null)
    setSearchQuery(query)
    setSubmittedQuery(query)
    setIsSearching(true)
    setHasSearched(true)
    setError(null)
    setCurrentPage(1) // Reset to first page on new search

    try {
      // Connect to the actual API endpoint with fixed page size of 100
      const response = await fetch(
        `${API_BASE_URL}/search?query=${encodeURIComponent(query)}&page=1&pageSize=${pageSize}`,
      )

      if (!response.ok) {
        throw new Error(`Search failed with status: ${response.status}`)
      }

      const data = await response.json()
      if (search !== latestSearch.current) return

      // Handle the response based on your API's actual structure
      if (Array.isArray(data)) {
        setResults(data)
        setTotalResults(data.length)
      } else if (data.hits && Array.isArray(data.hits)) {
        setResults(data.hits)
        setTotalResults(data.total || data.hits.length)
      } else {
        setResults([])
        setTotalResults(0)
        setError("Unexpected response format from API")
      }
    } catch (error) {
      if (search !== latestSearch.current) return
      console.error("Search error:", error)
      setResults([])
      setTotalResults(0)
      setError(`Failed to search: ${error instanceof Error ? error.message : "Unknown error"}`)
    } finally {
      if (search === latestSearch.current) setIsSearching(false)
    }
  }

  // Runs a search and records it in the URL, so reload, back and shared links work
  const startSearch = (query: string) => {
    if (!query.trim()) return

    const url = `?q=${encodeURIComponent(query)}`
    if (url !== window.location.search) window.history.pushState(null, "", url)
    runSearch(query)
  }

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    startSearch(searchQuery)
  }

  const clearSearch = () => {
    latestSearch.current++
    setOpenEmail(null)
    setSearchQuery("")
    setSubmittedQuery("")
    setResults([])
    setTotalResults(0)
    setError(null)
    setHasSearched(false)
    setIsSearching(false)
  }

  // Show the search in the URL, on first load and after back or forward
  useEffect(() => {
    const showSearchFromUrl = () => {
      const query = new URLSearchParams(window.location.search).get("q")
      if (query?.trim()) runSearch(query)
      else clearSearch()
    }

    showSearchFromUrl()
    window.addEventListener("popstate", showSearchFromUrl)
    return () => window.removeEventListener("popstate", showSearchFromUrl)
    // Both functions only use state setters and a ref, so the first copies stay valid
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const changePage = async (newPage: number) => {
    if (newPage < 1 || newPage > Math.ceil(rows.length / pageSize)) return
    if (isChangingPage) return

    setIsChangingPage(true)
    const search = latestSearch.current

    try {
      console.log(`Fetching page ${newPage} with pageSize ${pageSize}`)
      const response = await fetch(
        `${API_BASE_URL}/search?query=${encodeURIComponent(submittedQuery)}&page=${newPage}&pageSize=${pageSize}`,
      )

      if (!response.ok) {
        throw new Error(`Failed to fetch page ${newPage}`)
      }

      const data = await response.json()

      if (search !== latestSearch.current) return

      if (Array.isArray(data)) {
        setResults(data)
      } else if (data.hits && Array.isArray(data.hits)) {
        setResults(data.hits)
      } else {
        throw new Error("Unexpected response format")
      }

      // Only update the page number after successfully fetching the data
      setCurrentPage(newPage)
    } catch (error) {
      console.error("Page change error:", error)
      setError(`Failed to load page ${newPage}: ${error instanceof Error ? error.message : "Unknown error"}`)
    } finally {
      setIsChangingPage(false)
    }
  }

  const downloadEmail = async (messageId: string) => {
    try {
      // Assuming there's a download endpoint that accepts messageId
      const response = await fetch(`${API_BASE_URL}/download?messageId=${encodeURIComponent(messageId)}`)

      if (!response.ok) {
        throw new Error(`Download failed with status: ${response.status}`)
      }

      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `email-${messageId.substring(1, 10).replace(/[<>]/g, "")}.txt`
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)
    } catch (error) {
      console.error("Download error:", error)
      alert("Failed to download email. Please try again later.")
    }
  }

  // Short date such as "24 Apr 2001, 14:26". Stored dates are in UTC.
  const formatDate = (dateStr: string): string => {
    const date = new Date(`${dateStr?.replace(" ", "T")}Z`)
    if (isNaN(date.getTime())) return "Unknown date"

    return date.toLocaleString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
    })
  }

  // The words to highlight, escaped so they match literally
  const searchTerms = submittedQuery
    .trim()
    .split(/\s+/)
    .filter((term) => term.length >= 3) // Skip very short terms
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  const termPattern = searchTerms.length > 0 ? searchTerms.join("|") : null

  // Excerpt around the first match, or from the start when the body has none
  const getExcerpt = (body: string, maxLength = 100) => {
    const text = (body ?? "").replace(/\s+/g, " ").trim()
    if (!text) return "No content"

    const match = termPattern ? text.search(new RegExp(termPattern, "i")) : -1
    const from = Math.max(0, Math.min(match - 40, text.length - maxLength))
    const excerpt = text.substring(from, from + maxLength)
    return `${from > 0 ? "..." : ""}${excerpt}${from + maxLength < text.length ? "..." : ""}`
  }

  // Highlight search terms in text. Returns React nodes, so email content is never parsed as HTML.
  const highlightSearchTerms = (text: string) => {
    if (!text || !termPattern) return text

    // Splitting on a capturing group puts the matches at the odd indexes
    return text
      .split(new RegExp(`(${termPattern})`, "gi"))
      .map((part, i) => (i % 2 === 1 ? <mark key={i}>{part}</mark> : part))
  }

  // Calculate pagination info
  const startIndex = (currentPage - 1) * pageSize + 1
  const endIndex = Math.min(currentPage * pageSize, rows.length)
  const totalPages = Math.ceil(rows.length / pageSize)

  // If not mounted yet, return a minimal UI to prevent hydration errors
  if (!mounted) {
    return <div className="min-h-screen bg-background"></div>
  }

  return (
    <div className="flex flex-col min-h-screen">
      <header className="border-b">
        <div className="container mx-auto py-6 px-4 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-2">
              <Mail className="h-6 w-6" />
              Enron Email Search
            </h1>
            <p className="text-muted-foreground">Search through the Enron email dataset</p>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="flex-1 container mx-auto py-8 px-4">
        <Card className="mb-8">
          <CardHeader>
            <CardTitle>Search Emails</CardTitle>
            <CardDescription>Enter keywords to search through the Enron email dataset</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSearch} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  type="search"
                  placeholder="Search by keywords, sender, or content..."
                  className="pl-8"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
              <Button type="submit" disabled={isSearching}>
                {isSearching ? "Searching..." : "Search"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {error && (
          <Card className="mb-8 border-destructive">
            <CardHeader className="text-destructive">
              <CardTitle>Error</CardTitle>
              <CardDescription>{error}</CardDescription>
            </CardHeader>
          </Card>
        )}

        {hasSearched && (
          <Card>
            <CardHeader>
              <CardTitle>Search Results</CardTitle>
              <CardDescription>
                {isSearching
                  ? "Searching..."
                  : results.length > 0
                    ? `Found ${totalResults} emails matching "${submittedQuery}"${
                      rows.length < results.length ? `, shown as ${rows.length} after grouping copies` : ""
                    }`
                    : `No emails found matching "${submittedQuery}"`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isSearching || isChangingPage ? (
                // Loading state
                <div className="space-y-4">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="space-y-2">
                      <Skeleton className="h-5 w-2/3" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-4/5" />
                    </div>
                  ))}
                </div>
              ) : results.length > 0 ? (
                <Table className="table-fixed min-w-[56rem]">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[34%]">Subject & Content</TableHead>
                      <TableHead className="w-[22%]">From</TableHead>
                      <TableHead className="w-[22%]">To</TableHead>
                      <TableHead className="w-[13%]" aria-sort={sortOrder === "newest" ? "descending" : "ascending"}>
                        <button
                          type="button"
                          className="flex items-center gap-1 hover:underline"
                          title={sortOrder === "newest" ? "Show oldest first" : "Show newest first"}
                          onClick={() => {
                            setSortOrder(sortOrder === "newest" ? "oldest" : "newest")
                            setCurrentPage(1)
                          }}
                        >
                          Date (UTC)
                          {sortOrder === "newest" ? <ArrowDown className="h-4 w-4" /> : <ArrowUp className="h-4 w-4" />}
                        </button>
                      </TableHead>
                      <TableHead className="w-[9%]">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.slice(startIndex - 1, endIndex).map(({ email, copies }) => (
                      <TableRow
                        key={email._id}
                        className="cursor-pointer"
                        onClick={() => {
                          // Selecting text in a row should not open the email
                          if (!window.getSelection()?.toString()) setOpenEmail(email)
                        }}
                      >
                        <TableCell className="whitespace-normal">
                          {/* A real button, so the email can also be opened with the keyboard */}
                          <button
                            type="button"
                            className="font-medium text-left hover:underline break-words"
                            title={email.subject}
                          >
                            {highlightSearchTerms(shortenSubject(email.subject || "(No Subject)"))}
                          </button>
                          <div className="text-sm text-muted-foreground break-words">
                            {highlightSearchTerms(getExcerpt(email.body))}
                          </div>
                          {copies > 1 && <div className="text-xs text-muted-foreground mt-1">{copies} copies</div>}
                        </TableCell>
                        <TableCell className="truncate" title={email.from}>
                          <AddressLink address={email.from} onSearch={startSearch} />
                        </TableCell>
                        <TableCell>
                          <div className="space-y-1">
                            {Array.isArray(email.to) && email.to.length > 0 ? (
                              email.to.slice(0, MAX_RECIPIENTS).map((recipient, i) => (
                                <div key={i} className="truncate" title={recipient}>
                                  <AddressLink address={recipient} onSearch={startSearch} />
                                </div>
                              ))
                            ) : (
                              <div className="text-muted-foreground italic">(No recipients)</div>
                            )}
                            {email.to?.length > MAX_RECIPIENTS && (
                              <div className="text-sm text-muted-foreground">
                                +{email.to.length - MAX_RECIPIENTS} more
                              </div>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-normal">{formatDate(email.date)}</TableCell>
                        <TableCell>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation() // Don't also open the email
                              downloadEmail(email.messageId)
                            }}
                            title="Download email"
                          >
                            <Download className="h-4 w-4" />
                            <span className="sr-only">Download</span>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  No emails found matching your search criteria.
                </div>
              )}
            </CardContent>
            {results.length > 0 && (
              <CardFooter className="flex flex-col sm:flex-row justify-between items-center gap-4 pt-6">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground whitespace-nowrap">
                    {startIndex} - {endIndex} of {rows.length}
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => changePage(currentPage - 1)}
                    disabled={currentPage === 1 || isChangingPage}
                    title="Previous page"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>

                  <div className="flex items-center mx-2">
                    <span className="text-sm">
                      Page {currentPage} of {totalPages}
                    </span>
                  </div>

                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => changePage(currentPage + 1)}
                    disabled={currentPage >= totalPages || isChangingPage}
                    title="Next page"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>

                  {isChangingPage && <RefreshCw className="h-4 w-4 animate-spin ml-2" />}
                </div>
              </CardFooter>
            )}
          </Card>
        )}
      </main>

      <EmailDialog
        email={openEmail}
        onClose={() => setOpenEmail(null)}
        onDownload={downloadEmail}
        onSearch={startSearch}
        formatDate={formatDate}
        highlight={highlightSearchTerms}
      />

      <footer className="border-t py-6">
        <div className="container mx-auto text-center text-sm text-muted-foreground">
          Enron Email Dataset Search Tool &copy; {new Date().getFullYear()}
        </div>
      </footer>
    </div>
  )
}

