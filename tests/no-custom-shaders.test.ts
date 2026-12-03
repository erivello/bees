import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SOURCE_DIR = fileURLToPath(new URL('../src', import.meta.url));

// ADR 0007: every shader must be TSL node code. WebGL-only shader hooks and
// hand-written GLSL are a defect, so the test fails if any slip into src/.
const FORBIDDEN = [
  /\bShaderMaterial\b/,
  /\bRawShaderMaterial\b/,
  /\bonBeforeCompile\b/,
  /\bGLSL\b/,
  /\bglsl\b/,
  /\.\s*(?:vertexShader|fragmentShader)\s*=/,
];

function sourceFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...sourceFiles(path));
    } else if (entry.isFile() && entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')) {
      files.push(path);
    }
  }
  return files;
}

describe('custom shader policy', () => {
  it('keeps ShaderMaterial, onBeforeCompile and hand-written GLSL out of src/', () => {
    const offenders = sourceFiles(SOURCE_DIR).flatMap((file) => {
      const source = readFileSync(file, 'utf8');
      return FORBIDDEN.some((pattern) => pattern.test(source)) ? [file] : [];
    });

    expect(offenders).toEqual([]);
  });
});
