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
  * Saída pendente: Se o integrante tiver alguma entrada aberta de dia anterior sem saída registrada, avise-o para comunicar à coordenação regularizar o registro.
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
    .filter((p) => p.length >= 4);

  const palavrasChave = String(item.keywords || "")
    .split(/[,;]+/)
    .map((k) => normalizarTexto(k))
    .filter((k) => k.length >= 3);

  const termos = [...new Set([...palavrasTitulo, ...palavrasChave])];
  if (termos.length === 0) return true;
  return termos.some((termo) => contextoBusca.includes(termo));
}

async function fetchFirebaseJSON(path) {
  try {
    const res = await fetch(`${FIREBASE_DB_URL}${path}`);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function registrarConsumoGroq(usage, headers, modelUsed) {
  try {
    const todayIso = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    const currentStats = (await fetchFirebaseJSON("/ia_holoc/groq_stats.json")) || {};
    const isSameDay = currentStats.date === todayIso;

    const totalTokensMsg = Number(usage?.total_tokens) || 0;
    const remReqHeader = headers?.get("x-ratelimit-remaining-requests");
    const limReqHeader = headers?.get("x-ratelimit-limit-requests");
    const remTpmHeader = headers?.get("x-ratelimit-remaining-tokens");

    const updated = {
      date: todayIso,
      tokensToday: (isSameDay ? Number(currentStats.tokensToday) || 0 : 0) + totalTokensMsg,
      requestsToday: (isSameDay ? Number(currentStats.requestsToday) || 0 : 0) + 1,
      remainingRequests: remReqHeader !== null ? Number(remReqHeader) : currentStats.remainingRequests ?? null,
      limitRequests: limReqHeader !== null ? Number(limReqHeader) : currentStats.limitRequests ?? 14400,
      remainingTokensMin: remTpmHeader !== null ? Number(remTpmHeader) : currentStats.remainingTokensMin ?? null,
      lastModel: modelUsed,
      updatedAt: Date.now()
    };

    await fetch(`${FIREBASE_DB_URL}/ia_holoc/groq_stats.json`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updated)
    });
  } catch {}
}

async function chamarGroqComFallback(apiKey, messages) {
  for (const model of PREFERRED_GROQ_MODELS) {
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
      if (reply) {
        await registrarConsumoGroq(data?.usage, response.headers, model);
        return { reply, model };
      }
    }

    if (![400, 404, 429].includes(response.status)) {
      const errText = await response.text();
      throw new Error(`Erro Groq (${response.status}): ${errText}`);
    }
  }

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
        if (reply) {
          await registrarConsumoGroq(data?.usage, fallbackRes.headers, modeloAtivo.id);
          return { reply, model: modeloAtivo.id };
        }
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
      mode = "visitante",
      profileId = "",
      pinHash = "",
      history = [],
      extraContext = ""
    } = req.body || {};

    let isEquipeAutenticada = false;
    if (mode === "equipe" && profileId && pinHash) {
      const profileData = await fetchFirebaseJSON(`/ia_holoc/profiles/${encodeURIComponent(profileId)}.json`);
      if (profileData && profileData.pinHash && profileData.pinHash === pinHash) {
        isEquipeAutenticada = true;
      }
    }

    let blocoConhecimentoSecreto = "";
    if (isEquipeAutenticada) {
      const secretRaw = await fetchFirebaseJSON("/ia_holoc_secreto.json");
      const secretList = Array.isArray(secretRaw)
        ? secretRaw
        : (secretRaw && typeof secretRaw === "object" ? Object.values(secretRaw) : []);

      const prevUserMsg = Array.isArray(history)
        ? history.filter((m) => m.role === "user").slice(-1)[0]?.content || ""
        : "";

      const ativosSecretos = secretList
        .filter((item) => shouldIncludeKnowledgeItem(item, message, prevUserMsg))
        .map((item) => `[${item.title} - RESTRITO À EQUIPE]\n${item.content}`)
        .join("\n\n");

      if (ativosSecretos) {
        blocoConhecimentoSecreto = `=== DOCUMENTOS RESTRITOS DA EQUIPE HOLOC ===\n${ativosSecretos}`;
      }
    }

    const systemPrompt = [
      "Você é a Assistente Virtual do HOLOC (Laboratório de Hospitalidade e Lazer / Espaço Transdisciplinar de Desenvolvimento Humano e Profissional da UFMA, localizado na Fábrica Santa Amélia em São Luís - MA). Seja objetiva, cordial e precisa.",
      REGRAS_SISTEMA_PONTO,
      extraContext,
      blocoConhecimentoSecreto
    ]
      .filter(Boolean)
      .join("\n\n");

    const sanitizedHistory = Array.isArray(history)
      ? history
          .slice(-4)
          .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
          .map((m) => ({ role: m.role, content: m.content }))
      : [];

    const chatMessages = [
      { role: "system", content: systemPrompt },
      ...sanitizedHistory,
      { role: "user", content: String(message) }
    ];

    const { reply, model } = await chamarGroqComFallback(apiKey, chatMessages);
    return res.status(200).json({ reply, model });
  } catch (error) {
    console.error("Erro na IA do HOLOC:", error);
    return res.status(500).json({ error: error.message || "Erro interno ao processar resposta." });
  }
}
