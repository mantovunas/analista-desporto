// admin-api — backend único do painel de administração do Radar do Golo.
// Autenticação: token do utilizador (Bearer) -> papel em fg_perfis.role.
// A chave secreta vem SEMPRE das variáveis do Supabase, nunca do código.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4"

const ALLOWED_ORIGINS = [
  "https://mantovunas.github.io",
  "https://analista-desporto.mantovunascomercial.workers.dev",
]

const LEVEL: Record<string, number> = { read_only: 1, moderator: 2, admin: 3, super_admin: 4 }
const ASSIGNABLE = ["user", "read_only", "moderator", "admin", "super_admin"]

function secretKey(): string {
  try {
    const j = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}")
    const v = j.default || Object.values(j)[0]
    if (typeof v === "string" && v) return v
  } catch { /* usa o fallback */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || ""
}

const db = createClient(Deno.env.get("SUPABASE_URL")!, secretKey(), {
  auth: { persistSession: false, autoRefreshToken: false },
})

function cors(req: Request) {
  const o = req.headers.get("origin") || ""
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.includes(o) ? o : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  }
}

function send(req: Request, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(req), "Content-Type": "application/json", "Cache-Control": "no-store" },
  })
}

class HttpError extends Error {
  constructor(public status: number, msg: string) { super(msg) }
}

type Actor = { id: string; email: string; role: string; alcunha: string | null }

async function auth(req: Request): Promise<Actor> {
  const h = req.headers.get("authorization") || ""
  if (!h.toLowerCase().startsWith("bearer ")) throw new HttpError(401, "Sem sessão iniciada.")
  const { data, error } = await db.auth.getUser(h.slice(7))
  if (error || !data?.user) throw new HttpError(401, "Sessão inválida ou expirada.")
  const u = data.user
  const { data: p } = await db.from("fg_perfis").select("role, alcunha").eq("id", u.id).maybeSingle()
  const role = p?.role || "user"
  if (!LEVEL[role]) throw new HttpError(403, "Esta conta não tem acesso ao painel.")
  return { id: u.id, email: u.email || "", role, alcunha: p?.alcunha ?? null }
}

function need(a: Actor, min: keyof typeof LEVEL) {
  if (LEVEL[a.role] < LEVEL[min]) throw new HttpError(403, "Sem permissão para esta ação.")
}

async function audit(req: Request, a: Actor, action: string, resource: string, target: string | null, details: unknown = {}) {
  await db.from("admin_audit_log").insert({
    actor: a.id, actor_email: a.email, actor_role: a.role, action, resource, target,
    details, ip: (req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || null,
  })
}

const iso = (d: Date) => d.toISOString()
const daysAgo = (n: number) => new Date(Date.now() - n * 86400000)

async function count(table: string, filter?: (q: any) => any): Promise<number> {
  let q: any = db.from(table).select("*", { count: "exact", head: true })
  if (filter) q = filter(q)
  const { count: c, error } = await q
  if (error) return -1
  return c ?? 0
}

async function listAllUsers() {
  const out: any[] = []
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw new HttpError(500, "Erro a listar utilizadores: " + error.message)
    out.push(...data.users)
    if (data.users.length < 200) break
  }
  return out
}

// ----------------------------------------------------------------- ações
async function overview(_req: Request, _a: Actor) {
  const since = iso(daysAgo(30))
  const [users, equipas, ligas, membros, votos, jogadores, rondas, perfis, live, recent] = await Promise.all([
    count("fg_perfis"),
    count("fg_equipas"),
    count("fg_ligas"),
    count("fg_membros"),
    count("hj_votos"),
    count("fg_jogadores", (q) => q.eq("ativo", true)),
    db.from("fg_rondas").select("id, inicio, bloqueio, fim, estado").order("inicio", { ascending: false }).limit(6),
    db.from("fg_perfis").select("criado_em, created_at, role").gte("criado_em", since).limit(5000),
    db.from("live_presences").select("device_type, visitor_type, page_path, section").eq("is_active", true).gte("last_seen_at", iso(new Date(Date.now() - 5 * 60000))).limit(2000),
    db.from("admin_audit_log").select("id, created_at, actor_email, action, resource, target").order("created_at", { ascending: false }).limit(8),
  ])
  const perDay: Record<string, number> = {}
  for (let i = 29; i >= 0; i--) perDay[daysAgo(i).toISOString().slice(0, 10)] = 0
  for (const r of (perfis.data || [])) {
    const d = String(r.criado_em || r.created_at || "").slice(0, 10)
    if (d in perDay) perDay[d]++
  }
  const liveRows = live.data || []
  const by = (k: string) => liveRows.reduce((m: Record<string, number>, r: any) => { const v = r[k] || "outro"; m[v] = (m[v] || 0) + 1; return m }, {})
  return {
    kpis: { utilizadores: users, equipas, ligas, membros, votos, jogadores },
    signups30d: Object.entries(perDay).map(([dia, n]) => ({ dia, n })),
    rondas: rondas.data || [],
    live: { agora: liveRows.length, dispositivos: by("device_type"), tipos: by("visitor_type"), paginas: by("page_path") },
    recent: recent.data || [],
  }
}

async function usersList(_req: Request, _a: Actor, p: any) {
  const [users, perfis] = await Promise.all([listAllUsers(), db.from("fg_perfis").select("id, alcunha, role, equipa_favorita")])
  const map = new Map((perfis.data || []).map((x: any) => [x.id, x]))
  const q = String(p.q || "").trim().toLowerCase()
  let rows = users.map((u: any) => {
    const f: any = map.get(u.id) || {}
    return {
      id: u.id, email: u.email, alcunha: f.alcunha || null, role: f.role || "user", equipa: f.equipa_favorita || null,
      criado: u.created_at, ultimo_login: u.last_sign_in_at, confirmado: !!u.email_confirmed_at, banido_ate: u.banned_until || null,
    }
  })
  if (q) rows = rows.filter((r: any) => (r.email || "").toLowerCase().includes(q) || (r.alcunha || "").toLowerCase().includes(q))
  rows.sort((a: any, b: any) => String(b.criado).localeCompare(String(a.criado)))
  return { total: rows.length, rows: rows.slice(0, 300) }
}

async function usersSetRole(req: Request, a: Actor, p: any) {
  need(a, "super_admin")
  const id = String(p.id || ""), role = String(p.role || "")
  if (!id || !ASSIGNABLE.includes(role)) throw new HttpError(400, "Pedido inválido.")
  if (id === a.id) throw new HttpError(400, "Não podes alterar o teu próprio papel.")
  const { data: before } = await db.from("fg_perfis").select("role").eq("id", id).maybeSingle()
  if (!before) throw new HttpError(404, "Perfil não encontrado.")
  const { error } = await db.from("fg_perfis").update({ role }).eq("id", id)
  if (error) throw new HttpError(500, error.message)
  await audit(req, a, "users.setRole", "users", id, { de: before.role, para: role })
  return { ok: true }
}

async function usersBan(req: Request, a: Actor, p: any, ban: boolean) {
  need(a, "admin")
  const id = String(p.id || "")
  if (!id) throw new HttpError(400, "Pedido inválido.")
  if (id === a.id) throw new HttpError(400, "Não podes suspender a tua própria conta.")
  const { data: t } = await db.from("fg_perfis").select("role").eq("id", id).maybeSingle()
  if (t && LEVEL[t.role] >= LEVEL[a.role]) throw new HttpError(403, "Não podes agir sobre alguém com papel igual ou superior.")
  const { error } = await db.auth.admin.updateUserById(id, { ban_duration: ban ? "87600h" : "none" })
  if (error) throw new HttpError(500, error.message)
  await audit(req, a, ban ? "users.suspend" : "users.unsuspend", "users", id, {})
  return { ok: true }
}

async function usersDelete(req: Request, a: Actor, p: any) {
  need(a, "super_admin")
  const id = String(p.id || "")
  if (!id) throw new HttpError(400, "Pedido inválido.")
  if (id === a.id) throw new HttpError(400, "Não podes apagar a tua própria conta.")
  const { error } = await db.auth.admin.deleteUser(id)
  if (error) throw new HttpError(500, error.message)
  await audit(req, a, "users.delete", "users", id, {})
  return { ok: true }
}

async function fantasy(_req: Request, _a: Actor) {
  const [rondas, ligas, jogadoresPorLiga, top] = await Promise.all([
    db.from("fg_rondas").select("id, inicio, bloqueio, fim, estado").order("inicio", { ascending: false }).limit(40),
    db.from("fg_ligas").select("id, codigo, nome, dono, criado_em").order("criado_em", { ascending: false }).limit(100),
    db.from("fg_jogadores").select("liga, ativo").limit(5000),
    db.rpc("fg_classificacao_geral", { p_limite: 10 }),
  ])
  const porLiga: Record<string, number> = {}
  for (const j of (jogadoresPorLiga.data || [])) if (j.ativo) porLiga[j.liga || "—"] = (porLiga[j.liga || "—"] || 0) + 1
  const ids = (ligas.data || []).map((l: any) => l.id)
  const membros: Record<string, number> = {}
  if (ids.length) {
    const { data: m } = await db.from("fg_membros").select("liga").in("liga", ids)
    for (const x of (m || [])) membros[x.liga] = (membros[x.liga] || 0) + 1
  }
  return {
    rondas: rondas.data || [],
    ligas: (ligas.data || []).map((l: any) => ({ ...l, membros: membros[l.id] || 0 })),
    jogadores_por_liga: Object.entries(porLiga).sort((a, b) => b[1] - a[1]).map(([liga, n]) => ({ liga, n })),
    top: top.data || [],
  }
}

async function live(_req: Request, _a: Actor) {
  const { data } = await db.from("live_presences").select("page_path, section, device_type, country_code, visitor_type, last_seen_at, match_id")
    .eq("is_active", true).gte("last_seen_at", iso(new Date(Date.now() - 5 * 60000))).limit(2000)
  const { data: snaps } = await db.from("live_analytics_snapshots").select("window_start, total_visitors, authenticated_count, anonymous_count")
    .eq("window_label", "5m").gte("window_start", iso(daysAgo(1))).order("window_start", { ascending: true }).limit(300)
  const rows = data || []
  const group = (k: string) => Object.entries(rows.reduce((m: Record<string, number>, r: any) => { const v = r[k] || "—"; m[v] = (m[v] || 0) + 1; return m }, {}))
    .sort((a: any, b: any) => b[1] - a[1]).slice(0, 12).map(([nome, n]) => ({ nome, n }))
  return { agora: rows.length, paginas: group("page_path"), seccoes: group("section"), dispositivos: group("device_type"), paises: group("country_code"), tipos: group("visitor_type"), serie: snaps || [] }
}

async function auditList(_req: Request, _a: Actor, p: any) {
  const limit = Math.min(Number(p.limit) || 100, 500)
  let q = db.from("admin_audit_log").select("*").order("created_at", { ascending: false }).limit(limit)
  if (p.action) q = q.eq("action", String(p.action))
  const { data, error } = await q
  if (error) throw new HttpError(500, error.message)
  return { rows: data || [] }
}

async function health(_req: Request, _a: Actor) {
  const t0 = Date.now()
  const { error } = await db.from("fg_rondas").select("id").limit(1)
  const dbMs = Date.now() - t0
  const t1 = Date.now()
  const { error: e2 } = await db.auth.admin.listUsers({ page: 1, perPage: 1 })
  return {
    checks: [
      { nome: "Base de dados (Postgres)", ok: !error, ms: dbMs, detalhe: error?.message || "OK" },
      { nome: "Autenticação (Auth)", ok: !e2, ms: Date.now() - t1, detalhe: e2?.message || "OK" },
      { nome: "Função admin-api", ok: true, ms: 0, detalhe: "A responder" },
    ],
  }
}

// ----------------------------------------------------------------- router
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) })
  if (req.method !== "POST") return send(req, { error: "Método não permitido." }, 405)
  try {
    const a = await auth(req)
    const p = await req.json().catch(() => ({}))
    const action = String(p.action || "")
    switch (action) {
      case "me": return send(req, { id: a.id, email: a.email, role: a.role, alcunha: a.alcunha })
      case "overview": return send(req, await overview(req, a))
      case "users.list": return send(req, await usersList(req, a, p))
      case "users.setRole": return send(req, await usersSetRole(req, a, p))
      case "users.suspend": return send(req, await usersBan(req, a, p, true))
      case "users.unsuspend": return send(req, await usersBan(req, a, p, false))
      case "users.delete": return send(req, await usersDelete(req, a, p))
      case "fantasy": return send(req, await fantasy(req, a))
      case "live": return send(req, await live(req, a))
      case "audit.list": return send(req, await auditList(req, a, p))
      case "health": return send(req, await health(req, a))
      default: return send(req, { error: "Ação desconhecida." }, 400)
    }
  } catch (e) {
    if (e instanceof HttpError) return send(req, { error: e.message }, e.status)
    console.error("admin-api erro:", e)
    return send(req, { error: "Erro interno." }, 500)
  }
})
