import { serve } from "https://deno.land/std@0.177.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4"

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://mantovunas.github.io",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Content-Type": "application/json"
}

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders })
}

function errorResponse(message: string, status = 400) {
  return new Response(JSON.stringify({ success: false, error: message }), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } })
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

const ROLE_LEVELS: Record<string, number> = {
  super_admin: 100,
  admin: 80,
  editor: 60,
  moderator: 40,
  read_only: 20
}

function canManage(currentRole: string, requiredRole: string): boolean {
  const currentLevel = ROLE_LEVELS[currentRole] ?? 0
  const requiredLevel = ROLE_LEVELS[requiredRole] ?? 0
  return currentLevel >= requiredLevel
}

async function verifyAdminAuth(req: Request): Promise<{ userId: string; role: string } | null> {
  const authHeader = req.headers.get("Authorization")
  if (!authHeader?.startsWith("Bearer ")) return null

  const token = authHeader.slice(7)
  try {
    const supabaseAdmin = createClient(
      SUPABASE_URL,
      SERVICE_ROLE_KEY,
      { auth: { autoRefreshToken: false, persistSession: false } }
    )

    const { data: { user }, error } = await supabaseAdmin.auth.getUser(token)
    if (error || !user) return null

    const { data: profile } = await supabaseAdmin
      .from("fg_perfis")
      .select("role")
      .eq("utilizador", user.id)
      .single()

    const adminRoles = ["super_admin", "admin", "editor", "moderator", "read_only"]
    if (profile && adminRoles.includes(profile.role)) {
      return { userId: user.id, role: profile.role }
    }
    return null
  } catch {
    return null
  }
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: { "Access-Control-Allow-Origin": "https://mantovunas.github.io" } })
  }

  const admin = await verifyAdminAuth(req)
  if (!admin) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } })
  }

  // Create client with user's JWT for RLS-enforced operations
  const authHeader = req.headers.get("Authorization")
  const token = authHeader?.slice(7)
  const supabase = createClient(SUPABASE_URL, token!, {
    auth: { persistSession: false }
  })

  const url = new URL(req.url)
  const path = url.pathname.replace("/functions/v1/admin-audit", "")
  const method = req.method

  try {
    // GET / - List audit logs (moderator+)
    if (method === "GET" && path === "/") {
      if (!canManage(admin.role, "moderator")) {
        return errorResponse("Insufficient permissions: moderator role required", 403)
      }
      const { data, error } = await supabase.from("admin_audit_log").select("*").order("created_at", { ascending: false })
      if (error) throw error
      return jsonResponse(data)
    }

    // GET /:id - Get single audit log (moderator+)
    if (method === "GET" && path.startsWith("/")) {
      if (!canManage(admin.role, "moderator")) {
        return errorResponse("Insufficient permissions: moderator role required", 403)
      }
      const id = path.slice(1)
      if (!UUID_REGEX.test(id)) {
        return errorResponse("Invalid audit log ID format", 400)
      }
      const { data, error } = await supabase.from("admin_audit_log").select("*").eq("id", id).single()
      if (error) throw error
      return jsonResponse(data)
    }

    // POST / - Create audit log (editor+)
    if (method === "POST") {
      if (!canManage(admin.role, "editor")) {
        return errorResponse("Insufficient permissions: editor role required", 403)
      }
      const body = await req.json()
      const { data, error } = await supabase.from("admin_audit_log").insert(body).select().single()
      if (error) throw error
      return jsonResponse(data, 201)
    }

    // PUT /:id - Update audit log (admin+)
    if (method === "PUT") {
      if (!canManage(admin.role, "admin")) {
        return errorResponse("Insufficient permissions: admin role required", 403)
      }
      const id = new URL(req.url).pathname.split("/").pop()
      if (!id || !UUID_REGEX.test(id)) {
        return errorResponse("Invalid audit log ID format", 400)
      }
      const body = await req.json()
      const { id: _, created_at, ...updates } = body
      const { data, error } = await supabase.from("admin_audit_log").update(updates).eq("id", id).select().single()
      if (error) throw error
      return jsonResponse(data)
    }

    // DELETE /:id - Delete audit log (super_admin only)
    if (method === "DELETE") {
      if (!canManage(admin.role, "super_admin")) {
        return errorResponse("Insufficient permissions: super_admin role required", 403)
      }
      const id = new URL(req.url).pathname.split("/").pop()
      if (!id || !UUID_REGEX.test(id)) {
        return errorResponse("Invalid audit log ID format", 400)
      }
      const { error } = await supabase.from("admin_audit_log").delete().eq("id", id)
      if (error) throw error
      return jsonResponse({ success: true })
    }

    return errorResponse("Not found", 404)
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 })
  }
})