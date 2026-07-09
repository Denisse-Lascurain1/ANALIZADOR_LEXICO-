const fs = require('fs');
// Cargar script.js y eliminar la sección que usa el DOM para poder ejecutar en Node
let src = fs.readFileSync('script.js','utf8');
const domIdx = src.indexOf('document.addEventListener');
if(domIdx !== -1) src = src.slice(0, domIdx);
// Exponer las funciones/clases principales
src += '\nmodule.exports = { TOKEN_TYPES, Lexer, shuntingYard, buildAST, buildSymbolTable };\n';
fs.writeFileSync('script_module_for_tests.js', src, 'utf8');

const mod = require('./script_module_for_tests.js');
const {TOKEN_TYPES, Lexer, shuntingYard, buildAST, buildSymbolTable} = mod;

const samples = [
  {name:'a+b*c', expr:'a+b*c', expect:{root:'+', right:'*'}},
  {name:'(a+b)*c', expr:'(a+b)*c', expect:{root:'*', left:'+'}},
  {name:'x/(y+2)-5', expr:'x/(y+2)-5', expect:{root:'-'}},
  {name:'(a+b)*(c-d)/2', expr:'(a+b)*(c-d)/2', expect:{root:'/','leftOp':'*'}},
  {name:'operadores consecutivos', expr:'a+++b', expect:{error:true}},
  {name:'paren sin cerrar', expr:'(a+b', expect:{error:true}},
  {name:'division por cero', expr:'10/0', expect:{semanticError:true}}
];

function rootOp(ast){ if(!ast) return null; if(ast.nodeType==='BinaryExpression') return ast.operator; if(ast.nodeType==='Program' && ast.body.length===1) return rootOp(ast.body[0]); return null; }

const results = [];
for(const s of samples){
  try{
    const lexer = new Lexer(s.expr);
    const {tokens, errors:lexErrors} = lexer.tokenize();
    const {rpn, errors:syErrors} = shuntingYard(tokens);
    const {ast, errors:astErrors} = buildAST(rpn);
    const {table, errors:semErrors} = ast ? buildSymbolTable(ast) : {table:[], errors:[]};

    const root = rootOp(ast);
    const pass = (()=>{
      if(s.expect.error){ if((lexErrors.length||syErrors.length||astErrors.length)>0) return true; return false; }
      if(s.expect.semanticError){ if(semErrors && semErrors.length>0) return true; return false; }
      if(s.expect.root){ return root === s.expect.root; }
      if(s.expect.left){ if(ast && ast.left) return (ast.left.operator===s.expect.left || ast.left.nodeType==='BinaryExpression' && ast.left.operator===s.expect.left); }
      return true;
    })();

    results.push({sample:s.name, expr:s.expr, tokens:tokens.length, lexErrors:lexErrors.length, syErrors:syErrors.length, astErrors:astErrors.length, semErrors:semErrors.length, root, pass});
  }catch(err){ results.push({sample:s.name, expr:s.expr, error:err.message}); }
}

console.log(JSON.stringify({timestamp:new Date().toISOString(), results}, null, 2));
process.exit(0);
