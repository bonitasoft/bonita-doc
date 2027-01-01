// Renders each page that gives an attribute the default value SET-ME, with the attributes of antora.yml, and fails when
// the page shows SET-ME or when one of these attributes ends up empty, e.g. when the branch lacks its ifeval block
// (see "Cluster rolling update" in CLAUDE.md). The BONITA_VERSION environment variable replaces bonitaVersion, for the
// self-test of the workflow.
const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')
const asciidoctor = require('@asciidoctor/core')()
const yaml = require('js-yaml')

const attributes = {}
for (const [name, value] of Object.entries(yaml.load(fs.readFileSync('antora.yml', 'utf8')).asciidoc.attributes)) {
  attributes[name] = String(value)
}
if (process.env.BONITA_VERSION) attributes.bonitaVersion = process.env.BONITA_VERSION
const version = attributes.bonitaVersion

let files = []
try {
  files = execFileSync('grep', ['-rl', '--include=*.adoc', 'SET-ME', 'modules']).toString().split('\n').filter(Boolean)
} catch (error) {
  if (error.status !== 1) throw error // 1: no match
}
if (files.length === 0) {
  console.log('::error::No page mentions SET-ME, so this check checks nothing: update .github/scripts/check-placeholders.js')
  process.exit(1)
}

let failed = false
const fail = (file, problem) => {
  console.log(`::error file=${file}::${file} ${problem} on ${version}: set its values in an ifeval::["{bonitaVersion}" == "${version}"] block (see "Cluster rolling update" in CLAUDE.md)`)
  failed = true
}
for (const file of files) {
  const source = fs.readFileSync(file, 'utf8')
  const doc = asciidoctor.load(source, { safe: 'safe', attributes, base_dir: path.dirname(path.resolve(file)) })
  if (doc.convert().includes('SET-ME')) fail(file, 'shows SET-ME')
  for (const [, name] of source.matchAll(/^:([\w-]+):[ \t]+SET-ME[ \t]*$/gm)) {
    const value = doc.getAttribute(name.toLowerCase())
    if (value === undefined || String(value).trim() === '') fail(file, `leaves ${name} empty`)
  }
}
process.exit(failed ? 1 : 0)
