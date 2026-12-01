import ts from "typescript";
import type { FunctionInfo } from "./types.js";

export const SOURCE_EXTENSIONS = [
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".mts",
  ".cts",
];

export function isSourceFile(path: string): boolean {
  if (path.endsWith(".d.ts")) return false;
  return SOURCE_EXTENSIONS.some((ext) => path.endsWith(ext));
}

function scriptKind(path: string): ts.ScriptKind {
  if (path.endsWith(".tsx")) return ts.ScriptKind.TSX;
  if (path.endsWith(".jsx")) return ts.ScriptKind.JSX;
  if (/\.[mc]?js$/.test(path)) return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
}

function isFunctionLike(node: ts.Node): node is ts.FunctionLikeDeclaration {
  return (
    ts.isFunctionDeclaration(node) ||
    ts.isFunctionExpression(node) ||
    ts.isArrowFunction(node) ||
    ts.isMethodDeclaration(node) ||
    ts.isConstructorDeclaration(node) ||
    ts.isGetAccessorDeclaration(node) ||
    ts.isSetAccessorDeclaration(node)
  );
}

/** One decision point per branch, loop, catch and short-circuit operator. */
function decisionPoints(node: ts.Node): number {
  switch (node.kind) {
    case ts.SyntaxKind.IfStatement:
    case ts.SyntaxKind.ConditionalExpression:
    case ts.SyntaxKind.ForStatement:
    case ts.SyntaxKind.ForInStatement:
    case ts.SyntaxKind.ForOfStatement:
    case ts.SyntaxKind.WhileStatement:
    case ts.SyntaxKind.DoStatement:
    case ts.SyntaxKind.CatchClause:
    case ts.SyntaxKind.CaseClause:
      return 1;
    case ts.SyntaxKind.BinaryExpression: {
      const op = (node as ts.BinaryExpression).operatorToken.kind;
      return op === ts.SyntaxKind.AmpersandAmpersandToken ||
        op === ts.SyntaxKind.BarBarToken ||
        op === ts.SyntaxKind.QuestionQuestionToken ||
        op === ts.SyntaxKind.AmpersandAmpersandEqualsToken ||
        op === ts.SyntaxKind.BarBarEqualsToken ||
        op === ts.SyntaxKind.QuestionQuestionEqualsToken
        ? 1
        : 0;
    }
    default:
      return 0;
  }
}

/** Complexity of a function body, not counting nested functions. */
function complexityOf(fn: ts.FunctionLikeDeclaration): number {
  let total = 1;
  const visit = (node: ts.Node): void => {
    if (isFunctionLike(node)) return; // nested functions are scored on their own
    total += decisionPoints(node);
    ts.forEachChild(node, visit);
  };
  if (fn.body) ts.forEachChild(fn.body, visit);
  return total;
}

function nameOf(fn: ts.FunctionLikeDeclaration, source: ts.SourceFile): string {
  if (ts.isConstructorDeclaration(fn)) {
    const cls = fn.parent;
    return `${ts.isClassLike(cls) && cls.name ? cls.name.text : "class"}.constructor`;
  }
  if (fn.name) {
    const own = fn.name.getText(source);
    const cls = fn.parent;
    if (ts.isClassLike(cls) && cls.name) return `${cls.name.text}.${own}`;
    return own;
  }
  // const foo = () => {}  /  foo: function () {}
  const parent = fn.parent;
  if (ts.isVariableDeclaration(parent) || ts.isPropertyAssignment(parent)) {
    return parent.name.getText(source);
  }
  if (ts.isPropertyDeclaration(parent) && ts.isClassLike(parent.parent)) {
    const cls = parent.parent.name?.text ?? "class";
    return `${cls}.${parent.name.getText(source)}`;
  }
  const line = source.getLineAndCharacterOfPosition(fn.getStart(source)).line;
  return `<anonymous:${line + 1}>`;
}

/** Every function in a JS/TS file, with its line range and complexity. */
export function analyzeFunctions(
  path: string,
  sourceText: string,
): FunctionInfo[] {
  const source = ts.createSourceFile(
    path,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    scriptKind(path),
  );
  const found: FunctionInfo[] = [];
  const visit = (node: ts.Node): void => {
    if (isFunctionLike(node) && node.body) {
      const start = source.getLineAndCharacterOfPosition(node.getStart(source));
      const end = source.getLineAndCharacterOfPosition(node.getEnd());
      found.push({
        name: nameOf(node, source),
        startLine: start.line + 1,
        endLine: end.line + 1,
        complexity: complexityOf(node),
      });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}
