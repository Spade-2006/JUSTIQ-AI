import fs from 'fs';
import path from 'path';

export function formatHumanCode(code) {
  // 1. Convert multi-line comments /** ... */ or /* ... */ to single-line // comments
  code = code.replace(/\/\*\*?([\s\S]*?)\*\//g, (match, content) => {
    // If it's a license header or eslint comment, leave alone or make single line
    const lines = content
      .split('\n')
      .map((l) => l.replace(/^\s*\*\s?/, '').trim())
      .filter((l) => l && !l.startsWith('@param') && !l.startsWith('@returns') && !l.startsWith('@typedef'));

    if (lines.length === 0) return '';
    // Join short lines into 1-2 single-line comments
    const joined = lines.join(' ').replace(/\s{2,}/g, ' ');
    if (joined.length <= 120) {
      return `// ${joined}`;
    }
    // If long, wrap into individual // lines
    return lines.map((l) => `// ${l}`).join('\n');
  });

  // 2. Format Allman style braces for functions:
  // function foo(...) { -> function foo(...)\n{
  code = code.replace(
    /^([ \t]*)(export\s+)?(default\s+)?(async\s+)?function(?:\s+[\w$]+)?\s*\((?:[^()]*|\([^()]*\))*\)\s*\{/gm,
    (match, indent, exp = '', def = '', asy = '') => {
      const decl = match.slice(indent.length, -1).trim();
      return `${indent}${decl}\n${indent}{`;
    }
  );

  // 3. Format Allman style for if statements:
  // if (...) { -> if (...)\n{
  code = code.replace(
    /^([ \t]*)if\s*\(([\s\S]*?)\)\s*\{$/gm,
    (match, indent, cond) => {
      return `${indent}if (${cond.trim()})\n${indent}{`;
    }
  );

  // 4. Format Allman style for else if:
  // } else if (...) { -> }\nelse if (...)\n{
  code = code.replace(
    /^([ \t]*)\}\s*else if\s*\(([\s\S]*?)\)\s*\{$/gm,
    (match, indent, cond) => {
      return `${indent}}\n${indent}else if (${cond.trim()})\n${indent}{`;
    }
  );

  // 5. Format Allman style for else:
  // } else { -> }\nelse\n{
  code = code.replace(
    /^([ \t]*)\}\s*else\s*\{$/gm,
    (match, indent) => {
      return `${indent}}\n${indent}else\n${indent}{`;
    }
  );

  // 6. Format Allman style for try:
  // try { -> try\n{
  code = code.replace(
    /^([ \t]*)try\s*\{$/gm,
    (match, indent) => {
      return `${indent}try\n${indent}{`;
    }
  );

  // 7. Format Allman style for catch:
  // } catch (...) { -> }\ncatch (...)\n{
  code = code.replace(
    /^([ \t]*)\}\s*catch(?:\s*\(([\s\S]*?)\))?\s*\{$/gm,
    (match, indent, err = '') => {
      const errPart = err ? ` (${err.trim()})` : '';
      return `${indent}}\n${indent}catch${errPart}\n${indent}{`;
    }
  );

  // 8. Format Allman style for finally:
  // } finally { -> }\nfinally\n{
  code = code.replace(
    /^([ \t]*)\}\s*finally\s*\{$/gm,
    (match, indent) => {
      return `${indent}}\n${indent}finally\n${indent}{`;
    }
  );

  // 9. Clean up any accidental double blank lines
  code = code.replace(/\n{3,}/g, '\n\n');

  return code;
}
