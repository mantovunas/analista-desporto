// Edge Function: delete-user
// Apaga a conta do PRÓPRIO utilizador que faz o pedido.
// Segurança: o id nunca vem do corpo do pedido; vem do token (JWT) de quem chama.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

// Só o teu site pode chamar esta função a partir de um browser.
const ALLOWED_ORIGIN = "https://mantovunas.github.io"

const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
}

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  })
}

serve(async (req) => {
  const requestOrigin = req.headers.get("Origin");
  if (requestOrigin && requestOrigin !== ALLOWED_ORIGIN) {
    return new Response(JSON.stringify({ error: "Origem não autorizada" }), {
      status: 403,
      headers: { "Content-Type": "application/json", "Vary": "Origin" },
    });
  }

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders })
  }
  if (req.method !== "POST") {
    return reply({ error: "Método não permitido" }, 405)
  }

  try {
    // 1) Quem está a pedir? Lê o token do cabeçalho Authorization.
    const authHeader = req.headers.get("Authorization") ?? ""
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : ""
    if (!token) {
      return reply({ error: "Sem sessão iniciada" }, 401)
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) {
      console.error("Configuração Supabase incompleta na Edge Function.");
      return reply({ error: "Serviço temporariamente indisponível" }, 503);
    }

    const supabaseAdmin = createClient(
      supabaseUrl,
      serviceRoleKey,
      { auth: { autoRefreshToken: false, persistSession: false } },
    )

    // 2) O Supabase confirma o token. A chave pública (anon) NÃO é um utilizador,
    //    por isso devolve erro e ninguém consegue apagar contas com ela.
    const { data, error: userError } = await supabaseAdmin.auth.getUser(token)
    if (userError || !data?.user) {
      return reply({ error: "Sessão inválida" }, 401)
    }

    // 3) Só apaga a conta de quem pediu (ignora qualquer user_id enviado no corpo).
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.user.id)
    if (error) {
      console.error("Erro ao apagar utilizador:", error)
      return reply({ error: "Não foi possível apagar a conta" }, 400)
    }

    return reply({ success: true })
  } catch (error) {
    console.error("Erro inesperado:", error)
    return reply({ error: "Erro interno do servidor" }, 500)
  }
})
