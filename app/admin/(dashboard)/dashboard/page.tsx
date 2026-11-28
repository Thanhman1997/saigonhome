import Link from "next/link"
import { ArrowRight, CheckCircle2, Star, Tag, CalendarDays, MessageSquare } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { getAdminBookingOverviewData, getAllEventsAdmin, getAllQuestions, getDashboardOverview } from "@/lib/admin-data"
import { AdminBookingOverview } from "@/components/admin/booking-overview"
import { AdminQuestionsOverview } from "@/components/admin/admin-questions-overview"

const vietnamDateFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" })
export const metadata = { title: "Tổng quan hôm nay | Admin" }

export default async function DashboardPage() {
  const now = new Date()
  const today = vietnamDateFormatter.format(now)
  const [overview, events, bookingRows, questions] = await Promise.all([
    getDashboardOverview(),
    getAllEventsAdmin(),
    getAdminBookingOverviewData(),
    getAllQuestions(),
  ])
  const { pendingQuestions, pendingReviews, pendingChangeRequests } = overview
  const answeredQuestions = questions.filter((question) => question.status === "answered").length
  const endingSoon = events.filter((event) => {
    if (!event.active || !event.endDate) return false
    const endOfPromotion = new Date(`${event.endDate}T23:59:59+07:00`)
    const remaining = endOfPromotion.getTime() - now.getTime()
    return remaining >= 0 && remaining < 7 * 86400000
  }).length

  const tasks = [
    { label: "Yêu cầu đổi hoặc hủy lịch", count: pendingChangeRequests, detail: "Khách đang chờ xử lý yêu cầu", href: "/admin/bookings", icon: CalendarDays },
    { label: "Câu hỏi cần phản hồi", count: pendingQuestions, detail: "Trả lời thắc mắc của khách", href: "/admin/dashboard#unanswered-questions", icon: MessageSquare },
    { label: "Đánh giá cần duyệt", count: pendingReviews, detail: "Kiểm tra trước khi đăng công khai", href: "/admin/reviews", icon: Star },
    { label: "Ưu đãi sắp kết thúc", count: endingSoon, detail: "Kết thúc trong 7 ngày tới", href: "/admin/promotions", icon: Tag },
  ].filter((task) => task.count > 0)

  return (
    <div className="rounded-2xl border border-border bg-card px-5 py-6 sm:px-8 sm:py-8">
      <div className="flex flex-col gap-8 sm:gap-10">
        <header className="flex flex-col gap-2 border-b border-border pb-5">
          <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">LOTUS WELLNESS</h1>
          <p className="text-base uppercase tracking-wide text-muted-foreground sm:text-lg">Administration Dashboard</p>
        </header>

        <AdminBookingOverview bookings={bookingRows} today={today} now={now.toISOString()} />

        <section id="unanswered-questions" aria-labelledby="question-summary-title" className="flex scroll-mt-24 flex-col gap-5">
          <h2 id="question-summary-title" className="text-lg font-semibold uppercase tracking-wide text-foreground">03. CUSTOMER QUESTIONS</h2>
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-xl font-semibold text-foreground">Chưa trả lời</h3>
              <Badge variant="secondary" className="rounded-full px-3 py-1 text-base font-medium">Pending · {pendingQuestions}</Badge>
            </div>
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-xl font-semibold text-foreground">Đã trả lời</h3>
              <Badge variant="default" className="rounded-full px-3 py-1 text-base font-medium">Answered · {answeredQuestions}</Badge>
            </div>
            <p className="text-sm text-muted-foreground">Tìm kiếm · Xóa từng câu · Xóa toàn bộ</p>
            <details className="group border-t border-border pt-3">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-md px-1 py-2 text-sm font-medium text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                <span>Mở danh sách và công cụ quản lý câu hỏi</span>
                <ArrowRight aria-hidden="true" className="size-4 transition-transform group-open:rotate-90" />
              </summary>
              <div className="pt-4">
                <AdminQuestionsOverview questions={questions} />
              </div>
            </details>
          </div>
        </section>

        <details className="group border-t border-border pt-3">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-md px-1 py-2 text-sm font-medium text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            <span>Việc khác cần xử lý</span>
            {tasks.length > 0 && <Badge variant="destructive">{tasks.reduce((total, task) => total + task.count, 0)} việc</Badge>}
          </summary>
          <Card className="mt-3">
            <CardHeader>
              <CardTitle>Việc cần xử lý</CardTitle>
              <p className="text-sm text-muted-foreground">Các mục đang cần bạn chú ý</p>
            </CardHeader>
            <CardContent className="flex flex-col gap-1">
              {tasks.length > 0 ? tasks.map(({ label, count, detail, href, icon: Icon }) => (
                <Link key={label} href={href} className="flex items-center gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><Icon className="size-4" aria-hidden="true" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-foreground">{label}</span>
                    <span className="block text-sm text-muted-foreground">{detail}</span>
                  </span>
                  <Badge variant="secondary" className="shrink-0">{count}</Badge>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Link>
              )) : (
                <div className="flex items-center gap-3 rounded-lg bg-muted/50 px-4 py-5">
                  <CheckCircle2 className="size-5 shrink-0 text-primary" aria-hidden="true" />
                  <div>
                    <p className="font-medium text-foreground">Không có việc gấp</p>
                    <p className="text-sm text-muted-foreground">Bạn đã xử lý hết các mục cần ưu tiên.</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </details>
      </div>
    </div>
  )
}
