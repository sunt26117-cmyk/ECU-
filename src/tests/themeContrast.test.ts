import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

type RGBA = [number, number, number, number];

function parseThemeBlock(css: string, selector: ':root' | '.dark'): Record<string, string> {
  const escaped = selector.replace('.', '\\.');
  const re = new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`, 'm');
  const match = css.match(re);
  assert.ok(match, `Could not find ${selector} block in theme.css`);

  const tokens: Record<string, string> = {};
  for (const line of match[1].split('\n')) {
    const m = line.match(/^\s*(--[a-z0-9-]+)\s*:\s*([^;]+);/i);
    if (m) {
      tokens[m[1]] = m[2].trim();
    }
  }
  return tokens;
}

function resolveToken(tokens: Record<string, string>, key: string, depth = 0): string {
  assert.ok(depth < 5, `Circular CSS variable reference at ${key}`);
  const raw = tokens[key];
  assert.ok(raw, `Missing CSS variable ${key} in theme.css`);
  const varMatch = raw.match(/^var\((--[a-z0-9-]+)\)$/i);
  if (varMatch) {
    return resolveToken(tokens, varMatch[1], depth + 1);
  }
  return raw;
}

function parseColor(value: string): RGBA {
  if (value.startsWith('#')) {
    const hex = value.slice(1);
    if (hex.length === 3) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
        1,
      ];
    }
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16),
      1,
    ];
  }
  const m = value.match(/^rgba?\(([^)]+)\)$/i);
  assert.ok(m, `Unsupported color format: ${value}`);
  const parts = m[1].split(',').map((s) => parseFloat(s.trim()));
  return [parts[0], parts[1], parts[2], parts[3] ?? 1];
}

function compositeOver(fg: RGBA, bg: RGBA): RGBA {
  const a = fg[3];
  return [
    Math.round(fg[0] * a + bg[0] * (1 - a)),
    Math.round(fg[1] * a + bg[1] * (1 - a)),
    Math.round(fg[2] * a + bg[2] * (1 - a)),
    1,
  ];
}

function relativeLuminance(rgb: RGBA): number {
  const [r, g, b] = rgb.slice(0, 3).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(c1: RGBA, c2: RGBA): number {
  const l1 = relativeLuminance(c1);
  const l2 = relativeLuminance(c2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

const cssPath = path.resolve(process.cwd(), 'src/styles/theme.css');
const cssText = fs.readFileSync(cssPath, 'utf8');

const lightTokens = parseThemeBlock(cssText, ':root');

const themes: Array<{ name: string; tokens: Record<string, string> }> = [
  { name: 'Light (:root)', tokens: lightTokens },
  { name: 'Dark (.dark)', tokens: { ...lightTokens, ...parseThemeBlock(cssText, '.dark') } },
];

describe('WCAG 2.x Contrast Audit for theme.css', () => {
  for (const theme of themes) {
    describe(theme.name, () => {
      const t = theme.tokens;
      const surfaces = [
        '--bg-canvas',
        '--bg-surface',
        '--bg-subtle',
        '--bg-hover',
        '--bg-active',
        '--bg-focus-tint',
      ];
      const textTokens = ['--text-primary', '--text-secondary', '--text-muted'];

      it('all typography tokens achieve >= 4.5:1 across all 6 surfaces', () => {
        for (const textKey of textTokens) {
          for (const surfKey of surfaces) {
            const r = contrastRatio(parseColor(t[textKey]), parseColor(t[surfKey]));
            assert.ok(
              r >= 4.5,
              `${theme.name} ${textKey} (${t[textKey]}) on ${surfKey} (${t[surfKey]}) = ${r.toFixed(2)}:1 < 4.5`
            );
          }
        }
      });

      it('rail typography achieves >= 4.5:1 at rest, on hover, and when selected', () => {
        const hover = parseColor(t['--rail-hover']);
        const rail = parseColor(t['--rail-bg']);
        for (const railText of ['--rail-text', '--rail-text-muted', '--rail-text-subtle']) {
          for (const [state, bg] of [['rest', rail], ['hover', compositeOver(hover, rail)]] as const) {
            const r = contrastRatio(parseColor(t[railText]), bg);
            assert.ok(
              r >= 4.5,
              `${theme.name} ${railText} at ${state} = ${r.toFixed(2)}:1 < 4.5`
            );
          }
        }

        const active = contrastRatio(parseColor(t['--rail-accent']), parseColor(t['--rail-active']));
        assert.ok(active >= 4.5, `${theme.name} selected rail text = ${active.toFixed(2)}:1 < 4.5`);
      });

      it('accent text and its hover state achieve >= 4.5:1 on all workspace surfaces', () => {
        for (const color of ['--accent', '--accent-hover']) {
          for (const surfKey of surfaces) {
            const r = contrastRatio(parseColor(t[color]), parseColor(t[surfKey]));
            assert.ok(
              r >= 4.5,
              `${theme.name} ${color} on ${surfKey} = ${r.toFixed(2)}:1 < 4.5`
            );
          }
        }
      });

      it('solid buttons achieve >= 4.5:1 for their labels', () => {
        const onAccent = parseColor(t['--on-accent']);
        for (const solidKey of ['--accent-solid', '--accent-solid-hover', '--sem-red-solid']) {
          const r = contrastRatio(onAccent, parseColor(t[solidKey]));
          assert.ok(
            r >= 4.5,
            `${theme.name} --on-accent on ${solidKey} (${t[solidKey]}) = ${r.toFixed(2)}:1 < 4.5`
          );
        }
      });

      it('semantic text tokens achieve >= 4.5:1 on --bg-surface and corresponding --sem-*-soft', () => {
        const surface = parseColor(t['--bg-surface']);
        const pairs: Array<[string, string]> = [
          ['--sem-red-text', '--sem-red-soft'],
          ['--sem-amber-text', '--sem-amber-soft'],
          ['--sem-green-text', '--sem-green-soft'],
          ['--sem-purple-text', '--sem-purple-soft'],
          ['--sem-teal-text', '--sem-teal-soft'],
        ];
        for (const [textKey, softKey] of pairs) {
          const fg = parseColor(t[textKey]);
          const onSurface = contrastRatio(fg, surface);
          assert.ok(
            onSurface >= 4.5,
            `${theme.name} ${textKey} on --bg-surface = ${onSurface.toFixed(2)}:1 < 4.5`
          );
          const softBg = compositeOver(parseColor(t[softKey]), surface);
          const onSoft = contrastRatio(fg, softBg);
          assert.ok(
            onSoft >= 4.5,
            `${theme.name} ${textKey} on ${softKey} = ${onSoft.toFixed(2)}:1 < 4.5`
          );
        }
      });

      it('control border (--border-control) achieves >= 3.0:1 against --bg-surface and --bg-subtle', () => {
        const ctrl = parseColor(t['--border-control']);
        for (const surfKey of ['--bg-surface', '--bg-subtle']) {
          const r = contrastRatio(ctrl, parseColor(t[surfKey]));
          assert.ok(
            r >= 3.0,
            `${theme.name} --border-control (${t['--border-control']}) on ${surfKey} (${t[surfKey]}) = ${r.toFixed(2)}:1 < 3.0`
          );
        }
      });

      it('workspace focus achieves >= 4.5:1 on workspace backgrounds', () => {
        const focus = parseColor(resolveToken(t, '--focus'));
        const surface = parseColor(resolveToken(t, '--bg-surface'));
        const canvas = parseColor(resolveToken(t, '--bg-canvas'));
        const focusSoft = compositeOver(
          parseColor(resolveToken(t, '--focus-soft')),
          surface
        );

        for (const [label, bg] of [
          ['--bg-surface', surface],
          ['--bg-canvas', canvas],
          ['--focus-soft', focusSoft],
          ['--bg-focus-tint', parseColor(t['--bg-focus-tint'])],
        ] as const) {
          const r = contrastRatio(focus, bg);
          assert.ok(
            r >= 4.5,
            `${theme.name} --focus (${t['--focus']}) on ${label} = ${r.toFixed(2)}:1 < 4.5`
          );
        }
      });

      it('rail focus achieves >= 4.5:1 at rest, on hover, and when selected', () => {
        const base = parseColor(t['--rail-bg']);
        const focus = parseColor(t['--rail-focus']);
        for (const [state, bg] of [
          ['rest', base],
          ['hover', compositeOver(parseColor(t['--rail-hover']), base)],
          ['selected', parseColor(t['--rail-active'])],
        ] as const) {
          const r = contrastRatio(focus, bg);
          assert.ok(r >= 4.5, `${theme.name} rail focus at ${state} = ${r.toFixed(2)}:1 < 4.5`);
        }
      });

      it('done buttons and completion text achieve >= 4.5:1', () => {
        const doneSolid = parseColor(resolveToken(t, '--done-solid'));
        const onAccent = parseColor(resolveToken(t, '--on-accent'));
        const buttonRatio = contrastRatio(onAccent, doneSolid);
        assert.ok(
          buttonRatio >= 4.5,
          `${theme.name} --on-accent on --done-solid (${t['--done-solid']}) = ${buttonRatio.toFixed(2)}:1 < 4.5`
        );

        const doneText = parseColor(resolveToken(t, '--done-text'));
        const surface = parseColor(resolveToken(t, '--bg-surface'));
        const textRatio = contrastRatio(doneText, surface);
        assert.ok(
          textRatio >= 4.5,
          `${theme.name} --done-text on --bg-surface = ${textRatio.toFixed(2)}:1 < 4.5`
        );
      });

      it('sidebar badge pills and rail accent achieve >= 4.5:1', () => {
        const onAccent = parseColor(resolveToken(t, '--on-accent'));
        const redBg = parseColor(resolveToken(t, '--rail-badge-red'));
        const redRatio = contrastRatio(onAccent, redBg);
        assert.ok(
          redRatio >= 4.5,
          `${theme.name} --on-accent on --rail-badge-red (${t['--rail-badge-red']}) = ${redRatio.toFixed(2)}:1 < 4.5`
        );

        const amberBg = parseColor(resolveToken(t, '--rail-badge-amber'));
        const amberFg = parseColor(resolveToken(t, '--rail-badge-amber-fg'));
        const amberRatio = contrastRatio(amberFg, amberBg);
        assert.ok(
          amberRatio >= 4.5,
          `${theme.name} --rail-badge-amber-fg on --rail-badge-amber = ${amberRatio.toFixed(2)}:1 < 4.5`
        );

        const railAccent = parseColor(t['--rail-accent']);
        const r = contrastRatio(railAccent, parseColor(t['--rail-bg']));
        assert.ok(r >= 4.5, `${theme.name} --rail-accent on --rail-bg = ${r.toFixed(2)}:1 < 4.5`);
      });

      it('all 6 project colors achieve >= 3.0:1 non-text contrast against surface and canvas', () => {
        const projKeys = [
          '--proj-indigo',
          '--proj-teal',
          '--proj-amber',
          '--proj-purple',
          '--proj-rose',
          '--proj-emerald',
        ];
        const surface = parseColor(resolveToken(t, '--bg-surface'));
        const canvas = parseColor(resolveToken(t, '--bg-canvas'));

        for (const key of projKeys) {
          const c = parseColor(resolveToken(t, key));
          for (const [surfLabel, bg] of [
            ['--bg-surface', surface],
            ['--bg-canvas', canvas],
          ] as const) {
            const r = contrastRatio(c, bg);
            assert.ok(
              r >= 3.0,
              `${theme.name} ${key} (${t[key]}) on ${surfLabel} = ${r.toFixed(2)}:1 < 3.0`
            );
          }
        }
      });
    });
  }
});
