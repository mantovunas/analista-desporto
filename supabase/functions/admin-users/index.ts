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
  return new Response(JSON.stringify(data), {
    status,
    headers: corsHeaders
  })
}

function errorResponse(message: string, status = 400) {
  return new Response(JSON.stringify({ success: false, error: message }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" }
  })
}

// UUID validation regex
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

// Role hierarchy for permission checks
const ROLE_LEVELS: Record<string, number> = {
  super_admin: 100,
  admin: 80,
  editor: 60,
  moderator: 40,
  read_only: 20
}

function canManageRole(currentRole: string, targetRole: string): boolean {
  const currentLevel = ROLE_LEVELS[currentRole] ?? 0
  const targetLevel = ROLE_LEVELS[targetRole] ?? 0
  // Super admin cannot manage other super admins (prevents self-promotion)
  if (currentRole === "super_admin" && targetRole === "super_admin") return false
  return currentLevel > targetLevel
}

async function verifyAdminAuth(req: Request): Promise<{ userId: string; role: string } | null> {
  const authHeader = req.headers.get("Authorization")
  if (!authHeader?.startsWith("Bearer ")) return null

  const token = authHeader.slice(7)
  try {
    // Use service role only to verify the user's token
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
  const path = url.pathname.replace("/functions/v1/admin-users", "")
  const method = req.method

  try {
    // GET / - List all users (read_only+)
    if (method === "GET" && path === "/") {
      const { data, error } = await supabase.from("fg_perfis").select("*").order("created_at", { ascending: false })
      if (error) throw error
      return jsonResponse(data)
    }

    // GET /:userId - Get single user (read_only+)
    if (method === "GET" && path.startsWith("/")) {
      const userId = path.slice(1)
      if (!UUID_REGEX.test(userId)) {
        return errorResponse("Invalid user ID format", 400)
      }
      const { data, error } = await supabase.from("fg_perfis").select("*").eq("utilizador", userId).single()
      if (error) throw error
      return jsonResponse(data)
    }

    // POST / - Create user (admin+)
    if (method === "POST") {
      if (!canManageRole(admin.role, "editor")) {
        return errorResponse("Insufficient permissions: admin role required", 403)
      }
      const body = await req.json()
      // Validate required fields
      if (!body.utilizador || !body.alcunha || !body.role) {
        return errorResponse("Missing required fields: utilizador, alcunha, role", 400)
      }
      if (!UUID_REGEX.test(body.utilizador)) {
        return errorResponse("Invalid utilizador UUID format", 400)
      }
      if (!["super_admin", "admin", "editor", "moderator", "read_only"].includes(body.role)) {
        return errorResponse("Invalid role", 400)
      }
      if (!canManageRole(admin.role, body.role)) {
        return errorResponse("Cannot assign role higher than or equal to your own", 403)
      }
      const { data, error } = await supabase.from("fg_perfis").insert(body).select().single()
      if (error) throw error
      return jsonResponse(data, 201)
    }

    // PUT /:userId - Update user (admin+ for role changes, editor+ for profile)
    if (method === "PUT") {
      const userId = new URL(req.url).pathname.split("/").pop()
      if (!userId || !UUID_REGEX.test(userId)) {
        return errorResponse("Invalid user ID format", 400)
      }
      const body = await req.json()

      // Prevent role escalation via update
      if (body.role && !canManageRole(admin.role, body.role)) {
        return errorResponse("Cannot assign role higher than or equal to your own", 403)
      }

      // Remove fields that shouldn't be updated via this endpoint
      const { utilizador, created_at, ...updates } = body

      const { data, error } = await supabase.from("fg_perfis").update(updates).eq("utilizador", userId).select().single()
      if (error) throw error
      return jsonResponse(data)
    }

    // DELETE /:userId - Delete user (admin+)
    if (method === "DELETE") {
      if (!canManageRole(admin.role, "editor")) {
        return errorResponse("Insufficient permissions: admin role required", 403)
      }
      const userId = new URL(req.url).pathname.split("/").pop()
      if (!userId || !UUID_REGEX.test(userId)) {
        return errorResponse("Invalid user ID format", 400)
      }
      // Prevent self-deletion
      if (userId === admin.userId) {
        return errorResponse("Cannot delete your own account", 403)
      }
      const { error } = await supabase.from("fg_perfis").delete().eq("utilizador", userId)
      if (error) throw error
      return jsonResponse({ success: true })
    }

    return errorResponse("Not found", 404)
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 })
  }
})