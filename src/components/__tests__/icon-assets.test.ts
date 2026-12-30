/// <reference types="node" />
import { describe, expect, it } from '@jest/globals';
import { createHash } from 'crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import ts from 'typescript';

/**
 * Integrity contract for the approved primary icon set: real PNG files,
 * 512×512, RGBA with a working alpha channel (transparent background, so
 * `resizeMode="contain"` and `tintColor` are technically safe).
 */

const ICONS_DIR = join(__dirname, '..', '..', '..', 'assets', 'images', 'icons');
const SRC_DIR = join(__dirname, '..', '..');
const PRIMARY = [
  'oil.png',
  'oil-filter.png',
  'brakes.png',
  'tires.png',
  'wrench.png',
  'history.png',
  'list.png',
  'odometer.png',
  'fuel.png',
  'edit.png',
  'edit-bold.png',
  'settings.png',
  'oil-drop.png',
  'workshop.png',
  'document.png',
  'coins.png',
  'shield.png',
  'itv.png',
  'calendar.png',
  'delete.png',
  'delete-bold.png',
  'backup.png',
  'export.png',
  'bell.png',
  'eye.png',
  'swap.png',
];

const ICON_NAMES = [
  'oil',
  'oilBold',
  'oilFilter',
  'oilFilterBold',
  'brakes',
  'tires',
  'wrench',
  'history',
  'list',
  'odometer',
  'fuel',
  'edit',
  'editBold',
  'settings',
  'oilDrop',
  'oilDropBold',
  'gear',
  'workshop',
  'workshopBold',
  'document',
  'documentBold',
  'coins',
  'coinsBold',
  'shield',
  'itv',
  'calendar',
  'calendarBold',
  'delete',
  'backup',
  'export',
  'bell',
  'eye',
  'swap',
];

/** Path segments (case-insensitive) that never count as production usage. */
const TEST_SEGMENTS = new Set(['__tests__', '__mocks__', 'mocks', '__fixtures__', 'fixtures']);
const TEST_FILE = /\.(test|spec)\.tsx?$/i;
/** The registry itself does not count as a usage site. */
const REGISTRY_FILE = 'app-icon.tsx';

function productionFiles(rootDir: string): string[] {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!TEST_SEGMENTS.has(entry.name.toLowerCase())) walk(join(dir, entry.name));
      } else if (
        /\.tsx?$/i.test(entry.name) &&
        !TEST_FILE.test(entry.name) &&
        entry.name.toLowerCase() !== REGISTRY_FILE
      ) {
        files.push(join(dir, entry.name));
      }
    }
  };
  walk(rootDir);
  return files;
}

function unwrap(expr: ts.Expression): ts.Expression {
  while (
    ts.isNonNullExpression(expr) ||
    ts.isAsExpression(expr) ||
    ts.isSatisfiesExpression(expr) ||
    ts.isParenthesizedExpression(expr)
  ) {
    expr = expr.expression;
  }
  return expr;
}

/**
 * Structural check: walks the TSX AST of one file and returns the icon names
 * actually fed to `<AppIcon name=…>` — either string literals or the values
 * of a same-file object map that a `name={MAP[key]}` expression dereferences.
 * Comments, orphan constants and literals unrelated to AppIcon never count.
 */
function appIconNamesIn(file: string): Set<string> {
  const text = readFileSync(file, 'utf-8');
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const names = new Set<string>();

  // Object literals bound to identifiers — potential icon-name maps.
  const objectMaps = new Map<string, Set<string>>();
  const collectMap = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      const init = unwrap(node.initializer);
      if (ts.isObjectLiteralExpression(init)) {
        const values = new Set<string>();
        for (const prop of init.properties) {
          if (ts.isPropertyAssignment(prop)) {
            const value = unwrap(prop.initializer);
            if (ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value)) {
              values.add(value.text);
            }
          }
        }
        objectMaps.set(node.name.text, values);
      }
    }
    ts.forEachChild(node, collectMap);
  };
  collectMap(sf);

  const rootIdentifier = (expr: ts.Expression): ts.Identifier | undefined => {
    const inner = unwrap(expr);
    if (ts.isElementAccessExpression(inner) || ts.isPropertyAccessExpression(inner)) {
      return rootIdentifier(inner.expression);
    }
    return ts.isIdentifier(inner) ? inner : undefined;
  };

  const addFromNameExpression = (expr: ts.Expression): void => {
    const visit = (node: ts.Node): void => {
      if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
        names.add(node.text);
      }
      if (ts.isElementAccessExpression(node) || ts.isPropertyAccessExpression(node)) {
        const id = rootIdentifier(node);
        const values = id ? objectMaps.get(id.text) : undefined;
        if (values) for (const v of values) names.add(v);
      }
      ts.forEachChild(node, visit);
    };
    visit(expr);
  };

  // AppIcon takes `name`; MintFieldRow forwards `icon` to its inner AppIcon.
  const iconAttrs: Record<string, string> = { AppIcon: 'name', MintFieldRow: 'icon' };

  const visit = (node: ts.Node): void => {
    const attr =
      ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)
        ? iconAttrs[node.tagName.getText(sf)]
        : undefined;
    if ((ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && attr !== undefined) {
      for (const prop of node.attributes.properties) {
        if (ts.isJsxAttribute(prop) && prop.name.getText(sf) === attr && prop.initializer) {
          if (ts.isStringLiteral(prop.initializer)) {
            names.add(prop.initializer.text);
          } else if (ts.isJsxExpression(prop.initializer) && prop.initializer.expression) {
            addFromNameExpression(prop.initializer.expression);
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return names;
}

function iconUsedInProduction(files: string[], name: string): boolean {
  return files.some((file) => appIconNamesIn(file).has(name));
}

interface PngHeader {
  width: number;
  height: number;
  /** 6 = truecolour with alpha (RGBA). */
  colorType: number;
  bitDepth: number;
}

function readPngHeader(path: string): PngHeader {
  const buf = readFileSync(path);
  const magic = buf.subarray(0, 8);
  expect(Array.from(magic)).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bitDepth: buf[24],
    colorType: buf[25],
  };
}

describe('primary icon assets', () => {
  it.each(PRIMARY)('%s is a 512×512 transparent PNG', (name) => {
    const path = join(ICONS_DIR, 'primary', name);
    expect(existsSync(path)).toBe(true);
    const header = readPngHeader(path);
    expect(header.width).toBe(512);
    expect(header.height).toBe(512);
    expect(header.bitDepth).toBe(8);
    expect(header.colorType).toBe(6); // RGBA — alpha channel present
  });

  it('ships no duplicated assets (distinct hashes)', () => {
    const hashes = PRIMARY.map((name) =>
      createHash('sha256')
        .update(readFileSync(join(ICONS_DIR, 'primary', name)))
        .digest('hex'),
    );
    expect(new Set(hashes).size).toBe(PRIMARY.length);
  });

  it('has at least one production usage site for every registered icon name', () => {
    // Registered names must be rendered by production code — a
    // registered-but-unused asset means an approved icon was never integrated.
    const files = productionFiles(SRC_DIR);
    expect(files.length).toBeGreaterThan(0);
    for (const name of ICON_NAMES) {
      expect(iconUsedInProduction(files, name)).toBe(true);
    }
  });

  it('counts only real production usage — literals and dereferenced maps', () => {
    const root = mkdtempSync(join(tmpdir(), 'icon-usage-'));
    try {
      writeFileSync(
        join(root, 'screen.tsx'),
        [
          "const ICON_MAP = { oil: 'mappedIcon' } as const;",
          "const orphan = 'orphanIcon';",
          'export const S = () => (',
          '  <>',
          '    <AppIcon name="realIcon" />',
          '    <AppIcon name={ICON_MAP[k]} />',
          "    <AppIcon name={other} /> /* 'blockIcon' */ // 'inlineIcon'",
          '  </>',
          ');',
        ].join('\n'),
      );
      writeFileSync(join(root, 'screen.test.tsx'), "const ghost = 'testOnlyIcon';\nexport {};\n");
      const mocksDir = join(root, 'Mocks');
      mkdirSync(mocksDir);
      writeFileSync(
        join(mocksDir, 'stub.tsx'),
        'export const M = () => <AppIcon name="mockIcon" />;\n',
      );
      const specsDir = join(root, '__TESTS__');
      mkdirSync(specsDir);
      writeFileSync(join(specsDir, 'x.tsx'), "export const g = 'caseTestIcon';\n");

      const files = productionFiles(root);
      // Positive: direct literal and map-dereferenced names count.
      expect(iconUsedInProduction(files, 'realIcon')).toBe(true);
      expect(iconUsedInProduction(files, 'mappedIcon')).toBe(true);
      // Negative: comments, orphan constants, unresolved expressions and
      // anything inside test/mocks paths never count.
      expect(iconUsedInProduction(files, 'inlineIcon')).toBe(false);
      expect(iconUsedInProduction(files, 'blockIcon')).toBe(false);
      expect(iconUsedInProduction(files, 'orphanIcon')).toBe(false);
      expect(iconUsedInProduction(files, 'mockIcon')).toBe(false);
      expect(iconUsedInProduction(files, 'caseTestIcon')).toBe(false);
      expect(iconUsedInProduction(files, 'testOnlyIcon')).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('keeps the credits placeholder and the provisional secondary slot', () => {
    expect(existsSync(join(ICONS_DIR, 'ATTRIBUTION.md'))).toBe(true);
    expect(existsSync(join(ICONS_DIR, 'secondary'))).toBe(true);
    const attribution = readFileSync(join(ICONS_DIR, 'ATTRIBUTION.md'), 'utf-8');
    for (const name of PRIMARY) {
      expect(attribution).toContain(`primary/${name}`);
    }
  });
});
