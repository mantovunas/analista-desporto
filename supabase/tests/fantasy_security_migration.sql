-- Testes de integração da migração de hardening da Fantasy.
insert into auth.users (id, email) values
 ('11111111-1111-4111-8111-111111111111', 'criador@example.test'),
 ('22222222-2222-4222-8222-222222222222', 'membro@example.test'),
 ('33333333-3333-4333-8333-333333333333', 'tentativas@example.test');

do $$
declare
  resultado jsonb;
  codigo text;
  i integer;
begin
  perform set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
  resultado := public.fg_criar_liga('Liga de Teste');
  codigo := resultado->>'codigo';

  if codigo is null or codigo !~ '^[A-HJ-NP-Z2-9]{6}$' then
    raise exception 'Código gerado inválido: %', codigo;
  end if;

  perform set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
  resultado := public.fg_entrar_liga(codigo);
  if resultado->>'id' is null or resultado->>'ja_membro' <> 'false' then
    raise exception 'Não foi possível entrar na liga criada: %', resultado;
  end if;

  perform set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', true);
  for i in 1..10 loop
    resultado := public.fg_entrar_liga('AAAAA2');
    if resultado->>'erro' is null or resultado->>'codigo' = 'RATE_LIMIT' then
      raise exception 'Limite ativado antes da 11.ª tentativa: %', resultado;
    end if;
  end loop;

  resultado := public.fg_entrar_liga('AAAAA2');
  if resultado->>'codigo' <> 'RATE_LIMIT' then
    raise exception 'A 11.ª tentativa não foi bloqueada: %', resultado;
  end if;

  update public.fg_ligas_tentativas
  set janela_inicio = now() - interval '11 minutes', tentativas = 11
  where utilizador = '33333333-3333-4333-8333-333333333333';

  resultado := public.fg_entrar_liga('AAAAA2');
  if resultado->>'codigo' = 'RATE_LIMIT' then
    raise exception 'A janela de 10 minutos não foi reposta: %', resultado;
  end if;
end;
$$;

-- Confirma que as funções ficaram com o search_path reforçado.
do $$
declare
  v_path text;
begin
  select proconfig::text into v_path
  from pg_proc
  where oid = 'public.fg_criar_liga(text)'::regprocedure;
  if v_path not like '%search_path=pg_catalog, public%' then
    raise exception 'search_path inesperado em fg_criar_liga: %', v_path;
  end if;
end;
$$;
