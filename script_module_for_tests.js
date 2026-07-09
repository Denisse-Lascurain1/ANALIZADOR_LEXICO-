// Analizador Léxico y Sintáctico (HTML/CSS/JS)
// Implementación modular y comentada en español

// -------------------- Constantes y utilidades --------------------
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

function isLetter(ch){return /[a-zA-Z_]/.test(ch)}
function isDigit(ch){return /[0-9]/.test(ch)}
function isAlnum(ch){return /[a-zA-Z0-9_]/.test(ch)}

// -------------------- Lexer --------------------
class Lexer{
  constructor(input){
    this.input = input.replace(/\r\n/g,'\n');
    this.pos = 0; this.line = 1; this.col = 1; this.tokens = []; this.errors = [];
  }

  peek(){return this.input[this.pos]}
  next(){const ch=this.input[this.pos++]; if(ch==='\n'){this.line++; this.col=1;} else this.col++; return ch}
  eof(){return this.pos>=this.input.length}

  addToken(type,value,line,col,raw){ this.tokens.push({type,value,line,col,raw}); }
  addError(msg,line,col){ this.errors.push({message:msg,line,col}); }

  tokenize(){
    while(!this.eof()){
      const ch = this.peek();
      const startLine=this.line, startCol=this.col;
      // whitespace (capture sequences as WHITESPACE tokens)
      if(ch===' '||ch==='\t'||ch==='\n' || ch==='\r'){
        let w=''; while(!this.eof() && (this.peek()===' '||this.peek()==='\t'||this.peek()==='\n' || this.peek()==='\r')){ w+=this.next(); }
        this.addToken(TOKEN_TYPES.WHITESPACE, w, startLine, startCol, w);
        continue;
      }

      // comments
      if(ch==='/' && this.input[this.pos+1]==='/'){
        // single-line
        this.next(); this.next(); let raw='//'; let val='';
        while(!this.eof() && this.peek()!=='\n'){ val+=this.next(); }
        raw+=val; this.addToken(TOKEN_TYPES.COMMENT,val,startLine,startCol,raw);
        continue;
      }
      if(ch==='/' && this.input[this.pos+1]==='*'){
        // multi-line
        this.next(); this.next(); let raw='/*'; let val='';
        while(!this.eof() && !(this.peek()==='*' && this.input[this.pos+1]==='/')){
          val+=this.next();
        }
        if(this.peek()==='*' && this.input[this.pos+1]==='/'){ this.next(); this.next(); raw+=val+'*/'; this.addToken(TOKEN_TYPES.COMMENT,val,startLine,startCol,raw); }
        else { this.addError('Comentario sin cerrar',startLine,startCol); }
        continue;
      }

      // strings
      if(ch==="'" || ch==='"'){
        const quote=this.next(); let val=''; let closed=false;
        while(!this.eof()){
          const c=this.next();
          if(c==='\\'){ const nxt=this.next(); val+=c+nxt; continue; }
          if(c===quote){ closed=true; break; }
          val+=c;
        }
        if(!closed){ this.addError('String sin cerrar',startLine,startCol); this.addToken(TOKEN_TYPES.STRING,val,startLine,startCol,val); }
        else { this.addToken(TOKEN_TYPES.STRING,val,startLine,startCol,val); }
        continue;
      }

      // numbers: integer and decimal
      if(isDigit(ch)){
        let num=''; let hasDot=false;
        while(!this.eof() && (isDigit(this.peek()) || this.peek()==='.')){
          if(this.peek()==='.'){
            if(hasDot){ this.addError('Número mal formado',this.line,this.col); break; }
            hasDot=true;
          }
          num+=this.next();
        }
        this.addToken(TOKEN_TYPES.NUMBER, num, startLine, startCol, num);
        continue;
      }

      // identifiers / reserved
      if(isLetter(ch)){
        let id=''; while(!this.eof() && isAlnum(this.peek())) id+=this.next();
        if(RESERVED_WORDS.has(id)) this.addToken(TOKEN_TYPES.RESERVED,id,startLine,startCol,id);
        else this.addToken(TOKEN_TYPES.IDENTIFIER,id,startLine,startCol,id);
        continue;
      }

      // multi-char operators
      const two = this.input.substr(this.pos,2);
      const three = this.input.substr(this.pos,3);
      const multiOps = new Set(['==','!=','<=','>=','&&','||','+=','-=','*=','/=','++','--']);
      if(multiOps.has(three)){ this.addToken(TOKEN_TYPES.OPERATOR, three, startLine, startCol, three); this.next(); this.next(); this.next(); continue; }
      if(multiOps.has(two)){ this.addToken(TOKEN_TYPES.OPERATOR, two, startLine, startCol, two); this.next(); this.next(); continue; }

      // single-char operators and punctuation
      const single = this.next();
      const operators = '+-*/%=&|!<>^~?:';
      const punctuation = '().,;{}[]';
      if(operators.includes(single)) { this.addToken(TOKEN_TYPES.OPERATOR, single, startLine, startCol, single); continue; }
      if(punctuation.includes(single)) { this.addToken(TOKEN_TYPES.PUNCTUATION, single, startLine, startCol, single); continue; }

      // unknown char
      this.addError(`Carácter inválido: ${single}`, startLine, startCol);
      this.addToken(TOKEN_TYPES.ERROR, single, startLine, startCol, single);
    }

    return {tokens:this.tokens, errors:this.errors};
  }
}

// -------------------- Parser (Shunting Yard) --------------------
const PRECEDENCE = {
  '||':1, '&&':2,
  '==':3,'!=':3,'>':3,'<':3,'>=':3,'<=':3,
  '+':4,'-':4,
  '*':5,'/':5,'%':5,
  'u+':6,'u-':6,'!':6
};
const RIGHT_ASSOC = new Set(['u+','u-']);

function shuntingYard(tokens){
  const output=[]; const ops=[]; const errors=[];
  // convert token list into expression tokens (skip comments and semicolons as appropriate)
  let prev=null;
  for(let i=0;i<tokens.length;i++){
    const t=tokens[i];
    if(!t) continue;
    if(t.type===TOKEN_TYPES.COMMENT) continue;
    if(t.type===TOKEN_TYPES.WHITESPACE) continue;
    if(t.type===TOKEN_TYPES.ERROR){ errors.push({message:'Token léxico inválido',t}); continue; }

    if(t.type===TOKEN_TYPES.NUMBER || t.type===TOKEN_TYPES.IDENTIFIER || t.type===TOKEN_TYPES.STRING || t.type===TOKEN_TYPES.RESERVED){
      output.push(t); prev=t; continue;
    }

    if(t.type===TOKEN_TYPES.OPERATOR){
      let op=t.value;
      // detect unary
      if((op==='+'||op==='-') && (prev==null || (prev.type===TOKEN_TYPES.OPERATOR && prev.value!==')') || (prev.type===TOKEN_TYPES.PUNCTUATION && prev.value==='('))){ op = (op==='+'?'u+':'u-'); }

      while(ops.length){
        const top=ops[ops.length-1];
        if(top==='(') break;
        const p1 = PRECEDENCE[top]||0; const p2 = PRECEDENCE[op]||0;
        if((!RIGHT_ASSOC.has(op) && p1>=p2) || (RIGHT_ASSOC.has(op) && p1>p2)) output.push({type:TOKEN_TYPES.OPERATOR,value:ops.pop()});
        else break;
      }
      ops.push(op); prev=t; continue;
    }

    if(t.type===TOKEN_TYPES.PUNCTUATION){
      if(t.value==='('){ ops.push('('); prev=t; continue; }
      if(t.value===')'){
        let found=false; while(ops.length){ const top=ops.pop(); if(top==='('){ found=true; break; } output.push({type:TOKEN_TYPES.OPERATOR,value:top}); }
        if(!found) errors.push({message:'Paréntesis sin abrir',token:t}); prev=t; continue;
      }
      // treat semicolon or commas as separators: push them to output as punctuation
      output.push(t); prev=t; continue;
    }
  }

  while(ops.length){ const op=ops.pop(); if(op==='('||op===')'){ errors.push({message:'Paréntesis sin cerrar'}); } else output.push({type:TOKEN_TYPES.OPERATOR,value:op}); }
  return {rpn:output, errors};
}

// -------------------- AST from RPN --------------------
function buildAST(rpn){
  const stack=[]; const errors=[];
  for(const t of rpn){
    if(!t) continue;
    if(t.type===TOKEN_TYPES.NUMBER){ stack.push({nodeType:'Literal', value:t.value, token:t}); continue; }
    if(t.type===TOKEN_TYPES.STRING){ stack.push({nodeType:'Literal', value:t.value, token:t}); continue; }
    if(t.type===TOKEN_TYPES.IDENTIFIER || t.type===TOKEN_TYPES.RESERVED){ stack.push({nodeType:'Identifier', name:t.value, token:t}); continue; }
    if(t.type===TOKEN_TYPES.PUNCTUATION){ // semicolon or commas - create statement nodes if needed
      stack.push({nodeType:'Punct', value:t.value, token:t}); continue;
    }
    if(t.type===TOKEN_TYPES.OPERATOR){
      const op = t.value;
      if(op==='u+'||op==='u-'||op==='!'){
        const a = stack.pop(); if(!a){ errors.push({message:'Operador unario sin operando',op}); break; }
        stack.push({nodeType:'UnaryExpression', operator:op, argument:a, token:t});
        continue;
      }
      // binary
      const b = stack.pop(); const a = stack.pop();
      if(!a || !b){ errors.push({message:'Operador binario sin suficientes operandos',op}); break; }
      // semantic check: division by zero literal
      if(op==='/' && b.nodeType==='Literal' && parseFloat(b.value)===0){ errors.push({message:'División entre cero detectada',token:t}); }
      stack.push({nodeType:'BinaryExpression', operator:op, left:a, right:b, token:t});
      continue;
    }
  }
  if(stack.length===0) return {ast:null, errors};
  // If multiple nodes remain, wrap in a Program (sequence)
  if(stack.length>1){ return {ast:{nodeType:'Program', body:stack}, errors}; }
  return {ast:stack[0], errors};
}

// -------------------- Imprimir árbol (texto) --------------------
function imprimirArbol(root){
  if(!root) return '(árbol vacío)';
  const lines = [];
  function nodeLabel(n){ if(!n) return '<null>'; if(n.nodeType==='Literal') return `Literal(${n.value})`; if(n.nodeType==='Identifier') return `Id(${n.name})`; if(n.nodeType==='UnaryExpression') return `Unary ${n.operator}`; if(n.nodeType==='BinaryExpression') return `Binary ${n.operator}`; if(n.nodeType==='Program') return 'Program'; return n.nodeType || JSON.stringify(n); }
  function walk(n, prefix='', isTail=true){
    lines.push(prefix + (prefix.length? (isTail ? '└─ ' : '├─ ') : '') + nodeLabel(n));
    if(!n) return;
    const children = [];
    if(n.nodeType==='Program'){
      for(const c of n.body) children.push(c);
    } else if(n.nodeType==='BinaryExpression'){
      if(n.left) children.push(n.left); if(n.right) children.push(n.right);
    } else if(n.nodeType==='UnaryExpression'){
      if(n.argument) children.push(n.argument);
    }
    for(let i=0;i<children.length;i++){
      const last = i===children.length-1;
      walk(children[i], prefix + (prefix.length? (isTail ? '   ' : '│  ') : ''), last);
    }
  }
  walk(root,'',true);
  return lines.join('\n');
}

// -------------------- Dibujar AST en SVG --------------------
function drawAST(node,container){
  container.innerHTML=''; if(!node) return;
  const svgNS='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(svgNS,'svg'); svg.setAttribute('width','100%'); svg.setAttribute('height','300'); container.appendChild(svg);

  // compute leaves to set horizontal spacing
  function leafCount(n){ if(!n) return 0; if(n.nodeType==='Literal' || n.nodeType==='Identifier') return 1; if(n.nodeType==='Program') return n.body.reduce((s,x)=>s+leafCount(x),0)||1; const childs=[]; if(n.left) childs.push(n.left); if(n.right) childs.push(n.right); if(n.argument) childs.push(n.argument); if(childs.length===0) return 1; return childs.reduce((s,c)=>s+leafCount(c),0); }

  const totalLeaves = leafCount(node);
  const width = container.clientWidth || 800; const height = Math.max(300, 80 * (getDepth(node)+1));
  svg.setAttribute('height',height);

  let xCursor=20;
  const vGap=70; const hGap=20;

  function getDepth(n){ if(!n) return 0; if(n.nodeType==='Literal' || n.nodeType==='Identifier') return 1; if(n.nodeType==='Program') return 1+Math.max(0, ...n.body.map(getDepth)); const childs=[]; if(n.left) childs.push(n.left); if(n.right) childs.push(n.right); if(n.argument) childs.push(n.argument); if(childs.length===0) return 1; return 1+Math.max(...childs.map(getDepth)); }

  function render(n,y){
    if(!n) return null;
    if(n.nodeType==='Literal' || n.nodeType==='Identifier'){
      const w=60; const x=xCursor; xCursor += w + hGap;
      drawNode(svg,x,y, labelOf(n)); return {x:x+w/2,y};
    }
    if(n.nodeType==='Program'){
      const children = n.body; const centers=[]; const myXStart = xCursor;
      for(const c of children){ centers.push(render(c,y+vGap)); }
      const myx = ((centers[0]?.x||myXStart) + (centers[centers.length-1]?.x||myXStart))/2;
      const my = {x:myx,y}; drawNode(svg,myx,y,'Program');
      // connect
      centers.forEach(c=>{ if(c) drawLine(svg,myx,y+18,c.x,c.y-18); });
      return my;
    }
    // operator nodes
    const children=[]; if(n.left) children.push(n.left); if(n.right) children.push(n.right); if(n.argument) children.push(n.argument);
    const myXStart = xCursor; const centers=[];
    for(const c of children){ centers.push(render(c,y+vGap)); }
    const myx = ((centers[0]?.x||myXStart) + (centers[centers.length-1]?.x||myXStart))/2;
    const my = {x:myx,y}; drawNode(svg,myx,y, labelOf(n) );
    centers.forEach(c=>{ if(c) drawLine(svg,myx,y+18,c.x,c.y-18); });
    return my;
  }

  function labelOf(n){ if(n.nodeType==='Literal') return `Lit:${n.value}`; if(n.nodeType==='Identifier') return `Id:${n.name}`; if(n.nodeType==='UnaryExpression') return n.operator; if(n.nodeType==='BinaryExpression') return n.operator; return n.nodeType; }

  function drawNode(svg,x,y,label){ const g=document.createElementNS(svgNS,'g'); const rect=document.createElementNS(svgNS,'rect'); rect.setAttribute('x',x-40); rect.setAttribute('y',y-16); rect.setAttribute('rx',6); rect.setAttribute('ry',6); rect.setAttribute('width',80); rect.setAttribute('height',32); rect.setAttribute('fill','#071426'); rect.setAttribute('stroke','#7c3aed'); rect.setAttribute('stroke-width','1'); g.appendChild(rect); const txt=document.createElementNS(svgNS,'text'); txt.setAttribute('x',x); txt.setAttribute('y',y+4); txt.setAttribute('text-anchor','middle'); txt.setAttribute('font-size','11'); txt.setAttribute('fill','#bfefff'); txt.textContent=label; g.appendChild(txt); svg.appendChild(g); }

  function drawLine(svg,x1,y1,x2,y2){ const line=document.createElementNS(svgNS,'line'); line.setAttribute('x1',x1); line.setAttribute('y1',y1); line.setAttribute('x2',x2); line.setAttribute('y2',y2); line.setAttribute('stroke','#3fb0ff'); line.setAttribute('stroke-width','1'); svg.appendChild(line); }

  render(node,20);
}

// -------------------- Símbolos y semántica --------------------
function buildSymbolTable(ast){
  const table = new Map(); const errors=[];
  function rec(n){
    if(!n) return;
    if(n.nodeType==='Program'){ for(const s of n.body) rec(s); return; }
    if(n.nodeType==='BinaryExpression'){
      // detect simple assignment pattern: Identifier '=' Literal
      if(n.operator==='=' && n.left && n.left.nodeType==='Identifier'){
        const id = n.left.name; const valNode = n.right; let val = null; let type='unknown';
        if(valNode.nodeType==='Literal'){ val = valNode.value; type = isNaN(Number(val)) ? 'string' : (val.includes('.')?'float':'int'); }
        if(!table.has(id)) table.set(id,{identifier:id,type,val,line:n.token?.line||0}); else { const ent=table.get(id); ent.value=val; ent.type=type; }
        return;
      }
      rec(n.left); rec(n.right); return;
    }
    if(n.nodeType==='UnaryExpression'){ rec(n.argument); return; }
    if(n.nodeType==='Identifier'){ if(!table.has(n.name)) table.set(n.name,{identifier:n.name,type:'unknown',val:null,line:n.token?.line||0}); return; }
    if(n.nodeType==='Literal') return;
  }
  rec(ast);
  // detect undefined identifiers used in expressions with no assignment
  function detectUndefined(n){ if(!n) return; if(n.nodeType==='BinaryExpression'){ detectUndefined(n.left); detectUndefined(n.right); }
    else if(n.nodeType==='Identifier'){ const ent=table.get(n.name); if(ent && ent.type==='unknown') errors.push({message:`Identificador no definido: ${n.name}`,line:n.token?.line||0}); }
    else if(n.nodeType==='UnaryExpression'){ detectUndefined(n.argument); }
  }
  detectUndefined(ast);
  return {table:Array.from(table.values()), errors};
}

// Construye una tabla completa de símbolos a partir de la lista de tokens y el AST.
// Devuelve: {allSymbols: [...], identifiers: [...], errors: []}
function buildFullSymbolTable(tokens, ast){
  const all = [];
  const identifiers = new Map();
  const errors = [];

  // Collect all tokens as symbols (including punctuation, operators, whitespace, comments)
  for(const t of tokens){
    all.push({lexType:t.type, value:t.value, line:t.line, col:t.col, raw:t.raw});
    if(t.type===TOKEN_TYPES.IDENTIFIER){ if(!identifiers.has(t.value)) identifiers.set(t.value,{identifier:t.value,type:'unknown',occurrences:[],val:null}); identifiers.get(t.value).occurrences.push({line:t.line,col:t.col}); }
    if(t.type===TOKEN_TYPES.NUMBER){ /* nothing */ }
  }

  // infer types from simple assignment patterns in tokens: IDENTIFIER [ws] '=' [ws] (NUMBER|STRING|IDENTIFIER)
  for(let i=0;i<tokens.length;i++){
    const t = tokens[i];
    if(t.type===TOKEN_TYPES.IDENTIFIER){
      // look ahead for '=' skipping whitespace
      let j=i+1; while(j<tokens.length && tokens[j].type===TOKEN_TYPES.WHITESPACE) j++;
      if(j<tokens.length && tokens[j].type===TOKEN_TYPES.OPERATOR && tokens[j].value==='='){
        // find rhs
        let k=j+1; while(k<tokens.length && tokens[k].type===TOKEN_TYPES.WHITESPACE) k++;
        if(k<tokens.length){ const rhs = tokens[k]; let inferred=null;
          if(rhs.type===TOKEN_TYPES.NUMBER){ inferred = (rhs.value.includes('.') ? 'float' : 'int'); }
          else if(rhs.type===TOKEN_TYPES.STRING){ inferred = 'string'; }
          else if(rhs.type===TOKEN_TYPES.RESERVED){ inferred = 'reserved'; }
          else if(rhs.type===TOKEN_TYPES.IDENTIFIER){ inferred = 'identifier'; }
          // register
          if(identifiers.has(t.value)){
            const ent = identifiers.get(t.value); ent.type = inferred || ent.type || 'unknown'; ent.val = rhs.type===TOKEN_TYPES.NUMBER||rhs.type===TOKEN_TYPES.STRING ? rhs.value : (rhs.value||null);
          }
        }
      }
    }
  }

  // also detect declarations: let/var/const IDENTIFIER
  for(let i=0;i<tokens.length;i++){
    const t=tokens[i];
    if(t.type===TOKEN_TYPES.RESERVED && (t.value==='let' || t.value==='var' || t.value==='const')){
      let j=i+1; while(j<tokens.length && tokens[j].type===TOKEN_TYPES.WHITESPACE) j++;
      if(j<tokens.length && tokens[j].type===TOKEN_TYPES.IDENTIFIER){ const id=tokens[j].value; if(identifiers.has(id)){ identifiers.get(id).decl = t.value; } else identifiers.set(id,{identifier:id,type:'unknown',occurrences:[{line:tokens[j].line,col:tokens[j].col}],decl:t.value}); }
    }
  }

  // turn identifiers map into array
  const idArr = Array.from(identifiers.values()).map(x=>({identifier:x.identifier,type:x.type||'unknown',val:x.val||null,occurrences:x.occurrences||[],decl:x.decl||null}));
  return {allSymbols:all, identifiers:idArr, errors};
}

// -------------------- Export helpers --------------------
function download(filename,content){ const blob=new Blob([content],{type:'text/plain'}); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=filename; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url); }

function exportJSON(filename,obj){ download(filename, JSON.stringify(obj,null,2)); }

function exportTXT(filename,str){ download(filename, str); }

function exportPDFWindow(title,htmlContent){ const w = window.open('','_blank'); if(!w) { alert('Pop-up bloqueado. Permite abrir nuevas ventanas para exportar PDF.'); return; } w.document.write(`<html><head><title>${title}</title></head><body>${htmlContent}</body></html>`); w.document.close(); w.focus(); w.print(); }

// -------------------- Autómata visual (identificadores) --------------------
function drawAutomaton(container){ container.innerHTML=''; const svgNS='http://www.w3.org/2000/svg'; const svg=document.createElementNS(svgNS,'svg'); svg.setAttribute('width','100%'); svg.setAttribute('height','140'); container.appendChild(svg);
  // states q0 (start), q1 (in id/accept)
  const states=[{id:'q0',x:60,y:70,init:true,final:false},{id:'q1',x:260,y:70,init:false,final:true}];
  states.forEach(s=>{ const g=document.createElementNS(svgNS,'g'); const c=document.createElementNS(svgNS,'circle'); c.setAttribute('cx',s.x); c.setAttribute('cy',s.y); c.setAttribute('r',28); c.setAttribute('fill','#02121a'); c.setAttribute('stroke','#00f0ff'); c.setAttribute('stroke-width','2'); g.appendChild(c); if(s.final){ const c2=document.createElementNS(svgNS,'circle'); c2.setAttribute('cx',s.x); c2.setAttribute('cy',s.y); c2.setAttribute('r',22); c2.setAttribute('fill','none'); c2.setAttribute('stroke','#00f0ff'); c2.setAttribute('stroke-width','1'); g.appendChild(c2); } const txt=document.createElementNS(svgNS,'text'); txt.setAttribute('x',s.x); txt.setAttribute('y',s.y+5); txt.setAttribute('text-anchor','middle'); txt.setAttribute('fill','#bfefff'); txt.textContent=s.id; g.appendChild(txt); svg.appendChild(g); });
  // arrow
  const arrow = document.createElementNS(svgNS,'path'); arrow.setAttribute('d','M100 70 C160 20 200 20 220 70'); arrow.setAttribute('fill','none'); arrow.setAttribute('stroke','#7c3aed'); arrow.setAttribute('stroke-width','2'); svg.appendChild(arrow);
  const label = document.createElementNS(svgNS,'text'); label.setAttribute('x',160); label.setAttribute('y',36); label.setAttribute('text-anchor','middle'); label.setAttribute('fill','#9aa5b1'); label.textContent='letra | dígito (letras iniciales)'; svg.appendChild(label);
}

function runAutomatonTest(text,container){ // simple simulate and highlight acceptance
  const accepted = /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(text);
  container.querySelectorAll('svg').forEach(s=>{ s.style.boxShadow = accepted ? '0 0 12px rgba(34,197,94,0.18)' : '0 0 12px rgba(255,77,77,0.14)'; });
  if(!accepted) alert('No es un identificador válido según el autómata.');
}

// -------------------- UI wiring --------------------

module.exports = { TOKEN_TYPES, Lexer, shuntingYard, buildAST, buildSymbolTable };
