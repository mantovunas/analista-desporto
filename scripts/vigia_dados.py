#!/usr/bin/env python3
"""Vigia de dados do Radar do Golo.
Lê os ficheiros de dados do repositório, vê se algum está parado há demasiado tempo e
abre (ou atualiza, ou fecha) UM aviso no separador Issues do GitHub.
Só usa a biblioteca padrão do Python. Não altera nenhum ficheiro do repositório."""
import json, os, subprocess, sys, hashlib
from datetime import datetime, timezone

# (nome, ficheiro, campo com a data, horas máximas)
FONTES = [
    ("Notícias", "site/data/news_final.json", "updated_at", 12),
    ("Notícias próprias", "site/data/news_proprias.json", "updated_at", 48),
    ("Calendários extra", "site/data/calendarios_estado.json", "atualizado", 48),
    ("Liga dos Campeões", "site/data/jogos_champions.json", "atualizado_em", 72),
    ("Liga Europa", "site/data/jogos_europa.json", "atualizado_em", 72),
    ("Liga Conferência", "site/data/jogos_conference.json", "atualizado_em", 72),
]
LABEL = "vigia-dados"
TITULO = "⚠️ Dados do site desatualizados"

def idade_h(txt):
    t = datetime.fromisoformat(str(txt).replace("Z", "+00:00"))
    if t.tzinfo is None:
        t = t.replace(tzinfo=timezone.utc)
    return (datetime.now(timezone.utc) - t).total_seconds() / 3600

def verificar(raiz="."):
    problemas = []
    for nome, caminho, campo, maxh in FONTES:
        p = os.path.join(raiz, caminho)
        try:
            with open(p, encoding="utf-8") as f:
                d = json.load(f)
        except Exception as e:
            problemas.append(f"- **{nome}**: não consegui ler `{caminho}` ({type(e).__name__})")
            continue
        try:
            h = idade_h(d[campo])
        except Exception:
            problemas.append(f"- **{nome}**: `{caminho}` não tem a data `{campo}`")
            continue
        extra = " · marcado como desatualizado pelo próprio workflow" if d.get("desatualizado") else ""
        if h > maxh or d.get("desatualizado"):
            problemas.append(f"- **{nome}**: parado há {h/24:.1f} dias (limite {maxh/24:.1f}) · `{caminho}`{extra}")
    return problemas

def gh(*args, entrada=None):
    return subprocess.run(["gh", *args], input=entrada, capture_output=True, text=True)

def main():
    dry = "--dry" in sys.argv
    problemas = verificar()
    corpo = ""
    if problemas:
        corpo = ("Estes ficheiros de dados não estão a ser atualizados:\n\n" + "\n".join(problemas) +
                 "\n\nO que fazer: abre **Actions**, entra no workflow indicado a vermelho e vê o último registo. "
                 "Se for chave em falta, confirma os Secrets em Settings → Secrets and variables → Actions.\n\n"
                 f"<!-- hash:{hashlib.sha1(chr(10).join(problemas).encode()).hexdigest()[:10]} -->")
    if dry:
        print(corpo or "Tudo em dia."); return
    gh("label", "create", LABEL, "--color", "d93f0b", "--description", "Aviso automático de dados parados", "--force")
    r = gh("issue", "list", "--label", LABEL, "--state", "open", "--json", "number,body")
    abertos = json.loads(r.stdout or "[]")
    if problemas:
        if abertos:
            n = abertos[0]["number"]
            if corpo.split("<!--")[-1] != (abertos[0].get("body") or "").split("<!--")[-1]:
                gh("issue", "edit", str(n), "--body", corpo)
                print("Aviso atualizado", n)
        else:
            print(gh("issue", "create", "--title", TITULO, "--label", LABEL, "--body", corpo).stdout)
    else:
        for a in abertos:
            gh("issue", "close", str(a["number"]), "--comment", "Tudo em dia outra vez ✅")
        print("Tudo em dia.")

if __name__ == "__main__":
    main()
