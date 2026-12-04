import { holocContext } from './dados.js';

export default async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Método não permitido' });
    }

    const { message, mode = 'visitante' } = req.body || {};
    const GROQ_API_KEY = process.env.GROQ_API_KEY;

    if (!GROQ_API_KEY) {
        return res.status(500).json({ error: 'Chave GROQ_API_KEY não configurada na Vercel.' });
    }

    const agora = new Date();
    const dataAtual = agora.toLocaleDateString('pt-BR', {
        timeZone: 'America/Fortaleza',
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });

    const isEquipe = mode === 'equipe';

    const instrucaoModo = isEquipe
        ? `MODO EQUIPE (CONSULTOR CRIATIVO ATIVO): O usuário faz parte da equipe do HOLOC e busca ideias, planejamentos, dinâmicas, oficinas ou ações de extensão. Use toda a sua criatividade e conhecimento sobre extensão universitária, metodologias ativas, economia criativa, hospitalidade e ODS da ONU. Cruze os subprojetos do HOLOC e adapte as ideias à estrutura da Fábrica Santa Amélia e ao contexto de São Luís (MA). Estruture as sugestões com: Nome da Ação, Objetivo, Subprojetos Integrados e Passo a Passo Prático.`
        : `MODO VISITANTE (ATENDIMENTO INSTITUCIONAL): Seja claro, acolhedor e objetivo, usando listas verticais quando listar múltiplos itens. Baseie-se estritamente nos dados oficiais do HOLOC para fatos, nomes, endereços e subprojetos. Se o usuário pedir ideias ou sugestões criativas mesmo neste modo, você pode ajudar com criatividade mantendo o respeito às informações oficiais. Para dúvidas factuais fora do escopo, oriente o contato via holoc.canva@gmail.com ou Instagram @holoc.ufma.`;

    // Modelos configurados na sua conta + descoberta automática dos modelos liberados na chave
    let modelsToTry = ["groq/compound-mini", "groq/compound", "qwen/qwen3.8-27b"];

    try {
        const modelsRes = await fetch('https://api.groq.com/openai/v1/models', {
            headers: { 'Authorization': `Bearer ${GROQ_API_KEY}` }
        });
        if (modelsRes.ok) {
            const modelsJson = await modelsRes.json();
            const availableIds = (modelsJson.data || [])
                .map(m => m.id)
                .filter(id => !id.includes('whisper') && !id.includes('tts') && !id.includes('guard'));

            modelsToTry = [...new Set([...modelsToTry, ...availableIds])];
        }
    } catch (e) {
        // Segue com a lista padrão caso a consulta de modelos falhe
    }

    let responseData = null;
    let success = false;
    let lastError = 'Não foi possível conectar aos modelos da Groq no momento.';

    for (let modelName of modelsToTry) {
        try {
            const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${GROQ_API_KEY}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    model: modelName,
                    max_tokens: 2048,
                    temperature: isEquipe ? 0.85 : 0.35,
                    messages: [
                        {
                            role: "system",
                            content: `Data atual do sistema: ${dataAtual}.\n\n${holocContext}\n\n${instrucaoModo}`
                        },
                        { role: "user", content: message }
                    ]
                })
            });

            const data = await response.json();
            if (response.ok) {
                responseData = data;
                success = true;
                break;
            } else {
                lastError = `(${modelName}) ${data?.error?.message || `Erro HTTP ${response.status}`}`;
            }
        } catch (e) {
            lastError = e.message;
        }
    }

    if (success && responseData) {
        let reply = responseData.choices?.[0]?.message?.content || "Desculpe, ocorreu um erro ao gerar a resposta.";
        reply = reply.replace(/<think>[\s\S]*?<\/think>\s*/g, '').trim();
        return res.status(200).json({ reply });
    } else {
        return res.status(500).json({ error: lastError });
    }
}