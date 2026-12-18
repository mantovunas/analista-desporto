-- ============================================================
-- Live Analytics / Presence Tracking — Radar do Golo
-- Migração 005: Tabelas, índices, RLS policies, realtime
-- ============================================================

-- Configuração de timeouts (em segundos)
-- HEARTBEAT_INTERVAL: cliente envia heartbeat a cada 15s
-- SESSION_TIMEOUT: sessão expira após 60s sem heartbeat (4x intervalo)
-- CLEANUP_INTERVAL: job de limpeza corre a cada 5min

-- ============================================================
-- Tabela de sessões de presença (presences)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.live_presences (
    -- Identificador único da sessão (gerado no cliente, anónimo)
    session_id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Identificador do visitante (hash anónimo, não PII)
    -- Para autenticados: hash do user_id + salt
    -- Para anónimos: hash do fingerprint + salt
    visitor_hash     text NOT NULL,

    -- Tipo de visitante
    visitor_type     text NOT NULL CHECK (visitor_type IN ('authenticated', 'anonymous', 'admin')),

    -- Referência ao utilizador autenticado (apenas para tipo 'authenticated')
    user_id          uuid REFERENCES auth.users(id) ON DELETE SET NULL,

    -- Página atual
    page_path        text NOT NULL,
    page_title       text,

    -- Secção/função atual (ex: 'overview', 'matches', 'fantasy', 'home', 'jogo:123')
    section          text,

    -- ID do jogo acompanhado (se aplicável)
    match_id         text,

    -- Metadados do dispositivo/navegador (apenas agregados, sem PII)
    device_type      text CHECK (device_type IN ('desktop', 'tablet', 'mobile', 'unknown')),
    browser_family   text,
    os_family        text,

    -- País (apenas quando disponível via headers confiáveis, ex: Cloudflare cf-ipcountry)
    country_code     text CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$'),

    -- Timestamp de criação da sessão
    started_at       timestamptz NOT NULL DEFAULT now(),

    -- Último heartbeat recebido
    last_seen_at     timestamptz NOT NULL DEFAULT now(),

    -- Sessão ativa? (para queries rápidas)
    is_active        boolean NOT NULL DEFAULT true,

    -- Metadados adicionais (JSON flexível)
    metadata         jsonb NOT NULL DEFAULT '{}'::jsonb
);

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_live_presences_active
    ON public.live_presences (is_active) WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_live_presences_last_seen
    ON public.live_presences (last_seen_at DESC);

CREATE INDEX IF NOT EXISTS idx_live_presences_visitor_type
    ON public.live_presences (visitor_type);

CREATE INDEX IF NOT EXISTS idx_live_presences_page_path
    ON public.live_presences (page_path);

CREATE INDEX IF NOT EXISTS idx_live_presences_section
    ON public.live_presences (section);

CREATE INDEX IF NOT EXISTS idx_live_presences_match_id
    ON public.live_presences (match_id);

CREATE INDEX IF NOT EXISTS idx_live_presences_user_id
    ON public.live_presences (user_id) WHERE user_id IS NOT NULL;

-- Índice parcial para sessões de admin (para exclusão de métricas públicas)
CREATE INDEX IF NOT EXISTS idx_live_presences_admin
    ON public.live_presences (visitor_type) WHERE visitor_type = 'admin';

-- Índice composto para queries de sessões ativas por tipo
CREATE INDEX IF NOT EXISTS idx_live_presences_type_active
    ON public.live_presences (visitor_type, is_active) WHERE is_active = true;

-- ============================================================
-- Tabela de agregados históricos (live_analytics_snapshots)
-- Armazena snapshots periódicos para gráficos temporais
-- ============================================================
CREATE TABLE IF NOT EXISTS public.live_analytics_snapshots (
    id              bigserial PRIMARY KEY,

    -- Janela de tempo do snapshot
    window_start    timestamptz NOT NULL,
    window_end      timestamptz NOT NULL,
    window_label    text NOT NULL, -- ex: '5m', '15m', '1h'

    -- Contadores
    total_visitors      integer NOT NULL DEFAULT 0,
    authenticated_count integer NOT NULL DEFAULT 0,
    anonymous_count     integer NOT NULL DEFAULT 0,
    admin_count         integer NOT NULL DEFAULT 0,

    -- Breakdown por página (top 20)
    pages_breakdown     jsonb NOT NULL DEFAULT '{}'::jsonb,
    -- { "/": 45, "/jogos": 23, "/fantasy": 12, ... }

    -- Breakdown por secção (top 20)
    sections_breakdown  jsonb NOT NULL DEFAULT '{}'::jsonb,
    -- { "home": 30, "matches": 25, "fantasy": 15, ... }

    -- Breakdown por dispositivo
    devices_breakdown   jsonb NOT NULL DEFAULT '{}'::jsonb,
    -- { "desktop": 50, "mobile": 30, "tablet": 5 }

    -- Breakdown por país (top 10)
    countries_breakdown jsonb NOT NULL DEFAULT '{}'::jsonb,
    -- { "PT": 40, "BR": 15, "ES": 10, ... }

    -- Jogos acompanhados (top 10)
    matches_breakdown   jsonb NOT NULL DEFAULT '{}'::jsonb,
    -- { "fd_123": 8, "fd_456": 5, ... }

    -- Timestamp de criação do registro
    created_at          timestamptz NOT NULL DEFAULT now()
);

-- Índices para queries temporais
CREATE INDEX IF NOT EXISTS idx_live_analytics_snapshots_window
    ON public.live_analytics_snapshots (window_start DESC, window_label);

CREATE INDEX IF NOT EXISTS idx_live_analytics_snapshots_label
    ON public.live_analytics_snapshots (window_label, window_start DESC);

-- ============================================================
-- Tabela de configuração do sistema (live_analytics_config)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.live_analytics_config (
    key              text PRIMARY KEY,
    value            jsonb NOT NULL,
    description      text,
    updated_at       timestamptz NOT NULL DEFAULT now(),
    updated_by       uuid REFERENCES auth.users(id)
);

-- Configurações padrão
INSERT INTO public.live_analytics_config (key, value, description) VALUES
    ('heartbeat_interval_seconds', '15'::jsonb, 'Intervalo entre heartbeats do cliente (segundos)'),
    ('session_timeout_seconds', '60'::jsonb, 'Tempo sem heartbeat para expirar sessão (segundos)'),
    ('cleanup_interval_minutes', '5'::jsonb, 'Intervalo do job de limpeza (minutos)'),
    ('snapshot_intervals_seconds', '[300, 900, 1800, 3600]'::jsonb, 'Intervalos para snapshots históricos (segundos): 5m, 15m, 30m, 1h'),
    ('snapshot_retention_days', '30'::jsonb, 'Retenção de snapshots (dias)'),
    ('presence_enabled', 'true'::jsonb, 'Ativa/desativa o sistema de presence tracking'),
    ('track_admins_separately', 'true'::jsonb, 'Tracking separado de admins (não contam em métricas públicas)'),
    ('anonymize_ips', 'true'::jsonb, 'Anonimizar IPs (não armazenar IP bruto)'),
    ('require_consent', 'true'::jsonb, 'Requer consentimento para tracking (respeitar GDPR)')
ON CONFLICT (key) DO NOTHING;

-- ============================================================
-- Tabela de perfis de utilizadores (fg_perfis)
-- ============================================================
DO $$
DECLARE
    table_exists boolean;
    col_exists boolean;
    pk_exists boolean;
BEGIN
    -- Verificar se a tabela existe
    SELECT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'fg_perfis'
    ) INTO table_exists;

    IF NOT table_exists THEN
        -- Criar tabela se não existir
        CREATE TABLE public.fg_perfis (
            utilizador      uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
            alcunha         text,
            role            text DEFAULT 'read_only',
            avatar_url      text,
            created_at      timestamptz NOT NULL DEFAULT now(),
            updated_at      timestamptz NOT NULL DEFAULT now()
        );
    ELSE
        -- Se existe, garantir que as colunas necessárias existem
        -- Verificar e adicionar coluna 'role'
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'fg_perfis' AND column_name = 'role'
        ) THEN
            ALTER TABLE public.fg_perfis ADD COLUMN role text DEFAULT 'read_only';
        END IF;

        -- Verificar e adicionar coluna 'alcunha'
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'fg_perfis' AND column_name = 'alcunha'
        ) THEN
            ALTER TABLE public.fg_perfis ADD COLUMN alcunha text;
        END IF;

        -- Verificar e adicionar coluna 'avatar_url'
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'fg_perfis' AND column_name = 'avatar_url'
        ) THEN
            ALTER TABLE public.fg_perfis ADD COLUMN avatar_url text;
        END IF;

        -- Verificar e adicionar coluna 'created_at'
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'fg_perfis' AND column_name = 'created_at'
        ) THEN
            ALTER TABLE public.fg_perfis ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
        END IF;

        -- Verificar e adicionar coluna 'updated_at'
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'fg_perfis' AND column_name = 'updated_at'
        ) THEN
            ALTER TABLE public.fg_perfis ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
        END IF;

        -- Verificar se a coluna 'utilizador' existe e é PK
        SELECT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'fg_perfis' AND column_name = 'utilizador'
        ) INTO col_exists;

        IF NOT col_exists THEN
            -- Adicionar coluna utilizador
            ALTER TABLE public.fg_perfis ADD COLUMN utilizador uuid;

            -- Tentar definir como PK (pode falhar se já houver PK)
            BEGIN
                ALTER TABLE public.fg_perfis ADD PRIMARY KEY (utilizador);
            EXCEPTION WHEN others THEN
                -- Ignorar se já houver PK
            END;

            -- Adicionar FK
            ALTER TABLE public.fg_perfis
                ADD CONSTRAINT fk_fg_perfis_utilizador
                FOREIGN KEY (utilizador) REFERENCES auth.users(id) ON DELETE CASCADE;
        END IF;

        -- Garantir default na role
        ALTER TABLE public.fg_perfis ALTER COLUMN role SET DEFAULT 'read_only';
    END IF;
END $$;

-- Índice para queries por role
CREATE INDEX IF NOT EXISTS idx_fg_perfis_role ON public.fg_perfis (role);

-- Trigger para atualizar updated_at automaticamente
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS update_fg_perfis_updated_at ON public.fg_perfis;
CREATE TRIGGER update_fg_perfis_updated_at
    BEFORE UPDATE ON public.fg_perfis
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================
-- Row Level Security (RLS)
-- ============================================================

-- live_presences: apenas admins podem ler; clientes insere/atualiza própria sessão via RPC
ALTER TABLE public.live_presences ENABLE ROW LEVEL SECURITY;

-- Policy: admins podem ver todas as presenças
DROP POLICY IF EXISTS "Admins can view all presences" ON public.live_presences;
CREATE POLICY "Admins can view all presences"
    ON public.live_presences
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.fg_perfis
            WHERE utilizador = auth.uid()
            AND COALESCE(role, 'read_only') IN ('super_admin', 'admin', 'moderator')
        )
    );

-- Policy: cliente pode inserir sua própria sessão (via RPC com service role)
-- A inserção real é feita via Edge Function com service role key
-- Aqui apenas permitimos que o owner da sessão veja seu próprio registro (opcional)
DROP POLICY IF EXISTS "Users can view own presence" ON public.live_presences;
CREATE POLICY "Users can view own presence"
    ON public.live_presences
    FOR SELECT
    USING (
        visitor_type = 'authenticated'
        AND user_id = auth.uid()
    );

-- Policy: admins podem atualizar (ex: marcar como inativo via cleanup)
DROP POLICY IF EXISTS "Admins can update presences" ON public.live_presences;
CREATE POLICY "Admins can update presences"
    ON public.live_presences
    FOR UPDATE
    USING (
        EXISTS (
            SELECT 1 FROM public.fg_perfis
            WHERE utilizador = auth.uid()
            AND COALESCE(role, 'read_only') IN ('super_admin', 'admin')
        )
    );

-- live_analytics_snapshots: apenas admins podem ler
ALTER TABLE public.live_analytics_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view analytics snapshots" ON public.live_analytics_snapshots;
CREATE POLICY "Admins can view analytics snapshots"
    ON public.live_analytics_snapshots
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.fg_perfis
            WHERE utilizador = auth.uid()
            AND COALESCE(role, 'read_only') IN ('super_admin', 'admin', 'moderator', 'read_only')
        )
    );

-- live_analytics_config: admins leitura/escrita
ALTER TABLE public.live_analytics_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can manage analytics config" ON public.live_analytics_config;
CREATE POLICY "Admins can manage analytics config"
    ON public.live_analytics_config
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.fg_perfis
            WHERE utilizador = auth.uid()
            AND COALESCE(role, 'read_only') IN ('super_admin', 'admin')
        )
    );

-- ============================================================
-- Funções auxiliares (RPC para clientes)
-- ============================================================

-- Função para registrar/atualizar heartbeat (chamada pelo cliente via Edge Function)
-- Esta função é chamada via Edge Function com service role, não diretamente pelo cliente
CREATE OR REPLACE FUNCTION public.live_heartbeat(
    p_session_id      uuid,
    p_visitor_hash    text,
    p_visitor_type    text,
    p_page_path       text,
    p_user_id         uuid DEFAULT NULL,
    p_page_title      text DEFAULT NULL,
    p_section         text DEFAULT NULL,
    p_match_id        text DEFAULT NULL,
    p_device_type     text DEFAULT 'unknown',
    p_browser_family  text DEFAULT NULL,
    p_os_family       text DEFAULT NULL,
    p_country_code    text DEFAULT NULL,
    p_metadata        jsonb DEFAULT '{}'::jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_session_id uuid;
    v_exists boolean;
    v_config jsonb;
    v_timeout_seconds integer;
BEGIN
    -- Verificar se o sistema está ativo
    SELECT value INTO v_config
    FROM public.live_analytics_config
    WHERE key = 'presence_enabled';

    IF NOT (v_config->> 'true')::boolean THEN
        RETURN jsonb_build_object('success', false, 'reason', 'presence_disabled');
    END IF;

    -- Obter timeout configurado
    SELECT (value->>0)::int INTO v_timeout_seconds
    FROM public.live_analytics_config
    WHERE key = 'session_timeout_seconds';

    -- Upsert da sessão
    INSERT INTO public.live_presences (
        session_id,
        visitor_hash,
        visitor_type,
        user_id,
        page_path,
        page_title,
        section,
        match_id,
        device_type,
        browser_family,
        os_family,
        country_code,
        last_seen_at,
        is_active,
        metadata
    ) VALUES (
        p_session_id,
        p_visitor_hash,
        p_visitor_type,
        p_user_id,
        p_page_path,
        p_page_title,
        p_section,
        p_match_id,
        p_device_type,
        p_browser_family,
        p_os_family,
        p_country_code,
        now(),
        true,
        p_metadata
    )
    ON CONFLICT (session_id) DO UPDATE SET
        page_path = EXCLUDED.page_path,
        page_title = EXCLUDED.page_title,
        section = EXCLUDED.section,
        match_id = EXCLUDED.match_id,
        device_type = EXCLUDED.device_type,
        browser_family = EXCLUDED.browser_family,
        os_family = EXCLUDED.os_family,
        country_code = EXCLUDED.country_code,
        last_seen_at = now(),
        is_active = true,
        metadata = EXCLUDED.metadata,
        updated_at = now()
    RETURNING session_id INTO v_session_id;

    RETURN jsonb_build_object(
        'success', true,
        'session_id', v_session_id,
        'timeout_seconds', v_timeout_seconds
    );
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- Função para marcar sessão como inativa (logout, fechar aba, expiração)
CREATE OR REPLACE FUNCTION public.live_end_session(
    p_session_id uuid
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE public.live_presences
    SET is_active = false,
        last_seen_at = now()
    WHERE session_id = p_session_id;

    RETURN jsonb_build_object('success', true);
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- Função para limpeza de sessões expiradas (chamada por cron job)
CREATE OR REPLACE FUNCTION public.live_cleanup_expired_sessions()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_timeout_seconds integer;
    v_expired_count integer;
BEGIN
    -- Obter timeout configurado
    SELECT (value->>0)::int INTO v_timeout_seconds
    FROM public.live_analytics_config
    WHERE key = 'session_timeout_seconds';

    -- Marcar como inativas as sessões sem heartbeat no período
    UPDATE public.live_presences
    SET is_active = false
    WHERE is_active = true
    AND last_seen_at < now() - (v_timeout_seconds || ' seconds')::interval;

    GET DIAGNOSTICS v_expired_count = ROW_COUNT;

    RETURN jsonb_build_object(
        'success', true,
        'expired_sessions', v_expired_count,
        'timeout_seconds', v_timeout_seconds
    );
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- Função para gerar snapshot histórico (chamada por cron job)
CREATE OR REPLACE FUNCTION public.live_generate_snapshot(
    p_window_label text,
    p_window_seconds integer
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_window_start timestamptz;
    v_window_end timestamptz;
    v_snapshot jsonb;
    v_pages jsonb;
    v_sections jsonb;
    v_devices jsonb;
    v_countries jsonb;
    v_matches jsonb;
BEGIN
    v_window_end := now();
    v_window_start := v_window_end - (p_window_seconds || ' seconds')::interval;

    -- Agregações em tempo real (apenas sessões ativas)
    WITH active_sessions AS (
        SELECT
            visitor_type,
            page_path,
            section,
            device_type,
            country_code,
            match_id
        FROM public.live_presences
        WHERE is_active = true
        AND last_seen_at >= v_window_start
        AND visitor_type != 'admin'  -- Excluir admins das métricas públicas
    )
    SELECT
        jsonb_object_agg(page_path, cnt ORDER BY cnt DESC) FILTER (WHERE page_path IS NOT NULL)
    INTO v_pages
    FROM (
        SELECT page_path, count(*) as cnt
        FROM active_sessions
        GROUP BY page_path
        ORDER BY cnt DESC
        LIMIT 20
    ) sub;

    SELECT
        jsonb_object_agg(section, cnt ORDER BY cnt DESC) FILTER (WHERE section IS NOT NULL)
    INTO v_sections
    FROM (
        SELECT section, count(*) as cnt
        FROM active_sessions
        WHERE section IS NOT NULL
        GROUP BY section
        ORDER BY cnt DESC
        LIMIT 20
    ) sub;

    SELECT
        jsonb_object_agg(device_type, cnt ORDER BY cnt DESC) FILTER (WHERE device_type IS NOT NULL)
    INTO v_devices
    FROM (
        SELECT device_type, count(*) as cnt
        FROM active_sessions
        WHERE device_type IS NOT NULL
        GROUP BY device_type
        ORDER BY cnt DESC
    ) sub;

    SELECT
        jsonb_object_agg(country_code, cnt ORDER BY cnt DESC) FILTER (WHERE country_code IS NOT NULL)
    INTO v_countries
    FROM (
        SELECT country_code, count(*) as cnt
        FROM active_sessions
        WHERE country_code IS NOT NULL
        GROUP BY country_code
        ORDER BY cnt DESC
        LIMIT 10
    ) sub;

    SELECT
        jsonb_object_agg(match_id, cnt ORDER BY cnt DESC) FILTER (WHERE match_id IS NOT NULL)
    INTO v_matches
    FROM (
        SELECT match_id, count(*) as cnt
        FROM active_sessions
        WHERE match_id IS NOT NULL
        GROUP BY match_id
        ORDER BY cnt DESC
        LIMIT 10
    ) sub;

    -- Inserir snapshot
    INSERT INTO public.live_analytics_snapshots (
        window_start,
        window_end,
        window_label,
        total_visitors,
        authenticated_count,
        anonymous_count,
        admin_count,
        pages_breakdown,
        sections_breakdown,
        devices_breakdown,
        countries_breakdown,
        matches_breakdown
    )
    SELECT
        v_window_start,
        v_window_end,
        p_window_label,
        COUNT(*) FILTER (WHERE is_active),
        COUNT(*) FILTER (WHERE visitor_type = 'authenticated'),
        COUNT(*) FILTER (WHERE visitor_type = 'anonymous'),
        COUNT(*) FILTER (WHERE visitor_type = 'admin'),
        COALESCE(v_pages, '{}'::jsonb),
        COALESCE(v_sections, '{}'::jsonb),
        COALESCE(v_devices, '{}'::jsonb),
        COALESCE(v_countries, '{}'::jsonb),
        COALESCE(v_matches, '{}'::jsonb)
    FROM public.live_presences
    WHERE last_seen_at >= v_window_start;

    RETURN jsonb_build_object(
        'success', true,
        'window_label', p_window_label,
        'window_start', v_window_start,
        'window_end', v_window_end
    );
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- Função para obter métricas atuais em tempo real (para dashboard)
CREATE OR REPLACE FUNCTION public.live_get_current_metrics()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_result jsonb;
BEGIN
    WITH active AS (
        SELECT
            visitor_type,
            page_path,
            section,
            device_type,
            browser_family,
            os_family,
            country_code,
            match_id,
            last_seen_at,
            started_at
        FROM public.live_presences
        WHERE is_active = true
    ),
    admin_sessions AS (
        SELECT count(*) as admin_count
        FROM active
        WHERE visitor_type = 'admin'
    ),
    public_sessions AS (
        SELECT
            count(*) as total_visitors,
            count(*) FILTER (WHERE visitor_type = 'authenticated') as authenticated_count,
            count(*) FILTER (WHERE visitor_type = 'anonymous') as anonymous_count,
            -- Top páginas
            jsonb_object_agg(page_path, page_cnt ORDER BY page_cnt DESC) FILTER (WHERE page_path IS NOT NULL) as pages,
            jsonb_object_agg(section, section_cnt ORDER BY section_cnt DESC) FILTER (WHERE section IS NOT NULL) as sections,
            jsonb_object_agg(device_type, device_cnt ORDER BY device_cnt DESC) FILTER (WHERE device_type IS NOT NULL) as devices,
            jsonb_object_agg(country_code, country_cnt ORDER BY country_cnt DESC) FILTER (WHERE country_code IS NOT NULL) as countries,
            jsonb_object_agg(match_id, match_cnt ORDER BY match_cnt DESC) FILTER (WHERE match_id IS NOT NULL) as matches,
            -- Última atividade
            max(last_seen_at) as last_activity_at,
            min(started_at) as oldest_session_at
        FROM active
        WHERE visitor_type != 'admin'
        GROUP BY visitor_type
    )
    SELECT jsonb_build_object(
        'total_visitors', COALESCE(total_visitors, 0),
        'authenticated_count', COALESCE(authenticated_count, 0),
        'anonymous_count', COALESCE(anonymous_count, 0),
        'admin_count', COALESCE((SELECT admin_count FROM admin_sessions), 0),
        'pages', COALESCE(pages, '{}'::jsonb),
        'sections', COALESCE(sections, '{}'::jsonb),
        'devices', COALESCE(devices, '{}'::jsonb),
        'countries', COALESCE(countries, '{}'::jsonb),
        'matches', COALESCE(matches, '{}'::jsonb),
        'last_activity_at', COALESCE(last_activity_at, now()),
        'oldest_session_at', oldest_session_at,
        'timestamp', now()
    ) INTO v_result
    FROM public_sessions
    CROSS JOIN admin_sessions;

    RETURN COALESCE(v_result, jsonb_build_object(
        'total_visitors', 0,
        'authenticated_count', 0,
        'anonymous_count', 0,
        'admin_count', 0,
        'pages', '{}'::jsonb,
        'sections', '{}'::jsonb,
        'devices', '{}'::jsonb,
        'countries', '{}'::jsonb,
        'matches', '{}'::jsonb,
        'timestamp', now()
    ));
END;
$$;

-- Função para obter snapshots históricos (para gráficos temporais)
CREATE OR REPLACE FUNCTION public.live_get_snapshots(
    p_window_label text,
    p_limit integer DEFAULT 100
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_result jsonb;
BEGIN
    SELECT jsonb_agg(to_jsonb(s) ORDER BY s.window_start DESC)
    INTO v_result
    FROM (
        SELECT
            window_start,
            window_end,
            window_label,
            total_visitors,
            authenticated_count,
            anonymous_count,
            pages_breakdown,
            sections_breakdown,
            devices_breakdown,
            countries_breakdown,
            matches_breakdown
        FROM public.live_analytics_snapshots
        WHERE window_label = p_window_label
        ORDER BY window_start DESC
        LIMIT p_limit
    ) s;

    RETURN COALESCE(v_result, '[]'::jsonb);
END;
$$;

-- Função para obter contagem de visitantes nos últimos N minutos
CREATE OR REPLACE FUNCTION public.live_get_recent_counts(
    p_minutes integer[] DEFAULT ARRAY[5, 15, 30, 60]
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_result jsonb;
    v_minute integer;
    v_count integer;
    v_counts jsonb := '{}'::jsonb;
BEGIN
    FOREACH v_minute IN ARRAY p_minutes LOOP
        SELECT count(*)
        INTO v_count
        FROM public.live_presences
        WHERE is_active = true
        AND visitor_type != 'admin'
        AND last_seen_at >= now() - (v_minute || ' minutes')::interval;

        v_counts := v_counts || jsonb_build_object(v_minute || 'm', v_count);
    END LOOP;

    RETURN v_counts;
END;
$$;

-- ============================================================
-- Realtime Publications
-- ============================================================

-- Publicar mudanças em live_presences para realtime (apenas para admins via filtros)
ALTER PUBLICATION supabase_realtime ADD TABLE public.live_presences;
ALTER PUBLICATION supabase_realtime ADD TABLE public.live_analytics_snapshots;

-- ============================================================
-- Comentários de documentação
-- ============================================================
COMMENT ON TABLE public.live_presences IS 'Sessões de presença em tempo real (heartbeat-based). RLS: apenas admins leem; escrita via Edge Function.';
COMMENT ON TABLE public.live_analytics_snapshots IS 'Snapshots históricos agregados para gráficos temporais. RLS: admins leem.';
COMMENT ON TABLE public.live_analytics_config IS 'Configuração do sistema de live analytics. RLS: admins gerenciam.';

COMMENT ON FUNCTION public.live_heartbeat IS 'Registra/atualiza heartbeat de uma sessão. Chamada via Edge Function.';
COMMENT ON FUNCTION public.live_end_session IS 'Marca sessão como inativa (logout, fechar aba).';
COMMENT ON FUNCTION public.live_cleanup_expired_sessions IS 'Job de limpeza: marca sessões sem heartbeat como inativas.';
COMMENT ON FUNCTION public.live_generate_snapshot IS 'Gera snapshot histórico agregado para janela temporal.';
COMMENT ON FUNCTION public.live_get_current_metrics IS 'Retorna métricas atuais em tempo real para dashboard.';
COMMENT ON FUNCTION public.live_get_snapshots IS 'Retorna snapshots históricos para gráficos temporais.';
COMMENT ON FUNCTION public.live_get_recent_counts IS 'Retorna contagem de visitantes nos últimos N minutos.'

-- ============================================================
-- Fim da migração 005
-- ============================================================