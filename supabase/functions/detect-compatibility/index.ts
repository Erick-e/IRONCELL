const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function parseModels(rawText: string): string[] {
  if (!rawText) return [];
  const cleaned = rawText.replace(/```[a-zA-Z]*\n?|```/g, '').trim();
  const parts = cleaned.split(/[,;\n]+/);
  const result: string[] = [];
  const seen = new Set<string>();

  for (const part of parts) {
    const item = part
      .replace(/^[\s\-*•\d.)]+/, '')
      .replace(/^[."']+|[."']+$/g, '')
      .trim();
    if (!item || item.length < 3 || item.length > 45 || item.split(/\s+/).length > 6) {
      continue;
    }
    const low = item.toLowerCase();
    if (['compatible', 'lista', 'modelos', 'ninguno', 'ejemplo', 'nota:'].some((b) => low.includes(b))) {
      continue;
    }
    if (!seen.has(low)) {
      seen.add(low);
      result.push(item);
    }
    if (result.length >= 35) break;
  }
  return result;
}

function extractInteractionText(data: Record<string, unknown>): string {
  if (typeof data.output_text === 'string' && data.output_text.trim()) {
    return data.output_text;
  }
  const steps = Array.isArray(data.steps) ? data.steps : [];
  let text = '';
  for (const step of steps) {
    if (step && typeof step === 'object' && (step as { type?: string }).type === 'model_output') {
      const content = Array.isArray((step as { content?: unknown[] }).content)
        ? (step as { content: unknown[] }).content
        : [];
      for (const block of content) {
        if (block && typeof block === 'object' && (block as { type?: string }).type === 'text') {
          text += String((block as { text?: string }).text ?? '');
        }
      }
    }
  }
  return text;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const apiKey = (Deno.env.get('GEMINI_API_KEY') ?? '').trim();
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: 'GEMINI_API_KEY no configurada en Supabase Secrets', models: [] }),
        { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const body = (await req.json()) as { nombre?: string; categoria?: string };
    const nombre = String(body?.nombre ?? '').trim();
    const categoria = String(body?.categoria ?? '').trim();
    if (!nombre || (categoria !== 'Micas' && categoria !== 'Fundas')) {
      return new Response(
        JSON.stringify({ models: [] }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const tipoAccesorio =
      categoria === 'Micas'
        ? 'mica de vidrio templado / protector de pantalla'
        : 'funda / carcasa (case)';

    const prompt =
      `Eres un experto técnico en refacciones y accesorios de celulares en México/LATAM.\n` +
      `Producto del inventario: '${nombre}' (Categoría: ${categoria} -> ${tipoAccesorio}).\n` +
      `Investiga con Google Search y responde ÚNICAMENTE con los modelos de celulares ` +
      `físicamente compatibles con este accesorio (si es mica: misma medida de pantalla, ` +
      `bordes y posición de cámara/notch; si es funda: mismo chasis, botones y módulo de cámaras).\n` +
      `Incluye el modelo principal con su marca completa (ej. 'Xiaomi Redmi A5 4G') y otros modelos ` +
      `compatibles reales (ej. 'Xiaomi Redmi 14C, Poco C71').\n` +
      `FORMATO OBLIGATORIO: solo nombres separados por comas en una sola línea, sin viñetas, ` +
      `sin explicaciones ni texto adicional.`;

    const resp = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: {
        'x-goog-api-key': apiKey,
        'Content-Type': 'application/json',
        'Api-Revision': '2026-05-20',
      },
      body: JSON.stringify({
        model: 'gemini-4-hydrogen',
        input: prompt,
        tools: [{ type: 'google_search' }],
        store: false,
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      return new Response(
        JSON.stringify({ error: `Gemini HTTP ${resp.status}`, detail: errText.slice(0, 200), models: [] }),
        { status: resp.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const data = (await resp.json()) as Record<string, unknown>;
    const rawText = extractInteractionText(data);
    const models = parseModels(rawText);

    return new Response(
      JSON.stringify({ models }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: String(err), models: [] }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
