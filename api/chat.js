export default async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Método não permitido.' });
    }

    const { message, mode = 'visitante', profileId = '', history = [], extraContext = '' } = req.body || {};

    if (!message || typeof message !== 'string') {
        return res.status(400).json({ error: 'Mensagem inválida.' });
    }

    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
        return res.status(500).json({ error: 'Chave da API não configurada no servidor.' });
    }

    async function fetchSecretKnowledgeBlock(currentMode, currentProfileId) {
        if (currentMode !== 'equipe') return '';

        const dbUrl = (process.env.FIREBASE_DB_URL || 'https://holocponto-default-rtdb.firebaseio.com').replace(/\/$/, '');

        try {
            const requests = [fetch(`${dbUrl}/ia_holoc_secreto.json`)];
            const cleanProfileId = typeof currentProfileId === 'string' ? currentProfileId.trim() : '';

            if (cleanProfileId) {
                requests.push(fetch(`${dbUrl}/ia_holoc/profiles/${encodeURIComponent(cleanProfileId)}/name.json`));
            }

            const responses = await Promise.all(requests);
            const secretRes = responses[0];

            if (cleanProfileId && responses[1]) {
                if (!responses[1].ok) return '';
                const profileName = await responses[1].json();
                if (!profileName) return '';
            }

            if (!secretRes.ok) return '';
            const secretData = await secretRes.json();
            if (!secretData) return '';

            const rawList = Array.isArray(secretData)
                ? secretData
                : (typeof secretData === 'object' ? Object.values(secretData) : []);

            const validBlocks = rawList.filter(
                item => item && typeof item.title === 'string' && typeof item.content === 'string' && item.content.trim()
            );

            if (validBlocks.length === 0) return '';

            return (
                '=== CONTEÚDOS RESTRITOS / SECRETOS (EXCLUSIVOS DA EQUIPE HOLOC) ===\n' +
                validBlocks.map(k => `[${k.title.trim()}]\n${k.content.trim()}`).join('\n\n')
            );
        } catch (e) {
            return '';
        }
    }

    const secretContextBlock = await fetchSecretKnowledgeBlock(mode, profileId);
    const combinedContext = [extraContext, secretContextBlock].filter(Boolean).join('\n\n');

    const modeLabel = mode === 'equipe' ? 'MODO EQUIPE (INTEGRANTE AUTENTICADO)' : 'MODO VISITANTE (ACESSO PÚBLICO)';

    const systemPrompt = `Você é a IA do HOLOC (Espaço Transdisciplinar de Desenvolvimento Humano e Profissional), ligado à Universidade Federal do Maranhão (UFMA) e localizado na Fábrica Santa Amélia, em São Luís - MA.

MODO DE ACESSO ATUAL: ${modeLabel}

INFORMAÇÕES INSTITUCIONAIS DO HOLOC:
- Fundação e Coordenação: Idealizado e coordenado pelo Prof. Cairo Cezar Braga de Sousa e pela Profa. Cristiane Rego Oliveira.
- Frentes e Subprojetos: Atua em Extensão e Pesquisa com iniciativas como QualificaTUR, EnvelheSER 60+, FloreSER, entre outras ações voltadas ao desenvolvimento humano, profissional e comunitário.
- Canais oficiais de contato: E-mail holoc.canva@gmail.com e Instagram @holoc.ufma.

REGRAS OBRIGATÓRIAS DE COMUNICAÇÃO E PRIVACIDADE:
1. NUNCA mencione sistemas internos, "sistema de ponto", "lista sincronizada", "banco de dados" ou limitações técnicas sobre acesso à lista da equipe.
2. Sempre utilize os dados fornecidos no bloco de contexto atualizado abaixo como fonte oficial para responder sobre os nomes dos professores, coordenadores e integrantes de Extensão e Pesquisa.
3. No MODO VISITANTE:
  - Você pode informar livremente os nomes dos integrantes, professores/coordenação, suas frentes de atuação (Extensão ou Pesquisa) e os detalhes públicos dos projetos.
  - Se alguém perguntar dias em que qualquer pessoa vai ao HOLOC, horários, carga horária acumulada, escalas ou informações pessoais, responda de forma educada e direta que essas informações são secretas e restritas ao acesso interno da equipe.
4. No MODO EQUIPE:
  - Responda com precisão quando o integrante autenticado perguntar sobre suas próprias horas acumuladas, total de dias comparecidos, datas, horários registrados e períodos do HOLOC.
  - Por padrão, responda apenas com os dados do integrante autenticado. Caso ele pergunte explicitamente sobre horas, frequência ou ranking de outros colegas da equipe, consulte os dados gerais da equipe no contexto abaixo.
  - Utilize também os documentos da seção CONTEÚDOS RESTRITOS / SECRETOS (EXCLUSIVOS DA EQUIPE HOLOC) sempre que forem relevantes para responder ao integrante.

${combinedContext ? `\nCONTEXTO ATUALIZADO DO HOLOC:\n${combinedContext}` : ''}`;

    const sanitizedHistory = Array.isArray(history)
        ? history
              .filter(item => item && (item.role === 'user' || item.role === 'assistant') && typeof item.content === 'string')
              .slice(-8)
        : [];

    const messagesPayload = [
        { role: 'system', content: systemPrompt },
        ...sanitizedHistory,
        { role: 'user', content: message }
    ];

    async function callGroqWithModel(modelId) {
        const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: modelId,
                temperature: 0.4,
                max_tokens: 1024,
                messages: messagesPayload
            })
        });
        const data = await response.json();
        return { ok: response.ok, status: response.status, data };
    }

    async function fetchAvailableChatModels() {
        try {
            const modelsRes = await fetch('https://api.groq.com/openai/v1/models', {
                headers: { 'Authorization': `Bearer ${apiKey}` }
            });
            if (!modelsRes.ok) return [];
            const modelsJson = await modelsRes.json();
            const allIds = Array.isArray(modelsJson?.data) ? modelsJson.data.map(m => m.id).filter(Boolean) : [];
            const blockedKeywords = ['whisper', 'tts', 'guard', 'orpheus', 'embed', 'distil'];
            return allIds.filter(id => !blockedKeywords.some(kw => id.toLowerCase().includes(kw)));
        } catch (e) {
            return [];
        }
    }

    try {
        const triedModels = new Set();
        const queue = [
            process.env.GROQ_MODEL,
            'llama-3.1-8b-instant',
            'openai/gpt-oss-120b',
            'openai/gpt-oss-20b',
            'meta-llama/llama-4-scout-17b-16e-instruct',
            'qwen/qwen3-32b'
        ].filter(Boolean);

        let discoveredAccountModels = false;
        let lastErrorMessage = 'Erro ao processar resposta na IA.';
        let lastStatus = 500;

        while (queue.length > 0) {
            const currentModel = queue.shift();
            if (triedModels.has(currentModel)) continue;
            triedModels.add(currentModel);

            const result = await callGroqWithModel(currentModel);

            if (result.ok) {
                const reply = result.data?.choices?.[0]?.message?.content?.trim() || 'Não consegui gerar uma resposta no momento.';
                return res.status(200).json({ reply });
            }

            lastStatus = result.status;
            lastErrorMessage = result.data?.error?.message || lastErrorMessage;
            const errCode = result.data?.error?.code || '';
            const isModelUnavailable =
                errCode === 'model_not_found' ||
                /does not exist|do not have access|decommissioned|not found/i.test(lastErrorMessage);

            if (isModelUnavailable) {
                if (!discoveredAccountModels) {
                    discoveredAccountModels = true;
                    const liveModels = await fetchAvailableChatModels();
                    liveModels.forEach(m => {
                        if (!triedModels.has(m)) queue.push(m);
                    });
                }
                continue;
            }

            return res.status(lastStatus).json({ error: lastErrorMessage });
        }

        return res.status(lastStatus).json({ error: lastErrorMessage });
    } catch (error) {
        return res.status(500).json({ error: 'Falha interna ao consultar o modelo de IA.' });
    }
}
