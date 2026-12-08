import re

with open('index.html', 'r', encoding='utf-8') as f:
    content = f.read()

# Find the renderHoje function
start = content.find('function renderHoje(P){')
if start == -1:
    print("Function not found!")
    exit(1)

# Find the end of the function (next function or end of file)
# We'll look for the pattern "function " at position > start+10
end = content.find('\nfunction ', start + 10)
if end == -1:
    end = len(content)

old_func = content[start:end]
print("Found function, length:", len(old_func))
print("First 200 chars:")
print(old_func[:200])

new_func = '''function renderHoje(P){
  const now=new Date();
  const up=P.filter(r=>r.estado==="pendente"&&new Date(r.inicio_utc)>=new Date(now-3*3600e3)).sort((a,b)=>a.inicio_utc.localeCompare(b.inicio_utc));

  // Adiciona jogos europeus (próximos 3 dias) aos jogos analisados
  const jogosEuropa = getJogosEuropaHoje(DATA.J, 3);
  const upCombined = [...up, ...jogosEuropa].sort((a,b)=>new Date(a.inicio_utc)-new Date(b.inicio_utc));

  const days={};
  upCombined.forEach(r=>{(days[dayKey(new Date(r.inicio_utc))]??=[]).push(r)});
  let h="";
  // "Jogo do dia" = só jogos de HOJE. Se hoje já não há nenhum por começar, usa o próximo dia com jogos e diz que é o próximo;
  const today=dayKey(now);
  const sameDay=(r,k)=>dayKey(new Date(r.inicio_utc))===k;
  let cand=upCombined.filter(r=>fin(r)&&sameDay(r,today)&&new Date(r.inicio_utc)>new Date(now.getTime()+30*60e3));
  let heroTag="O jogo do dia";
  if(!cand.length){
    const nextKey=Object.keys(days).find(k=>k!==today&&days[k].some(r=>fin(r)));
    if(nextKey){cand=days[nextKey].filter(r=>fin(r));heroTag="Próximo jogo em destaque · "+fmtDay(new Date(cand[0].inicio_utc))}
  }
  if(cand.length){
    const sc=r=>10*((FAMOUS.some(f=>nrm(r.casa).includes(f))?1:0)+(FAMOUS.some(f=>nrm(r.fora).includes(f))?1:0))+(LFAME[r.liga]||0)+2*(1-Math.max(...fin(r)));
    h+=heroCard(cand.reduce((a,b)=>sc(b)>sc(a)?b:a),heroTag);
  }
  const keys=Object.keys(days).slice(0,3);
  for(const k of keys){
    const d=new Date(days[k][0].inicio_utc);
    h+=`<h2>${k===today?"Hoje":fmtDay(d)}</h2>`+days[k].map(gameCard).join("");
  }
  if(!keys.length) h=empty("Sem jogos analisados para já. O bot publica a análise todas as manhãs.");
  const rec=P.filter(r=>r.estado==="resolvida"&&new Date(r.inicio_utc)>new Date(now-36*3600e3)).sort((a,b)=>b.inicio_utc.localeCompare(a.inicio_utc));
  if(rec.length){
    h+=`<h2>Resultados recentes</h2><div class="card">`+rec.slice(0,10).map(r=>{
      const f=fin(r),top=f?argmax(f):null,ok=top===resIdx(r);
      return `<div class="res"><div class="m"><b>${esc(short(r.casa))}</b> ${r.golos_casa}–${r.golos_fora} <b>${esc(short(r.fora))}</b><div class="muted">${f?`previsto: ${["casa","empate","fora"][top]} ${pct(f[top])}`:""}</div></div><div class="s ${ok?"ok":"no"}">${ok?"✅":"❌"}</div></div>`}).join("")+`</div>`};
  return h;
}'''

if old_func in content:
    content = content.replace(old_func, new_func)
    with open('index.html', 'w', encoding='utf-8') as f:
        f.write(content)
    print("OK - replaced successfully")
else:
    print("Old function not found exactly")
    print("Searching for similar...")
    # Try partial match
    idx = content.find('function renderHoje(P)')
    if idx >= 0:
        print(f"Found at index {idx}")
        # Find end
        end_idx = content.find('\nfunction ', idx + 10)
        if end_idx == -1:
            end_idx = len(content)
        print("Actual function:")
        print(content[idx:end_idx][:500])