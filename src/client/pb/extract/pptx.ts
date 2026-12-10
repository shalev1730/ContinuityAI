/* PPTX: per slide (reference = slide number) — title, text boxes, bullet levels, tables, charts (series data), SmartArt
 * text, shape diagrams (connectors between shapes → "A → B" relations), speaker notes; pictures → vision. */
import { Acc, NS, Progress, parseXml, kids, all, first, attr, rels, zipImage } from './common'

export async function extractPptx(zip: any, acc: Acc, progress: Progress) {
    const pres = zip.file('ppt/presentation.xml')
    if (!pres) throw new Error('לא נמצא ppt/presentation.xml — הקובץ אינו מצגת PowerPoint תקינה')
    const pd = parseXml(await pres.async('string'))
    const prel = await rels(zip, 'ppt/presentation.xml')
    const slides = all(pd, NS.p, 'sldId').map((s) => prel[attr(s, NS.r, 'id')]?.target).filter(Boolean) as string[]
    acc.route('pptx', 'text', 'טקסט, טבלאות, תרשימים (נתונים), SmartArt, קשרי צורות והערות — חילוץ ישיר; תמונות → Document Analyzer')
    let pics = 0
    for (let i = 0; i < slides.length; i++) {
        progress(i, slides.length, `שקופית ${i + 1} מתוך ${slides.length}`)
        const path = slides[i]
        const f = zip.file(path)
        if (!f) continue
        const sd = parseXml(await f.async('string'))
        const srel = await rels(zip, path)
        const ref = acc.ref('s' + (i + 1), 'שקופית ' + (i + 1))
        const shapes: Record<string, string> = {}
        const connectors: { from: string; to: string; label: string }[] = []
        const tree = first(sd, NS.p, 'spTree')
        let titled = false, picN = 0
        const visit = async (el: Element) => {
            for (const k of kids(el)) {
                const n = k.localName
                if (n === 'grpSp') { await visit(k); continue }
                const cNv = first(k, NS.p, 'cNvPr')
                const shapeId = attr(cNv, null, 'id')
                if (n === 'sp') {
                    const ph = first(k, NS.p, 'ph')
                    const phType = attr(ph, null, 'type')
                    const body = first(k, NS.p, 'txBody')
                    if (!body) continue
                    const paras = all(body, NS.a, 'p').map((p) => ({ text: all(p, NS.a, 't').map((t) => t.textContent || '').join('').trim(), lvl: parseInt(attr(first(p, NS.a, 'pPr'), null, 'lvl') || '0', 10) })).filter((p) => p.text)
                    if (!paras.length) continue
                    shapes[shapeId] = paras.map((p) => p.text).join(' ')
                    if ((phType === 'title' || phType === 'ctrTitle') && !titled) {
                        titled = true
                        acc.refs[ref] = 'שקופית ' + (i + 1) + ': ' + shapes[shapeId].substring(0, 60)
                        acc.add('heading', shapes[shapeId], ref, { level: i === 0 ? 1 : 2 })
                    } else if (phType === 'subTitle') {
                        acc.add('paragraph', shapes[shapeId], ref)
                    } else {
                        const bulleted = phType === 'body' || phType === '' && paras.length > 1
                        for (const p of paras) acc.add(bulleted ? 'list_item' : 'paragraph', (p.lvl ? '  '.repeat(p.lvl) : '') + p.text, ref)
                    }
                } else if (n === 'cxnSp') {
                    const st = first(k, NS.a, 'stCxn'), en = first(k, NS.a, 'endCxn')
                    if (st && en) connectors.push({ from: attr(st, null, 'id'), to: attr(en, null, 'id'), label: all(k, NS.a, 't').map((t) => t.textContent || '').join(' ').trim() })
                } else if (n === 'graphicFrame') {
                    const tbl = first(k, NS.a, 'tbl')
                    if (tbl) {
                        const rows = all(tbl, NS.a, 'tr').map((tr) => all(tr, NS.a, 'tc').map((tc) => all(tc, NS.a, 't').map((t) => t.textContent || '').join(' ').trim()))
                        if (rows.length) acc.add('table', 'טבלה בשקופית ' + (i + 1), ref, { rows })
                        continue
                    }
                    const chart = all(k, NS.c, 'chart')[0]
                    if (chart) { await chartText(zip, srel[attr(chart, NS.r, 'id')]?.target, acc, ref); continue }
                    const dgm = all(k, '*', 'relIds')[0]
                    if (dgm) {
                        const dm = srel[attr(dgm, NS.r, 'dm')]?.target
                        const df = dm ? zip.file(dm) : null
                        if (df) {
                            const t = all(parseXml(await df.async('string')), NS.a, 't').map((x) => (x.textContent || '').trim()).filter(Boolean)
                            if (t.length) acc.add('diagram_text', 'SmartArt (סדר הצורות): ' + t.join(' → '), ref)
                        }
                    }
                } else if (n === 'pic') {
                    const blip = first(k, NS.a, 'blip')
                    const target = srel[attr(blip, NS.r, 'embed')]
                    if (!target || target.external) continue
                    picN++
                    pics++
                    const label = `שקופית ${i + 1} — תמונה ${picN}`
                    const blob = await zipImage(zip, target.target)
                    if (!blob) { acc.warn(`${label}: פורמט תמונה לא נתמך (${target.target.split('.').pop()})`); continue }
                    const descr = attr(cNv, null, 'descr')
                    if (descr) acc.add('caption', `טקסט חלופי לתמונה: ${descr}`, ref)
                    await acc.visual(blob, { ref, label, kind: 'image', key: target.target })
                }
            }
        }
        if (tree) await visit(tree)
        if (connectors.length) {
            const rel = connectors.map((c) => `${shapes[c.from] || 'צורה ' + c.from} → ${shapes[c.to] || 'צורה ' + c.to}${c.label ? ' (' + c.label + ')' : ''}`)
            acc.add('diagram_text', 'קשרים בין צורות בשקופית (מחברים): ' + rel.join(' ; '), ref)
            acc.route(ref, 'text', `שקופית ${i + 1}: ${connectors.length} קשרים בין צורות חולצו ישירות`)
        }
        const notes = Object.values(srel).find((r) => /notesSlide/.test(r.type))
        if (notes && zip.file(notes.target)) {
            const nd = parseXml(await zip.file(notes.target).async('string'))
            const txt = all(nd, NS.p, 'sp').filter((s) => attr(first(s, NS.p, 'ph'), null, 'type') === 'body').map((s) => all(s, NS.a, 't').map((t) => t.textContent || '').join(' ')).join(' ').trim()
            if (txt) acc.add('note', 'הערות דובר: ' + txt, ref)
        }
    }
    acc.stats.slides = slides.length
    acc.stats.images = pics
}

async function chartText(zip: any, path: string | undefined, acc: Acc, ref: string) {
    if (!path || !zip.file(path)) return
    const d = parseXml(await zip.file(path).async('string'))
    const title = all(first(d, NS.c, 'title') || d.documentElement, NS.a, 't').map((t) => t.textContent || '').join(' ').trim()
    const out: string[] = []
    for (const ser of all(d, NS.c, 'ser')) {
        const name = all(first(ser, NS.c, 'tx') || ser, NS.c, 'v')[0]?.textContent || ''
        const cats = all(first(ser, NS.c, 'cat') || ser, NS.c, 'v').map((v) => v.textContent || '')
        const vals = all(first(ser, NS.c, 'val') || ser, NS.c, 'v').map((v) => v.textContent || '')
        out.push(`${name}: ` + vals.map((v, i) => `${cats[i] || i + 1}=${v}`).join(', '))
    }
    if (out.length || title) acc.add('diagram_text', `תרשים${title ? ' "' + title + '"' : ''} (נתוני הגרף): ` + out.join(' ; '), ref)
}
