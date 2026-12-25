import { readFile } from 'node:fs/promises'
import { ensure, integer } from './engine.js'
import { settings as cfg, cpuLimit } from './config.js'

// Compare the description with a small catalogue of teaching workloads.
// MiniLM supplies semantic similarity. Sizes are lab estimates, never benchmarks.
const templates = [
  ['Programming', 'Python programming class coding students notebook lab teaching', 4, 8, 0],
  ['Web server', 'Deploy a small web application website hosting backend API Node.js', 2, 4, 1],
  ['Data science', 'Machine learning deep neural network data analysis train AI models', 8, 16, 0],
  ['Database', 'Database server SQL storage large tables PostgreSQL MongoDB', 4, 12, 1],
  ['Desktop', 'Windows graphical desktop Office applications Visual Studio', 4, 8, 3],
  ['Command line', 'Tiny lightweight linux shell command line terminal scripts', 1, 2, 4],
  ['Development', 'Compile C++ build software systems operating system kernel', 4, 6, 2],
]
function tokenize(text, vocab) {
  // English BERT WordPiece. Reserve space for CLS and SEP.
  const ids = [vocab.get('[CLS]')]
  const words =
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .match(/[a-z0-9]+|[^\sa-z0-9]/g) || []
  for (const word of words) {
    let start = 0
    const pieces = []
    while (start < word.length) {
      let end = word.length
      while (end > start && !vocab.has((start ? '##' : '') + word.slice(start, end))) end--
      if (end === start) {
        pieces.splice(0, pieces.length, vocab.get('[UNK]'))
        break
      }
      pieces.push(vocab.get((start ? '##' : '') + word.slice(start, end)))
      start = end
    }
    ids.push(...pieces)
  }
  return ids.slice(0, 94).concat(vocab.get('[SEP]'))
}
async function loadEncoder() {
  const ort = await import('onnxruntime-web')
  ort.env.wasm.numThreads = 1
  const weights = await readFile(new URL('../model/model_quantized.onnx', import.meta.url))
  const words = await readFile(new URL('../model/vocab.txt', import.meta.url), 'utf8')
  const vocab = new Map(
    words
      .trimEnd()
      .split(/\r?\n/)
      .map((w, i) => [w, i]),
  )
  const session = await ort.InferenceSession.create(weights, { executionProviders: ['wasm'] })
  async function encode(text) {
    const ids = tokenize(text, vocab)
    const tensor = (arr) => new ort.Tensor('int64', BigInt64Array.from(arr, BigInt), [1, ids.length])
    const result = await session.run({
      input_ids: tensor(ids),
      attention_mask: tensor(ids.map(() => 1)),
      token_type_ids: tensor(ids.map(() => 0)),
    })
    const { data, dims } = result.last_hidden_state
    const vector = new Float64Array(dims[2])
    for (let i = 0; i < data.length; i++) vector[i % vector.length] += data[i]
    const norm = Math.hypot(...vector) || 1
    return vector.map((x) => x / norm)
  }
  const vectors = []
  for (const t of templates) vectors.push(await encode(t[1]))
  return async (text) => {
    const query = await encode(text)
    const scores = vectors.map((v) => v.reduce((total, x, i) => total + x * query[i], 0))
    return templates[scores.indexOf(Math.max(...scores))]
  }
}
let encoder
export async function suggest(prompt) {
  ensure(
    typeof prompt === 'string' && prompt.trim().length >= 3 && prompt.length <= 300,
    'Describe your workload in 3–300 characters.',
  )
  encoder ??= loadEncoder().catch((error) => {
    encoder = null
    throw error
  })
  const [label, , baseCpu, baseRam, image] = await (await encoder)(prompt)
  const count = Number(prompt.match(/(\d+)\s*(students|users|people)/i)?.[1] || 1)
  const capacity = Math.min(3, Math.ceil(count / 25) || 1)
  const cpu = Number(
    prompt.match(/(\d+)\s*(?:v?cpus?|cores?)\b/i)?.[1] ?? Math.min(cpuLimit, baseCpu * capacity),
  )
  const ram = Number(prompt.match(/(\d+)\s*(?:gb|gib)\b/i)?.[1] ?? Math.min(cfg.ram, baseRam * capacity))
  integer(cpu, 'Requested vCPU', cpuLimit)
  integer(ram, 'Requested RAM in GB', cfg.ram)
  const specified = cfg.images.find((i) => prompt.toLowerCase().includes(i.split(' ')[0].toLowerCase()))
  return {
    label,
    cpu,
    ram,
    image: specified || cfg.images[/linux/i.test(prompt) && image === 3 ? 0 : image],
    model: 'MiniLM',
  }
}
