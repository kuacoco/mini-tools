#!/usr/bin/env python3
"""Maintain exact light colors and a shared, role-aware night palette for every WXSS owner.
Run with --check in CI; --migrate replaces newly introduced literal style colors.
"""
import colorsys
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
COLOR = r'#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{4}\b|#[0-9a-fA-F]{3}\b|rgba?\([^)]*\)'
files = sorted(p for folder in ('pages', 'components', 'styles') for p in (ROOT / folder).rglob('*.wxss') if p.name != 'theme-tokens.wxss')
entries = {}

def parts(value):
    if value.startswith('#'):
        h = value[1:].lower()
        if len(h) in (3, 4): h = ''.join(c * 2 for c in h)
        return [int(h[i:i+2], 16) for i in (0, 2, 4)], (int(h[6:8], 16) / 255 if len(h) == 8 else None)
    nums = re.findall(r'[\d.]+', value)
    return [int(float(x)) for x in nums[:3]], (float(nums[3]) if len(nums) > 3 else None)

def dark(value, role):
    rgb, alpha = parts(value)
    h, l, s = colorsys.rgb_to_hls(*(x / 255 for x in rgb))
    if role == 'bg' and max(rgb) == 0: return value
    if role == 'shadow': return 'rgba(0,0,0,%s)' % (alpha if alpha is not None else .35)
    if role == 'accent':
        out = '#%02x%02x%02x' % tuple(
            round(x * 255) for x in colorsys.hls_to_rgb(h, .66, min(s, .62))
        )
    elif role == 'ink':
        if max(rgb) - min(rgb) < 12:
            out = '#f0edf2' if l < .4 or l > .9 else '#c7c1cf'
        else:
            out = '#%02x%02x%02x' % tuple(round(x * 255) for x in colorsys.hls_to_rgb(h, .89 if l < .3 else .81, min(s, .55)))
    elif role == 'line':
        out = '#%02x%02x%02x' % tuple(round(x * 255) for x in colorsys.hls_to_rgb(h, .27, min(s, .25)))
    else:
        if value.lower() in ('#f7f5ff', '#f4fbf7', '#fff9f0'): out = '#19181c'
        elif value.lower() in ('#eae4f7', '#7c6a9d', '#625394'): out = '#524466'
        elif min(rgb) > 248: out = '#252429'
        elif l >= .83:
            # Light tinted surfaces become graphite with a small trace of their original hue.
            tint = .10 if l > .94 else .20
            out = '#%02x%02x%02x' % tuple(
                round(base * (1 - tint) + channel * 65 * tint)
                for base, channel in zip((37, 36, 41), colorsys.hls_to_rgb(h, .55, min(s, .5)))
            )
        else:
            target = .14 if l > .94 else .18 if l > .83 else .23 if l > .68 else .31
            # Bright badge/primary fills keep their identity without glowing at night.
            out = '#%02x%02x%02x' % tuple(round(x * 255) for x in colorsys.hls_to_rgb(h, target, min(s, .42)))
    if alpha is not None:
        channels, _ = parts(out)
        return 'rgba(%s,%s)' % (','.join(map(str, channels)), format(alpha, '.4g'))
    return out

def token(value, role):
    rgb, alpha = parts(value)
    key = ''.join('%02x' % x for x in rgb)
    if alpha is not None: key += '-a' + format(alpha, '.4g').replace('.', '_')
    name = 'theme-' + role + '-' + key
    entries[name] = [value, dark(value, role)]
    return 'var(--%s,%s)' % (name, value)

for p in files:
    source = p.read_text()
    if '--migrate' in sys.argv:
        def declaration(m):
            prop, sep, value = m.groups()
            if 'var(--theme-' in value: return m[0]
            role = 'ink' if prop in ('color', 'fill', 'stroke', 'caret-color', 'text-decoration-color') else 'shadow' if 'shadow' in prop else 'line' if 'border' in prop else 'bg'
            return prop + sep + re.sub(COLOR, lambda c: token(c[0], role), value)
        source = re.sub(r'([\w-]+)(\s*:\s*)([^;{}]+)', declaration, source)
        p.write_text(source)
    for m in re.finditer(r'var\(--(theme-[\w-]+),(' + COLOR + r')\)', source):
        name, value = m[1], m[2]
        entries[name] = [value, dark(value, name.split('-')[1])]

# Inline dynamic category/event fills and native navigation properties also use the palette.
for folder in ('pages', 'utils', 'components'):
    for p in (ROOT / folder).rglob('*.js'):
        if p.name in ('theme-tokens.js', 'theme.js'): continue
        for m in re.finditer(r'#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b', p.read_text()):
            token(m[0], 'bg')
            token(m[0], 'accent')
        for m in re.finditer(r'var\(--(theme-[\w-]+),(' + COLOR + r')\)', p.read_text()):
            entries[m[1]] = [m[2], dark(m[2], m[1].split('-')[1])]
for folder in ('pages', 'components'):
    for p in (ROOT / folder).rglob('*.wxml'):
        for m in re.finditer(r'#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b', p.read_text()):
            token(m[0], 'bg'); token(m[0], 'ink')

# Semantic night colors are explicitly scoped to dark controls by their consumers.
night_controls = {
    'night-control': '#37313f',
    'night-border': '#9583a6',
    'night-accent': '#c8b3e8',
    'night-accent-ink': '#261a36',
    'night-text': '#f4eaff',
    'night-badge': '#42384b',
    'night-primary': '#66537c',
}
entries.update({name: [color, color] for name, color in night_controls.items()})

entries = dict(sorted(entries.items()))
js = '// Generated by scripts/build-theme-tokens.py; light values are preserved exactly.\nmodule.exports = ' + '{\n' + ',\n'.join('  ' + json.dumps(key) + ': ' + json.dumps(values, ensure_ascii=False) for key, values in entries.items()) + '\n}' + '\n'
css = '/* Generated light defaults; themed view roots apply the selected variables. */\npage {\n' + ''.join('  --%s: %s;\n' % (key, values[0]) for key, values in entries.items()) + '}\n'
outputs = {ROOT / 'utils/theme-tokens.js': js, ROOT / 'styles/theme-tokens.wxss': css}
if '--check' in sys.argv:
    outdated = [str(p.relative_to(ROOT)) for p, value in outputs.items() if not p.exists() or p.read_text() != value]
    if outdated: sys.exit('Theme palette is stale: ' + ', '.join(outdated))
else:
    for p, value in outputs.items(): p.write_text(value)
print('Theme palette: %d shared color roles, %d style owners' % (len(entries), len(files)))
