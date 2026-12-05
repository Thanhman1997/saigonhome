import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  assertAdmin: vi.fn(),
  transaction: vi.fn(),
  revalidatePath: vi.fn(),
  and: vi.fn((...conditions: unknown[]) => ({ op: "and", conditions })),
  eq: vi.fn((column: unknown, value: unknown) => ({ op: "eq", column, value })),
  inArray: vi.fn((column: unknown, values: unknown[]) => ({ op: "inArray", column, values })),
  sql: vi.fn(() => ({})),
  lt: vi.fn(() => ({})),
  tables: {
    questions: { id: "questions.id", status: "questions.status" },
    kakaoNotifications: { questionId: "kakao_notifications.question_id" },
    contactSubmissionRateLimits: { ipHash: "contact_submission_rate_limits.ip_hash", windowStartedAt: "contact_submission_rate_limits.window_started_at" },
  },
}))

vi.mock("@/lib/admin-auth", () => ({ assertAdmin: mocks.assertAdmin }))
vi.mock("@/lib/db", () => ({ db: { transaction: mocks.transaction } }))
vi.mock("@/lib/db/schema", () => mocks.tables)
vi.mock("drizzle-orm", () => ({ and: mocks.and, eq: mocks.eq, inArray: mocks.inArray, sql: mocks.sql, lt: mocks.lt }))
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }))
vi.mock("next/headers", () => ({ headers: vi.fn() }))
vi.mock("next/server", () => ({ after: vi.fn() }))
vi.mock("@/lib/client-ip", () => ({ clientIpFromHeaders: vi.fn() }))
vi.mock("@/lib/transactional-email", () => ({ sendTransactionalEmail: vi.fn() }))
vi.mock("@/lib/kakao-notifications", () => ({ enqueueQuestionKakaoNotification: vi.fn() }))
vi.mock("@/lib/admin-web-push", () => ({ sendAdminPushNotification: vi.fn() }))
vi.mock("@/lib/security", () => ({ escapeHtml: (value: string) => value }))

import { deleteAllAnsweredQuestions, deleteAnsweredQuestions } from "./questions"

function configureTransaction(answeredIds: number[]) {
  const rowsToDelete = answeredIds.map((id) => ({ id }))
  const selectChain = {
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    for: vi.fn(async () => rowsToDelete),
  }
  const deleteCalls: unknown[] = []
  const tx = {
    select: vi.fn(() => selectChain),
    delete: vi.fn((table: unknown) => {
      deleteCalls.push(table)
      return {
        where: vi.fn(() => ({
          returning: vi.fn(async () => table === mocks.tables.questions ? rowsToDelete : []),
        })),
      }
    }),
  }
  mocks.transaction.mockImplementation(async (work: (transaction: typeof tx) => Promise<unknown>) => work(tx))
  return { tx, deleteCalls, selectChain }
}

describe("answered question deletion", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.assertAdmin.mockResolvedValue(undefined)
  })

  it("authorizes first and deletes only locked answered rows and their notifications", async () => {
    const { tx, deleteCalls, selectChain } = configureTransaction([12])
    const result = await deleteAnsweredQuestions([12, 13])

    expect(result).toEqual({ success: true, deleted: 1 })
    expect(mocks.eq).toHaveBeenCalledWith(mocks.tables.questions.status, "answered")
    expect(selectChain.for).toHaveBeenCalledWith("update")
    expect(deleteCalls).toEqual([mocks.tables.kakaoNotifications, mocks.tables.questions])
    expect(tx.delete).toHaveBeenCalledTimes(2)
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/dashboard")
  })

  it("does not delete unanswered rows when no answered row matches", async () => {
    const { tx } = configureTransaction([])
    const result = await deleteAnsweredQuestions([22])

    expect(result).toEqual({ success: true, deleted: 0 })
    expect(tx.delete).not.toHaveBeenCalled()
    expect(mocks.eq).toHaveBeenCalledWith(mocks.tables.questions.status, "answered")
  })

  it("bulk delete is also limited to answered rows", async () => {
    const { tx, deleteCalls } = configureTransaction([31, 32])
    const result = await deleteAllAnsweredQuestions()

    expect(result).toEqual({ success: true, deleted: 2 })
    expect(mocks.eq).toHaveBeenCalledWith(mocks.tables.questions.status, "answered")
    expect(deleteCalls).toEqual([mocks.tables.kakaoNotifications, mocks.tables.questions])
    expect(tx.delete).toHaveBeenCalledTimes(2)
  })

  it("rejects unauthenticated deletion without opening a database transaction", async () => {
    mocks.assertAdmin.mockRejectedValueOnce(new Error("Unauthorized"))
    const result = await deleteAllAnsweredQuestions()

    expect(result).toEqual({ success: false, error: "Unauthorized" })
    expect(mocks.transaction).not.toHaveBeenCalled()
  })
})
