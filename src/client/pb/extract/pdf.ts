/* PDF (pdf.js, loaded on demand): text layer per page (reference = page number), headings by font size, list items;
 * a page is ALSO rendered and routed to the vision engine when it holds images, vector drawings (diagrams) or a table
 * layout, and when it has no text layer at all (scanned page). Text pages are never sent to vision. */
import { Acc, Progress } from './common'

const MAX_PAGES = 60

let pdfjsPromise: Promise<any> | null = null
async function pdfjs(): Promise<any> {
    if (!pdfjsPromise) {
        pdfjsPromise = (async () => {
            // main-thread ("fake") worker: the worker module is bundled as a chunk, no separate worker URL / CSP change needed
            const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs')
            ;(globalThis as any).pdfjsWorker = worker
            return await import('pdfjs-dist/build/pdf.min.mjs')
        })()
    }
    return pdfjsPromise
}

type Line = { y: number; h: number; text: string; items: { x: number; w: number; str: string }[] }

export async function extractPdf(data: Uint8Array, acc: Acc, progress: Progress) {
    const lib = await pdfjs()
    let doc: any
    try {
        doc = await lib.getDocument({ data, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, stopAtErrors: false }).promise
    } catch (e: any) {
        if (e && e.name === 'PasswordException') throw new Error('קובץ ה-PDF מוגן בסיסמה')
        throw new Error('קובץ ה-PDF פגום או אינו ניתן לקריאה')
    }
    const OPS = lib.OPS
    const pages = Math.min(doc.numPages, MAX_PAGES)
    if (doc.numPages > MAX_PAGES) acc.warn(`המסמך כולל ${doc.numPages} עמודים — חולצו ${MAX_PAGES} הראשונים (מגבלת POC)`)
    let scanned = 0, rendered = 0
    for (let p = 1; p <= pages; p++) {
        progress(p - 1, pages, `עמוד ${p} מתוך ${pages}`)
        const page = await doc.getPage(p)
        const ref = acc.ref('p' + p, 'עמוד ' + p)
        const tc = await page.getTextContent()
        const lines = toLines(tc.items)
        const heights = lines.map((l) => l.h).filter((h) => h > 0).sort((a, b) => a - b)
        const median = heights.length ? heights[Math.floor(heights.length / 2)] : 10
        let chars = 0, tableLike = 0, para: string[] = []
        const flush = () => { if (para.length) { acc.add('paragraph', para.join(' '), ref); para = [] } }
        let prevY = 0
        for (const l of lines) {
            const t = l.text.trim()
            if (!t) continue
            chars += t.length
            if (l.items.length >= 3 && gaps(l) >= 2) tableLike++
            if (l.h >= median * 1.25 && t.length < 140) { flush(); acc.add('heading', t, ref, { level: l.h >= median * 1.7 ? 1 : 2 }); prevY = l.y; continue }
            if (/^([•\-–▪◦●*]|\d{1,2}[.)]|[א-ת][.)])\s+/.test(t)) { flush(); acc.add('list_item', t.replace(/^[•▪◦●]\s*/, ''), ref); prevY = l.y; continue }
            if (para.length && Math.abs(prevY - l.y) > l.h * 1.9) flush()
            para.push(t)
            prevY = l.y
        }
        flush()
        // what is drawn on the page
        let images = 0, paths = 0
        try {
            const ops = await page.getOperatorList()
            for (const fn of ops.fnArray) {
                if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintImageMaskXObject || fn === OPS.paintImageXObjectRepeat) images++
                else if (fn === OPS.constructPath) paths++
            }
        } catch (e) { /* operator list is optional */ }
        let kind: 'scan' | 'page_visual' | 'table' | '' = ''
        let reason = ''
        if (chars < 30) { kind = 'scan'; reason = 'אין שכבת טקסט (עמוד סרוק)'; scanned++ }
        else if (images > 0) { kind = 'page_visual'; reason = `${images} תמונות בעמוד` }
        else if (paths >= 40) { kind = 'page_visual'; reason = 'שרטוט וקטורי (תרשים)' }
        else if (tableLike >= 4) { kind = 'table'; reason = 'פריסת טבלה' }
        if (kind) {
            const canvas = await render(page)
            if (canvas && await acc.visual(canvas, { ref, label: 'עמוד ' + p + (kind === 'scan' ? ' (סרוק)' : kind === 'table' ? ' (טבלה)' : ' (תרשים / תמונה)'), kind })) {
                rendered++
                acc.route(ref, 'vision', `עמוד ${p}: ${reason} → העמוד רונדר כתמונה ל-Document Analyzer (הטקסט חולץ גם ישירות)`)
            }
        } else acc.route(ref, 'text', `עמוד ${p}: טקסט בלבד — חילוץ ישיר`)
        page.cleanup()
    }
    acc.stats.pages = doc.numPages
    acc.stats.scanned_pages = scanned
    acc.stats.rendered_pages = rendered
    await doc.destroy()
}

function toLines(items: any[]): Line[] {
    const lines: Line[] = []
    for (const it of items) {
        if (!it || typeof it.str !== 'string' || !it.str.trim()) continue
        const y = it.transform[5], x = it.transform[4], h = Math.abs(it.transform[3]) || it.height || 0
        let line = lines.find((l) => Math.abs(l.y - y) < Math.max(2, h * 0.4))
        if (!line) { line = { y, h, text: '', items: [] }; lines.push(line) }
        line.items.push({ x, w: it.width || 0, str: it.str })
        line.h = Math.max(line.h, h)
    }
    lines.sort((a, b) => b.y - a.y)
    for (const l of lines) {
        const rtl = l.items.some((i) => /[֐-׿؀-ۿ]/.test(i.str))
        l.items.sort((a, b) => (rtl ? b.x - a.x : a.x - b.x))
        l.text = l.items.map((i) => i.str).join(' ').replace(/\s+/g, ' ')
    }
    return lines
}

function gaps(l: Line): number {
    const xs = [...l.items].sort((a, b) => a.x - b.x)
    let n = 0
    for (let i = 1; i < xs.length; i++) if (xs[i].x - (xs[i - 1].x + xs[i - 1].w) > 24) n++
    return n
}

async function render(page: any): Promise<HTMLCanvasElement | null> {
    try {
        const v1 = page.getViewport({ scale: 1 })
        const scale = Math.min(2.2, 1500 / Math.max(v1.width, v1.height))
        const vp = page.getViewport({ scale })
        const c = document.createElement('canvas')
        c.width = Math.round(vp.width)
        c.height = Math.round(vp.height)
        const ctx = c.getContext('2d')
        if (!ctx) return null
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, c.width, c.height)
        await page.render({ canvasContext: ctx, viewport: vp }).promise
        return c
    } catch (e) {
        return null
    }
}

/* first page thumbnail for the upload preview */
export async function pdfThumb(data: Uint8Array): Promise<string> {
    const lib = await pdfjs()
    const doc = await lib.getDocument({ data, isEvalSupported: false, disableFontFace: true }).promise
    const page = await doc.getPage(1)
    const v1 = page.getViewport({ scale: 1 })
    const vp = page.getViewport({ scale: 360 / v1.width })
    const c = document.createElement('canvas')
    c.width = Math.round(vp.width)
    c.height = Math.round(vp.height)
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, c.width, c.height)
    await page.render({ canvasContext: ctx, viewport: vp }).promise
    const url = c.toDataURL('image/png')
    await doc.destroy()
    return url
}
