-- Radar do Golo - hardening incremental da Fantasy
-- IMPORTANTE:
-- 1) Esta migração NÃO foi executada no Supabase.
-- 2) Fazer backup e rever no SQL Editor antes de executar.
-- 3) Não recria nem apaga tabelas de utilizadores, equipas, rondas ou ligas.
-- 4) A função fg_entrar_liga passa a devolver {"erro": "..."} para erros de validação
--    e limite de tentativas; fantasy.js trata essa resposta.

begin;

-- Restringe a resolução de objetos nas funções SECURITY DEFINER.
-- pg_catalog primeiro impede que objetos homónimos em public ocultem funções nativas.
alter function public.fg_novo_utilizador() set search_path = pg_catalog, public;
alter function public.fg_pontos_equipas() set search_path = pg_catalog, public;
alter function public.fg_alcunha_livre(text) set search_path = pg_catalog, public;
alter function public.fg_meu_perfil() set search_path = pg_catalog, public;
alter function public.fg_mudar_alcunha(text) set search_path = pg_catalog, public;
alter function public.fg_ronda_atual() set search_path = pg_catalog, public;
alter function public.fg_guardar_equipa(text, bigint[], bigint) set search_path = pg_catalog, public;
alter function public.fg_minha_equipa(text) set search_path = pg_catalog, public;
alter function public.fg_historico() set search_path = pg_catalog, public;
alter function public.fg_criar_liga(text) set search_path = pg_catalog, public;
alter function public.fg_entrar_liga(text) set search_path = pg_catalog, public;
alter function public.fg_sair_liga(uuid) set search_path = pg_catalog, public;
alter function public.fg_minhas_ligas() set search_path = pg_catalog, public;
alter function public.fg_classificacao_liga(uuid) set search_path = pg_catalog, public;
alter function public.fg_classificacao_geral(integer) set search_path = pg_catalog, public;
alter function public.fg_ver_equipa(text, uuid) set search_path = pg_catalog, public;

-- Guarda tentativas de entrada por utilizador. Sem policies nem permissões diretas:
-- apenas a função SECURITY DEFINER pode consultar/alterar estes registos.
create table if not exists public.fg_ligas_tentativas (
  utilizador uuid primary key references auth.users(id) on delete cascade,
  janela_inicio timestamptz not null default now(),
  tentativas integer not null default 0 check (tentativas between 0 and 11)
);

alter table public.fg_ligas_tentativas enable row level security;
revoke all on public.fg_ligas_tentativas from public, anon, authenticated;

-- Códigos de convite gerados a partir de 30 bits de UUID v4 aleatório seguro.
-- O alfabeto tem 32 caracteres; cada grupo de 5 bits seleciona um carácter.
create or replace function public.fg_criar_liga(p_nome text) returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
  u uuid := auth.uid();
  v text := btrim(coalesce(p_nome, ''));
  cod text;
  novo uuid;
  tent integer := 0;
  alfa text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes_aleatorios bytea;
  valor integer;
  i integer;
  j integer;
begin
  if u is null then raise exception 'Inicia sessão para continuar.'; end if;
  if char_length(v) < 3 or char_length(v) > 30 then
    raise exception 'O nome da liga deve ter 3 a 30 caracteres.';
  end if;
  if (select count(*) from public.fg_ligas where dono = u) >= 5 then
    raise exception 'Só podes criar até 5 ligas.';
  end if;

  loop
    bytes_aleatorios := pg_catalog.uuid_send(pg_catalog.gen_random_uuid());
    cod := '';
    for i in 0..5 loop
      valor := 0;
      for j in 0..4 loop
        valor := (valor * 2) + pg_catalog.get_bit(bytes_aleatorios, i * 5 + j);
      end loop;
      cod := cod || pg_catalog.substr(alfa, valor + 1, 1);
    end loop;

    exit when not exists (select 1 from public.fg_ligas where codigo = cod);
    tent := tent + 1;
    if tent > 30 then
      raise exception 'Não foi possível gerar o código. Tenta outra vez.';
    end if;
  end loop;

  insert into public.fg_ligas (codigo, nome, dono)
  values (cod, v, u)
  returning id into novo;

  insert into public.fg_membros (liga, utilizador)
  values (novo, u);

  return jsonb_build_object('id', novo, 'codigo', cod, 'nome', v);
end;
$$;

-- Limita a 10 tentativas por utilizador em cada janela de 10 minutos.
-- Erros de código/limite são devolvidos como JSON (em vez de EXCEPTION),
-- para que o incremento da contagem seja confirmado pela transação.
create or replace function public.fg_entrar_liga(p_codigo text) returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
  u uuid := auth.uid();
  l public.fg_ligas%rowtype;
  v_codigo text := upper(btrim(coalesce(p_codigo, '')));
  v_tentativas integer;
begin
  if u is null then raise exception 'Inicia sessão para continuar.'; end if;

  insert into public.fg_ligas_tentativas as t (utilizador, janela_inicio, tentativas)
  values (u, now(), 1)
  on conflict (utilizador) do update
    set janela_inicio = case
          when t.janela_inicio <= now() - interval '10 minutes' then now()
          else t.janela_inicio
        end,
        tentativas = case
          when t.janela_inicio <= now() - interval '10 minutes' then 1
          else least(t.tentativas + 1, 11)
        end
  returning tentativas into v_tentativas;

  if v_tentativas > 10 then
    return jsonb_build_object(
      'erro', 'Demasiadas tentativas. Aguarda 10 minutos antes de tentares novamente.',
      'codigo', 'RATE_LIMIT'
    );
  end if;

  if v_codigo !~ '^[A-HJ-NP-Z2-9]{6}$' then
    return jsonb_build_object('erro', 'Código de liga inválido.');
  end if;

  select * into l
  from public.fg_ligas
  where codigo = v_codigo;

  if not found then
    return jsonb_build_object('erro', 'Código de liga inválido.');
  end if;

  if exists (
    select 1 from public.fg_membros
    where liga = l.id and utilizador = u
  ) then
    return jsonb_build_object('id', l.id, 'nome', l.nome, 'ja_membro', true);
  end if;

  if (select count(*) from public.fg_membros where liga = l.id) >= 50 then
    return jsonb_build_object('erro', 'Esta liga já está cheia (máx. 50 jogadores).');
  end if;

  if (select count(*) from public.fg_membros where utilizador = u) >= 10 then
    return jsonb_build_object('erro', 'Só podes estar em 10 ligas.');
  end if;

  insert into public.fg_membros (liga, utilizador)
  values (l.id, u);

  return jsonb_build_object('id', l.id, 'nome', l.nome, 'ja_membro', false);
end;
$$;

commit;
