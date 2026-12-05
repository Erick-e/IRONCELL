// Motor automático de teléfonos compatibles para Micas y Fundas basado en el nombre del producto

interface CompatibilityRule {
  patterns: RegExp[];
  micasSencilla: string[];
  micasCompleta: string[];
  fundas: string[];
}

function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9+]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const RULES: CompatibilityRule[] = [
  {
    patterns: [/\ba21s\b/, /\ba21\b/],
    micasSencilla: [
      'Samsung Galaxy A21s', 'Samsung Galaxy A21', 'Samsung Galaxy A23',
      'Samsung Galaxy A12', 'Samsung Galaxy A02', 'Samsung Galaxy A03', 'Samsung Galaxy A04',
      'Oppo A53', 'Oppo A54', 'Oppo A55', 'Oppo A57', 'Oppo A76',
      'Realme C11', 'Realme C12', 'Realme C15', 'Realme C20', 'Realme C21', 'Realme C25', 'Realme C30', 'Realme C31',
      'Redmi 9', 'Redmi 10', 'Redmi 10A', 'Redmi 10C',
      'Poco M2', 'Poco M3', 'Poco M4',
      'Moto G10', 'Moto G20', 'Moto G30', 'Moto E7', 'Moto E7 Power',
    ],
    micasCompleta: [
      'Samsung Galaxy A21s', 'Samsung Galaxy A21',
      'Oppo A53', 'Oppo A54', 'Oppo A55', 'Oppo A76',
    ],
    fundas: ['Samsung Galaxy A21s'],
  },
  {
    patterns: [/\ba03\s*core\b/, /\ba04\s*core\b/, /\ba03s?\b/, /\ba04[es]?\b/],
    micasSencilla: [
      'Samsung Galaxy A03 Core', 'Samsung Galaxy A04 Core', 'Samsung Galaxy A03', 'Samsung Galaxy A03s',
      'Samsung Galaxy A04', 'Samsung Galaxy A04e', 'Samsung Galaxy A04s',
      'Samsung Galaxy A02', 'Samsung Galaxy A02s', 'Samsung Galaxy A12', 'Samsung Galaxy M12',
    ],
    micasCompleta: [
      'Samsung Galaxy A03 Core', 'Samsung Galaxy A04 Core', 'Samsung Galaxy A03', 'Samsung Galaxy A03s',
      'Samsung Galaxy A04', 'Samsung Galaxy A04e', 'Samsung Galaxy A04s',
    ],
    fundas: ['Samsung Galaxy A03 Core', 'Samsung Galaxy A04 Core'],
  },
  {
    patterns: [/\ba20\b/, /\ba30\b/, /\bm10s\b/],
    micasSencilla: ['Samsung Galaxy A20', 'Samsung Galaxy A30', 'Samsung Galaxy A50', 'Samsung Galaxy A30s', 'Samsung Galaxy M10s'],
    micasCompleta: ['Samsung Galaxy A20', 'Samsung Galaxy A30', 'Samsung Galaxy A50', 'Samsung Galaxy M10s'],
    fundas: ['Samsung Galaxy A20', 'Samsung Galaxy A30', 'Samsung Galaxy M10s'],
  },
  {
    patterns: [/\ba20s\b/],
    micasSencilla: ['Samsung Galaxy A20s', 'Samsung Galaxy A21s', 'Samsung Galaxy A11'],
    micasCompleta: ['Samsung Galaxy A20s'],
    fundas: ['Samsung Galaxy A20s'],
  },
  {
    patterns: [/\ba11\b/, /\bm11\b/],
    micasSencilla: ['Samsung Galaxy A11', 'Samsung Galaxy M11'],
    micasCompleta: ['Samsung Galaxy A11', 'Samsung Galaxy M11'],
    fundas: ['Samsung Galaxy A11'],
  },
  {
    patterns: [/\ba51\b/],
    micasSencilla: ['Samsung Galaxy A51 4G', 'Samsung Galaxy A52', 'Samsung Galaxy A53'],
    micasCompleta: ['Samsung Galaxy A51 4G'],
    fundas: ['Samsung Galaxy A51 4G'],
  },
  {
    patterns: [/\ba05\b/],
    micasSencilla: ['Samsung Galaxy A05', 'Samsung Galaxy A05s'],
    micasCompleta: ['Samsung Galaxy A05'],
    fundas: ['Samsung Galaxy A05'],
  },
  {
    patterns: [/\ba16\b/],
    micasSencilla: ['Samsung Galaxy A16', 'Samsung Galaxy A15', 'Samsung Galaxy A25', 'Samsung Galaxy A26'],
    micasCompleta: ['Samsung Galaxy A16'],
    fundas: ['Samsung Galaxy A16'],
  },
  {
    patterns: [/\ba24\b/, /\ba25\b/, /\ba26\b/],
    micasSencilla: ['Samsung Galaxy A24', 'Samsung Galaxy A25', 'Samsung Galaxy A26', 'Samsung Galaxy A15', 'Samsung Galaxy A16'],
    micasCompleta: ['Samsung Galaxy A24', 'Samsung Galaxy A25', 'Samsung Galaxy A26'],
    fundas: [],
  },
  {
    patterns: [/\bspark\s*go\s*1\b/, /\bspark\s*30c\b/, /\bpop\s*9\b/, /\bsmar?t\s*9\b/],
    micasSencilla: ['Tecno Spark Go 1', 'Tecno Spark 30C', 'Tecno Pop 9', 'Infinix Smart 9'],
    micasCompleta: ['Tecno Spark Go 1', 'Tecno Spark 30C', 'Tecno Pop 9', 'Infinix Smart 9'],
    fundas: ['Infinix Smart 9', 'Tecno Spark Go 1', 'Tecno Pop 9'],
  },
  {
    patterns: [/\bspark\s*(go\s*)?2024\b/, /\bspark\s*20c?\b/, /\bpop\s*8\b/, /\bsmar?t\s*8\b/, /\bhot\s*40i\b/, /\bp55\b/],
    micasSencilla: [
      'Tecno Spark Go 2024', 'Tecno Spark 20', 'Tecno Spark 20C',
      'Tecno Pop 8', 'Infinix Smart 8', 'Infinix Smart 8 Pro', 'Infinix Hot 40i', 'Itel P55 4G',
    ],
    micasCompleta: [
      'Tecno Spark Go 2024', 'Tecno Spark 20', 'Tecno Spark 20C',
      'Tecno Pop 8', 'Infinix Smart 8', 'Infinix Smart 8 Pro', 'Infinix Hot 40i',
    ],
    fundas: [
      'Tecno Spark Go 2024', 'Tecno Spark 20', 'Tecno Spark 20C',
      'Tecno Pop 8', 'Itel P55 4G', 'Infinix Smart 8', 'Infinix Smart 8 Pro', 'Infinix Hot 40i',
    ],
  },
  {
    patterns: [/\bspark\s*10\s*pro\b/, /\b20\s*pro\b/, /\b40\s*pro\b/, /\bnote\s*30\b/],
    micasSencilla: [
      'Tecno Spark 10 Pro', 'Tecno Spark 20 Pro', 'Tecno Spark 40 Pro',
      'Infinix Note 30', 'Infinix Note 30 5G', 'Infinix Hot 30',
    ],
    micasCompleta: ['Tecno Spark 10 Pro', 'Tecno Spark 20 Pro', 'Tecno Spark 40 Pro', 'Infinix Note 30'],
    fundas: [],
  },
  {
    patterns: [/\bcamon\s*16\b/, /\bcamon\s*17\b/],
    micasSencilla: ['Tecno Camon 16', 'Tecno Camon 17', 'Tecno Camon 17 Pro', 'Tecno Spark 6', 'Infinix Note 7'],
    micasCompleta: ['Tecno Camon 16', 'Tecno Camon 17', 'Tecno Camon 17 Pro'],
    fundas: [],
  },
  {
    patterns: [/\bredmi\s*a1\b/, /\bredmi\s*a2\b/, /\bpoco\s*c50\b/],
    micasSencilla: ['Xiaomi Redmi A1', 'Xiaomi Redmi A2', 'Poco C50', 'Xiaomi Redmi A1+', 'Xiaomi Redmi A2+'],
    micasCompleta: ['Xiaomi Redmi A1', 'Xiaomi Redmi A2', 'Poco C50'],
    fundas: ['Xiaomi Redmi A1', 'Xiaomi Redmi A2', 'Poco C50'],
  },
  {
    patterns: [/\bnote\s*13\s*pro\s*4g\b/, /\bpoco\s*m6\s*pro\b/],
    micasSencilla: ['Xiaomi Redmi Note 13 Pro 4G', 'Poco M6 Pro 4G', 'Xiaomi Redmi Note 13 4G'],
    micasCompleta: ['Xiaomi Redmi Note 13 Pro 4G', 'Poco M6 Pro 4G'],
    fundas: ['Xiaomi Redmi Note 13 Pro 4G', 'Poco M6 Pro 4G'],
  },
  {
    patterns: [/\bnote\s*12\s*5g\b/, /\bpoco\s*x5\b/],
    micasSencilla: ['Xiaomi Redmi Note 12 5G', 'Poco X5 5G', 'Xiaomi Redmi Note 12 4G'],
    micasCompleta: ['Xiaomi Redmi Note 12 5G', 'Poco X5 5G'],
    fundas: ['Xiaomi Redmi Note 12 5G', 'Poco X5 5G'],
  },
  {
    patterns: [/\bnote\s*10s\b/, /\bnote\s*10\s*4g\b/],
    micasSencilla: ['Xiaomi Redmi Note 10S', 'Xiaomi Redmi Note 10 4G', 'Poco M5s'],
    micasCompleta: ['Xiaomi Redmi Note 10S', 'Xiaomi Redmi Note 10 4G', 'Poco M5s'],
    fundas: ['Xiaomi Redmi Note 10S', 'Xiaomi Redmi Note 10 4G'],
  },
  {
    patterns: [/\bx50\b/, /\bx9b\b/, /\bmagic\s*6\s*lite\b/],
    micasSencilla: ['Honor X50 5G', 'Honor X9b 5G', 'Honor Magic 6 Lite'],
    micasCompleta: ['Honor X50 5G', 'Honor X9b 5G', 'Honor Magic 6 Lite'],
    fundas: ['Honor X50 5G', 'Honor X9b 5G', 'Honor Magic 6 Lite'],
  },
  {
    patterns: [/\b(ip|iphone)\s*x\b/, /\b(ip|iphone)\s*xs\b(?!\s*max)/],
    micasSencilla: ['iPhone X', 'iPhone XS', 'iPhone 11 Pro'],
    micasCompleta: ['iPhone X', 'iPhone XS', 'iPhone 11 Pro'],
    fundas: ['iPhone X', 'iPhone XS'],
  },
  {
    patterns: [/\b(ip|iphone)\s*(xr|11)\b(?!\s*pro)/],
    micasSencilla: ['iPhone XR', 'iPhone 11'],
    micasCompleta: ['iPhone XR', 'iPhone 11'],
    fundas: [],
  },
  {
    patterns: [/\b(ip|iphone)\s*12(\s*\/\s*12)?\s*pro\b/, /\b(ip|iphone)\s*12\b(?!\s*(pro\s*max|mini))/],
    micasSencilla: ['iPhone 12', 'iPhone 12 Pro'],
    micasCompleta: ['iPhone 12', 'iPhone 12 Pro'],
    fundas: ['iPhone 12', 'iPhone 12 Pro'],
  },
  {
    patterns: [/\b(ip|iphone)\s*14\b(?!\s*(pro|plus|\+))/, /\b(ip|iphone)\s*13\b(?!\s*(pro\s*max|mini))/],
    micasSencilla: ['iPhone 13', 'iPhone 13 Pro', 'iPhone 14'],
    micasCompleta: ['iPhone 13', 'iPhone 13 Pro', 'iPhone 14'],
    fundas: [],
  },
  {
    patterns: [/\b(ip|iphone)\s*13\s*pro\s*max\b/, /\b(ip|iphone)\s*14\s*(plus|\+)\b/],
    micasSencilla: ['iPhone 13 Pro Max', 'iPhone 14 Plus'],
    micasCompleta: ['iPhone 13 Pro Max', 'iPhone 14 Plus'],
    fundas: [],
  },
];

const NOISE_WORDS = new Set(['MICA', 'SENCILLA', 'COMPLETA', 'OSCURA', 'CASE', 'TRANSP', 'ACRIGEL', 'AA', 'AAA', 'H']);
const PREFIX_MAP: Record<string, string> = {
  SAM: 'Samsung Galaxy',
  INF: 'Infinix',
  TEC: 'Tecno',
  IP: 'iPhone',
  SMAR: 'Smart',
};

function extractFallbackFromName(rawName: string): string[] {
  const models: string[] = [];
  for (const part of rawName.split('/')) {
    const tokens = part
      .trim()
      .split(/\s+/)
      .filter((t) => t && !NOISE_WORDS.has(t.toUpperCase()));
    if (tokens.length === 0) continue;
    const pretty = tokens.map((t) => {
      const upper = t.toUpperCase();
      if (PREFIX_MAP[upper]) return PREFIX_MAP[upper];
      return t.length > 2 && t === upper ? t.charAt(0) + t.slice(1).toLowerCase() : t;
    });
    const candidate = pretty.join(' ').trim();
    if (candidate && !models.includes(candidate)) {
      models.push(candidate);
    }
  }
  return models;
}

export function detectCompatibleModels(nombre: string, categoria: string): string[] {
  if (categoria !== 'Micas' && categoria !== 'Fundas') return [];
  const norm = normalizeText(nombre);
  if (!norm) return [];

  const isSencilla = norm.includes('sencilla') || norm.includes('transparente') || norm.includes('clara');
  const matched: string[] = [];

  for (const rule of RULES) {
    if (rule.patterns.some((pat) => pat.test(norm))) {
      const list =
        categoria === 'Micas'
          ? isSencilla
            ? rule.micasSencilla
            : rule.micasCompleta
          : rule.fundas;
      for (const item of list) {
        if (!matched.includes(item)) matched.push(item);
      }
    }
  }

  if (matched.length === 0) {
    return extractFallbackFromName(nombre);
  }
  return matched;
}

const KNOWN_BRANDS = [
  'Samsung', 'Xiaomi', 'Redmi', 'Poco', 'Motorola', 'Moto',
  'Tecno', 'Infinix', 'Honor', 'Oppo', 'Realme', 'iPhone',
];

export async function detectCompatibleModelsOnline(
  nombre: string,
  categoria: string,
): Promise<string[]> {
  const base = detectCompatibleModels(nombre, categoria);
  const models = [...base];
  const queryBase = extractFallbackFromName(nombre).join(' ').trim();
  if (!queryBase) return models;

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4000);
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(
      `${queryBase} compatible models`,
    )}&format=json&no_html=1`;
    const resp = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);

    if (resp.ok) {
      const data = (await resp.json()) as { RelatedTopics?: Array<{ Text?: string }> };
      const topics = Array.isArray(data.RelatedTopics) ? data.RelatedTopics : [];
      for (const item of topics.slice(0, 8)) {
        const txt = String(item?.Text ?? '');
        for (const brand of KNOWN_BRANDS) {
          const regex = new RegExp(`\\b${brand}\\s+[A-Za-z0-9+]+(?:\\s+[A-Za-z0-9+]+)?`, 'g');
          const hits = txt.match(regex) ?? [];
          for (const hit of hits) {
            const clean = hit.trim();
            if (clean.length <= 32 && !models.includes(clean)) {
              models.push(clean);
            }
          }
        }
      }
    }
  } catch {
    // Fallback silencioso a reglas locales
  }

  return models;
}
