const FIREBASE_DB_URL = "https://holocponto-default-rtdb.firebaseio.com";

const GROQ_MODELS_FALLBACK = [
    "llama-3.1-8b-instant",
    "meta-llama/llama-4-scout-17b-16e-instruct",
    "llama-3.3-70b-versatile"
];

export default async function handler(req, res) {
    if (req.method !== "POST") {
        return res.status(405).json({ error: "Método não permitido." });
    }

    const groqApiKey = process.env.GROQ_API_KEY;
    if (!groqApiKey) {
        return res.status(500).json({ error: "Chave GROQ_API_KEY não configurada na Vercel." });
    }

    const firebaseSecret = process.env.FIREBASE_DATABASE_SECRET || process.env.FIREBASE_SECRET || "";
    const authSuffix = firebaseSecret ? `?auth=${encodeURIComponent(firebaseSecret)}` : "";

    try {
        const body = req.body || {};
        const message = String(body.message || "").trim().slice(0, 1600);
        if (!message) {
            return res.status(400).json({ error: "Mensagem vazia." });
        }

        let verifiedMode = body.mode === "equipe" ? "equipe" : "visitante";
        const profileId = String(body.profileId || "").trim();
        const pinHash = String(body.pinHash || "").trim();
        const extraContext = String(body.extraContext || "").trim().slice(0, 12000);

        let secretContextBlock = "";

        if (verifiedMode === "equipe") {
            if (!profileId || !pinHash) {
                verifiedMode = "visitante";
            } else {
                const pinRes = await fetch(
                    `${FIREBASE_DB_URL}/ia_holoc/profiles/${encodeURIComponent(profileId)}/pinHash.json`
                );
                const storedPinHash = pinRes.ok ? await pinRes.json() : null;

                if (!storedPinHash || storedPinHash !== pinHash) {
                    verifiedMode = "visitante";
                } else if (authSuffix) {
                    const secRes = await fetch(`${FIREBASE_DB_URL}/ia_holoc_secreto.json${authSuffix}`);
                    if (secRes.ok) {
                        const secData = await secRes.json();
                        const secList = Array.isArray(secData)
                            ? secData
                            : (secData && typeof secData === "object" ? Object.values(secData) : []);
                        const validItems = secList.filter(i => i && i.title && i.content);
                        if (validItems.length > 0) {
                            secretContextBlock =
                                "\n\n=== DOCUMENTOS RESTRITOS DA EQUIPE HOLOC ===\n" +
                                validItems.map(i => `[${i.title}]\n${i.content}`).join("\n\n");
                        }
                    }
                }
            }
        }

        const baseSystemPrompt =
            "Você é a IA do HOLOC (Espaço Transdisciplinar de Desenvolvimento Humano e Profissional), laboratório de extensão e pesquisa da Universidade Federal do Maranhão (UFMA), localizado na Fábrica Santa Amélia, em São Luís - MA, coordenado pelo Prof. Cairo Cezar Braga de Sousa e pela Profa. Cristiane Rego Oliveira. " +
            "Principais frentes e projetos: QualificaTUR, EnvelheSER 60+ e FloreSER. " +
            "Responda sempre em português do Brasil, de forma clara, acolhedora, objetiva e sem tabelas em Markdown (use frases curtas ou listas com marcador •). " +
            (verifiedMode === "equipe"
                ? "Você está conversando com um integrante autenticado da equipe interna do HOLOC."
                : "Você está conversando com um visitante externo; nunca divulgue horários, dias individuais ou carga horária de integrantes.");

        const fullSystemPrompt = [baseSystemPrompt, extraContext, secretContextBlock]
            .filter(Boolean)
            .join("\n\n");

        const rawHistory = Array.isArray(body.history) ? body.history.slice(-4) : [];
        const cleanHistory = rawHistory
            .filter(m => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
            .map(m => ({
                role: m.role,
                content: m.content.slice(0, 1600)
            }));

        const messagesPayload = [
            { role: "system", content: fullSystemPrompt },
            ...cleanHistory,
            { role: "user", content: message }
        ];

        let groqResponse = null;
        let groqData = null;
        let usedModel = GROQ_MODELS_FALLBACK[0];

        for (const modelName of GROQ_MODELS_FALLBACK) {
            usedModel = modelName;
            const attempt = await fetch("https://api.groq.com/openai/v1/chat/completions", {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${groqApiKey}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    model: modelName,
                    messages: messagesPayload,
                    temperature: 0.5,
                    max_tokens: 700
                })
            });

            if (attempt.status === 429) {
                continue;
            }

            groqResponse = attempt;
            groqData = await attempt.json();
            break;
        }

        if (!groqResponse) {
            return res.status(429).json({
                error: "Todos os modelos atingiram o limite momentâneo por minuto. Aguarde cerca de 20 segundos e tente novamente."
            });
        }

        if (!groqResponse.ok || !groqData?.choices?.[0]?.message?.content) {
            const errMsg = groqData?.error?.message || "Erro ao gerar resposta na Groq.";
            return res.status(groqResponse.status || 500).json({ error: errMsg });
        }

        const reply = groqData.choices[0].message.content.trim();

        // Atualiza contador agregado de uso da Groq no Firebase (sem bloquear a resposta)
        try {
            const todayIso = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
            const totalTokensUsed = Number(groqData?.usage?.total_tokens) || 0;
            const remRequests = groqResponse.headers.get("x-ratelimit-remaining-requests");
            const limRequests = groqResponse.headers.get("x-ratelimit-limit-requests");
            const remTokensMin = groqResponse.headers.get("x-ratelimit-remaining-tokens");

            const statsUrl = `${FIREBASE_DB_URL}/ia_holoc/groq_stats.json${authSuffix}`;
            const prevRes = await fetch(statsUrl);
            const prevStats = prevRes.ok ? await prevRes.json() : null;

            const isSameDay = prevStats && prevStats.date === todayIso;
            const nextStats = {
                date: todayIso,
                tokensToday: (isSameDay ? Number(prevStats.tokensToday) || 0 : 0) + totalTokensUsed,
                requestsToday: (isSameDay ? Number(prevStats.requestsToday) || 0 : 0) + 1,
                remainingRequests: remRequests !== null ? Number(remRequests) : null,
                limitRequests: limRequests !== null ? Number(limRequests) : 14400,
                remainingTokensMin: remTokensMin !== null ? Number(remTokensMin) : null,
                lastModel: usedModel
            };

            await fetch(statsUrl, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(nextStats)
            });
        } catch (e) {}

        return res.status(200).json({ reply });
    } catch (error) {
        return res.status(500).json({ error: "Erro interno no servidor ao processar a pergunta." });
    }
}
