import type { ClipGroup, ClipItem, ExtensionSettings } from './types';

interface BuiltinAiSession {
  prompt: (input: string) => Promise<string>;
  destroy?: () => void;
}

interface BuiltinAiFactory {
  create: (opts?: { systemPrompt?: string }) => Promise<BuiltinAiSession>;
}

export async function runAiCompletion(
  systemPrompt: string,
  userPrompt: string,
  settings: ExtensionSettings
): Promise<string> {
  if (settings.aiProvider === 'chrome-builtin') {
    const g = globalThis as unknown as {
      LanguageModel?: BuiltinAiFactory;
      ai?: { languageModel?: BuiltinAiFactory };
    };
    const factory = g.LanguageModel || g.ai?.languageModel;
    if (!factory?.create) {
      throw new Error('当前浏览器未开启 Chrome 内置 Prompt API，请改用 OpenAI 兼容或 Gemini 接口');
    }
    const session = await factory.create({ systemPrompt });
    try {
      const out = await session.prompt(userPrompt);
      return out.trim();
    } finally {
      session.destroy?.();
    }
  }

  if (settings.aiProvider === 'gemini') {
    const apiKey = settings.aiApiKey.trim();
    if (!apiKey) throw new Error('请先在设置中填写 Gemini API Key');
    const model = (settings.aiModel || 'gemini-2.5-flash').trim();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ parts: [{ text: userPrompt }] }],
      }),
    });
    if (!resp.ok) {
      throw new Error(`Gemini API 请求失败（HTTP ${resp.status}）`);
    }
    const data = (await resp.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) throw new Error('Gemini API 返回内容为空');
    return text;
  }

  // OpenAI-compatible (OpenAI, DeepSeek, Qwen, local Ollama, OpenRouter, etc.)
  const baseUrl = (settings.aiBaseUrl || '').trim().replace(/\/+$/, '');
  if (!baseUrl) {
    throw new Error('请先在设置中填写 AI 接口 Base URL（如 https://api.openai.com/v1 或 http://localhost:11434/v1）');
  }
  const isLocalHost = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/i.test(baseUrl);
  if (!settings.aiApiKey.trim() && !isLocalHost) {
    throw new Error('请先在设置中填写 AI API Key（本地 Ollama 无需填写）');
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (settings.aiApiKey.trim()) {
    headers['Authorization'] = `Bearer ${settings.aiApiKey.trim()}`;
  }

  const resp = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: (settings.aiModel || 'gpt-4o-mini').trim(),
      temperature: 0.3,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });
  if (!resp.ok) {
    throw new Error(`AI 接口请求失败（HTTP ${resp.status}）`);
  }
  const data = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error('AI 接口返回内容为空');
  return content;
}

export async function translateTextWithAi(
  text: string,
  settings: ExtensionSettings
): Promise<string> {
  const targetLang = settings.aiTargetLang?.trim() || '简体中文';
  const snippet = text.trim().slice(0, 4000);
  const systemPrompt = `你是一位精准流畅的技术与文章翻译助手。请将用户输入准确翻译为${targetLang}，仅输出译文本身，不要添加任何多余解释。`;
  return runAiCompletion(systemPrompt, snippet, settings);
}

export async function summarizeAndTagClipWithAi(
  clip: ClipItem,
  groups: ClipGroup[],
  settings: ExtensionSettings
): Promise<{
  summary: string;
  suggestedGroupId?: string;
  suggestedTags: string[];
}> {
  const groupNames = groups.map((g) => g.name);
  const systemPrompt =
    '你是一个知识管理助手。请根据用户提供的网页摘录内容，提炼 1~3 句简明核心摘要，推荐 2~3 个简短中文或英文标签，并从候选分组中选出最匹配的一个分组名称。必须严格返回合法 JSON：{"summary":"...","suggestedGroup":"...","suggestedTags":["标签1","标签2"]}，不要输出 Markdown 代码块之外的任何额外文字。';

  const bodyExcerpt = (clip.contentPlain || clip.contentMarkdown).slice(0, 6000);
  const userPrompt = [
    `标题：${clip.title || clip.sourceTitle}`,
    `候选分组：[${groupNames.join(', ')}]`,
    `正文内容：\n${bodyExcerpt}`,
  ].join('\n\n');

  const raw = await runAiCompletion(systemPrompt, userPrompt, settings);
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return { summary: raw.slice(0, 400), suggestedTags: [] };
  }

  try {
    const parsed = JSON.parse(jsonMatch[0]) as {
      summary?: string;
      suggestedGroup?: string;
      suggestedTags?: string[];
    };
    const matchedGroup = parsed.suggestedGroup
      ? groups.find(
          (g) => g.name.trim().toLowerCase() === parsed.suggestedGroup!.trim().toLowerCase()
        )
      : undefined;

    return {
      summary: (parsed.summary || '').trim(),
      suggestedGroupId: matchedGroup?.id,
      suggestedTags: Array.isArray(parsed.suggestedTags)
        ? parsed.suggestedTags
            .map((t) => String(t).replace(/^#+/, '').trim())
            .filter(Boolean)
            .slice(0, 4)
        : [],
    };
  } catch {
    return { summary: raw.slice(0, 400), suggestedTags: [] };
  }
}
