/* XLSX: every sheet → a table (reference = sheet name); shared / inline strings; images in sheet drawings → vision. */
import { Acc, NS, Progress, parseXml, all, first, attr, rels, zipImage } from './common'

const MAX_ROWS = 300, MAX_COLS = 30

export async function extractXlsx(zip: any, acc: Acc, progress: Progress) {
    const wb = zip.file('xl/workbook.xml')
    if (!wb) throw new Error('לא נמצא xl/workbook.xml — הקובץ אינו גיליון Excel תקין')
    const wd = parseXml(await wb.async('string'))
    const wrel = await rels(zip, 'xl/workbook.xml')
    const shared: string[] = []
    const ss = zip.file('xl/sharedStrings.xml')
    if (ss) for (const si of all(parseXml(await ss.async('string')), NS.s, 'si')) shared.push(all(si, NS.s, 't').map((t) => t.textContent || '').join(''))
    const sheets = all(wd, NS.s, 'sheet').map((s) => ({ name: attr(s, null, 'name'), path: wrel[attr(s, NS.r, 'id')]?.target, hidden: attr(s, null, 'state') === 'hidden' }))
    acc.route('xlsx', 'text', 'תאים וגיליונות — חילוץ ישיר כטבלאות; תמונות בגיליון → Document Analyzer')
    let n = 0
    for (const sh of sheets) {
        progress(n++, sheets.length, `גיליון ${sh.name}`)
        if (!sh.path || !zip.file(sh.path)) continue
        if (sh.hidden) { acc.warn(`הגיליון "${sh.name}" מוסתר — לא חולץ`); continue }
        const ref = acc.ref('sh:' + sh.name.substring(0, 40), 'גיליון: ' + sh.name)
        const sd = parseXml(await zip.file(sh.path).async('string'))
        const grid: string[][] = []
        let maxCol = 0, rowsSeen = 0
        for (const row of all(sd, NS.s, 'row')) {
            rowsSeen++
            if (grid.length >= MAX_ROWS) continue
            const r: string[] = []
            for (const c of all(row, NS.s, 'c')) {
                const col = colIndex(attr(c, null, 'r'))
                if (col >= MAX_COLS) continue
                const t = attr(c, null, 't')
                let v = ''
                if (t === 's') v = shared[parseInt(first(c, NS.s, 'v')?.textContent || '-1', 10)] || ''
                else if (t === 'inlineStr') v = all(c, NS.s, 't').map((x) => x.textContent || '').join('')
                else if (t === 'b') v = first(c, NS.s, 'v')?.textContent === '1' ? 'TRUE' : 'FALSE'
                else v = first(c, NS.s, 'v')?.textContent || ''
                while (r.length < col) r.push('')
                r[col] = v.trim()
                if (v.trim()) maxCol = Math.max(maxCol, col + 1)
            }
            if (r.some((x) => x)) grid.push(r)
        }
        if (rowsSeen > MAX_ROWS) acc.warn(`הגיליון "${sh.name}" כולל ${rowsSeen} שורות — חולצו ${MAX_ROWS} הראשונות`)
        acc.add('heading', 'גיליון: ' + sh.name, ref, { level: 2 })
        if (grid.length) acc.add('table', 'גיליון ' + sh.name, ref, { rows: grid.map((r) => { const x = r.slice(0, maxCol); while (x.length < maxCol) x.push(''); return x }) })
        // images placed on the sheet (drawing part)
        const srel = await rels(zip, sh.path)
        for (const d of Object.values(srel).filter((x) => /drawing$/.test(x.type))) {
            if (!zip.file(d.target)) continue
            const dd = parseXml(await zip.file(d.target).async('string'))
            const drel = await rels(zip, d.target)
            let k = 0
            for (const blip of all(dd, NS.a, 'blip')) {
                const t = drel[attr(blip, NS.r, 'embed')]
                if (!t || t.external) continue
                const blob = await zipImage(zip, t.target)
                k++
                if (blob) await acc.visual(blob, { ref, label: `גיליון ${sh.name} — תמונה ${k}`, kind: 'image', key: t.target })
            }
        }
    }
    acc.stats.sheets = sheets.length
}

function colIndex(cellRef: string): number {
    const m = /^([A-Z]+)/.exec(cellRef || '')
    if (!m) return 0
    let n = 0
    for (const ch of m[1]) n = n * 26 + (ch.charCodeAt(0) - 64)
    return n - 1
}
