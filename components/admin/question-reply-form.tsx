"use client"

import { useState, useTransition } from "react"
import { Loader2, RotateCw, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { replyToQuestion, resendQuestionReplyEmail } from "@/app/actions/questions"

export function QuestionReplyForm({ questionId, locale = "en" }: { questionId: number; locale?: "en" | "vi" }) {
  const [reply, setReply] = useState("")
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<"sent" | "email-failed" | null>(null)
  const copy = locale === "vi"
    ? { sent: "Đã gửi phản hồi đến email của khách.", failed: "Đã lưu câu trả lời nhưng chưa gửi được email. Hãy tải lại trang để thử gửi lại.", placeholder: "Nhập nội dung phản hồi...", send: "Gửi phản hồi" }
    : { sent: "Reply sent to the customer's email.", failed: "Your reply was saved, but the email could not be sent. Use \"Resend email\" after refreshing.", placeholder: "Write your reply...", send: "Send reply" }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    startTransition(async () => {
      const result = await replyToQuestion(questionId, reply)
      if (result.success) {
        setOutcome(result.emailSent ? "sent" : "email-failed")
      } else {
        setError(result.error)
      }
    })
  }

  if (outcome === "sent") {
    return <p className="text-sm text-muted-foreground">{copy.sent}</p>
  }

  if (outcome === "email-failed") {
    return (
      <p role="alert" className="text-sm text-destructive">{copy.failed}</p>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2">
      <Textarea
        value={reply}
        onChange={(e) => setReply(e.target.value)}
        placeholder={copy.placeholder}
        rows={3}
        maxLength={5000}
        required
        disabled={isPending}
      />
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="submit" size="sm" disabled={isPending} className="w-fit gap-2">
        {isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
        {copy.send}
      </Button>
    </form>
  )
}

export function ResendReplyEmailButton({ questionId, locale = "en" }: { questionId: number; locale?: "en" | "vi" }) {
  const [isPending, startTransition] = useTransition()
  const [message, setMessage] = useState<string | null>(null)
  const feedback = locale === "vi"
    ? { sent: "Đã gửi email.", failed: "Gửi email chưa thành công. Hãy thử lại sau." }
    : { sent: "Email sent.", failed: "Email still failed. Try again later." }

  function handleClick() {
    setMessage(null)
    startTransition(async () => {
      const result = await resendQuestionReplyEmail(questionId)
      if (!result.success) setMessage(result.error)
      else setMessage(result.emailSent ? feedback.sent : feedback.failed)
    })
  }

  return (
    <div className="flex items-center gap-3">
      <Button type="button" size="sm" variant="outline" onClick={handleClick} disabled={isPending} className="gap-2">
        {isPending ? <Loader2 className="size-4 animate-spin" /> : <RotateCw className="size-4" />}
        {locale === "vi" ? "Gửi lại email" : "Resend email"}
      </Button>
      {message && (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}
    </div>
  )
}
