/** The parts of Notion's API objects (version 2022-06-28) that Bloom reads. */

export interface RichText {
  type?: string
  plain_text: string
  href?: string | null
  annotations?: { bold?: boolean; italic?: boolean; code?: boolean; color?: string; underline?: boolean; strikethrough?: boolean }
}

export interface NotionBlock {
  object?: 'block'
  id: string
  type: string
  has_children?: boolean
  last_edited_time?: string
  archived?: boolean
  in_trash?: boolean
  // The block's content lives under a key named after its type, e.g. block.toggle.rich_text
  [key: string]: unknown
}

export interface NotionPage {
  object: 'page'
  id: string
  url?: string
  last_edited_time: string
  archived?: boolean
  in_trash?: boolean
  parent?: { type: string; database_id?: string; page_id?: string }
  properties: Record<string, NotionProperty>
}

export interface NotionDatabase {
  object: 'database'
  id: string
  url?: string
  title?: RichText[]
  last_edited_time?: string
  parent?: { type: string; page_id?: string }
  properties: Record<string, { id: string; name?: string; type: string; select?: { options: { name: string }[] }; status?: { options: { name: string }[] }; multi_select?: { options: { name: string }[] } }>
}

export interface NotionProperty {
  id?: string
  type: string
  title?: RichText[]
  rich_text?: RichText[]
  select?: { name: string } | null
  status?: { name: string } | null
  multi_select?: { name: string }[]
  number?: number | null
  url?: string | null
  email?: string | null
  checkbox?: boolean
  date?: { start: string } | null
  formula?: { type: string; string?: string; number?: number; boolean?: boolean }
}

/** A block with its children already loaded. */
export interface BlockNode {
  id: string
  type: string
  rich: RichText[]
  text: string
  edited: string
  children: BlockNode[]
  /** For table rows: the cells' rich text. */
  cells?: RichText[][]
  /** For tables: whether the first row is a header. */
  header?: boolean
  /** For child pages: the page title. */
  title?: string
  toggleable?: boolean
}
