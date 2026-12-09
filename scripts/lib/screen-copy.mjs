import {readFileSync} from 'node:fs';
import ts from 'typescript';

const banned = /(?:^|[^а-яё])(?:метафора|аналогия)(?=$|\s*[:→·—–-]|\s*$)|(?:условн|вымышленн|выдуманн)[а-яё]*\s+(?:метафор|предмет|механизм|модел)[а-яё]*|(?:не\s+(?:реальн[а-яё]*\s+|физическ[а-яё]*\s+)?схема\s+(?:gpu|чипа|видеокарты))/iu;
const normalize = (s) => String(s ?? '').replace(/\s+/gu,' ').trim();
const looksLikeLabel = (s) => {
  const clean = normalize(s);
  return clean.length <= 110 && banned.test(clean);
};

export function checkScreenCopy(register, sourceFiles, add) {
  if (register?.screenCopy?.noMetaLabels !== true) return;
  for (const path of sourceFiles) {
    const src = readFileSync(path,'utf8');
    const file = ts.createSourceFile(path,src,ts.ScriptTarget.Latest,true);
    const rows = new Set();
    function visit(node) {
      // Only authored string/JSX text, not comments, semantic keys or variable names.
      if ((ts.isJsxText(node) || ts.isStringLiteralLike(node) || ts.isTemplateHead(node)) && looksLikeLabel(node.text)) {
        rows.add(file.getLineAndCharacterOfPosition(node.getStart(file)).line+1);
      }
      ts.forEachChild(node,visit);
    }
    visit(file);
    for (const row of rows) add('error', `screen copy: ${path}:${row} uses a meta-label for an analogy; show the subject and action instead`);
  }
}
