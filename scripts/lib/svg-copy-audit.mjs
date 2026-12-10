import path from 'node:path';
import ts from 'typescript';

const primitive='src/components/SvgCopy.tsx';
const roles=new Set(['callout','chart-label','chart-value','chapter-mark','ui-label','object-marking','cover-title']);
const sourceString=source=>source?.getText().replace(/\s+/gu,' ').trim();
const words=text=>text.trim().split(/\s+/u).filter(word=>/[\p{L}\p{N}]/u.test(word)).length;
const limits={'callout':5,'chart-label':6,'chart-value':7,'chapter-mark':6,'ui-label':5,'object-marking':3};

// Keep legacy *topic-owned* artwork compatible. Shared/core code and ordered topics
// fail closed, even when a legacy topic audit reads shared files.
export const svgCopySeverity=(isTopicArtwork,ordered)=>isTopicArtwork&&!ordered?'warn':'error';

export function svgCopyProblems(text,file) {
  const clean=path.normalize(file).split(path.sep).join('/');
  const tree=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true,/\.tsx$/u.test(file)?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  const errors=[],opaque=/\x3ctext(?=[\s/>])/giu;
  const fail=(node,message)=>{
    const line=tree.getLineAndCharacterOfPosition(node.getStart(tree)).line+1;
    errors.push({line,message});
  };
  const names=new Map();
  for(const s of tree.statements){
    if(!ts.isImportDeclaration(s)||!ts.isStringLiteral(s.moduleSpecifier))continue;
    const dest=s.moduleSpecifier.text;
    if(!dest.startsWith('.')||path.posix.normalize(path.posix.join(path.posix.dirname(clean),dest)).replace(/\.[jt]sx?$/u,'')!==primitive.slice(0,-4))continue;
    const bindings=s.importClause?.namedBindings;
    if(bindings&&ts.isNamedImports(bindings))for(const e of bindings.elements)names.set(e.name.text,e.propertyName?.text??e.name.text);
  }
  function visit(node){
    if(ts.isJsxOpeningElement(node)||ts.isJsxSelfClosingElement(node)){
      const tag=node.tagName.getText(tree);
      if(tag.toLowerCase()==='text'||tag.toLowerCase()==='svg:text'){
        // One exact rendering primitive. No exemption for the module's other
        // text, for a handcrafted data attribute, or for an entire product file.
        const props=Array.from(node.attributes.properties);
        const exactEmitter=clean===primitive&&ts.isJsxSelfClosingElement(node)&&
          ts.isArrowFunction(node.parent)&&ts.isVariableDeclaration(node.parent.parent)&&
          node.parent.parent.name.getText(tree)==='drawCopy'&&
          props.length===2&&ts.isJsxSpreadAttribute(props[0])&&props[0].expression.getText(tree)==='props'&&
          sourceString(props[1])==='data-wasat-copy={purpose}';
        if(!exactEmitter)fail(node,'raw SVG <text>; use a purpose-labelled annotation, a frontal caption, or the cover layout');
      }
      const kind=names.get(tag);
      if(kind==='SvgLabel'){
        const attrs=node.attributes.properties.filter(p=>ts.isJsxAttribute(p)&&p.name.getText(tree)==='purpose');
        const attr=attrs[0],value=attr?.initializer;
        if(attrs.length!==1||!value||!ts.isStringLiteral(value)||!roles.has(value.text)){
          fail(node,'SvgLabel requires one known literal purpose (no generic suppression or caption purpose)');
        }else{
          if(value.text==='cover-title'&&clean!=='src/components/AnatomyCover.tsx')
            fail(node,'cover-title belongs to the cover layout only');
          const parent=node.parent;
          if(ts.isJsxElement(parent)){
            const children=parent.children;
            if(children.every(c=>ts.isJsxText(c)||ts.isJsxExpression(c)&&c.expression&&ts.isStringLiteral(c.expression))){
              const flat=children.map(c=>ts.isJsxText(c)?c.getText(tree):c.expression.text).join(' ');
              if(value.text==='chart-value'&&flat.trim()&&!/\p{N}/u.test(flat))
                fail(node,'a literal chart-value needs a number; use a named label for qualitative data');
              if(words(flat)>(limits[value.text]??Infinity))fail(node,'prose does not belong in this SVG label; use the frontal caption layer or remove it');
            }
          }
        }
      }else if(kind==='FrontalCaption'){
        if(node.attributes.properties.some(p=>ts.isJsxAttribute(p)&&['transform','rotate'].includes(p.name.getText(tree))))
          fail(node,'a frontal caption cannot have a projected text transform');
        for(let owner=node.parent;owner;owner=owner.parent){
          if(ts.isJsxElement(owner)&&owner.openingElement.tagName.getText(tree)==='g'&&
              owner.openingElement.attributes.properties.some(p=>ts.isJsxAttribute(p)&&p.name.getText(tree)==='transform')){
            fail(node,'move the frontal caption out of the transformed drawing group');break;
          }
          if(ts.isFunctionLike(owner))break;
        }
      } else if((tag==='SvgLabel'||tag==='FrontalCaption')&&!kind){
        fail(node,'use the shared SvgCopy annotation/overlay components, not a local replacement');
      }
    }else if(ts.isStringLiteralLike(node)||ts.isTemplateLiteralToken(node)){
      for(const _ of node.text.matchAll(opaque))fail(node,'serialized raw SVG <text>; use the purpose-labelled JSX annotation or frontal layer');
    }else if(ts.isCallExpression(node)&&node.arguments.length&&/^(?:React\.)?createElement$/u.test(node.expression.getText(tree))&&
      ts.isStringLiteral(node.arguments[0])&&node.arguments[0].text.toLowerCase()==='text'){
      fail(node,'unclassified SVG text created through createElement');
    }
    ts.forEachChild(node,visit);
  }
  visit(tree);
  return errors;
}
