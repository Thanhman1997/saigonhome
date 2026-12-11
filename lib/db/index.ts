import { drizzle } from "drizzle-orm/node-postgres"
import { getGuardedPool } from "./safety"
import * as schema from "./schema"

export const pool = getGuardedPool("main", 5)
export const db = drizzle(pool, { schema })
