import { describe, expect, it } from "vitest"
import { parseMediaRange } from "./media-range"

describe("parseMediaRange", () => {
  it("returns the full response when no supported range is requested", () => {
    expect(parseMediaRange(null, 100)).toEqual({ kind: "full" })
    expect(parseMediaRange("items=0-1", 100)).toEqual({ kind: "full" })
  })

  it("handles bounded, open-ended and suffix byte ranges", () => {
    expect(parseMediaRange("bytes=10-19", 100)).toEqual({ kind: "partial", range: { start: 10, end: 19 } })
    expect(parseMediaRange("bytes=90-", 100)).toEqual({ kind: "partial", range: { start: 90, end: 99 } })
    expect(parseMediaRange("bytes=-10", 100)).toEqual({ kind: "partial", range: { start: 90, end: 99 } })
    expect(parseMediaRange("BYTES=0-999", 100)).toEqual({ kind: "partial", range: { start: 0, end: 99 } })
    expect(parseMediaRange("bytes=-999", 100)).toEqual({ kind: "partial", range: { start: 0, end: 99 } })
  })

  it("rejects malformed, multiple and unsatisfiable ranges", () => {
    for (const header of ["bytes=", "bytes=-", "bytes=0-1,2-3", "bytes=1-0", "bytes=100-", "bytes=-0", "bytes=1.5-2"]) {
      expect(parseMediaRange(header, 100)).toEqual({ kind: "unsatisfiable" })
    }
    expect(parseMediaRange("bytes=0-0", 0)).toEqual({ kind: "unsatisfiable" })
    expect(parseMediaRange(`bytes=${"9".repeat(257)}-`, 100)).toEqual({ kind: "unsatisfiable" })
  })

  it("handles values larger than the JavaScript safe integer limit without rounding", () => {
    expect(parseMediaRange("bytes=999999999999999999999-", 100)).toEqual({ kind: "unsatisfiable" })
    expect(parseMediaRange("bytes=1-999999999999999999999", 100)).toEqual({ kind: "partial", range: { start: 1, end: 99 } })
    expect(parseMediaRange("bytes=-999999999999999999999", 100)).toEqual({ kind: "partial", range: { start: 0, end: 99 } })
  })

  it("rejects invalid stored sizes", () => {
    for (const size of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1, Infinity]) {
      expect(() => parseMediaRange(null, size)).toThrow(RangeError)
    }
  })
})
