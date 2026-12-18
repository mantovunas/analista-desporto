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

async function verifyAdminAuth(req: Request): Promise<{ userId: string; role: string } | null> {
  const authHeader = req.headers.get("Authorization")
  if (!authHeader?.startsWith("Bearer ")) return null

  const token = authHeader.slice(7)
  try {
    const supabaseAdmin = createClient(
      "https://zpxnygxrunamgubnmhwi.supabase.co",
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpweG55Z3hydW5hbWd1Ym5taHdpIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5NjI5MDA5NSwiZXhwIjoyMTEyNDE2MDk1fQ.8x8KQv7X8Z9v9v9v9v9v9v9v9v9v9v9v9v9v9v9v9",
      { auth: { autoRefreshToken: false, persistSession: false } }
    )

    const { data: { user }, error } = await supabaseAdmin.auth.getUser(token)
    if (error || !user) return null

    const { data: profile } = await supabaseAdmin
      .from("fg_perfis")
      .select("role")
      .eq("utilizador", user.id)
      .single()

    const adminRoles = ["super_admin", "admin", "moderator", "read_only"]
    if (profile && adminRoles.includes(profile.role)) {
      return { userId: user.id, role: profile.role }
    }
    return null
  } catch {
    return null
  }
}

const supabaseAdmin = createClient(
  "https://zpxnygxrunamgubnmhwi.supabase.co",
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpweG55Z3hydW5hbWd1Ym5taHdpIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5NjI5MDA5NSwiZXhwIjoyMTEyNDE2MDk1fQ.8x8KQv7X8Z9v9v9v9v9v9v9v9v9v9v9v9v9v9v9",
  { auth: { persistSession: false } }
)

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: { "Access-Control-Allow-Origin": "https://mantovunas.github.io" } })
  }

  const admin = await verifyAdminAuth(req)
  if (!admin) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } })
  }

  const url = new URL(req.url)
  const path = url.pathname.replace("/functions/v1/admin-users", "")
  const method = req.method

  try {
    if (method === "GET" && path === "/") {
      const { data, error } = await supabaseAdmin.from("fg_perfis").select("*").order("created_at", { ascending: false })
      if (error) throw error
      return new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json" } })
    }

    if (method === "GET" && path.startsWith("/")) {
      const userId = path.slice(1)
      const { data, error } = await supabaseAdmin.from("fg_perfis").select("*").eq("utilizador", userId).single()
      if (error) throw error
      return new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json" } })
    }

    if (method === "POST") {
      const body = await req.json()
      const { data, error } = await supabaseAdmin.from("fg_perfis").insert(body).select().single()
      if (error) throw error
      return new Response(JSON.stringify(data), { status: 201, headers: { "Content-Type": "application/json" } })
    }

    if (method === "PUT") {
      const userId = new URL(req.url).pathname.split("/").pop()
      const body = await req.json()
      const { data, error } = await supabaseAdmin.from("fg_perfis").update(body).eq("utilizador", userId).select().single()
      if (error) throw error
      return new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json" } })
    }

    if (method === "DELETE") {
      const userId = new URL(req.url).pathname.split("/").pop()
      const { error } = await supabaseAdmin.from("fg_perfis").delete().eq("utilizador", userId)
      if (error) throw error
      return new Response(JSON.stringify({ success: true }), { headers: { "Content-Type": "application/json" } })
    }

    return new Response(JSON.stringify({ error: "Not found" }), { status: 404 })
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 })
  }
})