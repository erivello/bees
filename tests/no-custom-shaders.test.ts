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
  /\bglslFn\b/,
  /\bglsl\b/,
  /\.\s*(?:vertexShader|fragmentShader)\s*=/,
];

// Shader source files are never allowed under src/.
const SHADER_FILE = /\.(?:glsl|vert|frag|vs|fs)$/;

function sourceFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...sourceFiles(path));
    } else if (
      entry.isFile() &&
      ((entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')) ||
        SHADER_FILE.test(entry.name))
    ) {
      files.push(path);
    }
  }
  return files;
}

describe('custom shader policy', () => {
  it('keeps ShaderMaterial, onBeforeCompile and hand-written GLSL out of src/', () => {
    const files = sourceFiles(SOURCE_DIR);
    expect(files.length).toBeGreaterThan(0);

    const offenders = files.flatMap((file) => {
      if (SHADER_FILE.test(file)) return [file];
      const source = readFileSync(file, 'utf8');
      return FORBIDDEN.some((pattern) => pattern.test(source)) ? [file] : [];
    });

    expect(offenders).toEqual([]);
  });
});
