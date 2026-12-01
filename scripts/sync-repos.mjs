import { readFileSync, writeFileSync } from "node:fs"

const accounts = ["JoeGakumo212", "JoeGakumo21"]
const file = new URL("../src/githubRepos.ts", import.meta.url)
const contentFile = new URL("../src/content.ts", import.meta.url)

function liveSite(url) {
  if (!url || !url.startsWith("http") || url.includes("blob/") || url.includes("elegant-tapioca")) return undefined
  try {
    const host = new URL(url).hostname
    if (host.endsWith("github.io") || host.endsWith("vercel.app") || host.endsWith("netlify.app")) return url
  } catch {
    return undefined
  }
  return undefined
}

function summaryFor(repo) {
  const text = (repo.description ?? "").replace(/\s+/g, " ").trim()
  const unsafe = /mysql\s+-u|foreign_key_checks|password\s*[:=]/i.test(text)
  if (!text || unsafe) return `Public repository ${repo.name} on ${repo.owner.login}.`
  if (text.length > 280) return `${text.slice(0, 277).replace(/\s+\S*$/, "")}…`
  return text
}

function listedUrls() {
  const source = `${readFileSync(file, "utf8")}\n${readFileSync(contentFile, "utf8")}`
  return new Set([...source.matchAll(/https:\/\/github\.com\/[^"'\s)]+/g)].map((match) => match[0].toLowerCase()))
}

async function reposFor(account) {
  const collected = []
  for (let page = 1; page <= 5; page += 1) {
    const response = await fetch(
      `https://api.github.com/users/${account}/repos?per_page=100&page=${page}&type=owner&sort=created`,
    )
    if (!response.ok) throw new Error(`${account} returned ${response.status}`)
    const batch = await response.json()
    collected.push(...batch)
    if (batch.length < 100) break
  }
  return collected
}

function block(repo) {
  const live = liveSite(repo.homepage)
  const lines = [
    "  {",
    `    title: ${JSON.stringify(repo.name.replace(/[-_]/g, " "))},`,
    `    summary: ${JSON.stringify(summaryFor(repo))},`,
    `    repo: ${JSON.stringify(repo.html_url)},`,
    `    owner: ${JSON.stringify(repo.owner.login)},`,
    `    language: ${JSON.stringify(repo.language ?? "")},`,
  ]
  if (live) lines.push(`    live: ${JSON.stringify(live)},`)
  lines.push("  },")
  return lines.join("\n")
}

const known = listedUrls()
let additions = []
try {
  const groups = await Promise.all(accounts.map((account) => reposFor(account)))
  additions = groups
    .flat()
    .filter((repo) => repo && !repo.fork && !repo.private && !known.has(String(repo.html_url).toLowerCase()))
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
} catch (error) {
  console.warn(`GitHub sync skipped: ${error instanceof Error ? error.message : error}`)
  process.exit(0)
}

if (additions.length === 0) {
  console.log("GitHub sync: no new public repositories.")
  process.exit(0)
}

const source = readFileSync(file, "utf8")
const marker = "export const incomingRepos: GithubRepo[] = [\n"
const at = source.indexOf(marker)
if (at === -1) {
  console.warn("GitHub sync skipped: incomingRepos list was not found.")
  process.exit(0)
}
const insertAt = at + marker.length
const next = `${source.slice(0, insertAt)}${additions.map(block).join("\n")}\n${source.slice(insertAt)}`
writeFileSync(file, next)
console.log(`GitHub sync: added ${additions.length} public ${additions.length === 1 ? "repository" : "repositories"}.`)
