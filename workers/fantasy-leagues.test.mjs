import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { webcrypto } from "node:crypto";

if (!globalThis.crypto) globalThis.crypto = webcrypto;

const source = await readFile(new URL("./fantasy-leagues.js", import.meta.url), "utf8");
const { default: worker } = await import(
  "data:text/javascript;base64," + Buffer.from(source).toString("base64")
);

class MemoryKV {
  constructor() { this.values = new Map(); }
  async get(key) { return this.values.get(key) ?? null; }
  async put(key, value) { this.values.set(key, value); }
}

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const originalFetch = globalThis.fetch;
let env;

before(() => {
  env = {
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_ANON_KEY: "public-test-key",
    FANTASY_KV: new MemoryKV()
  };
  globalThis.fetch = async (url, options = {}) => {
    assert.match(String(url), /\/auth\/v1\/user$/);
    const token = (options.headers || {}).Authorization?.replace(/^Bearer\s+/i, "");
    if (token === "valid-user-a") {
      return new Response(JSON.stringify({ id: USER_A }), { status: 200 });
    }
    if (token === "valid-user-b") {
      return new Response(JSON.stringify({ id: USER_B }), { status: 200 });
    }
    return new Response(JSON.stringify({ message: "invalid token" }), { status: 401 });
  };
});

after(() => { globalThis.fetch = originalFetch; });

async function call(path, { method = "GET", token, body, origin = "https://mantovunas.github.io" } = {}) {
  const headers = {};
  if (origin) headers.Origin = origin;
  if (token) headers.Authorization = "Bearer " + token;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const request = new Request("https://fantasy-worker.test" + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const response = await worker.fetch(request, env);
  return { response, data: await response.json() };
}

test("rejeita pedidos sem token de sessão", async () => {
  const { response } = await call("/api/leagues/create", {
    method: "POST", body: { name: "Teste" }
  });
  assert.equal(response.status, 401);
});

test("rejeita origens de browser não autorizadas", async () => {
  const { response } = await call("/api/leagues/create", {
    method: "POST", token: "valid-user-a", body: { name: "Teste" },
    origin: "https://site-malicioso.example"
  });
  assert.equal(response.status, 403);
});

test("cria liga associada ao utilizador autenticado", async () => {
  const { response, data } = await call("/api/leagues/create", {
    method: "POST", token: "valid-user-a", body: { name: "Liga Teste" }
  });
  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.match(data.code, /^[A-HJ-NP-Z2-9]{6}$/);
  const league = JSON.parse(await env.FANTASY_KV.get("league:" + data.code));
  assert.equal(league.teams[data.teamId].ownerId, USER_A);
  assert.equal(league.teams[data.teamId].nickname, "Admin");
});

test("um membro consulta a liga sem receber o UUID do proprietário", async () => {
  const created = await call("/api/leagues/create", {
    method: "POST", token: "valid-user-a", body: { name: "Consulta Membro" }
  });
  const { response, data } = await call("/api/leagues/" + created.data.code, {
    token: "valid-user-a"
  });
  assert.equal(response.status, 200);
  assert.equal(data.teams[created.data.teamId].nickname, "Admin");
  assert.equal(Object.hasOwn(data.teams[created.data.teamId], "ownerId"), false);
});

test("rejeita JSON inválido com HTTP 400", async () => {
  const request = new Request("https://fantasy-worker.test/api/leagues/create", {
    method: "POST",
    headers: {
      Origin: "https://mantovunas.github.io",
      Authorization: "Bearer valid-user-a",
      "Content-Type": "application/json"
    },
    body: "{invalid"
  });
  const response = await worker.fetch(request, env);
  assert.equal(response.status, 400);
});

test("rejeita corpos maiores que o limite mesmo sem Content-Length", async () => {
  const request = new Request("https://fantasy-worker.test/api/leagues/create", {
    method: "POST",
    headers: {
      Origin: "https://mantovunas.github.io",
      Authorization: "Bearer valid-user-a",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ name: "x".repeat(17000) })
  });
  const response = await worker.fetch(request, env);
  assert.equal(response.status, 413);
});

test("não permite consultar a liga a quem não é membro", async () => {
  const created = await call("/api/leagues/create", {
    method: "POST", token: "valid-user-a", body: { name: "Privada" }
  });
  const { response } = await call("/api/leagues/" + created.data.code, {
    token: "valid-user-b"
  });
  assert.equal(response.status, 403);
});

test("não permite alterar equipa de outro utilizador", async () => {
  const created = await call("/api/leagues/create", {
    method: "POST", token: "valid-user-a", body: { name: "Propriedade" }
  });
  const { response } = await call("/api/leagues/" + created.data.code + "/team", {
    method: "POST",
    token: "valid-user-b",
    body: { teamId: created.data.teamId, teamData: {} }
  });
  assert.equal(response.status, 403);
});

test("aceita equipa válida do seu proprietário", async () => {
  const created = await call("/api/leagues/create", {
    method: "POST", token: "valid-user-a", body: { name: "Equipa Válida" }
  });
  const positions = ["GR", "DEF", "DEF", "DEF", "MED", "MED", "MED", "MED", "AVA", "AVA", "AVA"];
  const players = positions.map((position, i) => ({
    id: "p" + i,
    position,
    price: 5,
    teamId: "club-" + Math.floor(i / 3)
  }));
  const { response, data } = await call("/api/leagues/" + created.data.code + "/team", {
    method: "POST",
    token: "valid-user-a",
    body: { teamId: created.data.teamId, teamData: { players, captainId: "p0" } }
  });
  assert.equal(response.status, 200);
  assert.equal(data.success, true);
});

test("rejeita equipas incompletas e sem capitão", async () => {
  const created = await call("/api/leagues/create", {
    method: "POST", token: "valid-user-a", body: { name: "Validação" }
  });
  const players = Array.from({ length: 10 }, (_, i) => ({
    id: "p" + i, position: i === 0 ? "GR" : i < 4 ? "DEF" : i < 7 ? "MED" : "AVA",
    price: 5, teamId: "club-" + i
  }));
  const { response } = await call("/api/leagues/" + created.data.code + "/team", {
    method: "POST", token: "valid-user-a",
    body: { teamId: created.data.teamId, teamData: { players, captainId: "p0" } }
  });
  assert.equal(response.status, 400);
});
