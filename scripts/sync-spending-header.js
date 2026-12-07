// Materialize the shared header in both subpackage pages so Skyline renders it
// without resolving a WXML include outside the page's package.
const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '..')
const start = '<!-- spending-header:start -->'
const end = '<!-- spending-header:end -->'
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
const header = read('templates/spending-header.wxml').trimEnd()
const block = start + '\n' + header + '\n\t\t' + end

for (const page of ['feidee-bill', 'category-expense']) {
  const file = `pages/${page}/${page}.wxml`
  const source = read(file)
  const begin = source.indexOf(start)
  const finish = source.indexOf(end, begin)
  const old = begin < 0 ? '<include src="/templates/spending-header.wxml" />'
    : source.slice(begin, finish + end.length)
  if ((begin >= 0 && finish < 0) || !source.includes(old)) throw new Error(`Missing header block in ${file}`)
  if (old === block) continue
  if (process.argv.includes('--check')) throw new Error(`Stale header in ${file}. Run node scripts/sync-spending-header.js`)
  fs.writeFileSync(path.join(root, file), source.replace(old, block))
}
