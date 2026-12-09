import { sql } from "drizzle-orm"
import { bigint, check, customType, index, integer, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core"

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" })

export const mediaAssets = pgTable("media_assets", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  visibility: text("visibility").notNull().default("private"),
  currentVersionId: uuid("current_version_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check("media_assets_name_check", sql`length(${table.name}) BETWEEN 1 AND 255`),
  check("media_assets_visibility_check", sql`${table.visibility} IN ('private', 'public')`),
])

export const mediaVersions = pgTable("media_versions", {
  id: uuid("id").primaryKey().defaultRandom(),
  assetId: uuid("asset_id").notNull().references(() => mediaAssets.id),
  mimeType: text("mime_type").notNull(),
  byteSize: bigint("byte_size", { mode: "number" }).notNull(),
  sha256: text("sha256").notNull(),
  visibility: text("visibility").notNull().default("private"),
  status: text("status").notNull().default("uploading"),
  width: integer("width"),
  height: integer("height"),
  durationMs: bigint("duration_ms", { mode: "number" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check("media_versions_mime_type_check", sql`${table.mimeType} IN ('image/jpeg', 'image/png', 'image/gif', 'image/webp', 'video/mp4', 'video/webm')`),
  check("media_versions_byte_size_check", sql`${table.byteSize} > 0 AND ${table.byteSize} <= 157286400`),
  check("media_versions_sha256_check", sql`${table.sha256} ~ '^[a-f0-9]{64}$'`),
  check("media_versions_visibility_check", sql`${table.visibility} IN ('private', 'public')`),
  check("media_versions_status_check", sql`${table.status} IN ('uploading', 'ready', 'failed')`),
  check("media_versions_width_check", sql`${table.width} > 0`),
  check("media_versions_height_check", sql`${table.height} > 0`),
  check("media_versions_duration_ms_check", sql`${table.durationMs} > 0`),
  index("media_versions_ready_sha_visibility_idx").on(table.sha256, table.visibility).where(sql`${table.status} = 'ready'`),
])

export const mediaChunks = pgTable("media_chunks", {
  versionId: uuid("version_id").notNull().references(() => mediaVersions.id),
  chunkIndex: integer("chunk_index").notNull(),
  data: bytea("data").notNull(),
}, (table) => [
  primaryKey({ columns: [table.versionId, table.chunkIndex] }),
  check("media_chunks_chunk_index_check", sql`${table.chunkIndex} >= 0`),
  check("media_chunks_data_check", sql`octet_length(${table.data}) BETWEEN 1 AND 1048576`),
])

export const websiteMediaUploads = pgTable("website_media_uploads", {
  versionId: uuid("version_id").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

export const mediaReferences = pgTable("media_references", {
  id: uuid("id").primaryKey().defaultRandom(),
  assetId: uuid("asset_id").notNull().references(() => mediaAssets.id),
  versionId: uuid("version_id").references(() => mediaVersions.id),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  fieldPath: text("field_path").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [unique("media_references_entity_type_entity_id_field_path_key").on(table.entityType, table.entityId, table.fieldPath)])
