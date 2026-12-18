-- Test fixture PostgreSQL para validar a migração Supabase sem tocar na produção.
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users (
  id uuid primary key,
  email text
);
create function auth.uid() returns uuid
language sql stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

create table public.fg_perfis (
  id uuid primary key,
  alcunha text not null,
  criado_em timestamptz not null default now()
);
create table public.fg_jogadores (
  id bigint primary key,
  nome text not null,
  posicao text not null,
  equipa_id bigint,
  equipa text,
  liga_id bigint,
  liga text,
  preco numeric(5,1) not null default 5,
  ativo boolean not null default true,
  atualizado_em timestamptz not null default now()
);
create table public.fg_rondas (
  id text primary key,
  inicio timestamptz not null default now(),
  bloqueio timestamptz not null default now(),
  fim timestamptz not null default now(),
  estado text not null default 'aberta'
);
create table public.fg_equipas (
  utilizador uuid not null,
  ronda text not null,
  jogadores bigint[] not null,
  capitao bigint not null,
  custo numeric(6,1) not null,
  atualizado_em timestamptz not null default now(),
  primary key (utilizador, ronda)
);
create table public.fg_pontos (
  ronda text not null,
  jogador bigint not null,
  pontos integer not null default 0,
  detalhe jsonb,
  primary key (ronda, jogador)
);
create table public.fg_ligas (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  nome text not null,
  dono uuid not null,
  criado_em timestamptz not null default now()
);
create table public.fg_membros (
  liga uuid not null,
  utilizador uuid not null,
  entrou_em timestamptz not null default now(),
  primary key (liga, utilizador)
);

create function public.fg_novo_utilizador() returns trigger
language plpgsql security definer set search_path = public
as $$ begin return new; end $$;
create function public.fg_pontos_equipas()
returns table (utilizador uuid, ronda text, pontos bigint)
language sql security definer set search_path = public
as $$ select null::uuid, null::text, null::bigint where false $$;
create function public.fg_alcunha_livre(text) returns boolean
language sql security definer set search_path = public as $$ select true $$;
create function public.fg_meu_perfil() returns jsonb
language sql security definer set search_path = public as $$ select '{}'::jsonb $$;
create function public.fg_mudar_alcunha(text) returns jsonb
language sql security definer set search_path = public as $$ select '{}'::jsonb $$;
create function public.fg_ronda_atual() returns jsonb
language sql security definer set search_path = public as $$ select '{}'::jsonb $$;
create function public.fg_guardar_equipa(text, bigint[], bigint) returns jsonb
language sql security definer set search_path = public as $$ select '{}'::jsonb $$;
create function public.fg_minha_equipa(text) returns jsonb
language sql security definer set search_path = public as $$ select '{}'::jsonb $$;
create function public.fg_historico() returns jsonb
language sql security definer set search_path = public as $$ select '[]'::jsonb $$;
create function public.fg_criar_liga(text) returns jsonb
language sql security definer set search_path = public as $$ select '{}'::jsonb $$;
create function public.fg_entrar_liga(text) returns jsonb
language sql security definer set search_path = public as $$ select '{}'::jsonb $$;
create function public.fg_sair_liga(uuid) returns jsonb
language sql security definer set search_path = public as $$ select '{}'::jsonb $$;
create function public.fg_minhas_ligas() returns jsonb
language sql security definer set search_path = public as $$ select '[]'::jsonb $$;
create function public.fg_classificacao_liga(uuid) returns jsonb
language sql security definer set search_path = public as $$ select '[]'::jsonb $$;
create function public.fg_classificacao_geral(integer) returns jsonb
language sql security definer set search_path = public as $$ select '[]'::jsonb $$;
create function public.fg_ver_equipa(text, uuid) returns jsonb
language sql security definer set search_path = public as $$ select null::jsonb $$;
