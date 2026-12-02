async function renderAmigosTab() {
  const amigosData = loadAmigosData();
  const currentLeague = amigosData.currentLeague;
  const myLeagues = Object.entries(amigosData.leagues || {}).map(([code, l]) => ({ code, ...l }));

  let h = `
    <div class="lead" style="text-align:left">
      <div class="k">Fantasy - Amigos</div>
      <div class="serif" style="font-family:var(--serif);font-weight:800;font-size:clamp(28px,8vw,44px);line-height:1.02;letter-spacing:-.02em;margin-top:8px">Ligas Privadas</div>
      <div class="cap">Cria ligas privadas com amigos. Só alcunha + código de 6 letras. Sem emails, sem contas.</div>
    </div>

    <div class="card" style="margin-bottom:16px">
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;align-items:center">
        <button class="btn" id="amigosCreateBtn">➕ Criar Liga</button>
        <button class="btn sec" id="amigosJoinBtn">🔗 Entrar na Liga</button>
      </div>
    </div>
  `;

  if (myLeagues.length === 0) {
    h += `
      <div class="card">
        <p class="muted" style="text-align:center;padding:20px">
          Ainda não tens ligas. Clica em "Criar Liga" ou "Entrar na Liga" para começar.
        </p>
      </div>
    `;
  } else {
    h += `
      <div class="card">
        <h3 style="margin:0 0 12px">As tuas Ligas (${myLeagues.length})</h3>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px">
    `;
    for (const league of myLeagues) {
      const isCurrent = league.code === currentLeague;
      h += `
        <div class="card" style="padding:12px;${isCurrent ? 'border:2px solid var(--accent);' : ''}">
          <div style="font-weight:700;margin-bottom:4px">${esc(league.name)}</div>
          <div style="font-size:12px;color:var(--muted);margin-bottom:8px">
            Código: <b style="color:var(--accent);font-family:monospace">${league.code}</b> · ${league.teams ? Object.keys(league.teams).length : 0} membros
          </div>
          <div style="display:flex;gap:6px;margin-top:8px">
            ${currentLeague === league.code ? `
              <button class="btn sec" style="flex:1;font-size:11px;padding:6px" onclick="amigosLeaveLeague('${league.code}')">Sair</button>
            ` : `
              <button class="btn" style="flex:1;font-size:11px;padding:6px" onclick="amigosSwitchLeague('${league.code}')">Entrar</button>
              <button class="btn sec" style="flex:1;font-size:11px;padding:6px" onclick="amigosLeaveLeague('${league.code}')">Sair</button>
            `}
            <button class="btn sec" style="flex:1;font-size:11px;padding:6px" onclick="amigosCopyCode('${league.code}')">📋 Código</button>
          </div>
        </div>
      `;
    }
    h += `
        </div>
      </div>
    `;
    }

  if (currentLeague) {
    const league = loadAmigosData().leagues[currentLeague];
    if (league) {
      h += await renderAmigosLeagueDetail(currentLeague, league);
    }
  }

  document.getElementById("amigos").innerHTML = h;

  // Bind events
  document.getElementById("amigosCreateBtn")?.addEventListener("click", amigosCreateLeague);
  document.getElementById("amigosJoinBtn")?.addEventListener("click", amigosJoinLeague);
}