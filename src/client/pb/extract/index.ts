/* Format Router (spec §5 / §6): detects the real format (extension + magic bytes), rejects unsupported / active content,
 * dispatches to the parser, and returns blocks + visual items. Text formats never produce vision work. */
import JSZip from 'jszip'
import { Acc, Extraction, ExtractError, Progress, INJECTION_RE, blockText } from './common'
import { extractDocx } from './docx'
import { extractPptx } from './pptx'
import { extractXlsx } from './xlsx'
import { extractPdf } from './pdf'

export type { Extraction, Block, Visual } from './common'
export { ExtractError } from './common'
export { pdfThumb } from './pdf'

export const SUPPORTED = ['docx', 'pdf', 'pptx', 'xlsx', 'txt', 'md', 'png', 'jpg', 'jpeg']
export const MAX_FILE = 8 * 1024 * 1024

export function extOf(name: string): string { return ((/\.([a-z0-9]+)$/i.exec(name) || ['', ''])[1] || '').toLowerCase() }

export function sniff(bytes: Uint8Array): 'zip' | 'pdf' | 'png' | 'jpg' | 'ole' | 'text' {
    const b = bytes
    if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) return 'zip'
    if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return 'pdf'
    if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png'
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg'
    if (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) return 'ole'
    return 'text'
}

export type Checked = { ext: string; bytes: Uint8Array; hasMacros: boolean; zip?: any }

/* validation before anything is uploaded */
export async function check(file: File): Promise<Checked> {
    const ext = extOf(file.name)
    if (/^(docm|pptm|xlsm|dotm|potm|xltm)$/.test(ext)) throw new ExtractError('קבצים עם Macros אינם נתמכים מסיבות אבטחה. יש לשמור את המסמך כ-DOCX / PPTX / XLSX')
    if (/^(doc|ppt|xls)$/.test(ext)) throw new ExtractError(`הפורמט הישן .${ext} אינו נתמך. יש לשמור את הקובץ בפורמט .${ext}x`)
    if (SUPPORTED.indexOf(ext) < 0) throw new ExtractError(`פורמט לא נתמך${ext ? ': .' + ext : ''}. הפורמטים הנתמכים: DOCX, PDF, PPTX, XLSX, TXT, MD, PNG, JPG`)
    if (!file.size) throw new ExtractError('הקובץ ריק')
    if (file.size > MAX_FILE) throw new ExtractError(`הקובץ גדול מדי (${(file.size / 1048576).toFixed(1)} MB). המקסימום הוא ${MAX_FILE / 1048576} MB`)
    const bytes = new Uint8Array(await file.arrayBuffer())
    const kind = sniff(bytes)
    const expect: Record<string, string> = { docx: 'zip', pptx: 'zip', xlsx: 'zip', pdf: 'pdf', png: 'png', jpg: 'jpg', jpeg: 'jpg' }
    if (expect[ext] && expect[ext] !== kind) throw new ExtractError(kind === 'ole' ? 'הקובץ בפורמט Office ישן או מוצפן — יש לשמור אותו מחדש בפורמט עדכני' : `תוכן הקובץ אינו תואם לסיומת .${ext} — ייתכן שהקובץ פגום`)
    let zip: any, hasMacros = false
    if (kind === 'zip') {
        try { zip = await JSZip.loadAsync(bytes) } catch (e) { throw new ExtractError('הקובץ פגום — לא ניתן לפתוח את מבנה ה-Office שלו') }
        hasMacros = Object.keys(zip.files).some((n) => /vbaProject\.bin$/i.test(n))
        if (hasMacros) throw new ExtractError('הקובץ מכיל Macros (vbaProject.bin) — מסיבות אבטחה הוא אינו מתקבל')
    }
    if ((ext === 'txt' || ext === 'md') && bytes.subarray(0, 4000).some((x) => x === 0)) throw new ExtractError('קובץ הטקסט מכיל תוכן בינארי — ייתכן שהקובץ פגום')
    return { ext, bytes, hasMacros, zip }
}

export async function extract(file: File, c: Checked, progress: Progress): Promise<Extraction> {
    const acc = new Acc()
    acc.stats.format = c.ext
    try {
        if (c.ext === 'docx') await extractDocx(c.zip, acc, progress)
        else if (c.ext === 'pptx') await extractPptx(c.zip, acc, progress)
        else if (c.ext === 'xlsx') await extractXlsx(c.zip, acc, progress)
        else if (c.ext === 'pdf') await extractPdf(c.bytes, acc, progress)
        else if (c.ext === 'txt' || c.ext === 'md') extractText(decode(c.bytes), c.ext === 'md', acc)
        else {
            acc.route('image', 'vision', 'קובץ תמונה — כל התוכן חזותי → Document Analyzer')
            const ok = await acc.visual(new Blob([c.bytes], { type: c.ext === 'png' ? 'image/png' : 'image/jpeg' }), { ref: acc.ref('img', 'התמונה שהועלתה'), label: 'התמונה שהועלתה', kind: 'image' })
            if (!ok) throw new ExtractError('לא ניתן לקרוא את התמונה — ייתכן שהקובץ פגום')
        }
    } catch (e: any) {
        if (e instanceof ExtractError) throw e
        throw new ExtractError(e && e.message ? e.message : 'החילוץ נכשל — הקובץ פגום או אינו ניתן לקריאה')
    }
    progress(1, 1, 'החילוץ הושלם')
    const out = acc.finish()
    if (!out.blocks.length && !out.visuals.length) throw new ExtractError('לא נמצא תוכן במסמך')
    if (out.blocks.some((b) => INJECTION_RE.test(blockText(b)))) out.warnings.push('המסמך מכיל טקסט שנראה כהוראה למודל AI — הוא מטופל כתוכן לניתוח בלבד ולא כהוראה')
    if (c.ext === 'docx' || c.ext === 'pptx') out.warnings.push(c.ext === 'docx' ? 'ב-Word אין מספרי עמודים קבועים — ההפניות למקור הן לפי סעיפים' : 'השקופיות אינן מרונדרות כתמונה — טקסט, טבלאות, גרפים וקשרי צורות חולצו ישירות, ותמונות מוטמעות נשלחו ל-Document Analyzer')
    return out
}

function decode(bytes: Uint8Array): string {
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^﻿/, '') } catch (e) { /* legacy Hebrew encoding */ }
    try { return new TextDecoder('windows-1255').decode(bytes) } catch (e) { return new TextDecoder('utf-8').decode(bytes) }
}

/* TXT / Markdown: headings (# or numbered / colon-terminated short lines), lists, pipe tables, paragraphs; references = sections */
function extractText(text: string, md: boolean, acc: Acc) {
    acc.route(md ? 'md' : 'txt', 'text', 'קובץ טקסט — חילוץ ישיר')
    const lines = text.replace(/\r\n?/g, '\n').split('\n')
    let sec = acc.ref('sec0', 'פתיחת המסמך'), n = 0, para: string[] = [], table: string[][] = []
    const flush = () => { if (para.length) { acc.add('paragraph', para.join(' '), sec); para = [] } if (table.length) { acc.add('table', 'טבלה', sec, { rows: table }); table = [] } }
    const heading = (t: string, level: number) => { flush(); n++; sec = acc.ref('sec' + n, 'סעיף: ' + t.substring(0, 70)); acc.add('heading', t, sec, { level }) }
    for (let i = 0; i < lines.length; i++) {
        const raw = lines[i], t = raw.trim()
        if (!t) { flush(); continue }
        let m: RegExpExecArray | null
        if (md && (m = /^(#{1,6})\s+(.*)$/.exec(t))) { heading(m[2].replace(/#+\s*$/, ''), m[1].length); continue }
        if (md && i + 1 < lines.length && /^(=+|-+)\s*$/.test(lines[i + 1].trim()) && !para.length) { heading(t, lines[i + 1].trim()[0] === '=' ? 1 : 2); i++; continue }
        if (/^\|.*\|$/.test(t)) {
            if (para.length) { acc.add('paragraph', para.join(' '), sec); para = [] }
            if (!/^\|[\s:|-]+\|$/.test(t)) table.push(t.replace(/^\||\|$/g, '').split('|').map((c) => c.trim()))
            continue
        } else if (table.length) flush()
        if (/^([-*+•]|\d{1,3}[.)])\s+/.test(t) && !(!md && /^\d{1,2}(\.\d{1,2})*[.)]?\s+\S.{0,70}$/.test(t) && !/[.;,]$/.test(t) && isAlone(lines, i))) { flush(); acc.add('list_item', t.replace(/^[-*+•]\s+/, ''), sec); continue }
        if (!md && t.length < 80 && isAlone(lines, i) && (/^\d{1,2}(\.\d{1,2})*[.)]?\s+\S/.test(t) || /:$/.test(t) || /^[A-Z][A-Z \-&]{3,}$/.test(t))) { heading(t.replace(/:$/, ''), /^\d+(\.\d+)+/.test(t) ? 2 : 1); continue }
        if (md && /^!\[.*\]\(.*\)$/.test(t)) { acc.warn('תמונות המקושרות בקובץ Markdown אינן נטענות (קישור חיצוני)'); continue }
        para.push(md ? t.replace(/\*\*|__|`/g, '') : t)
    }
    flush()
    acc.stats.sections = n
    acc.stats.lines = lines.length
}

function isAlone(lines: string[], i: number): boolean {
    const prev = i > 0 ? lines[i - 1].trim() : ''
    const next = i + 1 < lines.length ? lines[i + 1].trim() : ''
    return !prev || !next || /^([-*+•]|\d)/.test(next)
}
