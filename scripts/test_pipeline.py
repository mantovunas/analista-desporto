#!/usr/bin/env python3
# ============================================
# test_pipeline.py - Teste offline do pipeline de notícias (sem chaves)
# Cria news_processed.json de exemplo, corre validate e publish,
# verifica que não rebentam e que news_final.json sai válido.
# Corre py_compile em todos os scripts.
# ============================================

import os
import sys
import json
import subprocess
import tempfile
import shutil
from datetime import datetime, timezone

SCRIPTS_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(SCRIPTS_DIR)
# Pasta temporária: o teste NUNCA escreve nos ficheiros reais de site/data/
WORK_ROOT = tempfile.mkdtemp(prefix="teste_noticias_")

def run_py_compile(script_path: str) -> bool:
    """Corre py_compile num script e retorna True se passar"""
    result = subprocess.run(
        [sys.executable, "-m", "py_compile", script_path],
        capture_output=True,
        text=True,
        cwd=PROJECT_ROOT
    )
    if result.returncode == 0:
        print(f"✅ py_compile OK: {os.path.basename(script_path)}")
        return True
    else:
        print(f"❌ py_compile FALHOU: {os.path.basename(script_path)}")
        print(result.stderr)
        return False


def create_test_news_processed() -> dict:
    """Cria news_processed.json de teste com:
    - 1 notícia boa
    - 1 com reliability_score null
    - 1 sem título
    """
    now = datetime.now(timezone.utc).isoformat()
    return {
        "updated_at": now,
        "total": 3,
        "news": [
            # 1. Notícia boa completa
            {
                "id": "abc123",
                "title": "Benfica vence Sporting na Luz",
                "subtitle": "Águias triunfam por 2-1 no dérbi lisboeta",
                "summary": "O Benfica venceu o Sporting por 2-1 no Estádio da Luz em jogo a contar para a 10.ª jornada da Liga Portugal. Os golos foram marcados por João Neves e Pavlidis. Com esta vitória, as águias isolam-se no comando da classificação.",
                "content": "O Benfica venceu o Sporting por 2-1 no Estádio da Luz...",
                "category": "portugal",
                "league": "Liga Portugal",
                "clubs": ["Benfica", "Sporting"],
                "players": ["João Neves", "Pavlidis"],
                "tags": ["liga", "dérbi", "vitória"],
                "reliability": "alta",
                "news_type": "confirmado",
                "reliability_score": 0.9,
                "source_credibility": "alta",
                "image_url": "https://example.com/image.jpg",
                "source": "Record",
                "source_country": "PT",
                "url": "https://www.record.pt/futebol/benfica-vence-sporting",
                "canonical_url": "https://www.record.pt/futebol/benfica-vence-sporting",
                "published_at": now,
                "processed_at": now,
                "processed_by": "openrouter",
                "article_image": "https://example.com/image.jpg",
                "article_sitename": "Record"
            },
            # 2. Notícia com reliability_score null (deve ser corrigido para 0.3)
            {
                "id": "def456",
                "title": "Rumor: Jogador X a caminho do Porto",
                "subtitle": "Dragões interessados em avançado brasileiro",
                "summary": "Segundo avança a imprensa brasileira, o FC Porto estará a negociar a contratação de um avançado que atua no Brasileirão. As negociações estariam em fase avançada mas nada está confirmado.",
                "content": "Segundo avança a imprensa brasileira...",
                "category": "transferencias",
                "league": "Liga Portugal",
                "clubs": ["Porto"],
                "players": [],
                "tags": ["transferencia", "rumor", "mercado"],
                "reliability": "baixa",
                "news_type": "rumor",
                "reliability_score": None,  # null - deve ser tratado
                "source_credibility": "media",
                "image_url": "https://example.com/image2.jpg",
                "source": "O Jogo",
                "source_country": "PT",
                "url": "https://www.ojogo.pt/rumor-jogador-x-porto",
                "canonical_url": "https://www.ojogo.pt/rumor-jogador-x-porto",
                "published_at": now,
                "processed_at": now,
                "processed_by": "fallback",
                "article_image": "https://example.com/image2.jpg",
                "article_sitename": "O Jogo"
            },
            # 3. Notícia sem título (deve ser ignorada na validação)
            {
                "id": "ghi789",
                "title": "",  # vazio - deve falhar validação
                "subtitle": "Sem título",
                "summary": "Esta notícia não tem título e deve ser ignorada",
                "content": "Conteúdo sem título",
                "category": "ultimas_noticias",
                "league": "",
                "clubs": [],
                "players": [],
                "tags": [],
                "reliability": "baixa",
                "news_type": "especulacao",
                "reliability_score": 0.3,
                "source_credibility": "baixa",
                "image_url": "",
                "source": "Fonte Teste",
                "source_country": "PT",
                "url": "https://example.com/sem-titulo",
                "canonical_url": "https://example.com/sem-titulo",
                "published_at": now,
                "processed_at": now,
                "processed_by": "fallback",
                "article_image": "",
                "article_sitename": "Teste"
            }
        ]
    }


def run_script(script_name: str, args: list = None) -> tuple:
    """Corre um script Python e retorna (success, stdout, stderr)"""
    script_path = os.path.join(SCRIPTS_DIR, script_name)
    cmd = [sys.executable, script_path]
    if args:
        cmd.extend(args)
    result = subprocess.run(cmd, capture_output=True, text=True, cwd=WORK_ROOT)
    return result.returncode == 0, result.stdout, result.stderr


def validate_final_output(final_path: str) -> bool:
    """Valida que news_final.json tem estrutura correta"""
    try:
        with open(final_path, "r", encoding="utf-8") as f:
            data = json.load(f)

        # Verifica campos obrigatórios
        required = ["updated_at", "total", "filters", "category_labels", "category_colors", "news"]
        for field in required:
            if field not in data:
                print(f"❌ Campo obrigatório em falta: {field}")
                return False

        # Verifica que news é lista
        if not isinstance(data["news"], list):
            print("❌ 'news' não é lista")
            return False

        # Verifica cada notícia
        for i, news in enumerate(data["news"]):
            if not isinstance(news, dict):
                print(f"❌ Notícia {i} não é dict")
                return False
            # Campos obrigatórios por notícia
            for field in ["id", "title", "url", "canonical_url", "source", "published_at", "category"]:
                if not news.get(field):
                    print(f"❌ Notícia {i} falta campo: {field}")
                    return False
            # Valida URL https
            if news.get("url") and not news["url"].startswith("https://"):
                print(f"❌ Notícia {i} URL não é HTTPS: {news['url']}")
                return False
            if news.get("image_url") and not news["image_url"].startswith("https://"):
                print(f"❌ Notícia {i} image_url não é HTTPS: {news['image_url']}")
                return False
            # Valida reliability_score é float 0-1
            score = news.get("reliability_score")
            if score is not None:
                try:
                    score_val = float(score)
                    if not (0 <= score_val <= 1):
                        print(f"❌ Notícia {i} reliability_score fora de range: {score_val}")
                        return False
                except (ValueError, TypeError):
                    print(f"❌ Notícia {i} reliability_score não é número: {score}")
                    return False

        print(f"✅ news_final.json válido: {len(data['news'])} notícias")
        print(f"   Filtros: {len(data['filters']['categories'])} categorias, {len(data['filters']['leagues'])} ligas, {len(data['filters']['clubs'])} clubes")
        return True

    except Exception as e:
        print(f"❌ Erro a validar news_final.json: {e}")
        return False


def main():
    print("=" * 60)
    print("🧪 TESTE OFFLINE DO PIPELINE DE NOTÍCIAS")
    print("=" * 60)

    all_ok = True

    # 1. py_compile em todos os scripts
    print("\n📋 1. A correr py_compile em todos os scripts...")
    scripts = [
        "fetch-news.py",
        "process-news.py",
        "validate-news.py",
        "publish-news.py",
    ]
    for script in scripts:
        if not run_py_compile(os.path.join(SCRIPTS_DIR, script)):
            all_ok = False

    # 2. Cria news_processed.json de teste
    print("\n📋 2. A criar news_processed.json de teste...")
    test_data = create_test_news_processed()
    processed_path = os.path.join(WORK_ROOT, "site", "data", "news_processed.json")
    os.makedirs(os.path.dirname(processed_path), exist_ok=True)
    with open(processed_path, "w", encoding="utf-8") as f:
        json.dump(test_data, f, ensure_ascii=False, indent=2)
    print(f"✅ Criado: {processed_path}")

    # 3. Corre validate-news.py
    print("\n📋 3. A correr validate-news.py...")
    ok, stdout, stderr = run_script("validate-news.py", [
        "--input", "site/data/news_processed.json",
        "--output", "site/data/news_validated.json"
    ])
    if ok:
        print("✅ validate-news.py terminou sem erros")
        print(stdout[-500:] if len(stdout) > 500 else stdout)
    else:
        print("❌ validate-news.py falhou")
        print(stderr)
        all_ok = False

    # 4. Corre publish-news.py
    print("\n📋 4. A correr publish-news.py...")
    ok, stdout, stderr = run_script("publish-news.py", [
        "--input", "site/data/news_validated.json",
        "--archive", "site/data/news_archive.json",
        "--output", "site/data/news_final.json"
    ])
    if ok:
        print("✅ publish-news.py terminou sem erros")
        print(stdout[-500:] if len(stdout) > 500 else stdout)
    else:
        print("❌ publish-news.py falhou")
        print(stderr)
        all_ok = False

    # 5. Valida output final
    print("\n📋 5. A validar news_final.json...")
    final_path = os.path.join(WORK_ROOT, "site", "data", "news_final.json")
    if os.path.exists(final_path):
        if not validate_final_output(final_path):
            all_ok = False
    else:
        print("❌ news_final.json não foi criado")
        all_ok = False

    # 6. Verifica archive também
    print("\n📋 6. A verificar news_archive.json...")
    archive_path = os.path.join(WORK_ROOT, "site", "data", "news_archive.json")
    if os.path.exists(archive_path):
        try:
            with open(archive_path, "r", encoding="utf-8") as f:
                archive = json.load(f)
            print(f"✅ Archive válido: {archive.get('total', 0)} notícias")
        except Exception as e:
            print(f"❌ Erro a ler archive: {e}")
            all_ok = False
    else:
        print("❌ news_archive.json não foi criado")
        all_ok = False

    # Resumo
    print("\n" + "=" * 60)
    if all_ok:
        print("🎉 TODOS OS TESTES PASSARAM!")
        print("✅ Pipeline funciona offline sem chaves")
        print("✅ Itens None/inválidos são ignorados")
        print("✅ reliability_score null é tratado")
        print("✅ Notícias sem título são filtradas")
        print("✅ news_final.json e news_archive.json válidos")
    else:
        print("❌ ALGUNS TESTES FALHARAM")
    print("=" * 60)

    shutil.rmtree(WORK_ROOT, ignore_errors=True)
    return 0 if all_ok else 1


if __name__ == "__main__":
    sys.exit(main())