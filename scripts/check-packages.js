// Conservative raw runtime-source inventory; WeChat CI reports the final compiled package sizes.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { projectRoutes } = require('./project-routes')
const root = path.resolve(__dirname, '..')
const app = require('../app.json'), config = require('../project.config.json')
const packages = app.subPackages || []
const limit = 2 * 1024 * 1024
const files = []
function walk(directory) {
  for (const entry of fs.readdirSync(path.join(root, directory), { withFileTypes: true })) {
    const file = path.posix.join(directory, entry.name)
    if (entry.isDirectory()) walk(file)
    else files.push(file)
  }
}
for (const folder of ['pages', 'components', 'utils', 'styles', 'templates', 'images']) walk(folder)
files.push('app.js', 'app.json', 'app.wxss', 'theme.json', 'sitemap.json')
const ignored = file => config.packOptions.ignore.some(item => item.type === 'file' ? file === item.value : file === item.value || file.startsWith(item.value + '/'))
const owner = file => packages.find(pack => file.startsWith(pack.root + '/'))?.name || 'main'
const totals = { main: 0, ...Object.fromEntries(packages.map(pack => [pack.name, 0])) }
for (const file of files.filter(file => !ignored(file))) totals[owner(file)] += fs.statSync(path.join(root, file)).size
const routes = projectRoutes(app)
assert.equal(new Set(routes).size, routes.length, 'Duplicate registered routes')
assert.equal(new Set(packages.map(pack => pack.name)).size, packages.length, 'Duplicate package names')
assert.deepEqual(app.pages, ['pages/index/index'])
for (const pack of packages) {
  assert.ok(!pack.independent, 'Tool packages share main-package components and utilities')
  assert.ok(!app.pages.some(page => page.startsWith(pack.root + '/')), 'Main page must not be inside a subpackage')
  assert.ok(!packages.some(other => other !== pack && other.root.startsWith(pack.root + '/')), 'Nested package roots are not supported')
}
// No file dependency from main -> subpackage, or from one subpackage -> another.
for (const file of files.filter(file => !ignored(file))) {
  const source = fs.readFileSync(path.join(root, file), 'utf8')
  const refs = []
  if (file.endsWith('.js')) for (const match of source.matchAll(/require\(['"]([^'"]+)['"]\)/g)) refs.push(match[1])
  if (file.endsWith('.wxss')) for (const match of source.matchAll(/@import\s+['"]([^'"]+)['"]/g)) refs.push(match[1])
  if (file.endsWith('.wxml')) for (const match of source.matchAll(/<(?:include|import|wxs|image)\b[^>]*?\bsrc=['"]([^'"{}]+)['"]/g)) refs.push(match[1])
  if (file.endsWith('.json')) refs.push(...Object.values(JSON.parse(source).usingComponents || {}))
  for (const reference of refs) {
    if (/^(?:https?:|cloud:|data:|plugin:)/.test(reference)) continue
    const target = reference.startsWith('/') ? reference.slice(1) : path.posix.normalize(path.posix.join(path.dirname(file), reference))
    const targetOwner = owner(target)
    assert.ok(targetOwner === 'main' || targetOwner === owner(file), `${file} cannot import ${reference} from ${targetOwner}`)
  }
}
for (const [name, bytes] of Object.entries(totals)) {
  console.log(`${name}: ${(bytes / 1024).toFixed(1)} KiB (raw runtime source)`)
  assert.ok(bytes < limit, `${name} exceeds 2 MiB before compilation`)
}
console.log(`${routes.length} routes: ${app.pages.length} main + ${packages.length} on-demand subpackages; dependency boundaries valid. Final size requires WeChat CI.`)
