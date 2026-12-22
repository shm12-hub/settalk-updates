import { sqliteTable,text,integer } from 'drizzle-orm/sqlite-core'
export const offices=sqliteTable('offices',{id:text('id').primaryKey(),rev:integer('rev').notNull(),data:text('data').notNull()})
