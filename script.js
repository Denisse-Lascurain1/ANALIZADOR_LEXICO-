const TOKEN_TYPES = {
  NUMBER: 'NUMBER',
  IDENTIFIER: 'IDENTIFIER',
  RESERVED: 'RESERVED',
  OPERATOR: 'OPERATOR',
  PUNCTUATION: 'PUNCTUATION',
  WHITESPACE: 'WHITESPACE',
  STRING: 'STRING',
  COMMENT: 'COMMENT',
  ERROR: 'ERROR'
};

const RESERVED_WORDS = new Set(['let','var','const','if','else','while','for','return','true','false','null']);

function isLetter(ch){ return /[a-zA-Z_]/.test(ch); }
function isDigit(ch){ return /[0-9]/.test(ch); }
function isAlnum(ch){ return /[a-zA-Z0-9_]/.test(ch); }

// ==================== LEXER ====================
class Lexer {
  constructor(input) {
    this.input = input.replace(/\r\n/g, '\n');
    this.pos = 0; this.line = 1; this.col = 1;
    this.tokens = []; this.errors = [];
  }

  peek() { return this.input[this.pos]; }
  next() {
    const ch = this.input[this.pos++];
    if (ch === '\n') { this.line++; this.col = 1; } else this.col++;
    return ch;
  }
  eof() { return this.pos >= this.input.length; }

  addToken(type, value, line, col) {
    this.tokens.push({type, value, line, col});
  }

  tokenize() {
    while (!this.eof()) {
      const ch = this.peek();
      const startLine = this.line, startCol = this.col;

      if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
        const single = this.next();                    // ← Cambio mínimo aquí
        this.addToken(TOKEN_TYPES.WHITESPACE, single, startLine, startCol);
        continue;
      }

      if (isDigit(ch)) {
        let num = ''; let hasDot = false;
        while (!this.eof() && (isDigit(this.peek()) || this.peek() === '.')) {
          if (this.peek() === '.') {
            if (hasDot) break;
            hasDot = true;
          }
          num += this.next();
        }
        this.addToken(TOKEN_TYPES.NUMBER, num, startLine, startCol);
        continue;
      }

      if (isLetter(ch)) {
        let id = '';
        while (!this.eof() && isAlnum(this.peek())) id += this.next();
        const type = RESERVED_WORDS.has(id) ? TOKEN_TYPES.RESERVED : TOKEN_TYPES.IDENTIFIER;
        this.addToken(type, id, startLine, startCol);
        continue;
      }

      const two = this.input.substr(this.pos, 2);
      const multiOps = new Set(['==','!=','<=','>=','&&','||','+=','-=','*=','/=','++','--']);
      if (multiOps.has(two)) {
        this.addToken(TOKEN_TYPES.OPERATOR, two, startLine, startCol);
        this.next(); this.next();
        continue;
      }

      const single = this.next();
      const operators = '+-*/%=&|!<>^~?:';
      const punctuation = '().,;{}[]';

      if (operators.includes(single)) {
        this.addToken(TOKEN_TYPES.OPERATOR, single, startLine, startCol);
      } else if (punctuation.includes(single)) {
        this.addToken(TOKEN_TYPES.PUNCTUATION, single, startLine, startCol);
      } else {
        this.addToken(TOKEN_TYPES.ERROR, single, startLine, startCol);
      }
    }
    return this.tokens;
  }
}

// ==================== PARSER (Shunting Yard) ====================
const PRECEDENCE = { '||':1, '&&':2, '==':3,'!=':3,'>':3,'<':3,'>=':3,'<=':3, '+':4,'-':4, '*':5,'/':5,'%':5, 'u+':6,'u-':6,'!':6 };
const RIGHT_ASSOC = new Set(['u+','u-']);

function shuntingYard(tokens) {
  const output = [], ops = [];
  let prev = null;

  for (let t of tokens) {
    if (t.type === TOKEN_TYPES.WHITESPACE || t.type === TOKEN_TYPES.COMMENT) continue;
    if (t.type === TOKEN_TYPES.ERROR) continue;

    if (t.type === TOKEN_TYPES.NUMBER || t.type === TOKEN_TYPES.IDENTIFIER || 
        t.type === TOKEN_TYPES.STRING || t.type === TOKEN_TYPES.RESERVED) {
      output.push(t);
      prev = t;
      continue;
    }

    if (t.type === TOKEN_TYPES.OPERATOR) {
      let op = t.value;
      if ((op === '+' || op === '-') && (!prev || prev.type === TOKEN_TYPES.OPERATOR || (prev.type === TOKEN_TYPES.PUNCTUATION && prev.value === '('))) {
        op = op === '+' ? 'u+' : 'u-';
      }

      while (ops.length) {
        const top = ops[ops.length-1];
        if (top === '(') break;
        const p1 = PRECEDENCE[top] || 0;
        const p2 = PRECEDENCE[op] || 0;
        if (p1 >= p2) output.push({type: TOKEN_TYPES.OPERATOR, value: ops.pop()});
        else break;
      }
      ops.push(op);
      prev = t;
      continue;
    }

    if (t.type === TOKEN_TYPES.PUNCTUATION) {
      if (t.value === '(') { ops.push('('); prev = t; continue; }
      if (t.value === ')') {
        while (ops.length && ops[ops.length-1] !== '(') {
          output.push({type: TOKEN_TYPES.OPERATOR, value: ops.pop()});
        }
        if (ops.length) ops.pop();
        prev = t;
        continue;
      }
      output.push(t);
      prev = t;
    }
  }

  while (ops.length) {
    const op = ops.pop();
    if (op !== '(' && op !== ')') output.push({type: TOKEN_TYPES.OPERATOR, value: op});
  }

  return output;
}

// ==================== BUILD AST ====================
function buildAST(rpn) {
  const stack = [];
  for (let t of rpn) {
    if (t.type === TOKEN_TYPES.NUMBER || t.type === TOKEN_TYPES.STRING) {
      stack.push({nodeType: 'Literal', value: t.value, token: t});
    } else if (t.type === TOKEN_TYPES.IDENTIFIER || t.type === TOKEN_TYPES.RESERVED) {
      stack.push({nodeType: 'Identifier', name: t.value, token: t});
    } else if (t.type === TOKEN_TYPES.OPERATOR) {
      if (t.value === 'u+' || t.value === 'u-' || t.value === '!') {
        const arg = stack.pop();
        stack.push({nodeType: 'UnaryExpression', operator: t.value, argument: arg, token: t});
      } else {
        const right = stack.pop();
        const left = stack.pop();
        stack.push({nodeType: 'BinaryExpression', operator: t.value, left, right, token: t});
      }
    }
  }
  return stack.length === 1 ? stack[0] : {nodeType: 'Program', body: stack};
}

// ==================== IMPRIMIR ÁRBOL TEXTO ====================
function imprimirArbol(root) {
  const lines = [];
  function walk(n, prefix = '', isTail = true) {
    if (!n) return;
    const label = n.nodeType === 'Literal' ? `Literal(${n.value})` :
                  n.nodeType === 'Identifier' ? `Id(${n.name})` :
                  n.nodeType === 'BinaryExpression' ? `Binary ${n.operator}` :
                  n.nodeType === 'UnaryExpression' ? `Unary ${n.operator}` : n.nodeType;
    
    lines.push(prefix + (isTail ? '└─ ' : '├─ ') + label);
    const children = [];
    if (n.nodeType === 'BinaryExpression') {
      if (n.left) children.push(n.left);
      if (n.right) children.push(n.right);
    } else if (n.nodeType === 'UnaryExpression') {
      if (n.argument) children.push(n.argument);
    }

    for (let i = 0; i < children.length; i++) {
      walk(children[i], prefix + (isTail ? '   ' : '│  '), i === children.length - 1);
    }
  }
  walk(root);
  return lines.join('\n');
}

// ==================== ÁRBOL VISUAL ====================
function drawAST(node, container) {
  container.innerHTML = '';
  if (!node) return;

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');

  const depth = getDepth(node);
  const leafCount = getLeafCount(node);
  const widthEstimate = Math.max(900, leafCount * 110 + 300);
  const heightEstimate = 120 + depth * 120;

  svg.setAttribute('width', widthEstimate);
  svg.setAttribute('height', heightEstimate);
  container.appendChild(svg);

  container.style.overflowX = 'auto';
  container.style.overflowY = 'auto';

  let xCursor = 80;
  const vGap = 95;

  function getDepth(n) {
    if (!n) return 0;
    if (n.nodeType === 'Program') {
      return 1 + (n.body.length ? Math.max(...n.body.map(getDepth)) : 0);
    }
    if (n.nodeType === 'BinaryExpression') {
      return 1 + Math.max(getDepth(n.left || {}), getDepth(n.right || {}));
    }
    if (n.nodeType === 'UnaryExpression') {
      return 1 + getDepth(n.argument || {});
    }
    return 1;
  }

  function getLeafCount(n) {
    if (!n) return 0;
    if (n.nodeType === 'Literal' || n.nodeType === 'Identifier') return 1;
    if (n.nodeType === 'Program') {
      return n.body.reduce((sum, child) => sum + getLeafCount(child), 0);
    }
    let count = 0;
    if (n.left) count += getLeafCount(n.left);
    if (n.right) count += getLeafCount(n.right);
    if (n.argument) count += getLeafCount(n.argument);
    return count || 1;
  }

  function render(n, y) {
    if (!n) return null;

    if (n.nodeType === 'Literal' || n.nodeType === 'Identifier') {
      const x = xCursor;
      xCursor += 130;
      const label = n.nodeType === 'Literal' ? n.value : n.name;
      drawNode(svg, x, y, label);
      return {x: x + 55, y};
    }

    const children = [];
    if (n.nodeType === 'Program') {
      n.body.forEach(c => children.push(c));
    } else {
      if (n.left) children.push(n.left);
      if (n.right) children.push(n.right);
      if (n.argument) children.push(n.argument);
    }

    const myXStart = xCursor;
    const centers = [];
    for (let child of children) {
      centers.push(render(child, y + vGap));
    }

    const myx = centers.length ? 
      centers.reduce((a, c) => a + (c ? c.x : myXStart), 0) / centers.length : 
      myXStart + 60;

    const label = n.nodeType === 'Program' ? 'Program' : (n.operator || n.nodeType);
    drawNode(svg, myx - 50, y, label);
    
    centers.forEach(c => {
      if (c) drawLine(svg, myx, y + 35, c.x, c.y - 15);
    });

    return {x: myx, y};
  }

  function drawNode(svg, x, y, label) {
    const g = document.createElementNS(svgNS, 'g');
    const rect = document.createElementNS(svgNS, 'rect');
    rect.setAttribute('x', x);
    rect.setAttribute('y', y);
    rect.setAttribute('rx', 8);
    rect.setAttribute('ry', 8);
    rect.setAttribute('width', 100);
    rect.setAttribute('height', 45);
    rect.setAttribute('fill', label === 'Program' ? '#1e40af' : '#4338ca');
    rect.setAttribute('stroke', '#6366f1');
    g.appendChild(rect);

    const text = document.createElementNS(svgNS, 'text');
    text.setAttribute('x', x + 50);
    text.setAttribute('y', y + 29);
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('fill', '#e0e7ff');
    text.setAttribute('font-size', '14');
    text.textContent = label;
    g.appendChild(text);
    svg.appendChild(g);
  }

  function drawLine(svg, x1, y1, x2, y2) {
    const line = document.createElementNS(svgNS, 'line');
    line.setAttribute('x1', x1);
    line.setAttribute('y1', y1);
    line.setAttribute('x2', x2);
    line.setAttribute('y2', y2);
    line.setAttribute('stroke', '#64748b');
    line.setAttribute('stroke-width', '2');
    svg.appendChild(line);
  }

  render(node, 45);
}

// ==================== UI ====================
document.addEventListener('DOMContentLoaded', () => {
  const source = document.getElementById('source');
  const analyzeBtn = document.getElementById('analyze');
  const clearBtn = document.getElementById('clear');
  const tokensDiv = document.getElementById('tokens');
  const astText = document.getElementById('astText');
  const astSVG = document.getElementById('astSVG');
  const exportTokensBtn = document.getElementById('exportTokens');

  // === Listener para permitir TAB en el textarea ===
  source.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = source.selectionStart;
      const end = source.selectionEnd;
      source.value =
        source.value.substring(0, start) +
        '\t' +
        source.value.substring(end);
      source.selectionStart =
      source.selectionEnd = start + 1;
    }
  });

  function renderTokens(tokens) {
    let html = `<div style="font-family:'Fira Code',monospace; line-height:1.8; padding:8px;">`;
    tokens.forEach(t => {
      let lexema = t.value;
      let tipo = '';
      if (t.type === TOKEN_TYPES.WHITESPACE) {
        if (lexema === '\t') { 
          lexema = '\\t'; 
          tipo = 'tabulador'; 
        }
        else if (lexema === '\n') { 
          lexema = '\\n'; 
          tipo = 'salto_linea'; 
        }
        else if (lexema === ' ') { 
          tipo = 'espacio'; 
        }
        else { 
          tipo = 'espacio'; 
        }
      } else if (t.type === TOKEN_TYPES.NUMBER) {
        tipo = lexema.includes('.') ? 'flotante' : 'entero';
      } else if (t.type === TOKEN_TYPES.IDENTIFIER) tipo = 'identificador';
      else if (t.type === TOKEN_TYPES.RESERVED) tipo = 'palabra reservada';
      else if (t.type === TOKEN_TYPES.OPERATOR) tipo = 'operador';
      else if (t.type === TOKEN_TYPES.PUNCTUATION) tipo = 'puntuacion';
      else if (t.type === TOKEN_TYPES.ERROR) tipo = 'error';
      html += `&lt;'${lexema}' ${tipo}&gt;<br>`;
    });
    html += `</div>`;
    tokensDiv.innerHTML = html;
  }

  function analyze() {
    const code = source.value;
    if (!code) return;

    const lexer = new Lexer(code);
    const tokens = lexer.tokenize();

    renderTokens(tokens);

    const rpn = shuntingYard(tokens);
    const ast = buildAST(rpn);

    astText.textContent = imprimirArbol(ast);
    drawAST(ast, astSVG);
  }

  analyzeBtn.addEventListener('click', analyze);
  clearBtn.addEventListener('click', () => {
    source.value = '';
    tokensDiv.innerHTML = '';
    astText.textContent = '';
    astSVG.innerHTML = '';
  });

  exportTokensBtn.addEventListener('click', () => {
    const code = source.value;
    if (!code) return;
    const lexer = new Lexer(code);
    const tokens = lexer.tokenize();
    let content = "TOKENS:\n\n";
    tokens.forEach(t => {
      let lexema = t.value;
      let tipo = t.type === TOKEN_TYPES.WHITESPACE ? 
        (lexema === '\t' ? 'tabulador' : lexema === '\n' ? 'salto_linea' : 'espacio') : 
        (t.type === TOKEN_TYPES.NUMBER ? (lexema.includes('.') ? 'flotante' : 'entero') :
         t.type === TOKEN_TYPES.IDENTIFIER ? 'identificador' :
         t.type === TOKEN_TYPES.RESERVED ? 'palabra reservada' :
         t.type === TOKEN_TYPES.OPERATOR ? 'operador' :
         t.type === TOKEN_TYPES.PUNCTUATION ? 'puntuacion' : 'error');
      content += `<${lexema} ${tipo}>\n`;
    });
    const blob = new Blob([content], {type: 'text/plain'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'tokens.txt'; a.click();
    URL.revokeObjectURL(url);
  });
});