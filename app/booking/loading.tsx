import { Header } from "@/components/header"

export default function BookingLoading() {
  return (
    <>
      <Header />
      <main aria-busy="true" aria-label="Loading booking page" className="mx-auto flex min-h-[60vh] w-full max-w-[80rem] flex-col gap-6 px-8 py-16 lg:px-20">
        <p role="status" className="sr-only">Loading booking page</p>
        <div aria-hidden="true" className="h-8 w-56 animate-pulse rounded-md bg-muted" />
        <div aria-hidden="true" className="h-5 w-full max-w-2xl animate-pulse rounded-md bg-muted" />
        <div aria-hidden="true" className="h-56 w-full animate-pulse rounded-xl bg-card" />
      </main>
    </>
  )
}
