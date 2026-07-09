# Analizador Léxico y Sintáctico - Proyecto ISC

Proyecto educativo realizado únicamente con HTML, CSS y JavaScript puro.

Estructura:

- index.html
- style.css
- script.js
- README.md

Descripción breve:

Este proyecto implementa un mini compilador educativo que realiza:
- Análisis léxico (tokenización) con línea y columna.
- Parser (algoritmo Shunting Yard) para respetar precedencia y asociatividad.
- Construcción de AST (árbol sintáctico) a partir de RPN.
- Detección de errores léxicos, sintácticos y semánticos (p.ej. división por cero, identificadores no definidos).
- Visualización del árbol sintáctico (texto y SVG).
- Autómata finito visual interactivo para identificadores.
- Tabla de símbolos automática y exportación de resultados (JSON/TXT/PDF mediante imprimir).

Cómo funciona (resumen técnico):

- Lexer: recorre el texto caracter por caracter, identificando números (enteros y decimales), cadenas, identificadores, palabras reservadas, operadores (incluyendo multi-caracter), paréntesis, llaves, comentarios y errores léxicos. Cada token incluye tipo, valor y posición (línea y columna).
- Parser: usa el algoritmo Shunting Yard para convertir infix -> RPN considerando precedencia y asociatividad, y detecta operadores unarios (+/-) correctamente.
- AST: se construye a partir de la RPN usando una pila; operadores binarios consumen dos operandos, unarios consumen uno. Se agregan comprobaciones para evitar errores por operandos faltantes.
- Visualización: el árbol de nodos se dibuja en SVG con cajitas y líneas; además se genera una representación textual legible.
- Tabla de símbolos: recorrido del AST para encontrar asignaciones simples y registrar identificadores; se detectan usos de identificadores sin definición.

Ejecución local:

1. Abrir `index.html` en el navegador (o usar Live Server en VS Code).
2. Escribir expresiones en el editor y pulsar "Analizar".
3. Revisar tokens, errores, tabla de símbolos, árbol textual y visual.

Exportar:

- Botones para exportar tokens, errores y símbolos en JSON.
- Exportación a TXT con click derecho en el botón de tokens.
- Para PDF: usar la función de imprimir del navegador desde la vista de exportación (se abre una ventana con contenido listo para imprimir/guardar como PDF).

Notas sobre integridad y errores evitados:

- Se valida `tokens.length` antes de acceder a `tokens[0]`.
- No hay recursividad infinita: el recorrido de AST es recursivo pero acotado por la estructura del árbol.
- Se evitan nodos nulos al imprimir y se validan operandos antes de usarlos.

Archivo de demostración:

Prueba con las expresiones pre-cargadas en el editor:

```
a+b*c
(a+b)*c
x/(y+2)-5
(a+b)*(c-d)/2
```

Contacto / entrega:

Este proyecto fue preparado para la materia de Autómatas en Ingeniería en Sistemas Computacionales (ISC). El código está comentado en `script.js` para facilitar la exposición.
