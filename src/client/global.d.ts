// handles importing scss as modules
declare module '*.scss' {
    const content: string
    export default content
}

// pdf.js ESM builds (loaded on demand by the AI Project Builder)
declare module 'pdfjs-dist/build/pdf.min.mjs'
declare module 'pdfjs-dist/build/pdf.worker.min.mjs'
