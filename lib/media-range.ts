export type MediaByteRange = { start: number; end: number }

export type MediaRangeResult =
  | { kind: "full" }
  | { kind: "partial"; range: MediaByteRange }
  | { kind: "unsatisfiable" }

/** Parses one byte range. Unsupported units are ignored; multiple ranges are not supported. */
export function parseMediaRange(header: string | null, size: number): MediaRangeResult {
  if (!Number.isSafeInteger(size) || size < 0) throw new RangeError("Invalid media size")
  if (!header) return { kind: "full" }

  const value = header.trim()
  if (value.length > 256) return { kind: "unsatisfiable" }
  if (!/^bytes=/i.test(value)) return { kind: "full" }
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value)
  if (!match || (!match[1] && !match[2]) || size === 0) return { kind: "unsatisfiable" }

  const length = BigInt(size)
  if (!match[1]) {
    const suffix = BigInt(match[2])
    if (suffix === BigInt(0)) return { kind: "unsatisfiable" }
    const start = suffix >= length ? 0 : size - Number(suffix)
    return { kind: "partial", range: { start, end: size - 1 } }
  }

  const start = BigInt(match[1])
  if (start >= length) return { kind: "unsatisfiable" }
  const requestedEnd = match[2] ? BigInt(match[2]) : length - BigInt(1)
  if (requestedEnd < start) return { kind: "unsatisfiable" }
  const end = requestedEnd >= length ? length - BigInt(1) : requestedEnd
  return { kind: "partial", range: { start: Number(start), end: Number(end) } }
}
