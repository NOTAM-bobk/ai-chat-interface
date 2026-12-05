/**
 * A tiny syntax tokenizer for chat code blocks.
 *
 * It is deliberately not a full parser: it recognises the shapes that make a
 * snippet readable (comments, strings, numbers, keywords, calls, tags, CSS
 * declarations) for js/ts, json, bash, html, css and python. Tokens are plain
 * data, so the renderer never needs `dangerouslySetInnerHTML`, and the bundle
 * cost is a couple of kilobytes instead of an all-languages grammar package.
 */

export type TokenType =
  | "plain"
  | "keyword"
  | "string"
  | "number"
  | "comment"
  | "function"
  | "property"
  | "tag"
  | "operator"
  | "punct";

export interface Token {
  text: string;
  type: TokenType;
}

interface Rule {
  type: TokenType;
  re: RegExp;
}

const at = (source: string): RegExp => new RegExp(source, "y");

const JS_KEYWORDS =
  "const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|class|extends|new|import|export|from|as|default|async|await|try|catch|finally|throw|typeof|instanceof|in|of|this|super|void|null|undefined|true|false|yield|delete|interface|type|enum|implements|readonly|public|private|protected|static|declare|namespace|satisfies|keyof|abstract|override";

const JS_RULES: Rule[] = [
  { type: "comment", re: at("//[^\\n]*|/\\*[\\s\\S]*?\\*/") },
  {
    type: "string",
    re: at('"(?:\\\\.|[^"\\\\\\n])*"|\'(?:\\\\.|[^\'\\\\\\n])*\'|`(?:\\\\.|[^`\\\\])*`'),
  },
  { type: "number", re: at("\\b(?:0[xX][\\da-fA-F]+|\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?n?)\\b") },
  { type: "keyword", re: at(`\\b(?:${JS_KEYWORDS})\\b`) },
  { type: "function", re: at("[A-Za-z_$][\\w$]*(?=\\s*\\()") },
  { type: "punct", re: at("[{}[\\]();,.:?]") },
  { type: "operator", re: at("[+\\-*/%<>=!&|^~]+") },
];

const JSON_RULES: Rule[] = [
  { type: "property", re: at('"(?:\\\\.|[^"\\\\])*"(?=\\s*:)') },
  { type: "string", re: at('"(?:\\\\.|[^"\\\\])*"') },
  { type: "number", re: at("-?\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?") },
  { type: "keyword", re: at("\\b(?:true|false|null)\\b") },
  { type: "punct", re: at("[{}[\\],:]") },
];

const BASH_RULES: Rule[] = [
  { type: "comment", re: at("#[^\\n]*") },
  { type: "string", re: at('"(?:\\\\.|[^"\\\\])*"|\'[^\']*\'') },
  { type: "property", re: at("\\$\\{[^}]*\\}|\\$[A-Za-z_]\\w*|\\$[0-9@*#?$!-]") },
  {
    type: "keyword",
    re: at(
      "\\b(?:if|then|else|elif|fi|for|while|until|do|done|case|esac|function|in|return|export|local|readonly|source|alias|echo|cd|set|unset|shift|exit|test)\\b",
    ),
  },
  { type: "number", re: at("\\b\\d+\\b") },
  { type: "operator", re: at("[|&;<>]+") },
  { type: "punct", re: at("[(){}\\[\\]]") },
];

const PY_KEYWORDS =
  "def|class|return|if|elif|else|for|while|in|not|and|or|is|None|True|False|import|from|as|with|try|except|finally|raise|pass|break|continue|lambda|yield|global|nonlocal|assert|async|await|del|self|match|case";

const PY_RULES: Rule[] = [
  { type: "comment", re: at("#[^\\n]*") },
  {
    type: "string",
    re: at('"""[\\s\\S]*?"""|\'\'\'[\\s\\S]*?\'\'\'|"(?:\\\\.|[^"\\\\\\n])*"|\'(?:\\\\.|[^\'\\\\\\n])*\''),
  },
  { type: "function", re: at("@[\\w.]+") },
  { type: "number", re: at("\\b\\d+(?:\\.\\d+)?\\b") },
  { type: "keyword", re: at(`\\b(?:${PY_KEYWORDS})\\b`) },
  { type: "function", re: at("[A-Za-z_]\\w*(?=\\s*\\()") },
  { type: "punct", re: at("[(){}\\[\\],.:]") },
  { type: "operator", re: at("[+\\-*/%=<>!&|^~]+") },
];

const HTML_RULES: Rule[] = [
  { type: "comment", re: at("<!--[\\s\\S]*?-->") },
  { type: "tag", re: at("</?[A-Za-z][\\w:-]*") },
  { type: "property", re: at("[A-Za-z_:][\\w:.-]*(?=\\s*=)") },
  { type: "string", re: at('"[^"]*"|\'[^\']*\'') },
  { type: "punct", re: at("[<>/=]") },
];

const CSS_COMMENT: Rule = { type: "comment", re: at("/\\*[\\s\\S]*?\\*/") };
const CSS_SELECTOR: Rule[] = [
  CSS_COMMENT,
  { type: "keyword", re: at("@[\\w-]+") },
  { type: "function", re: at("#[\\w-]+|\\.[\\w-]+|:{1,2}[\\w-]+|\\[[^\\]]*\\]") },
  { type: "punct", re: at("[{}();:,>+~*]") },
];
const CSS_BODY: Rule[] = [
  CSS_COMMENT,
  { type: "string", re: at('"[^"]*"|\'[^\']*\'') },
  { type: "property", re: at("[-A-Za-z]+(?=\\s*:)") },
  {
    type: "number",
    re: at("#[0-9a-fA-F]{3,8}|\\b\\d+(?:\\.\\d+)?(?:px|rem|em|%|vh|vw|s|ms|fr|deg|ch|ex)?\\b"),
  },
  { type: "function", re: at("[A-Za-z-]+(?=\\()") },
  { type: "keyword", re: at("!important|inherit|initial|unset|none|auto|transparent") },
  { type: "punct", re: at("[{};:,()]") },
];

const FAMILIES: Record<string, Rule[]> = {
  javascript: JS_RULES,
  typescript: JS_RULES,
  json: JSON_RULES,
  bash: BASH_RULES,
  python: PY_RULES,
  markup: HTML_RULES,
};

const ALIASES: Record<string, keyof typeof FAMILIES> = {
  js: "javascript",
  jsx: "javascript",
  javascript: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  node: "javascript",
  ts: "typescript",
  tsx: "typescript",
  typescript: "typescript",
  json: "json",
  jsonc: "json",
  json5: "json",
  bash: "bash",
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  console: "bash",
  terminal: "bash",
  py: "python",
  python: "python",
  python3: "python",
  markup: "markup",
  html: "markup",
  htm: "markup",
  xml: "markup",
  svg: "markup",
  vue: "markup",
};

const LABELS: Record<string, string> = {
  javascript: "JavaScript",
  js: "JavaScript",
  jsx: "JSX",
  ts: "TypeScript",
  tsx: "TSX",
  typescript: "TypeScript",
  json: "JSON",
  jsonc: "JSON",
  bash: "Bash",
  sh: "Shell",
  shell: "Shell",
  zsh: "Zsh",
  py: "Python",
  python: "Python",
  html: "HTML",
  htm: "HTML",
  markup: "HTML",
  xml: "XML",
  svg: "SVG",
  css: "CSS",
  scss: "SCSS",
  less: "LESS",
};

/** The grammar family used for a fence label, or null when we leave it plain. */
export function grammarFor(lang: string): string | null {
  const key = lang.trim().toLowerCase();
  if (!key) return null;
  if (key === "css" || key === "scss" || key === "less") return "css";
  return ALIASES[key] ?? null;
}

export function languageLabel(lang: string): string {
  const key = lang.trim().toLowerCase();
  if (!key) return "Code";
  return LABELS[key] ?? key.slice(0, 24);
}

function scan(code: string, rules: Rule[]): Token[] {
  const tokens: Token[] = [];
  let plain = "";
  let index = 0;

  const flush = () => {
    if (plain) {
      tokens.push({ text: plain, type: "plain" });
      plain = "";
    }
  };

  while (index < code.length) {
    let matched = false;
    for (const rule of rules) {
      rule.re.lastIndex = index;
      const match = rule.re.exec(code);
      if (match && match[0].length > 0) {
        flush();
        tokens.push({ text: match[0], type: rule.type });
        index += match[0].length;
        matched = true;
        break;
      }
    }
    if (!matched) {
      plain += code[index];
      index += 1;
    }
  }
  flush();
  return tokens;
}

function tokenizeCss(code: string): Token[] {
  const tokens: Token[] = [];
  let plain = "";
  let depth = 0;
  let index = 0;

  const flush = () => {
    if (plain) {
      tokens.push({ text: plain, type: "plain" });
      plain = "";
    }
  };

  while (index < code.length) {
    const rules = depth > 0 ? CSS_BODY : CSS_SELECTOR;
    let matched = false;
    for (const rule of rules) {
      rule.re.lastIndex = index;
      const match = rule.re.exec(code);
      if (match && match[0].length > 0) {
        flush();
        tokens.push({ text: match[0], type: rule.type });
        if (match[0].includes("{")) depth += 1;
        if (match[0] === "}") depth = Math.max(0, depth - 1);
        index += match[0].length;
        matched = true;
        break;
      }
    }
    if (!matched) {
      plain += code[index];
      index += 1;
    }
  }
  flush();
  return tokens;
}

/**
 * Tokenize a snippet. Unknown languages return null so the caller can render
 * the raw text without pretending to highlight it.
 */
export function tokenizeCode(code: string, lang: string): Token[] | null {
  const family = grammarFor(lang);
  if (!family) return null;
  if (family === "css") return tokenizeCss(code);
  return scan(code, FAMILIES[family]);
}

/** Plain text of a token list, mainly for tests and copying. */
export function tokensToText(tokens: Token[]): string {
  return tokens.map((token) => token.text).join("");
}
