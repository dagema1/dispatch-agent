// Dev check: open a Live session the way /book does and print what the receptionist says.
// Usage: npx tsx scripts/try-live-lang.ts am "<caller line>" "<next line>" … (prints a book_service call, never books)
import { GoogleGenAI, Modality } from '@google/genai'
import { voiceSession } from '../src/server/api/customer'
import { getPool } from '../src/server/db'

const lang = (process.argv[2] ?? 'am') as 'en' | 'es' | 'am'
const says = process.argv.slice(3)
const cfg = await voiceSession({ lang })
const ai = new GoogleGenAI({ apiKey: cfg.token, httpOptions: { apiVersion: 'v1alpha' } })
console.log('model', cfg.model)
let out = ''
let turns = 0
const done = new Promise<void>((resolve) => {
  ai.live
    .connect({
      model: cfg.model,
      config: { responseModalities: [Modality.AUDIO], systemInstruction: cfg.system, tools: [{ functionDeclarations: cfg.tools as never }], outputAudioTranscription: {}, speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: cfg.voice ?? 'Aoede' } } } },
      callbacks: {
        onmessage: (m) => {
          const call = m.toolCall?.functionCalls?.[0]
          if (call) {
            console.log(`tool ${call.name}:`, JSON.stringify(call.args))
            resolve()
            return
          }
          const t = m.serverContent?.outputTranscription?.text
          if (t) out += t
          if (m.serverContent?.turnComplete) {
            console.log(`agent: ${out.trim()}`)
            out = ''
            turns++
            const say = says[turns - 1]
            if (say) {
              console.log(`caller: ${say}`)
              s.sendClientContent({ turns: [{ role: 'user', parts: [{ text: say }] }], turnComplete: true })
            } else resolve()
          }
        },
        onerror: (e) => {
          console.error('error', (e as ErrorEvent).message)
          resolve()
        },
      },
    })
    .then((sess) => {
      s = sess
      sess.sendClientContent({ turns: [{ role: 'user', parts: [{ text: `(The caller has just connected. Greet them briefly${lang === 'am' ? ' in Amharic' : ''} and ask how you can help.)` }] }], turnComplete: true })
    })
})
// biome-ignore lint/suspicious/noExplicitAny: assigned once connected
let s: any
await Promise.race([done, new Promise((r) => setTimeout(r, 90_000))])
s?.close()
await getPool().end()
process.exit(0)
