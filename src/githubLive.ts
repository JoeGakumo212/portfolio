import type { GithubRepo } from "./githubRepos.ts"

export const githubAccounts = ["JoeGakumo212", "JoeGakumo21"]

type ApiRepo = {
  name: string
  description: string | null
  language: string | null
  homepage: string | null
  html_url: string
  fork: boolean
  private: boolean
  created_at: string
  owner: { login: string }
}

function liveSite(url: string | null) {
  if (!url || !url.startsWith("http") || url.includes("blob/") || url.includes("elegant-tapioca")) return undefined
  try {
    const host = new URL(url).hostname
    if (host.endsWith("github.io") || host.endsWith("vercel.app") || host.endsWith("netlify.app")) return url
  } catch {
    return undefined
  }
  return undefined
}

export function repoFromGithub(repo: ApiRepo): GithubRepo {
  const text = (repo.description ?? "").replace(/\s+/g, " ").trim()
  const unsafe = /mysql\s+-u|foreign_key_checks|password\s*[:=]/i.test(text)
  const summary = !text || unsafe
    ? `Public repository ${repo.name} on ${repo.owner.login}.`
    : text.length > 280
      ? `${text.slice(0, 277).replace(/\s+\S*$/, "")}…`
      : text
  return {
    title: repo.name.replace(/[-_]/g, " "),
    summary,
    repo: repo.html_url,
    owner: repo.owner.login,
    language: repo.language ?? "",
    live: liveSite(repo.homepage),
  }
}

async function reposFor(account: string) {
  const collected: ApiRepo[] = []
  for (let page = 1; page <= 5; page += 1) {
    const response = await fetch(
      `https://api.github.com/users/${account}/repos?per_page=100&page=${page}&type=owner&sort=created`,
    )
    if (!response.ok) throw new Error(`${account} ${response.status}`)
    const batch = (await response.json()) as ApiRepo[]
    collected.push(...batch)
    if (batch.length < 100) break
  }
  return collected
}

export async function loadNewRepos(known: Set<string>) {
  const groups = await Promise.all(githubAccounts.map((account) => reposFor(account)))
  return groups
    .flat()
    .filter((repo) => repo && !repo.fork && !repo.private && !known.has(repo.html_url.toLowerCase()))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map(repoFromGithub)
}
