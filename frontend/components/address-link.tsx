// An email address that searches for that address when clicked
export function AddressLink({ address, onSearch }: { address: string; onSearch: (query: string) => void }) {
  return (
    <button
      type="button"
      className="max-w-full truncate text-left align-bottom hover:underline"
      title={`Search for emails from or to ${address}`}
      onClick={(e) => {
        e.stopPropagation() // Don't also open the email
        onSearch(address)
      }}
    >
      {address}
    </button>
  )
}
