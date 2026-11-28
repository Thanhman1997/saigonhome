"use client"

import { useMemo, useState, useTransition } from "react"
import { ArrowLeft, ArrowRight, MessageSquareText, Search, Trash2 } from "lucide-react"
import { deleteAllAnsweredQuestions, deleteAnsweredQuestions } from "@/app/actions/questions"
import { QuestionReplyForm, ResendReplyEmailButton } from "@/components/admin/question-reply-form"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { getAllQuestions } from "@/lib/admin-data"

type AdminQuestion = Awaited<ReturnType<typeof getAllQuestions>>[number]
type DeleteTarget = { kind: "all" } | { kind: "selected"; ids: number[] }

const PAGE_SIZE = 8
const dateTimeFormatter = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "medium", timeStyle: "short" })
const dateKeyFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" })

function formatDateTime(value: Date) {
  return dateTimeFormatter.format(value)
}

function getVietnamDateKey(value: Date) {
  return dateKeyFormatter.format(value)
}

export function AdminQuestionsOverview({ questions }: { questions: AdminQuestion[] }) {
  const [search, setSearch] = useState("")
  const [answeredDate, setAnsweredDate] = useState("")
  const [answeredPage, setAnsweredPage] = useState(1)
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [isDeleting, startTransition] = useTransition()

  const unansweredQuestions = useMemo(
    () => questions.filter((question) => question.status === "pending").slice().sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
    [questions],
  )
  const answeredQuestions = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("vi-VN")
    return questions
      .filter((question) => question.status === "answered")
      .filter((question) => {
        const searchableText = `${question.name} ${question.email} ${question.phone ?? ""} ${question.question} ${question.reply ?? ""}`.toLocaleLowerCase("vi-VN")
        const matchesQuery = !query || searchableText.includes(query)
        const matchesDate = !answeredDate || (question.repliedAt !== null && getVietnamDateKey(question.repliedAt) === answeredDate)
        return matchesQuery && matchesDate
      })
      .slice()
      .sort((a, b) => (b.repliedAt?.getTime() ?? 0) - (a.repliedAt?.getTime() ?? 0))
  }, [answeredDate, questions, search])

  const answeredCount = questions.filter((question) => question.status === "answered").length
  const selectedAnsweredIds = selectedIds.filter((id) => questions.some((question) => question.id === id && question.status === "answered"))
  const pageCount = Math.max(1, Math.ceil(answeredQuestions.length / PAGE_SIZE))
  const pageQuestions = answeredQuestions.slice((answeredPage - 1) * PAGE_SIZE, answeredPage * PAGE_SIZE)
  const allVisibleSelected = pageQuestions.length > 0 && pageQuestions.every((question) => selectedIds.includes(question.id))
  const deleteAll = deleteTarget?.kind === "all"
  const deleteCount = deleteAll ? answeredCount : deleteTarget?.ids.length ?? 0

  function toggleQuestion(questionId: number, checked: boolean) {
    setSelectedIds((current) => checked ? [...new Set([...current, questionId])] : current.filter((id) => id !== questionId))
  }

  function toggleVisibleQuestions(checked: boolean) {
    const visibleIds = pageQuestions.map((question) => question.id)
    setSelectedIds((current) => checked
      ? [...new Set([...current, ...visibleIds])]
      : current.filter((id) => !visibleIds.includes(id)))
  }

  function confirmDeletion() {
    if (!deleteTarget) return
    const target = deleteTarget
    setError(null)
    setNotice(null)
    startTransition(async () => {
      const result = target.kind === "all"
        ? await deleteAllAnsweredQuestions()
        : await deleteAnsweredQuestions(target.ids)
      if (!result.success) {
        setError(result.error)
        return
      }
      setSelectedIds([])
      setNotice(target.kind === "all"
        ? `Đã xóa ${result.deleted} câu hỏi đã trả lời.`
        : `Đã xóa ${result.deleted} câu hỏi đã chọn.`)
      setDeleteTarget(null)
      setAnsweredPage(1)
    })
  }

  return (
    <section aria-labelledby="question-overview-title" className="flex flex-col gap-5">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Chăm sóc khách hàng</p>
        <h2 id="question-overview-title" className="mt-1 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">Quản lý câu hỏi khách hàng</h2>
        <p className="mt-1 text-sm text-muted-foreground">Câu hỏi chưa trả lời và lịch sử phản hồi được quản lý riêng.</p>
      </header>

      {notice && <p role="status" className="text-sm font-medium text-primary">{notice}</p>}
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-border pb-4">
          <div>
                <CardTitle id="unanswered-questions-title">Câu hỏi chưa trả lời</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">Giữ nguyên danh sách cho đến khi phản hồi được lưu thành công.</p>
          </div>
          <Badge variant={unansweredQuestions.length > 0 ? "secondary" : "outline"} className="shrink-0 tabular-nums">{unansweredQuestions.length}</Badge>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 p-3 sm:p-4">
          {unansweredQuestions.length > 0 ? unansweredQuestions.map((question) => (
            <article key={question.id} className="flex flex-col gap-3 rounded-xl border border-border bg-background/70 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-medium text-foreground">{question.name}</h3>
                  <p className="break-all text-sm text-muted-foreground">{question.email}{question.phone ? ` · ${question.phone}` : ""}</p>
                </div>
                <time dateTime={question.createdAt.toISOString()} className="text-sm text-muted-foreground">Gửi lúc {formatDateTime(question.createdAt)}</time>
              </div>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">{question.question}</p>
              <details className="group rounded-lg border border-border bg-card px-3 py-2">
                <summary className="flex min-h-9 cursor-pointer list-none items-center gap-2 text-sm font-medium text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                  <MessageSquareText aria-hidden="true" className="size-4" />Trả lời khách
                </summary>
                <div className="pt-3"><QuestionReplyForm questionId={question.id} locale="vi" /></div>
              </details>
            </article>
          )) : (
            <Empty className="min-h-36 border border-dashed border-border">
              <EmptyHeader>
                <EmptyTitle>Đã xử lý hết câu hỏi mới</EmptyTitle>
                <EmptyDescription>Câu hỏi chưa trả lời sẽ xuất hiện tại đây.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-4 border-b border-border pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Câu hỏi đã trả lời</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">Lưu đầy đủ câu hỏi, câu trả lời và thời điểm phản hồi.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {selectedAnsweredIds.length > 0 && <Button type="button" variant="outline" size="sm" disabled={isDeleting} onClick={() => { setError(null); setDeleteTarget({ kind: "selected", ids: selectedAnsweredIds }) }}>
                <Trash2 data-icon="inline-start" aria-hidden="true" />Xóa đã chọn ({selectedAnsweredIds.length})
              </Button>}
              <Button type="button" variant="destructive" size="sm" disabled={answeredCount === 0 || isDeleting} onClick={() => { setError(null); setDeleteTarget({ kind: "all" }) }}>
                <Trash2 data-icon="inline-start" aria-hidden="true" />Xóa tất cả ({answeredCount})
              </Button>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="answered-question-search" className="text-xs text-muted-foreground">Tìm tên, email, câu hỏi hoặc câu trả lời</Label>
              <div className="relative">
                <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input id="answered-question-search" type="search" value={search} onChange={(event) => { setSearch(event.target.value); setAnsweredPage(1) }} placeholder="Nhập từ khóa" className="pl-9" />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="answered-question-date" className="text-xs text-muted-foreground">Ngày đã trả lời</Label>
              <Input id="answered-question-date" type="date" value={answeredDate} onChange={(event) => { setAnsweredDate(event.target.value); setAnsweredPage(1) }} />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p aria-live="polite" className="text-sm text-muted-foreground">{answeredQuestions.length} kết quả · {answeredCount} câu hỏi đã trả lời</p>
            {pageQuestions.length > 0 && <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm text-muted-foreground">
              <input type="checkbox" checked={allVisibleSelected} onChange={(event) => toggleVisibleQuestions(event.target.checked)} aria-label="Chọn tất cả câu hỏi đang hiển thị" className="size-4 accent-primary" />
              Chọn trang này
            </label>}
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 p-3 sm:p-4">
          {pageQuestions.length > 0 ? (
            <>
              {pageQuestions.map((question) => (
                <article key={question.id} className="flex flex-col gap-3 rounded-xl border border-border bg-background/70 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <input type="checkbox" checked={selectedIds.includes(question.id)} onChange={(event) => toggleQuestion(question.id, event.target.checked)} aria-label={`Chọn câu hỏi của ${question.name}`} className="mt-1 size-4 shrink-0 accent-primary" />
                      <div className="min-w-0">
                        <h3 className="font-medium text-foreground">{question.name}</h3>
                        <p className="break-all text-sm text-muted-foreground">{question.email}{question.phone ? ` · ${question.phone}` : ""}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">Đã trả lời</Badge>
                      <Button type="button" variant="ghost" size="icon" disabled={isDeleting} aria-label={`Xóa câu hỏi của ${question.name}`} onClick={() => { setError(null); setDeleteTarget({ kind: "selected", ids: [question.id] }) }} className="text-destructive hover:text-destructive">
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                  <div className="grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
                    <time dateTime={question.createdAt.toISOString()}>Câu hỏi gửi: {formatDateTime(question.createdAt)}</time>
                    {question.repliedAt && <time dateTime={question.repliedAt.toISOString()}>Đã phản hồi: {formatDateTime(question.repliedAt)}</time>}
                  </div>
                  <div className="rounded-lg bg-muted/60 p-3">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Câu hỏi</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">{question.question}</p>
                  </div>
                  <div className="rounded-lg border border-primary/15 bg-card p-3">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Câu trả lời</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">{question.reply}</p>
                  </div>
                  {question.replyEmailStatus !== "sent" && <div className="flex flex-col gap-2">
                    <p role="status" className="text-sm text-muted-foreground">Email phản hồi chưa được xác nhận đã gửi.</p>
                    <ResendReplyEmailButton questionId={question.id} locale="vi" />
                  </div>}
                </article>
              ))}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <p className="text-sm text-muted-foreground">Hiển thị {(answeredPage - 1) * PAGE_SIZE + 1}–{Math.min(answeredPage * PAGE_SIZE, answeredQuestions.length)} trên {answeredQuestions.length}</p>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" size="sm" disabled={answeredPage <= 1} onClick={() => setAnsweredPage((current) => Math.max(1, current - 1))}><ArrowLeft data-icon="inline-start" aria-hidden="true" />Trước</Button>
                  <span className="min-w-16 text-center text-sm tabular-nums text-muted-foreground">{answeredPage} / {pageCount}</span>
                  <Button type="button" variant="outline" size="sm" disabled={answeredPage >= pageCount} onClick={() => setAnsweredPage((current) => Math.min(pageCount, current + 1))}>Sau<ArrowRight data-icon="inline-end" aria-hidden="true" /></Button>
                </div>
              </div>
            </>
          ) : (
            <Empty className="min-h-36 border border-dashed border-border">
              <EmptyHeader>
                <EmptyTitle>{answeredCount === 0 ? "Chưa có câu hỏi đã trả lời" : "Không tìm thấy câu hỏi phù hợp"}</EmptyTitle>
                <EmptyDescription>{answeredCount === 0 ? "Sau khi phản hồi được lưu, câu hỏi sẽ xuất hiện tại đây." : "Thử từ khóa hoặc ngày trả lời khác."}</EmptyDescription>
              </EmptyHeader>
              {(search || answeredDate) && <Button type="button" variant="outline" onClick={() => { setSearch(""); setAnsweredDate(""); setAnsweredPage(1) }}>Xóa bộ lọc</Button>}
            </Empty>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={deleteTarget !== null} onOpenChange={(open) => { if (!open && !isDeleting) { setDeleteTarget(null); setError(null) } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{deleteAll ? "Xóa tất cả câu hỏi đã trả lời?" : `Xóa ${deleteCount} câu hỏi đã chọn?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteAll
                ? `Thao tác này sẽ xóa vĩnh viễn ${deleteCount} câu hỏi đã trả lời cùng câu trả lời và dữ liệu phản hồi. Câu hỏi chưa trả lời sẽ không bị xóa.`
                : `Thao tác này sẽ xóa vĩnh viễn ${deleteCount} câu hỏi đã chọn cùng câu trả lời liên quan. Câu hỏi chưa trả lời sẽ không bị ảnh hưởng.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Hủy</AlertDialogCancel>
            <AlertDialogAction disabled={isDeleting} onClick={(event) => { event.preventDefault(); confirmDeletion() }} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {isDeleting ? "Đang xóa…" : "Xác nhận xóa"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}
