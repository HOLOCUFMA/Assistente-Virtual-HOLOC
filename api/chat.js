const FIREBASE_DB_URL = "https://holocponto-default-rtdb.firebaseio.com";

const PREFERRED_GROQ_MODELS = [
  "llama-3.3-70b-versatile",
  "meta-llama/llama-4-scout-17b-16e-instruct",
  "qwen/qwen3-32b",
  "llama-3.1-8b-instant"
];

const REGRAS_SISTEMA_PONTO = `
REGRAS OFICIAIS DO SISTEMA DE CHAMADA E PONTO (HOLOC / UFMA):
- Fuso horário oficial: America/Fortaleza.
- Limite diário: Cada integrante pode registrar apenas 1 Entrada e 1 Saída por dia.
- Cerca eletrônica (GPS): O registro só é permitido dentro do raio configurado ao redor da sede do HOLOC (Fábrica Santa Amélia).
- Segurança de senha: NUNCA informe, cite ou dê dicas sobre a senha coletiva de registro do ponto. Se alguém perguntar qual é a senha, oriente a confirmar diretamente com a coordenação ou com a equipe presente no laboratório.
- Cálculo de rendimento e metas:
  * Dia válido: Dia com acumulado maior ou igual a 180 minutos (3 horas).
  * Bolsista (vinculo: "bolsista"): Meta de 4 dias válidos por semana = 12 horas/semana (720 minutos).
  * Voluntário (vinculo: "voluntario"): Meta de 2 dias válidos por semana = 6 horas/semana (360 minutos).
  * Divisão de turnos: O divisor exato entre Manhã e Tarde é 12:00 (720 min).
- Batidas especiais e pendências:
  * Esquecimento de entrada (entradaAuto: true): Quando o integrante registra apenas a saída sem ter batido entrada, o sistema lança a entrada retroativamente e credita apenas o tempo reduzido (minutosCreditados, padrão 30 min). Se o integrante questionar o tempo reduzido, explique que foi por esquecimento da entrada e oriente a solicitar ajuste manual à coordenação, se necessário.
  * Saída pendente (saida: "--" em dias anteriores): Se o integrante tiver alguma entrada aberta de dia anterior sem saída registrada, avise-o para comunicar à coordenação regularizar o registro.
- Filtragem de equipe: Considere como integrantes ativos apenas registros em /funcionarios com arquivado !== true. Para saldo do período atual, considere apenas registros a partir do marco mais recente em /periodos.
`;

function normalizarTexto(texto = "") {
  return String(texto)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function shouldIncludeKnowledgeItem(item, mensagemAtual = "", mensagemAnterior = "") {
  if (!item || !item.content) return false;
  if (item.alwaysActive === true) return true;

  const contextoBusca = normalizarTexto(`${mensagemAtual} ${mensagemAnterior}`);
  if (!contextoBusca) return false;

  const palavrasTitulo = normalizarTexto(item.title || "")
    .split(" ")
    .filter((p) => p.length >= 3);

  const palavrasChave = String(item.keywords || "")
    .split(",")
    .map((k) => normalizarTexto(k))
    .filter((k) => k.length >= 3);

  const termos = [...new Set([...palavrasTitulo, ...palavrasChave])];
  return termos.some((termo) => contextoBusca.includes(termo));
}

function calcularResumoPonto(funcionariosObj = {}, registrosObj = {}, periodosObj = {}, nomeUsuarioLogado = "") {
  const agoraFortaleza = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Fortaleza" }));
  const diaHoje = String(agoraFortaleza.getDate()).padStart(2, "0");
  const mesHoje = String(agoraFortaleza.getMonth() + 1).padStart(2, "0");
  const anoHoje = agoraFortaleza.getFullYear();
  const dataHojeBR = `${diaHoje}/${mesHoje}/${anoHoje}`;

  const periodos = Object.values(periodosObj || {}).sort(
    (a, b) => (b.timestampInicio || 0) - (a.timestampInicio || 0)
  );
  const periodoAtual = periodos[0] || null;
  const tsInicioPeriodo = periodoAtual?.timestampInicio || 0;

  const funcionarios = Object.values(funcionariosObj || {});
  const ativosMap = {};
  const listaEquipeAtiva = [];

  funcionarios.forEach((f) => {
    if (!f || !f.nome || f.arquivado === true) return;
    const nomeLimpo = f.nome.trim();
    const chave = nomeLimpo.toLowerCase();
    ativosMap[chave] = {
      nome: nomeLimpo,
      equipe: f.equipe || "Sem equipe",
      vinculo: f.vinculo || "voluntario",
      metaSemanalHoras: f.vinculo === "bolsista" ? 12 : 6,
      metaDiasValidos: f.vinculo === "bolsista" ? 4 : 2
    };
    listaEquipeAtiva.push(`${nomeLimpo} (${f.equipe || "Geral"} - ${f.vinculo || "voluntario"})`);
  });

  const horaParaMinutos = (hhmmss) => {
    if (!hhmmss || hhmmss === "--") return null;
    const [h, m] = hhmmss.split(":").map(Number);
    return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
  };

  const onlineAgora = [];
  const pendentesUsuario = [];
  const acumuladoPorDiaUsuario = {};
  const registrosAutoUsuario = [];
  const nomeBusca = nomeUsuarioLogado.trim().toLowerCase();

  Object.values(registrosObj || {}).forEach((reg) => {
    if (!reg || !reg.nome || !reg.data) return;
    const dataParte = reg.data.includes(",") ? reg.data.split(",")[1].trim() : reg.data.trim();
    const minEntrada = horaParaMinutos(reg.entrada);
    const minSaida = horaParaMinutos(reg.saida);

    if (dataParte === dataHojeBR && minEntrada !== null && minSaida === null) {
      onlineAgora.push(`${reg.nome} (entrou às ${reg.entrada})`);
    }

    if (nomeBusca && reg.nome.trim().toLowerCase() === nomeBusca) {
      if (dataParte !== dataHojeBR && minEntrada !== null && minSaida === null) {
        pendentesUsuario.push(reg.data);
      }

      if (!tsInicioPeriodo || (reg.timestamp && reg.timestamp >= tsInicioPeriodo)) {
        let minutosDia = 0;
        if (typeof reg.minutosCreditados === "number") {
          minutosDia = reg.minutosCreditados;
        } else if (minEntrada !== null && minSaida !== null && minSaida >= minEntrada) {
          minutosDia = minSaida - minEntrada;
        }

        acumuladoPorDiaUsuario[dataParte] = (acumuladoPorDiaUsuario[dataParte] || 0) + minutosDia;

        if (reg.entradaAuto) {
          registrosAutoUsuario.push(`${reg.data} (${minutosDia} min creditados por esquecimento de entrada)`);
        }
      }
    }
  });

  let resumoUsuarioTexto = "Visitante ou integrante não identificado no ponto.";
  const perfilUsuario = ativosMap[nomeBusca];

  if (perfilUsuario) {
    const dias = Object.entries(acumuladoPorDiaUsuario);
    const totalMinutos = dias.reduce((acc, [, min]) => acc + min, 0);
    const diasValidos = dias.filter(([, min]) => min >= 180).length;
    const horasTotais = (totalMinutos / 60).toFixed(1);

    resumoUsuarioTexto = [
      `Integrante: ${perfilUsuario.nome} | Equipe: ${perfilUsuario.equipe} | Vínculo: ${perfilUsuario.vinculo}`,
      `Meta semanal oficial: ${perfilUsuario.metaDiasValidos} dias válidos (>= 3h/dia) = ${perfilUsuario.metaSemanalHoras}h/semana`,
      `Acumulado no período atual (${periodoAtual ? periodoAtual.nome : "Geral"}): ${horasTotais}h (${totalMinutos} min) em ${dias.length} dia(s) registrado(s), sendo ${diasValidos} dia(s) válido(s) (>= 3h).`,
      pendentesUsuario.length
        ? `ALERTA DE SAÍDA PENDENTE: ${pendentesUsuario.join("; ")}`
        : "Sem saídas pendentes de dias anteriores.",
      registrosAutoUsuario.length
        ? `Registros automáticos por esquecimento: ${registrosAutoUsuario.join("; ")}`
        : ""
    ]
      .filter(Boolean)
      .join("\n");
  }

  return `
STATUS AO VIVO DO LABORATÓRIO (${dataHojeBR}):
- Presentes no HOLOC agora: ${onlineAgora.length ? onlineAgora.join(", ") : "Ninguém com ponto aberto no momento."}
- Período vigente: ${periodoAtual ? `${periodoAtual.nome} (início em ${periodoAtual.dataInicioISO})` : "Não definido"}
- Equipe ativa cadastrada: ${listaEquipeAtiva.length ? listaEquipeAtiva.join("; ") : "Nenhum integrante ativo."}

RESUMO DO INTEGRANTE AUTENTICADO:
${resumoUsuarioTexto}
`;
}

async function fetchFirebaseJSON(path) {
  try {
    const res = await fetch(`${FIREBASE_DB_URL}${path}`);
    if (!res.ok) return {};
    const data = await res.json();
    return data || {};
  } catch {
    return {};
  }
}

async function chamarGroqComFallback(apiKey, messages) {
  const tentativas = [...PREFERRED_GROQ_MODELS];

  for (const model of tentativas) {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.4,
        max_tokens: 1024
      })
    });

    if (response.ok) {
      const data = await response.json();
      const reply = data?.choices?.[0]?.message?.content;
      if (reply) return { reply, model };
    }

    if (![400, 404, 429].includes(response.status)) {
      const errText = await response.text();
      throw new Error(`Erro Groq (${response.status}): ${errText}`);
    }
  }

  // Fallback dinâmico consultando modelos ativos na conta
  const modelsRes = await fetch("https://api.groq.com/openai/v1/models", {
    headers: { Authorization: `Bearer ${apiKey}` }
  });

  if (modelsRes.ok) {
    const modelsData = await modelsRes.json();
    const modeloAtivo = (modelsData?.data || []).find(
      (m) => m.id && !m.id.includes("whisper") && !m.id.includes("guard") && !m.id.includes("tts")
    );

    if (modeloAtivo) {
      const fallbackRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: modeloAtivo.id,
          messages,
          temperature: 0.4,
          max_tokens: 1024
        })
      });

      if (fallbackRes.ok) {
        const data = await fallbackRes.json();
        const reply = data?.choices?.[0]?.message?.content;
        if (reply) return { reply, model: modeloAtivo.id };
      }
    }
  }

  throw new Error("Nenhum modelo da Groq respondeu no momento.");
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Método não permitido." });
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "GROQ_API_KEY não configurada no servidor." });
  }

  try {
    const {
      message = "",
      history = [],
      userName = "",
      isEquipe = false
    } = req.body || {};

    const mensagensUsuarioAnteriores = Array.isArray(history)
      ? history.filter((m) => m.role === "user").map((m) => m.content)
      : [];
    const mensagemAnterior = mensagensUsuarioAnteriores.slice(-1)[0] || "";

    const [funcionarios, registros, periodos, knowledgePublico, knowledgeSecreto] = await Promise.all([
      fetchFirebaseJSON("/funcionarios.json"),
      fetchFirebaseJSON("/registros.json"),
      fetchFirebaseJSON("/periodos.json"),
      fetchFirebaseJSON("/ia_holoc/knowledge.json"),
      isEquipe ? fetchFirebaseJSON("/ia_holoc_secreto.json") : Promise.resolve({})
    ]);

    const itensConhecimento = [
      ...Object.values(knowledgePublico || {}),
      ...(isEquipe ? Object.values(knowledgeSecreto || {}) : [])
    ];

    const documentosAtivos = itensConhecimento
      .filter((item) => shouldIncludeKnowledgeItem(item, message, mensagemAnterior))
      .map((item) => `### ${item.title || "Documento"}\n${item.content}`)
      .join("\n\n");

    const resumoPonto = calcularResumoPonto(funcionarios, registros, periodos, userName);

    const systemPrompt = [
      "Você é a Assistente Virtual do HOLOC (Laboratório de Hospitalidade e Lazer da UFMA). Seja objetiva, cordial e precisa.",
      REGRAS_SISTEMA_PONTO,
      resumoPonto,
      documentosAtivos
        ? `BASE DE CONHECIMENTO RELEVANTE:\n${documentosAtivos}`
        : ""
    ]
      .filter(Boolean)
      .join("\n\n");

    const chatMessages = [
      { role: "system", content: systemPrompt },
      ...(Array.isArray(history) ? history.slice(-6) : []),
      { role: "user", content: message }
    ];

    const { reply, model } = await chamarGroqComFallback(apiKey, chatMessages);
    return res.status(200).json({ reply, model });
  } catch (error) {
    console.error("Erro na IA do HOLOC:", error);
    return res.status(500).json({ error: error.message || "Erro interno ao processar resposta." });
  }
}
