use wasm_bindgen::prelude::*;
use serde::{Deserialize, Serialize};
use ndarray::{Array1, Array2, Axis, s};
use nalgebra::{DMatrix, DVector};
use rand::prelude::*;
use std::collections::HashMap;

#[wasm_bindgen(start)]
pub fn init() {
    console_error_panic_hook::set_once();
}

/// Vetor de features normalizado (DNA de uma equipa)
#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct TeamDNA {
    pub name: String,
    pub league: String,
    pub season: String,
    pub home_away: String, // "home", "away", "overall"
    pub features: Vec<f32>, // 15-20 features normalizadas
    pub meta: TeamMeta,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct TeamMeta {
    pub games: usize,
    pub avg_xg: f32,
    pub elo: Option<f32>,
}

/// Resultado de similaridade
#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct SimilarityResult {
    pub target: String,
    pub similar: Vec<SimilarTeam>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct SimilarTeam {
    pub name: String,
    pub league: String,
    pub similarity: f32, // 0.0 a 1.0 (coseno)
    pub coords_3d: Option<[f32; 3]>,
}

/// Entrada para k-NN
#[derive(Deserialize)]
pub struct KnnInput {
    pub teams: Vec<TeamDNA>,
    pub query_name: String,
    pub k: usize,
}

/// Entrada para UMAP 3D
#[derive(Deserialize)]
pub struct UmapInput {
    pub teams: Vec<TeamDNA>,
    pub n_neighbors: usize,
    pub min_dist: f32,
    pub n_epochs: usize,
}

/// Saída UMAP 3D
#[derive(Serialize)]
pub struct UmapOutput {
    pub coords: Vec<[f32; 3]>,
    pub names: Vec<String>,
    pub leagues: Vec<String>,
}

/// Similaridade do cosseno entre dois vetores
#[wasm_bindgen]
pub fn cosine_similarity(a: &[f32], b: &[f32]) -> f32 {
    if a.len() != b.len() || a.is_empty() {
        return 0.0;
    }
    let mut dot = 0.0;
    let mut norm_a = 0.0;
    let mut norm_b = 0.0;
    for i in 0..a.len() {
        dot += a[i] * b[i];
        norm_a += a[i] * a[i];
        norm_b += b[i] * b[i];
    }
    if norm_a == 0.0 || norm_b == 0.0 {
        return 0.0;
    }
    dot / (norm_a.sqrt() * norm_b.sqrt())
}

/// Similaridade do cosseno (versão JS-friendly com arrays)
#[wasm_bindgen]
pub fn cosine_similarity_js(a: &JsValue, b: &JsValue) -> Result<f32, JsValue> {
    let a_vec: Vec<f32> = serde_wasm_bindgen::from_value(a.clone())?;
    let b_vec: Vec<f32> = serde_wasm_bindgen::from_value(b.clone())?;
    Ok(cosine_similarity(&a_vec, &b_vec))
}

/// k-NN: encontra os k vizinhos mais próximos (por cosseno) de uma equipa
#[wasm_bindgen]
pub fn knn_similarity(input: &JsValue) -> Result<JsValue, JsValue> {
    let input: KnnInput = serde_wasm_bindgen::from_value(input.clone())?;
    let KnnInput { teams, query_name, k } = input;

    let query_idx = teams.iter().position(|t| t.name == query_name)
        .ok_or_else(|| JsValue::from_str("Equipa não encontrada"))?;
    let query_features = &teams[query_idx].features;

    let mut sims: Vec<(usize, f32)> = teams.iter()
        .enumerate()
        .filter(|(i, _)| *i != query_idx)
        .map(|(i, t)| (i, cosine_similarity(query_features, &t.features)))
        .collect();

    sims.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap());
    sims.truncate(k);

    let result = SimilarityResult {
        target: query_name,
        similar: sims.into_iter().map(|(i, sim)| SimilarTeam {
            name: teams[i].name.clone(),
            league: teams[i].league.clone(),
            similarity: sim,
            coords_3d: None,
        }).collect(),
    };

    Ok(serde_wasm_bindgen::to_value(&result)?)
}

/// Normaliza features por liga (z-score dentro de cada liga)
#[wasm_bindgen]
pub fn normalize_by_league(teams: &JsValue) -> Result<JsValue, JsValue> {
    let mut teams: Vec<TeamDNA> = serde_wasm_bindgen::from_value(teams.clone())?;

    // Agrupa índices por liga
    let mut league_indices: HashMap<String, Vec<usize>> = HashMap::new();
    for (i, t) in teams.iter().enumerate() {
        league_indices.entry(t.league.clone()).or_default().push(i);
    }

    let n_features = teams.first().map(|t| t.features.len()).unwrap_or(0);
    if n_features == 0 {
        return Ok(serde_wasm_bindgen::to_value(&teams)?);
    }

    // Para cada liga, calcula média e std por feature
    for (_, indices) in league_indices {
        if indices.len() < 2 {
            continue; // não dá para normalizar com 1 equipa
        }
        let mut means = vec![0.0; n_features];
        let mut stds = vec![0.0; n_features];

        // Média
        for &i in &indices {
            for (j, &v) in teams[i].features.iter().enumerate() {
                means[j] += v;
            }
        }
        for m in &mut means {
            *m /= indices.len() as f32;
        }

        // Std
        for &i in &indices {
            for (j, &v) in teams[i].features.iter().enumerate() {
                let diff = v - means[j];
                stds[j] += diff * diff;
            }
        }
        for s in &mut stds {
            *s = (*s / indices.len() as f32).sqrt();
            if *s < 1e-6 {
                *s = 1.0; // evita divisão por zero
            }
        }

        // Normaliza
        for &i in &indices {
            for j in 0..n_features {
                teams[i].features[j] = (teams[i].features[j] - means[j]) / stds[j];
            }
        }
    }

    Ok(serde_wasm_bindgen::to_value(&teams)?)
}

/// PCA simples (retorna componentes principais e variância explicada)
#[wasm_bindgen]
pub fn pca_reduce(teams: &JsValue, n_components: usize) -> Result<JsValue, JsValue> {
    let mut teams: Vec<TeamDNA> = serde_wasm_bindgen::from_value(teams.clone())?;

    let n = teams.len();
    if n < 2 {
        return Ok(serde_wasm_bindgen::to_value(&teams)?);
    }
    let d = teams[0].features.len();
    if d == 0 || n_components == 0 || n_components > d {
        return Ok(serde_wasm_bindgen::to_value(&teams)?);
    }

    // Matriz n x d
    let mut mat = Array2::zeros((n, d));
    for (i, t) in teams.iter().enumerate() {
        for (j, &v) in t.features.iter().enumerate() {
            mat[[i, j]] = v as f64;
        }
    }

    // Centra
    let mean = mat.mean_axis(Axis(0)).unwrap();
    mat -= &mean;

    // SVD via nalgebra
    let dm = DMatrix::from_row_slice(n, d, mat.as_slice().unwrap());
    let svd = dm.svd(true, true);
    let v_t = svd.v_t.unwrap(); // d x d
    let singular_values = svd.singular_values;

    // Projeta nos primeiros n_components
    let v_k = v_t.rows(0, n_components); // n_components x d
    let projected = dm * v_k.transpose(); // n x n_components

    // Atualiza features das equipas
    for i in 0..n {
        let mut new_feats = vec![0.0; n_components];
        for j in 0..n_components {
            new_feats[j] = projected[(i, j)] as f32;
        }
        teams[i].features = new_feats;
    }

    // Variância explicada
    let total_var: f64 = singular_values.iter().map(|s| s * s).sum();
    let explained: Vec<f32> = singular_values.iter()
        .take(n_components)
        .map(|s| (s * s / total_var) as f32)
        .collect();

    #[derive(Serialize)]
    struct PcaOutput {
        teams: Vec<TeamDNA>,
        explained_variance: Vec<f32>,
    }

    Ok(serde_wasm_bindgen::to_value(&PcaOutput { teams, explained_variance })?)
}

/// UMAP 3D simplificado (baseado em UMAP original, mas minimal para WASM)
/// Retorna coordenadas 3D para cada equipa
#[wasm_bindgen]
pub fn umap_3d(input: &JsValue) -> Result<JsValue, JsValue> {
    let input: UmapInput = serde_wasm_bindgen::from_value(input.clone())?;
    let UmapInput { teams, n_neighbors, min_dist, n_epochs } = input;

    let n = teams.len();
    if n < 2 {
        return Ok(serde_wasm_bindgen::to_value(&UmapOutput {
            coords: vec![[0.0, 0.0, 0.0]; n],
            names: teams.iter().map(|t| t.name.clone()).collect(),
            leagues: teams.iter().map(|t| t.league.clone()).collect(),
        })?);
    }

    let d = teams[0].features.len();
    if d == 0 {
        return Ok(serde_wasm_bindgen::to_value(&UmapOutput {
            coords: vec![[0.0, 0.0, 0.0]; n],
            names: teams.iter().map(|t| t.name.clone()).collect(),
            leagues: teams.iter().map(|t| t.league.clone()).collect(),
        })?);
    }

    // Matriz de features n x d
    let mut x = Array2::zeros((n, d));
    for (i, t) in teams.iter().enumerate() {
        for (j, &v) in t.features.iter().enumerate() {
            x[[i, j]] = v as f64;
        }
    }

    // 1. Construir k-NN graph (distância euclidiana)
    let mut knn_graph = vec![Vec::new(); n];
    for i in 0..n {
        let mut dists: Vec<(usize, f64)> = (0..n)
            .filter(|&j| j != i)
            .map(|j| {
                let mut sum = 0.0;
                for k in 0..d {
                    let diff = x[[i, k]] - x[[j, k]];
                    sum += diff * diff;
                }
                (j, sum.sqrt())
            })
            .collect();
        dists.sort_by(|a, b| a.1.partial_cmp(&b.1).unwrap());
        dists.truncate(n_neighbors);
        knn_graph[i] = dists;
    }

    // 2. Inicializar embedding 3D (PCA + ruído pequeno)
    let pca_out = pca_reduce(&serde_wasm_bindgen::to_value(&teams)?.into(), 3)?;
    let pca_result: serde_json::Value = serde_wasm_bindgen::from_value(pca_out)?;
    let pca_teams: Vec<TeamDNA> = serde_json::from_value(pca_result["teams"].clone()).unwrap_or(teams.clone());

    let mut y = Array2::zeros((n, 3));
    for i in 0..n {
        for j in 0..3 {
            y[[i, j]] = pca_teams[i].features.get(j).copied().unwrap_or(0.0) as f64;
        }
    }
    // Ruído
    let mut rng = thread_rng();
    for i in 0..n {
        for j in 0..3 {
            y[[i, j]] += rng.gen_range(-0.01..0.01);
        }
    }

    // 3. UMAP optimization loop (simplificado)
    let a = 1.0 / (min_dist as f64);
    let b = 1.0;
    let gamma = 1.0;
    let negative_sample_rate = 5;

    for epoch in 0..n_epochs {
        let alpha = 1.0 - (epoch as f64 / n_epochs as f64);

        // Positive forces (attract neighbors)
        for i in 0..n {
            for &(j, dist_high) in &knn_graph[i] {
                if i >= j { continue; } // processa cada par uma vez

                let mut dist_low = 0.0;
                for k in 0..3 {
                    let diff = y[[i, k]] - y[[j, k]];
                    dist_low += diff * diff;
                }
                dist_low = dist_low.sqrt().max(1e-4);

                // UMAP gradient
                let grad_coeff = -2.0 * a * b * dist_low.powf(2.0 * (b - 1.0))
                    / (a * dist_low.powf(2.0 * b) + 1.0);

                for k in 0..3 {
                    let diff = y[[i, k]] - y[[j, k]];
                    let force = grad_coeff * diff / dist_low;
                    y[[i, k]] += alpha * force;
                    y[[j, k]] -= alpha * force;
                }
            }
        }

        // Negative forces (repel random samples)
        for i in 0..n {
            for _ in 0..negative_sample_rate {
                let j = rng.gen_range(0..n);
                if j == i { continue; }

                let mut dist_low = 0.0;
                for k in 0..3 {
                    let diff = y[[i, k]] - y[[j, k]];
                    dist_low += diff * diff;
                }
                dist_low = dist_low.sqrt().max(1e-4);

                let grad_coeff = 2.0 * gamma * b
                    / (dist_low * (a * dist_low.powf(2.0 * b) + 1.0));

                for k in 0..3 {
                    let diff = y[[i, k]] - y[[j, k]];
                    let force = grad_coeff * diff / dist_low;
                    y[[i, k]] += alpha * force;
                }
            }
        }
    }

    // Normaliza para [-1, 1] aprox
    let mut min_vals = [f64::INFINITY; 3];
    let mut max_vals = [f64::NEG_INFINITY; 3];
    for i in 0..n {
        for k in 0..3 {
            min_vals[k] = min_vals[k].min(y[[i, k]]);
            max_vals[k] = max_vals[k].max(y[[i, k]]);
        }
    }
    for i in 0..n {
        for k in 0..3 {
            let range = max_vals[k] - min_vals[k];
            if range > 1e-6 {
                y[[i, k]] = 2.0 * (y[[i, k]] - min_vals[k]) / range - 1.0;
            } else {
                y[[i, k]] = 0.0;
            }
        }
    }

    let coords: Vec<[f32; 3]> = (0..n).map(|i| [
        y[[i, 0]] as f32,
        y[[i, 1]] as f32,
        y[[i, 2]] as f32,
    ]).collect();

    Ok(serde_wasm_bindgen::to_value(&UmapOutput {
        coords,
        names: teams.iter().map(|t| t.name.clone()).collect(),
        leagues: teams.iter().map(|t| t.league.clone()).collect(),
    })?)
}

/// Calcula todas as similaridades par-a-par (matriz n x n, só triângulo superior)
#[wasm_bindgen]
pub fn all_pairwise_similarities(teams: &JsValue) -> Result<JsValue, JsValue> {
    let teams: Vec<TeamDNA> = serde_wasm_bindgen::from_value(teams.clone())?;
    let n = teams.len();
    if n == 0 {
        return Ok(serde_wasm_bindgen::to_value(&Vec::<f32>::new())?);
    }

    let mut sims = Vec::with_capacity(n * (n - 1) / 2);
    for i in 0..n {
        for j in (i + 1)..n {
            let sim = cosine_similarity(&teams[i].features, &teams[j].features);
            sims.push(sim);
        }
    }

    Ok(serde_wasm_bindgen::to_value(&sims)?)
}

/// Encontra "gémeos táticos" de uma equipa em TODAS as ligas (cross-league)
#[wasm_bindgen]
pub fn find_twins_cross_league(input: &JsValue) -> Result<JsValue, JsValue> {
    let input: KnnInput = serde_wasm_bindgen::from_value(input.clone())?;
    let KnnInput { teams, query_name, k } = input;

    let query_idx = teams.iter().position(|t| t.name == query_name)
        .ok_or_else(|| JsValue::from_str("Equipa não encontrada"))?;
    let query_league = &teams[query_idx].league;
    let query_features = &teams[query_idx].features;

    let mut sims: Vec<(usize, f32)> = teams.iter()
        .enumerate()
        .filter(|(i, t)| *i != query_idx && t.league != *query_league) // SÓ outras ligas
        .map(|(i, t)| (i, cosine_similarity(query_features, &t.features)))
        .collect();

    sims.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap());
    sims.truncate(k);

    let result = SimilarityResult {
        target: query_name,
        similar: sims.into_iter().map(|(i, sim)| SimilarTeam {
            name: teams[i].name.clone(),
            league: teams[i].league.clone(),
            similarity: sim,
            coords_3d: None,
        }).collect(),
    };

    Ok(serde_wasm_bindgen::to_value(&result)?)
}