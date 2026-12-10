/* DOCX: headings (style / outline level), paragraphs, lists (numPr), tables, embedded images (→ vision).
 * Word has no fixed pages, so references are sections (the heading path). */
import { Acc, NS, Progress, parseXml, kids, all, first, attr, rels, zipImage } from './common'

export async function extractDocx(zip: any, acc: Acc, progress: Progress) {
    const docFile = zip.file('word/document.xml')
    if (!docFile) throw new Error('לא נמצא word/document.xml — הקובץ אינו מסמך Word תקין')
    const doc = parseXml(await docFile.async('string'))
    const rel = await rels(zip, 'word/document.xml')
    // style id -> style name (heading detection works for localized style ids too)
    const styles: Record<string, { name: string; outline: number }> = {}
    const sf = zip.file('word/styles.xml')
    if (sf) {
        const sd = parseXml(await sf.async('string'))
        for (const s of all(sd, NS.w, 'style')) {
            const id = attr(s, NS.w, 'styleId')
            const name = attr(first(s, NS.w, 'name'), NS.w, 'val')
            const ol = first(s, NS.w, 'outlineLvl')
            styles[id] = { name, outline: ol ? parseInt(attr(ol, NS.w, 'val'), 10) : -1 }
        }
    }
    const body = first(doc, NS.w, 'body')
    if (!body) throw new Error('המסמך ריק')
    let sec = acc.ref('sec0', 'פתיחת המסמך'), secN = 0, tableN = 0, imgN = 0
    const nodes: Element[] = []
    const walk = (el: Element) => { for (const k of kids(el)) { if (k.localName === 'sdt') { const c = first(k, NS.w, 'sdtContent'); if (c) walk(c) } else nodes.push(k) } }
    walk(body)
    acc.route('docx', 'text', 'טקסט, כותרות, רשימות וטבלאות — חילוץ ישיר מה-XML של המסמך')

    for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i]
        if (i % 40 === 0) progress(i, nodes.length, 'מחלץ סעיפים')
        if (el.localName === 'p') {
            const text = paraText(el)
            const pPr = first(el, NS.w, 'pPr')
            const styleId = attr(pPr ? first(pPr, NS.w, 'pStyle') : undefined, NS.w, 'val')
            const st = styles[styleId] || { name: styleId, outline: -1 }
            const olEl = pPr ? first(pPr, NS.w, 'outlineLvl') : undefined
            const outline = olEl ? parseInt(attr(olEl, NS.w, 'val'), 10) : st.outline
            const hm = /^heading\s*(\d)/i.exec(st.name) || /^heading(\d)/i.exec(styleId)
            const isTitle = /^(title|כותרת)$/i.test(st.name)
            const level = hm ? parseInt(hm[1], 10) : isTitle ? 1 : outline >= 0 && outline < 9 ? outline + 1 : 0
            if (level && text) {
                secN++
                sec = acc.ref('sec' + secN, 'סעיף: ' + text.substring(0, 70))
                acc.add('heading', text, sec, { level })
            } else if (text) {
                const isList = !!(pPr && first(pPr, NS.w, 'numPr')) || /list/i.test(st.name)
                acc.add(isList ? 'list_item' : /caption/i.test(st.name) ? 'caption' : 'paragraph', text, sec)
            }
            for (const blip of [...all(el, NS.a, 'blip'), ...all(el, NS.v, 'imagedata')]) {
                const rid = attr(blip, NS.r, 'embed') || attr(blip, NS.r, 'id')
                const target = rel[rid]
                if (!target || target.external) continue
                const blob = await zipImage(zip, target.target)
                imgN++
                const label = `תמונה ${imgN} (${acc.refs[sec] || 'פתיחת המסמך'})`
                if (!blob) { acc.warn(`${label}: פורמט תמונה לא נתמך (${target.target.split('.').pop()})`); continue }
                await acc.visual(blob, { ref: sec, label, kind: 'image', key: target.target })
            }
        } else if (el.localName === 'tbl') {
            tableN++
            const rows: string[][] = []
            for (const tr of kids(el).filter((k) => k.localName === 'tr')) {
                const row: string[] = []
                for (const tc of kids(tr).filter((k) => k.localName === 'tc')) row.push(all(tc, NS.w, 'p').map(paraText).filter(Boolean).join('\n'))
                if (row.some((c) => c)) rows.push(row)
            }
            if (rows.length) acc.add('table', `טבלה ${tableN}`, sec, { rows })
            for (const blip of all(el, NS.a, 'blip')) {
                const target = rel[attr(blip, NS.r, 'embed')]
                if (!target || target.external) continue
                const blob = await zipImage(zip, target.target)
                imgN++
                if (blob) await acc.visual(blob, { ref: sec, label: `תמונה ${imgN} בטבלה ${tableN}`, kind: 'image', key: target.target })
            }
        }
    }
    acc.stats.sections = secN
    acc.stats.images = imgN
}

function paraText(p: Element): string {
    let s = ''
    const walk = (el: Element) => {
        for (const k of kids(el)) {
            const n = k.localName
            if (n === 't') s += k.textContent || ''
            else if (n === 'tab') s += '\t'
            else if (n === 'br' || n === 'cr') s += '\n'
            else if (n === 'txbxContent' || n === 'drawing' || n === 'pict') {
                // text boxes inside drawings are part of the content (diagram labels)
                const t = all(k, NS.w, 't').map((x) => x.textContent || '').join(' ')
                if (t.trim()) s += ' ' + t
            } else if (n !== 'pPr' && n !== 'rPr' && n !== 'instrText' && n !== 'delText') walk(k)
        }
    }
    walk(p)
    return s.replace(/[ \t]+/g, ' ').trim()
}
