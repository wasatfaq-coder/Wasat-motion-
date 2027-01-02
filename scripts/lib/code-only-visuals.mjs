import {readFileSync} from 'node:fs';
import {posix} from 'node:path';
import ts from 'typescript';

// Source-level check, not a provenance detector. Only required for opted-in topics.
const visualAsset = /\.(?:png|jpe?g|gif|webp|avif|bmp|tiff?|ico|svgz?|apng|heic|heif|jxl|pdf|mp4|webm|mov|m4v|avi|mkv|lottie|glb|gltf)(?:[?#].*)?$/i;
const imageData = /^data:(?:image|video|application\/pdf|model\/gltf)/i;
const fontAsset = /\.(?:woff2?|otf|ttf)(?:[?#].*)?$/i;
const externalAddress = /^(?:https?:|\/\/|blob:)/i;
const imageTags = new Set(['image','img','picture','video','offthreadvideo','html5video','iframe','object','embed','foreignobject','canvas','feimage']);
const graphicsSrc = ['href','xlink:href','xlinkhref','src','srcset'];
const pathOf = (p) => p.replaceAll('\\', '/').replace(/^\.\//, '');
const nonempty = (s) => typeof s === 'string' && s.trim().length > 0;
const usedInOwnFile = (name, sources) => {
  const clean = pathOf(name);
  if (clean.startsWith('/') || /^[a-z]:/i.test(clean) || clean.split('/').includes('..')) return false;
  return sources.some((file) => file.path === clean || file.path.endsWith('/' + clean));
};
const valueOf = (node) => {
  if (!node) return null;
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isJsxExpression(node) || ts.isParenthesizedExpression(node)) return valueOf(node.expression);
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const lhs = valueOf(node.left), rhs = valueOf(node.right);
    return lhs === null || rhs === null ? null : lhs + rhs;
  }
  return null;
};
const finalName = (node, f) => node.getText(f).split('.').at(-1).toLowerCase();
const hasVisualAsset = (value) => visualAsset.test(value.trim()) || imageData.test(value.trim());

function inspectFile(file, fail) {
  const source = file.source;
  const path = file.path;
  const f = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true,
    /\.tsx?$/.test(path) ? (path.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS) : /\.jsx?$/.test(path) ? ts.ScriptKind.JSX : ts.ScriptKind.Unknown);
  const knownImageAliases = new Set();
  const report = (node, what) => {
    const {line} = f.getLineAndCharacterOfPosition(node.getStart(f));
    fail(`${path}:${line + 1}: ${what}`);
  };
  const importCheck = (node) => {
    const v = valueOf(node) ?? '';
    if (hasVisualAsset(v)) report(node, `visual asset «${v}» is not SVG drawn in source code`);
    if (externalAddress.test(v)) report(node, 'remote imports are not permitted in production visual source');
    // Shared visual primitives and rigs are fine; importing another topic's scene/character isn't.
    if (/^(?:\.{1,2}\/)/.test(v)) {
      const currentMatch = path.match(/(?:^|\/)src\/projects\/([^/]+)\//);
      const target = posix.normalize(posix.join(posix.dirname(path), v));
      const targetMatch = target.match(/(?:^|\/)src\/projects\/([^/]+)(?:\/|$)/);
      if (currentMatch && targetMatch && currentMatch[1] !== targetMatch[1])
        report(node, `imports another topic «${targetMatch[1]}»; reuse shared primitives instead`);
    }
  };
  for (const statement of f.statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    const bindings = statement.importClause?.namedBindings;
    if (bindings && ts.isNamedImports(bindings))
      for (const binding of bindings.elements) if (imageTags.has((binding.propertyName ?? binding.name).text.toLowerCase()))
        knownImageAliases.add(binding.name.text.toLowerCase());
  }
  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier) importCheck(node.moduleSpecifier);
    }
    if (ts.isNewExpression(node)) {
      const name = finalName(node.expression, f);
      if (name === 'image' || name === 'imagebitmap')
        report(node, 'image loading is forbidden; draw it in SVG source');
      if (name === 'url' && hasVisualAsset(valueOf(node.arguments?.[0]) ?? ''))
        report(node, 'visual asset loading is forbidden; draw it in SVG source');
    }
    if (ts.isCallExpression(node)) {
      const name = finalName(node.expression, f);
      if (name === 'require' || node.expression.kind === ts.SyntaxKind.ImportKeyword) importCheck(node.arguments[0] ?? node);
      if (name === 'staticfile' || name === 'url' || name === 'load' || name === 'loadasync') {
        const value = valueOf(node.arguments[0]);
        if (value !== null && hasVisualAsset(value)) report(node, 'visual asset loading is forbidden; draw it in SVG source');
      }
      if (name === 'createelement' || name === 'createelementns') {
        const tag = valueOf(node.arguments[name === 'createelementns' ? 1 : 0])?.toLowerCase();
        if (tag && imageTags.has(tag)) report(node, `<${tag}> is forbidden in a code-only visual`);
      }
      if (name === 'fetch') {
        const value = valueOf(node.arguments[0]);
        if (value !== null && (hasVisualAsset(value) || externalAddress.test(value)))
          report(node, 'fetching external content inside a production visual is forbidden');
      }
    }
    if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
      const tag = finalName(node.tagName, f);
      if (imageTags.has(tag) || knownImageAliases.has(tag)) report(node, `<${tag}> is forbidden in a code-only visual`);
      for (const attr of node.attributes.properties) {
        if (ts.isJsxAttribute(attr) && graphicsSrc.includes(attr.name.getText(f).toLowerCase())
            && hasVisualAsset(valueOf(attr.initializer) ?? ''))
          report(attr, 'visual file references are forbidden; draw them in SVG source');
      }
      if (tag === 'use') {
        const href = node.attributes.properties.find((attr) => ts.isJsxAttribute(attr) && graphicsSrc.includes(attr.name.getText(f).toLowerCase()));
        const v = href ? valueOf(href.initializer) : null;
        if (!v || !/^#[\w.:-]+$/.test(v))
          report(node, '<use> requires a literal local SVG fragment such as href="#part"');
      }
    }
    if (ts.isStringLiteralLike(node) || ts.isTemplateExpression(node)) {
      const v = ts.isTemplateExpression(node) ? node.getText(f) : node.text;
      if (imageData.test(v.trim()) || /<\s*(?:[^<:\s]+:)?(?:img|image|picture|video|iframe|foreignObject|feImage|canvas)\b/i.test(v))
        report(node, 'embedded image/media markup is forbidden in code-only visuals');
      for (const match of v.matchAll(/url\(\s*['"]?([^)'"]+)['"]?\s*\)/gi)) {
        const u = match[1].trim();
        if (!/^#[\w.:-]+$/.test(u) && !fontAsset.test(u)) report(node, `external CSS url(«${u}») is not code-drawn SVG`);
      }
      for (const match of v.matchAll(/<use\b[^>]*?\b(?:xlink:)?href\s*=\s*['"]([^'"]+)['"]/gi))
        if (!/^#[\w.:-]+$/.test(match[1])) report(node, 'SVG markup <use> may reference local fragments only');
    }
    ts.forEachChild(node, visit);
  }
  visit(f);
}

export function checkCodeOnlyVisuals(register, sourceFiles, add) {
  if (register?.codeOnlyVisuals?.required !== true) return;
  const fail = (message) => add('error', `code-only visuals: ${message}`);
  const files = [];
  for (const entry of sourceFiles ?? []) {
    const rawPath = typeof entry === 'string' ? entry : entry.path;
    if (!nonempty(rawPath)) { fail('source file has no path'); continue; }
    const path = pathOf(rawPath);
    try { files.push({path, source: typeof entry === 'string' ? readFileSync(entry,'utf8') : entry.source}); }
    catch { fail(`cannot read ${path}`); }
  }
  for (const file of files) {
    if (typeof file.source !== 'string') { fail(`cannot read ${file.path}`); continue; }
    if (/\.[cm]?[jt]sx?$/.test(file.path)) inspectFile(file, fail);
    if (/\.css$/i.test(file.path)) {
      for (const match of file.source.matchAll(/url\(\s*['"]?([^)'"]+)['"]?\s*\)/gi)) {
        const url = match[1].trim();
        if (!/^#[\w.:-]+$/.test(url) && !fontAsset.test(url)) fail(`${file.path}: visual CSS reference «${url}» is forbidden`);
      }
      if (/@import\s*['"](?:https?:|\/\/)/i.test(file.source)) fail(`${file.path}: remote CSS imports are forbidden`);
    }
  }

  const declared = register.codeOnlyVisuals.characters ?? [];
  if (!Array.isArray(declared)) { fail('characters must be an array'); return; }
  const byId = new Map();
  const signatures = new Map();
  for (const c of declared) {
    if (!c || !nonempty(c.id)) { fail('character needs a unique id'); continue; }
    if (byId.has(c.id)) { fail(`character id «${c.id}» is repeated`); continue; }
    byId.set(c.id, c);
    const required = ['role','silhouette','clothing','designSource'];
    for (const field of required) if (!nonempty(c[field])) fail(`character «${c.id}» needs ${field}`);
    if (!Array.isArray(c.props) || c.props.some((item) => !nonempty(item))) fail(`character «${c.id}»: props must be an array of names (or [])`);
    if (nonempty(c.designSource) && !usedInOwnFile(c.designSource, files))
      fail(`character «${c.id}»: designSource must resolve to this topic's source`);
    if (nonempty(c.silhouette) && nonempty(c.clothing) && Array.isArray(c.props)) {
      const signature = [c.silhouette,c.clothing,...c.props].map((s) => String(s).toLowerCase().trim().replace(/\s+/g,' ')).join('|');
      if (signatures.has(signature)) fail(`characters «${signatures.get(signature)}» and «${c.id}» describe the same design`);
      else signatures.set(signature, c.id);
    }
  }
  const used = new Set();
  for (const [id, scene] of Object.entries(register.scenes ?? {})) {
    if (scene?.characters === undefined) continue;
    if (!Array.isArray(scene.characters)) { fail(`scene «${id}»: characters must be an array of ids`); continue; }
    for (const c of scene.characters) {
      if (!byId.has(c)) fail(`scene «${id}» uses undeclared character «${c}»`);
      else used.add(c);
    }
  }
  for (const id of byId.keys()) if (!used.has(id)) fail(`character «${id}» is not assigned to a scene`);
}
