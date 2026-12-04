export default async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Método não permitido.' });
    }

    const { message, mode = 'visitante', history = [], extraContext = '' } = req.body || {};

    if (!message || typeof message !== 'string') {
        return res.status(400).json({ error: 'Mensagem inválida.' });
    }

    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
        return res.status(500).json({ error: 'Chave da API não configurada no servidor.' });
    }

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
   - Responda com precisão quando o integrante autenticado perguntar sobre suas próprias horas acumuladas, total de dias comparecidos, datas e horários registrados.
   - Se o integrante perguntar sobre as horas, dias de comparecimento ou dados pessoais de outro colega, informe que os registros individuais são secretos e visíveis apenas no perfil de cada integrante.

${extraContext ? `\nCONTEXTO ATUALIZADO DO HOLOC:\n${extraContext}` : ''}`;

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
