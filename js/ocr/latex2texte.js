// Transforme le LaTeX lu par le modèle en texte simple, facile à corriger au clavier :
//   \frac{-2e^{j\frac{\pi}{6}}}{je^{-j\frac{\pi}{4}}}  ->  (-2e^{jπ/6})/(je^{-jπ/4})
//   \mathrm{~ D é t e r m i n e r ~ l e}  ->  Déterminer le

// lit un groupe {…} à partir de s[i] === '{' ; renvoie [contenu, indice après]
function groupe(s, i) {
  if (s[i] !== '{') {
    // argument sans accolades : une commande \xxx ou un caractère
    if (s[i] === '\\') { const m = s.slice(i).match(/^\\[a-zA-Z]+/); return [m[0], i + m[0].length]; }
    return [s[i] || '', i + 1];
  }
  let d = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === '{') d++;
    else if (s[j] === '}') { d--; if (d === 0) return [s.slice(i + 1, j), j + 1]; }
  }
  return [s.slice(i + 1), s.length];
}

const simple = (x) => /^-?[0-9a-zA-Zπ]+$|^-?\d+[a-zπ]$|^√\d+$/.test(x);
// déjà une seule parenthèse (éventuellement au carré) ?
function onePar(x) {
  const m = x.match(/^\(([\s\S]*)\)[²³]?$/);
  if (!m) return false;
  let d = 0;
  for (let k = 0; k < x.length; k++) {
    if (x[k] === '(') d++; else if (x[k] === ')') { d--; if (d === 0 && k < x.lastIndexOf(')')) return false; }
  }
  return true;
}
const wrap = (x) => (simple(x) || onePar(x) ? x : `(${x})`);

function convMath(s) {
  let out = '';
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === '\\') {
      const m = s.slice(i).match(/^\\([a-zA-Z]+|.)/);
      const cmd = m[1];
      i += m[0].length;
      if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') {
        const [a, i1] = groupe(s, i); const [b, i2] = groupe(s, i1);
        i = i2;
        out += `${wrap(convMath(a))}/${wrap(convMath(b))}`;
      } else if (cmd === 'sqrt') {
        const [a, i1] = groupe(s, i); i = i1;
        const x = convMath(a);
        out += /^\d+$/.test(x) ? `√${x}` : `√(${x})`;
      } else if (cmd === 'pi') out += 'π';
      else if (['left', 'right', 'big', 'Big', 'bigg', 'Bigg', 'bigl', 'bigr', 'Bigl', 'Bigr', 'displaystyle', 'textstyle', 'footnotesize', 'small', 'scriptstyle', 'mathrm', 'mathit', 'boldsymbol', 'mathbf'].includes(cmd)) {
        if (['mathrm', 'mathit', 'mathbf', 'boldsymbol'].includes(cmd)) { const [a, i1] = groupe(s, i); i = i1; out += convMath(a); }
      } else if (cmd === 'operatorname') { const [a, i1] = groupe(s, i); i = i1; out += a.replace(/\s/g, ''); }
      else if (['cdot', 'times'].includes(cmd)) out += '×';
      else if (['arctan', 'cos', 'sin', 'tan', 'exp', 'ln', 'arg'].includes(cmd)) out += cmd;
      else if (cmd === 'overline' || cmd === 'bar') { const [a, i1] = groupe(s, i); i = i1; out += `conj(${convMath(a)})`; }
      else if (cmd === 'overrightarrow' || cmd === 'vec') { const [a, i1] = groupe(s, i); i = i1; out += convMath(a); }
      else if (['quad', 'qquad', ',', ';', ':', ' ', '!'].includes(cmd)) out += ' ';
      else if (cmd === 'mid' || cmd === 'vert') out += '|';
      else if (cmd === 'in') out += '∈';
      else if (cmd === 'lbrace' || cmd === '{') out += '{';
      else if (cmd === 'rbrace' || cmd === '}') out += '}';
      else if (cmd === '\\') out += '\n';
      else if (cmd === 'begin' || cmd === 'end') {
        const [env, i1] = groupe(s, i); i = i1;
        // \begin{array}{ccc} : on saute aussi le format des colonnes (sinon « ccc » dans le texte)
        if (cmd === 'begin' && /array|tabular/.test(env) && s[i] === '{') i = groupe(s, i)[1];
      }
      else if (cmd === 'prime') out += "'";
      else if (cmd === 'Omega') out += 'Ω';
      else if (cmd === 'theta') out += 'θ';
      // commande inconnue : on l'ignore
    } else if (c === '^') {
      const [a, i1] = groupe(s, i + 1); i = i1;
      const x = convMath(a);
      if (x === '2') out += '²'; else if (x === '3') out += '³';
      else if (/^-?\d$/.test(x) && !out.endsWith('e')) out += `^${x}`;
      else out += `^{${x}}`;
    } else if (c === '_') {
      const [a, i1] = groupe(s, i + 1); i = i1;
      out += convMath(a);
    } else if (c === '{' || c === '}') { i++; }
    else if (c === '~') { out += ' '; i++; }
    else { out += c; i++; }
  }
  return out;
}

export function latexVersTexte(lx) {
  let s = String(lx)
    // accents : \'{e} \'e \`{e} \^{e}
    // (le modèle écrit parfois \dot{e} ou \acute{e} pour « é »)
    .replace(/\\(?:'|acute|dot)\s*\{?\s*([eE])\s*\}?/g, (m, v) => (v === 'e' ? 'é' : 'É'))
    .replace(/\\(?:`|grave)\s*\{?\s*([aeu])\s*\}?/g, (m, v) => ({ a: 'à', e: 'è', u: 'ù' }[v]))
    .replace(/\\\^\s*\{?\s*([aeiou])\s*\}?/g, (m, v) => ({ a: 'â', e: 'ê', i: 'î', o: 'ô', u: 'û' }[v]))
    .replace(/\^\s*\{\s*(?:'|\\prime)\s*\}/g, "'")
    .replace(/\\(boldmath|bf|it|rm|unboldmath|tiny|scriptsize|footnotesize|small|normalsize|large|Large|LARGE|huge|Huge)\b/g, '')
    .replace(/\\(texttt|textbf|textit|textsc|textsf|mathsf|mathtt)\s*\{/g, '\\mathrm{')
    .replace(/&/g, ' ')
    // « \ » suivi d'une espace = une espace (sinon « \ 2 » ferait disparaître le 2)
    .replace(/\\\s/g, '~');
  // 1) les morceaux de texte \mathrm{…} / \text{…} : lettres séparées par des espaces, ~ = espace
  const textes = [];
  s = s.replace(/\\(?:mathrm|text|textrm|mbox)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g, (m, t) => {
    // à l'intérieur, on garde ce qui ressemble à des maths (ex. « ) - 1 7 »)
    // « \quad » et un \mathrm{…} imbriqué (« \mathrm{ g) -3+4j \quad \mathrm{ h) } } »)
    const txt = t.replace(/\\[,;:! ]/g, '~').replace(/\\q?quad/g, '~').replace(/\\(?:mathrm|text)\s*\{([^{}]*)\}/g, '$1')
      .replace(/\s+/g, '').replace(/~+/g, ' ');
    textes.push(txt);
    return ` @${textes.length - 1}@ `;
  });
  // 2) en mode maths, les espaces ne comptent pas
  s = s.replace(/\\(quad|qquad)/g, ' \\$1 ');
  s = s.split(/(@\d+@)/).map((part) => (/^@\d+@$/.test(part) ? part : part.replace(/(\\[a-zA-Z]+)\s+(?=[a-zA-Z])/g, '$1\u0001').replace(/\s+/g, '').replace(/\u0001/g, ' '))).join(' ');
  let out = convMath(s);
  out = out.replace(/@(\d+)@/g, (m, k) => ` ${textes[+k]} `);
  return out
    .replace(/[ \t]+/g, ' ')
    // chiffres coupés en deux morceaux : « -1 7 » -> « -17 »
    .replace(/(\d) (?=\d)/g, '$1')
    .replace(/ ?([a-h]\)) ?/g, ' $1 ')
    .replace(/\s+([.,;:])(\s|$)/g, '$1$2')
    .replace(/^\s+|\s+$/g, '');
}
