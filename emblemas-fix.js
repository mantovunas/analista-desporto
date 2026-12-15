/* Radar do Golo · Correção de emblemas trocados.
   Alguns ficheiros em icons/clubs têm o emblema de OUTRO clube (ex.: nacional.png = Internacional, ajax.png = Barcelona).
   1) OVERRIDE: para estes clubes usa-se o ficheiro certo (que já existe).
   2) BLOQ: ficheiros comprovadamente errados e sem substituto → mostra as iniciais do clube em vez de um emblema errado.
   Quando substituíres os ficheiros por emblemas corretos, tira o nome da lista BLOQ. */
(function () {
  var OVERRIDE = {
 "vitoria": "guimaraes.png",
 "vitoria sc": "guimaraes.png",
 "vitoria guimaraes": "guimaraes.png",
 "vitoria de guimaraes": "guimaraes.png",
 "benfica": "sport lisboa e benfica.png",
 "sl benfica": "sport lisboa e benfica.png",
 "sport lisboa e benfica": "sport lisboa e benfica.png",
 "sp braga": "sporting braga.png",
 "sporting braga": "sporting braga.png",
 "sporting clube braga": "sporting braga.png",
 "sporting clube de braga": "sporting braga.png",
 "braga": "sporting braga.png",
 "inter milan": "internazionale milano.png",
 "inter": "internazionale milano.png",
 "internazionale": "internazionale milano.png",
 "fc internazionale milano": "internazionale milano.png",
 "internazionale milano": "internazionale milano.png",
 "ac milan": "milan.png",
 "milan": "milan.png",
 "getafe": "getafe.png",
 "az alkmaar": "az.png",
 "az": "az.png",
 "fiorentina": "acf fiorentina.png",
 "acf fiorentina": "acf fiorentina.png",
 "lazio": "ss lazio.png",
 "ss lazio": "ss lazio.png",
 "bologna": "bologna 1909.png",
 "real sociedad": "real sociedad futbol.png",
 "sevilla": "sevilla.png",
 "valencia": "valencia.png",
 "stoke city": "stoke city.png",
 "stoke": "stoke city.png",
 "swansea city": "swansea city.png",
 "swansea": "swansea city.png",
 "brest": "stade brestois 29.png",
 "stade brestois 29": "stade brestois 29.png",
 "rennes": "stade rennais 1901.png",
 "stade rennais": "stade rennais 1901.png",
 "union berlin": "1 union berlin.png",
 "1 union berlin": "1 union berlin.png",
 "bayer leverkusen": "bayer 04 leverkusen.png",
 "bayer 04 leverkusen": "bayer 04 leverkusen.png",
 "borussia monchengladbach": "borussia monchengladbach.png",
 "monchengladbach": "borussia monchengladbach.png",
 "mainz": "1 fsv mainz 05.png",
 "mainz 05": "1 fsv mainz 05.png",
 "fsv mainz 05": "1 fsv mainz 05.png",
 "lyon": "olympique lyonnais.png",
 "olympique lyonnais": "olympique lyonnais.png",
 "norwich": "norwich city.png",
 "norwich city": "norwich city.png",
 "hoffenheim": "1899 hoffenheim.png",
 "tsg hoffenheim": "1899 hoffenheim.png",
 "preston": "preston north end.png",
 "preston north end": "preston north end.png",
 "derby": "derby county.png",
 "derby county": "derby county.png",
 "birmingham": "birmingham city.png",
 "birmingham city": "birmingham city.png",
 "blackburn": "blackburn rovers.png",
 "blackburn rovers": "blackburn rovers.png",
 "west brom": "west bromwich albion.png",
 "west bromwich albion": "west bromwich albion.png",
 "slavia prague": "slavia praha.png",
 "slavia praha": "slavia praha.png",
 "celta": "celta vigo.png",
 "celta vigo": "celta vigo.png",
 "celta de vigo": "celta vigo.png",
 "espanyol": "espanyol.png",
 "espanol": "espanyol.png",
 "feyenoord": "feyenoord.png",
 "feyenoord rotterdam": "feyenoord.png",
 "alaves": "deportivo alaves.png",
 "deportivo alaves": "deportivo alaves.png",
 "athletic": "athletic.png",
 "athletic bilbao": "athletic.png",
 "athletic club": "athletic.png",
 "leverkusen": "bayer 04 leverkusen.png"
};
  var BLOQ = ["ajax.png", "alaves.png", "asteras_tripolis.png", "athletic_bilbao.png", "atlanta united.png", "az_alkmaar.png", "benfica.png", "birmingham.png", "blackburn.png", "bologna.png", "brest.png", "celta.png", "cf montreal.png", "chicago fire.png", "derby.png", "dynamo kyiv.png", "espanol.png", "espanyol barcelona.png", "farul constanta.png", "fc cincinnati.png", "fc_barcelona.png", "feyenoord_rotterdam.png", "fiorentina.png", "getafe_cf.png", "hoffenheim.png", "inter milan.png", "inter.png", "jagiellonia_bialystok.png", "lask linz.png", "lausanne.png", "lazio.png", "leixoes.png", "leverkusen.png", "levski sofia.png", "lyon.png", "m'gladbach.png", "mainz.png", "marseille.png", "nacional.png", "norwich.png", "ofi_crete.png", "olympique marseille.png", "oud heverlee leuven.png", "preston.png", "real salt lake.png", "real_sociedad.png", "rennes.png", "sevilla_fc.png", "sheffield weds.png", "slavia_prague.png", "sp braga.png", "sporting kansas city.png", "st_gallen.png", "stoke.png", "swansea.png", "union berlin.png", "union saint gilloise.png", "valencia_cf.png", "vancouver whitecaps.png", "vitoria_guimaraes.png", "voluntari.png", "west brom.png", "young_boys.png", "zenit.png"];
  var B = {}; BLOQ.forEach(function (f) { B[f] = 1; });
  var orig = window.clubIconUrl;
  if (typeof orig !== "function") return;
  window.clubIconUrl = function (nome) {
    var k = "";
    try { k = normalizaEquipa(nome); } catch (e) { k = String(nome || "").toLowerCase(); }
    var f = OVERRIDE[k];
    if (f && (typeof ICON_SET === "undefined" || !ICON_SET || ICON_SET.has(f))) return ICON_BASE + encodeURIComponent(f);
    var u = orig(nome), ficheiro = "";
    try { ficheiro = decodeURIComponent(String(u).split("/").pop()); } catch (e) { }
    if (B[ficheiro]) return ICON_BASE + "_sem_emblema.png";
    return u;
  };
})();
