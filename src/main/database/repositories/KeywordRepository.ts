import { v4 as uuidv4 } from 'uuid'
import { db } from '../database'
import type { KeywordGroup, KeywordEntry, KeywordGroupColor } from '../../../shared/types/job.types'

interface GroupRow { id: string; name: string; description: string; color: string; is_enabled: number; created_at: string; updated_at: string; total_matches: number }
interface EntryRow { id: string; group_id: string; keyword: string; is_enabled: number; is_case_sensitive: number; is_whole_word: number; match_count: number; created_at: string }

function rowToEntry(row: EntryRow): KeywordEntry {
  return { id: row.id, groupId: row.group_id, keyword: row.keyword, isEnabled: Boolean(row.is_enabled), isCaseSensitive: Boolean(row.is_case_sensitive), isWholeWord: Boolean(row.is_whole_word), matchCount: row.match_count, createdAt: row.created_at }
}

function rowToGroup(row: GroupRow, entries: KeywordEntry[]): KeywordGroup {
  return { id: row.id, name: row.name, description: row.description, color: row.color as KeywordGroupColor, isEnabled: Boolean(row.is_enabled), keywords: entries, createdAt: row.created_at, updatedAt: row.updated_at, totalMatches: row.total_matches }
}

class KeywordRepository {
  getAll(): KeywordGroup[] {
    const groups = db.prepare('SELECT * FROM keyword_groups ORDER BY created_at ASC').all() as GroupRow[]
    const allEntries = db.prepare('SELECT * FROM keyword_entries ORDER BY created_at ASC').all() as EntryRow[]
    const entryMap = new Map<string, KeywordEntry[]>()
    for (const e of allEntries) {
      const mapped = rowToEntry(e)
      const arr = entryMap.get(e.group_id) ?? []
      arr.push(mapped)
      entryMap.set(e.group_id, arr)
    }
    return groups.map((g) => rowToGroup(g, entryMap.get(g.id) ?? []))
  }

  getEnabledEntries(): KeywordEntry[] {
    return (db.prepare(`SELECT ke.* FROM keyword_entries ke JOIN keyword_groups kg ON kg.id=ke.group_id WHERE ke.is_enabled=1 AND kg.is_enabled=1`).all() as EntryRow[]).map(rowToEntry)
  }

  findGroupById(id: string): KeywordGroup | null {
    const group = db.prepare('SELECT * FROM keyword_groups WHERE id=?').get(id) as GroupRow | undefined
    if (!group) { return null }
    const entries = (db.prepare('SELECT * FROM keyword_entries WHERE group_id=? ORDER BY created_at ASC').all(id) as EntryRow[]).map(rowToEntry)
    return rowToGroup(group, entries)
  }

  createGroup(data: { name: string; description: string; color: KeywordGroupColor; isEnabled: boolean }): KeywordGroup {
    const id = uuidv4(); const now = new Date().toISOString()
    db.prepare('INSERT INTO keyword_groups (id,name,description,color,is_enabled,created_at,updated_at) VALUES (?,?,?,?,?,?,?)').run(id, data.name, data.description, data.color, data.isEnabled ? 1 : 0, now, now)
    return this.findGroupById(id)!
  }

  updateGroup(id: string, data: { name?: string; description?: string; color?: KeywordGroupColor; isEnabled?: boolean }): KeywordGroup | null {
    const existing = this.findGroupById(id)
    if (!existing) { return null }
    db.prepare('UPDATE keyword_groups SET name=?,description=?,color=?,is_enabled=?,updated_at=? WHERE id=?').run(data.name ?? existing.name, data.description ?? existing.description, data.color ?? existing.color, (data.isEnabled ?? existing.isEnabled) ? 1 : 0, new Date().toISOString(), id)
    return this.findGroupById(id)
  }

  deleteGroup(id: string): void { db.prepare('DELETE FROM keyword_groups WHERE id=?').run(id) }

  toggleGroup(id: string, isEnabled: boolean): void {
    db.prepare('UPDATE keyword_groups SET is_enabled=?,updated_at=? WHERE id=?').run(isEnabled ? 1 : 0, new Date().toISOString(), id)
  }

  addKeyword(groupId: string, data: { keyword: string; isEnabled: boolean; isCaseSensitive: boolean; isWholeWord: boolean }): KeywordEntry {
    const id = uuidv4(); const now = new Date().toISOString()
    db.prepare('INSERT INTO keyword_entries (id,group_id,keyword,is_enabled,is_case_sensitive,is_whole_word,created_at) VALUES (?,?,?,?,?,?,?)').run(id, groupId, data.keyword, data.isEnabled ? 1 : 0, data.isCaseSensitive ? 1 : 0, data.isWholeWord ? 1 : 0, now)
    return rowToEntry(db.prepare('SELECT * FROM keyword_entries WHERE id=?').get(id) as EntryRow)
  }

  updateKeyword(id: string, data: { keyword?: string; isEnabled?: boolean; isCaseSensitive?: boolean; isWholeWord?: boolean }): KeywordEntry | null {
    const existing = db.prepare('SELECT * FROM keyword_entries WHERE id=?').get(id) as EntryRow | undefined
    if (!existing) { return null }
    db.prepare('UPDATE keyword_entries SET keyword=?,is_enabled=?,is_case_sensitive=?,is_whole_word=? WHERE id=?').run(data.keyword ?? existing.keyword, (data.isEnabled ?? Boolean(existing.is_enabled)) ? 1 : 0, (data.isCaseSensitive ?? Boolean(existing.is_case_sensitive)) ? 1 : 0, (data.isWholeWord ?? Boolean(existing.is_whole_word)) ? 1 : 0, id)
    return rowToEntry(db.prepare('SELECT * FROM keyword_entries WHERE id=?').get(id) as EntryRow)
  }

  deleteKeyword(id: string): void { db.prepare('DELETE FROM keyword_entries WHERE id=?').run(id) }
  toggleKeyword(id: string, isEnabled: boolean): void { db.prepare('UPDATE keyword_entries SET is_enabled=? WHERE id=?').run(isEnabled ? 1 : 0, id) }

  incrementMatchCount(entryId: string): void {
    db.prepare('UPDATE keyword_entries SET match_count=match_count+1 WHERE id=?').run(entryId)
    db.prepare('UPDATE keyword_groups SET total_matches=total_matches+1 WHERE id=(SELECT group_id FROM keyword_entries WHERE id=?)').run(entryId)
  }

  getTopKeywords(limit = 10): Array<{ keyword: string; groupName: string; groupColor: string; matchCount: number }> {
    const rows = db.prepare(`SELECT ke.keyword,ke.match_count,kg.name AS group_name,kg.color AS group_color FROM keyword_entries ke JOIN keyword_groups kg ON kg.id=ke.group_id ORDER BY ke.match_count DESC LIMIT ?`).all(limit) as Array<{ keyword: string; match_count: number; group_name: string; group_color: string }>
    return rows.map((r) => ({ keyword: r.keyword, groupName: r.group_name, groupColor: r.group_color, matchCount: r.match_count }))
  }
}

export const keywordRepository = new KeywordRepository()
