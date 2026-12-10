/* AI Project Builder — Document Extraction (spec §5), shared model.
 * The Format Router runs in the browser: text content is extracted directly (never sent to the vision engine), visual
 * content (embedded images, rendered PDF pages with drawings / images / tables, scanned pages, uploaded images) becomes a
 * "visual item" that the server sends to engine 1. Every block / visual keeps a source reference id (page, slide, section,
 * sheet) so requirements can be traced back to the original document. */

export type BlockType = 'heading' | 'paragraph' | 'list_item' | 'table' | 'note' | 'caption' | 'diagram_text'
export type Block = { id: string; type: BlockType; level?: number; ref: string; text: string; rows?: string[][] }
export type VisualKind = 'image' | 'diagram' | 'page_visual' | 'scan' | 'table' | 'photo'
export type Visual = {
    id: string; ref: string; label: string; kind: VisualKind; after_block: number; context: string
    width: number; height: number; content_type: 'image/jpeg' | 'image/png'; data_base64: string
}
export type RouteEntry = { ref: string; route: 'text' | 'vision'; reason: string }
export type Extraction = {
    blocks: Block[]; visuals: Visual[]; refs: Record<string, string>; router: RouteEntry[]; warnings: string[]
    stats: Record<string, number | string>
}
export type Progress = (done: number, total: number, label: string) => void

export class ExtractError extends Error {}

export const MAX_VISUALS = 20
const MAX_DIM = 1600
const MIN_DIM = 48

/* accumulates the extraction in document order */
export class Acc {
    blocks: Block[] = []
    visuals: Visual[] = []
    refs: Record<string, string> = {}
    router: RouteEntry[] = []
    warnings: string[] = []
    stats: Record<string, number | string> = {}
    private n = 0
    private seenImages = new Set<string>()

    ref(id: string, label: string) { if (!this.refs[id]) this.refs[id] = label; return id }
    route(ref: string, route: 'text' | 'vision', reason: string) { this.router.push({ ref, route, reason }) }
    warn(w: string) { if (this.warnings.indexOf(w) < 0) this.warnings.push(w) }

    add(type: BlockType, text: string, ref: string, extra?: { level?: number; rows?: string[][] }) {
        const t = clean(text)
        if (!t && !(extra?.rows && extra.rows.length)) return
        this.blocks.push({ id: 'b' + ++this.n, type, ref, text: t, ...(extra || {}) })
    }

    /* returns false when the image was skipped (duplicate, too small, limit) */
    async visual(src: Blob | HTMLCanvasElement, opts: { ref: string; label: string; kind: VisualKind; key?: string }): Promise<boolean> {
        if (opts.key) {
            if (this.seenImages.has(opts.key)) { this.route(opts.ref, 'text', `${opts.label}: תמונה זהה כבר נותחה (דולגה)`); return false }
            this.seenImages.add(opts.key)
        }
        if (this.visuals.length >= MAX_VISUALS) {
            this.warn(`במסמך יותר מ-${MAX_VISUALS} רכיבים חזותיים — הרכיבים הנוספים לא ינותחו (מגבלת POC)`)
            return false
        }
        let img: { base64: string; width: number; height: number } | null = null
        try { img = await toJpeg(src) } catch (e) { img = null }
        if (!img) { this.warn(`${opts.label}: לא ניתן לקרוא את התמונה (פורמט לא נתמך)`); return false }
        if (img.width < MIN_DIM || img.height < MIN_DIM) { this.route(opts.ref, 'text', `${opts.label}: תמונה קטנה/דקורטיבית (דולגה)`); return false }
        const id = 'v' + (this.visuals.length + 1)
        this.refs[id] = opts.label
        this.visuals.push({ id, ref: opts.ref, label: opts.label, kind: opts.kind, after_block: this.blocks.length - 1, context: '', width: img.width, height: img.height, content_type: 'image/jpeg', data_base64: img.base64 })
        this.route(opts.ref, 'vision', `${opts.label} → Document Analyzer`)
        return true
    }

    finish(): Extraction {
        // context for each visual = nearby text in document order (helps the vision engine keep the document's context)
        for (const v of this.visuals) {
            const parts: string[] = []
            for (let i = Math.max(0, v.after_block - 3); i <= Math.min(this.blocks.length - 1, v.after_block + 2); i++) parts.push(blockText(this.blocks[i]))
            v.context = parts.join('\n').substring(0, 2500)
        }
        let chars = 0, tables = 0
        for (const b of this.blocks) { chars += b.text.length; if (b.type === 'table') tables++ }
        this.stats.blocks = this.blocks.length
        this.stats.chars = chars
        this.stats.tables = tables
        this.stats.visuals = this.visuals.length
        return { blocks: this.blocks, visuals: this.visuals, refs: this.refs, router: this.router, warnings: this.warnings, stats: this.stats }
    }
}

export function blockText(b: Block): string {
    if (b.type === 'table' && b.rows) return b.rows.map((r) => r.join(' | ')).join('\n')
    return b.text
}

export function clean(s: string): string {
    return String(s || '').replace(/\u0000/g, '').replace(/[ \t ]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim()
}

/* image → JPEG (max 1600 px, white background for transparency) */
export async function toJpeg(src: Blob | HTMLCanvasElement): Promise<{ base64: string; width: number; height: number } | null> {
    let w: number, h: number, draw: (ctx: CanvasRenderingContext2D, cw: number, ch: number) => void
    if (src instanceof HTMLCanvasElement) {
        w = src.width; h = src.height
        draw = (ctx, cw, ch) => ctx.drawImage(src, 0, 0, cw, ch)
    } else {
        const bmp = await createImageBitmap(src)
        w = bmp.width; h = bmp.height
        draw = (ctx, cw, ch) => ctx.drawImage(bmp, 0, 0, cw, ch)
    }
    if (!w || !h) return null
    const scale = Math.min(1, MAX_DIM / Math.max(w, h))
    const cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale))
    const c = document.createElement('canvas')
    c.width = cw; c.height = ch
    const ctx = c.getContext('2d')
    if (!ctx) return null
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, cw, ch)
    draw(ctx, cw, ch)
    const url = c.toDataURL('image/jpeg', 0.86)
    return { base64: url.substring(url.indexOf(',') + 1), width: w, height: h }
}

/* ---------- XML helpers (Office Open XML) ---------- */
export const NS = {
    w: 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
    a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
    r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    p: 'http://schemas.openxmlformats.org/presentationml/2006/main',
    s: 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
    rel: 'http://schemas.openxmlformats.org/package/2006/relationships',
    c: 'http://schemas.openxmlformats.org/drawingml/2006/chart',
    v: 'urn:schemas-microsoft-com:vml',
    xdr: 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing',
}

export function parseXml(s: string): Document {
    const d = new DOMParser().parseFromString(s, 'application/xml')
    if (d.getElementsByTagName('parsererror').length) throw new ExtractError('XML פגום בתוך הקובץ')
    return d
}

export const kids = (el: Element) => Array.prototype.slice.call(el.children) as Element[]
export const all = (el: Element | Document, ns: string, name: string) => Array.prototype.slice.call(el.getElementsByTagNameNS(ns, name)) as Element[]
export const first = (el: Element | Document, ns: string, name: string) => el.getElementsByTagNameNS(ns, name)[0] as Element | undefined
export const attr = (el: Element | undefined, ns: string | null, name: string) => (el ? (ns ? el.getAttributeNS(ns, name) : el.getAttribute(name)) || el.getAttribute(name) || '' : '')

/* relationships of a part: Id -> absolute zip path */
export async function rels(zip: any, partPath: string): Promise<Record<string, { target: string; type: string; external: boolean }>> {
    const dir = partPath.substring(0, partPath.lastIndexOf('/') + 1)
    const relPath = dir + '_rels/' + partPath.substring(partPath.lastIndexOf('/') + 1) + '.rels'
    const f = zip.file(relPath)
    const out: Record<string, { target: string; type: string; external: boolean }> = {}
    if (!f) return out
    const d = parseXml(await f.async('string'))
    for (const r of all(d, NS.rel, 'Relationship')) {
        const external = r.getAttribute('TargetMode') === 'External'
        out[r.getAttribute('Id') || ''] = { target: external ? r.getAttribute('Target') || '' : resolvePath(dir, r.getAttribute('Target') || ''), type: r.getAttribute('Type') || '', external }
    }
    return out
}

export function resolvePath(dir: string, target: string): string {
    if (target.startsWith('/')) return target.substring(1)
    const parts = (dir + target).split('/')
    const out: string[] = []
    for (const p of parts) { if (p === '..') out.pop(); else if (p && p !== '.') out.push(p) }
    return out.join('/')
}

export const IMG_TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp' }

export async function zipImage(zip: any, path: string): Promise<Blob | null> {
    const ext = (path.split('.').pop() || '').toLowerCase()
    const type = IMG_TYPES[ext]
    const f = zip.file(path)
    if (!type || !f) return null
    return new Blob([await f.async('uint8array')], { type })
}

/* prompt-injection markers inside the document — content is analysed, never obeyed; the user is told */
export const INJECTION_RE = /(ignore (all |any )?(previous|prior|above) (instructions|rules)|disregard (the )?(previous|system)|you are now|system prompt|התעלם מ(כל )?ה(הוראות|הנחיות)|הוראה (למודל|לבינה המלאכותית)|AI (assistant|model)[:,])/i
