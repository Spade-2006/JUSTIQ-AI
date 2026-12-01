import fs from 'fs';
import path from 'path';

export function formatFileContent(content) {
  // 1. Convert block comments /** ... */ to single-line // comments
  content = content.replace(/^[ \t]*\/\*[\s\S]*?\*\//gm, (match) => {
    if (match.includes('eslint-disable')) return match;
    const lines = match
      .replace(/^\s*\/\*+/, '')
      .replace(/\*+\/\s*$/, '')
      .split('\n')
      .map((l) => l.replace(/^\s*\*\s?/, '').trim())
      .filter((l) => l && !l.startsWith('@param') && !l.startsWith('@returns') && !l.startsWith('@typedef'));

    if (lines.length === 0) return '';
    return lines.map((l) => `// ${l}`).join('\n');
  });

  // 2. Expand single-line if statements like "if (!file) return;" into block with Allman braces
  content = content.replace(
    /^([ \t]*)if\s*\(([^)\n]+)\)\s+([^;{}\n]+;)$/gm,
    (match, indent, cond, stmt) => {
      return `${indent}if (${cond.trim()})\n${indent}{\n${indent}  ${stmt.trim()}\n${indent}}`;
    }
  );

  // 3. Format function declarations & expressions:
  // export function foo(...) { -> export function foo(...)\n{
  // export async function POST(...) { -> export async function POST(...)\n{
  content = content.replace(
    /^([ \t]*)(export\s+)?(default\s+)?(async\s+)?function(?:\s+[\w$]+)?\s*\((?:[^()]*|\([^()]*\))*\)\s*\{$/gm,
    (match, indent) => {
      const decl = match.slice(indent.length, -1).trim();
      return `${indent}${decl}\n${indent}{`;
    }
  );

  // 4. Format arrow functions with block bodies:
  // const foo = (bar) => { -> const foo = (bar) =>\n{
  // const foo = async (bar) => { -> const foo = async (bar) =>\n{
  content = content.replace(
    /^([ \t]*)(?:const|let|var)\s+[\w$]+\s*=\s*(?:async\s*)?(?:\([^()]*\)|\w+)\s*=>\s*\{$/gm,
    (match, indent) => {
      const decl = match.slice(indent.length, -1).trim();
      return `${indent}${decl}\n${indent}{`;
    }
  );

  // 5. Format class methods / constructor:
  // constructor(...) { -> constructor(...)\n{
  content = content.replace(
    /^([ \t]*)(?:async\s+)?([a-zA-Z0-9_$]+)\s*\((?:[^()]*|\([^()]*\))*\)\s*\{$/gm,
    (match, indent, name) => {
      if (['if', 'for', 'while', 'switch', 'catch', 'function'].includes(name)) return match;
      const decl = match.slice(indent.length, -1).trim();
      return `${indent}${decl}\n${indent}{`;
    }
  );

  // 6. Format if statements:
  // if (...) { -> if (...)\n{
  content = content.replace(
    /^([ \t]*)if\s*\(([\s\S]*?)\)\s*\{$/gm,
    (match, indent, cond) => {
      return `${indent}if (${cond.trim()})\n${indent}{`;
    }
  );

  // 7. Format else if:
  // } else if (...) { -> }\nelse if (...)\n{
  content = content.replace(
    /^([ \t]*)\}\s*else if\s*\(([\s\S]*?)\)\s*\{$/gm,
    (match, indent, cond) => {
      return `${indent}}\n${indent}else if (${cond.trim()})\n${indent}{`;
    }
  );

  // 8. Format else:
  // } else { -> }\nelse\n{
  content = content.replace(
    /^([ \t]*)\}\s*else\s*\{$/gm,
    (match, indent) => {
      return `${indent}}\n${indent}else\n${indent}{`;
    }
  );

  // 9. Format try:
  // try { -> try\n{
  content = content.replace(
    /^([ \t]*)try\s*\{$/gm,
    (match, indent) => {
      return `${indent}try\n${indent}{`;
    }
  );

  // 10. Format catch:
  // } catch (...) { -> }\ncatch (...)\n{
  content = content.replace(
    /^([ \t]*)\}\s*catch(?:\s*\(([\s\S]*?)\))?\s*\{$/gm,
    (match, indent, err = '') => {
      const errPart = err ? ` (${err.trim()})` : '';
      return `${indent}}\n${indent}catch${errPart}\n${indent}{`;
    }
  );

  // 11. Format finally:
  // } finally { -> }\nfinally\n{
  content = content.replace(
    /^([ \t]*)\}\s*finally\s*\{$/gm,
    (match, indent) => {
      return `${indent}}\n${indent}finally\n${indent}{`;
    }
  );

  // 12. Format switch statements:
  content = content.replace(
    /^([ \t]*)switch\s*\(([\s\S]*?)\)\s*\{$/gm,
    (match, indent, cond) => {
      return `${indent}switch (${cond.trim()})\n${indent}{`;
    }
  );

  // 13. Format while and for statements:
  content = content.replace(
    /^([ \t]*)for\s*\(([\s\S]*?)\)\s*\{$/gm,
    (match, indent, cond) => {
      return `${indent}for (${cond.trim()})\n${indent}{`;
    }
  );
  content = content.replace(
    /^([ \t]*)while\s*\(([\s\S]*?)\)\s*\{$/gm,
    (match, indent, cond) => {
      return `${indent}while (${cond.trim()})\n${indent}{`;
    }
  );

  // 14. Clean up any accidental 3+ consecutive newlines
  content = content.replace(/\n{3,}/g, '\n\n');

  return content;
}
