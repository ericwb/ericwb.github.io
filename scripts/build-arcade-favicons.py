#!/usr/bin/env python3
"""Build small, game-specific browser and Home Screen icons for Little Arcade."""
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1] / 'dist'

ICONS = {
    '': ('Little Arcade', '#101b29', '''
      <g stroke="#f2a8a6" stroke-width="8" stroke-linecap="round">
        <path d="M64 16v27M64 85v27M16 64h27M85 64h27M30 30l19 19M79 79l19 19M98 30 79 49M49 79 30 98"/>
      </g><circle cx="64" cy="64" r="18" fill="#b7e2ce"/><circle cx="64" cy="64" r="7" fill="#101b29"/>'''),
    'atlantis': ('Atlantis', '#082633', '''
      <path d="M0 94Q18 86 34 94T68 94T102 94T136 94v34H0Z" fill="#0a5670"/>
      <path d="M17 103h94M9 115h110" stroke="#6ad2d2" stroke-width="6" stroke-linecap="round"/>
      <path d="M24 80h80V65H92V51H78V38H50v13H36v14H24Z" fill="#d5b979"/>
      <path d="M24 78h80M38 63h52M52 49h24" stroke="#f4dfaa" stroke-width="5"/>
      <path d="M62 38V19" stroke="#ff8c69" stroke-width="7" stroke-linecap="round"/><circle cx="62" cy="15" r="5" fill="#ffcc76"/>'''),
    'craps': ('Craps', '#0f5241', '''
      <g transform="rotate(-14 44 74)"><rect x="14" y="44" width="58" height="58" rx="12" fill="#c8202f" stroke="#ff8f8f" stroke-width="3"/>
      <circle cx="29" cy="59" r="6" fill="#fdf8ee"/><circle cx="43" cy="73" r="6" fill="#fdf8ee"/><circle cx="57" cy="87" r="6" fill="#fdf8ee"/></g>
      <g transform="rotate(12 86 50)"><rect x="58" y="20" width="56" height="56" rx="12" fill="#e2343e" stroke="#ffb0b0" stroke-width="3"/>
      <circle cx="72" cy="34" r="5.5" fill="#fdf8ee"/><circle cx="100" cy="34" r="5.5" fill="#fdf8ee"/><circle cx="72" cy="62" r="5.5" fill="#fdf8ee"/><circle cx="100" cy="62" r="5.5" fill="#fdf8ee"/></g>'''),
    'cosmic-ark': ('Cosmic Ark', '#090e25', '''
      <circle cx="20" cy="25" r="3" fill="#fff4d6"/><circle cx="105" cy="19" r="2" fill="#fff4d6"/><circle cx="104" cy="98" r="3" fill="#fff4d6"/>
      <path d="M15 57h14l12-12h46l12 12h14v20H99L87 89H41L29 77H15Z" fill="#ed6e7d"/>
      <path d="M17 62h94v7H17Z" fill="#ffd4c0"/><path d="M30 77h68" stroke="#a63455" stroke-width="7"/>
      <rect x="54" y="52" width="20" height="8" rx="3" fill="#ffe6b2"/>'''),
    'demolition-derby': ('Last Car Standing', '#292119', '''
      <path d="M16 77 7 69M22 88 10 90M112 40l10-9M112 54l12 2" stroke="#ffc46d" stroke-width="7" stroke-linecap="round"/>
      <g transform="rotate(-21 61 64)"><rect x="27" y="29" width="70" height="72" rx="19" fill="#d4613f" stroke="#f8ba76" stroke-width="5"/>
      <rect x="34" y="43" width="56" height="23" rx="7" fill="#244349"/><path d="M35 77h54" stroke="#ffb36c" stroke-width="6"/>
      <rect x="19" y="42" width="12" height="22" rx="4" fill="#15181a"/><rect x="93" y="42" width="12" height="22" rx="4" fill="#15181a"/></g>'''),
    'double-dragon': ('Double Dragon', '#1e1a2c', '''
      <path d="M10 70 34 48l25 22-24 25Z" fill="#3977bb"/><path d="M118 70 94 48 69 70l24 25Z" fill="#cf4b50"/>
      <path d="M29 58 49 36l13 10 2 27-17 13-18-9Z" fill="#6bace4" stroke="#c7e5f4" stroke-width="4"/>
      <path d="M99 58 79 36 66 46l-2 27 17 13 18-9Z" fill="#f17c72" stroke="#ffd0ac" stroke-width="4"/>
      <path d="m43 38 2-12m11 14 3-12m25 10-2-12m-11 14-3-12" stroke="#f6d6c0" stroke-width="5" stroke-linecap="round"/>
      <path d="M48 88 64 104l16-16" fill="none" stroke="#f4d185" stroke-width="8" stroke-linecap="round"/>'''),
    'fishing-derby': ('Fishing Derby', '#073a58', '''
      <path d="M15 76Q58 32 103 69L119 52v43l-16-16Q61 113 15 76Z" fill="#55b8cb" stroke="#b5ebd8" stroke-width="4"/>
      <path d="M30 76q33-20 65-2" fill="none" stroke="#d4f0dd" stroke-width="5"/>
      <circle cx="42" cy="67" r="5" fill="#102434"/>
      <path d="M77 0v35q0 12 10 12h3" fill="none" stroke="#f4cc77" stroke-width="4"/><path d="M90 45q9 2 8 12-1 8-9 8" fill="none" stroke="#f4cc77" stroke-width="4"/>'''),
    'frogs-and-flies': ('Frogs and Flies', '#193e3c', '''
      <path d="M13 106q51-13 102 0" fill="none" stroke="#438f76" stroke-width="14" stroke-linecap="round"/>
      <circle cx="40" cy="46" r="17" fill="#67bd71"/><circle cx="88" cy="46" r="17" fill="#67bd71"/>
      <ellipse cx="64" cy="78" rx="50" ry="34" fill="#74ce79"/><circle cx="40" cy="45" r="7" fill="#fff"/><circle cx="88" cy="45" r="7" fill="#fff"/>
      <circle cx="42" cy="44" r="3" fill="#17292a"/><circle cx="90" cy="44" r="3" fill="#17292a"/>
      <path d="M43 88q21 14 42 0" fill="none" stroke="#28513f" stroke-width="5" stroke-linecap="round"/>
      <path d="M78 91q19-16 37-20" fill="none" stroke="#f28b8e" stroke-width="5" stroke-linecap="round"/>
      <circle cx="116" cy="69" r="5" fill="#f5d17b"/>'''),
    'last-battery': ('Last Battery', '#2a2450', '''
      <path d="M0 0h128v80H0Z" fill="#6b3f63"/><circle cx="98" cy="84" r="20" fill="#f6c47a"/>
      <path d="M58 34a24 24 0 0 1 48 0Z" fill="#e9dcc0"/><path d="M66 34a16 24 0 0 1 32 0Z" fill="#d4743d"/>
      <path d="M58 34l24 20 24-20" fill="none" stroke="#e9dcc0" stroke-width="2"/><rect x="77" y="52" width="10" height="13" rx="3" fill="#56653b"/>
      <path d="M0 98h128v30H0Z" fill="#23281c"/><path d="M26 98l8-22h44l8 22Z" fill="#8d8f86"/>
      <path d="M56 78 34 40" stroke="#41443d" stroke-width="9" stroke-linecap="round"/><circle cx="56" cy="80" r="16" fill="#6c7553"/>'''),
    'moon-patrol': ('Moon Patrol', '#171b31', '''
      <circle cx="99" cy="29" r="20" fill="#f4e0a6"/><path d="M0 99q36-22 67-7t61-9v45H0Z" fill="#626b82"/>
      <path d="M17 81h90l-12-19H39L25 73Z" fill="#eec867" stroke="#fff0b3" stroke-width="4"/>
      <path d="M44 63V49h23l14 14" fill="none" stroke="#f7d681" stroke-width="5"/>
      <circle cx="37" cy="88" r="13" fill="#151c2a" stroke="#c5d2d3" stroke-width="5"/>
      <circle cx="91" cy="88" r="13" fill="#151c2a" stroke="#c5d2d3" stroke-width="5"/>'''),
    'scorched-earth': ('Scorched Earth', '#252236', '''
      <path d="M0 92 35 72l31 21 28-17 34 17v35H0Z" fill="#6e5c48"/>
      <path d="M11 83h35l8 12H5Z" fill="#879b68"/><path d="M28 77V62h8v16" stroke="#a7b889" stroke-width="5"/>
      <path d="M78 87h39l7 12H71Z" fill="#ba765b"/><path d="M94 78V65h8v14" stroke="#dca37a" stroke-width="5"/>
      <path d="M35 61Q61 10 99 59" fill="none" stroke="#ffdc89" stroke-width="4" stroke-dasharray="7 6"/>
      <circle cx="97" cy="58" r="6" fill="#ffb352"/>'''),
    'gem-burrow': ('Gem Burrow', '#5a321a', '''
      <path d="M0 30h128v98H0Z" fill="#8f552a"/><path d="M0 22h128v10H0Z" fill="#4f8a3c"/>
      <path d="M14 66h70a16 16 0 0 1 16 16v46H76V90H14Z" fill="#1a0e07"/>
      <path d="m40 56 13-15h22l13 15-24 30Z" fill="#22c497" stroke="#0c5f48" stroke-width="4" stroke-linejoin="round"/>
      <path d="M53 41h22l-4 15H57Z" fill="#9ff7de"/>
      <path d="M76 104a18 18 0 0 1 36 0Z" fill="#f2c230"/><path d="M72 104h44" stroke="#c9971d" stroke-width="5"/>
      <circle cx="104" cy="92" r="5" fill="#fffbe0"/>'''),
    'seaquest': ('Seaquest', '#08243a', '''
      <path d="M0 29q31-8 62 0t66 0M0 103q31-8 62 0t66 0" fill="none" stroke="#2c718b" stroke-width="5"/>
      <path d="M19 68q16-27 72-25 29 0 34 23-8 25-34 25H42Q25 88 19 68Z" fill="#6b8493" stroke="#b7cdd0" stroke-width="4"/>
      <path d="M58 46V31h26v16" fill="#576b79" stroke="#b7cdd0" stroke-width="4"/>
      <path d="M14 67 4 55m10 12L4 80" stroke="#b7cdd0" stroke-width="5" stroke-linecap="round"/>
      <circle cx="104" cy="65" r="5" fill="#f1cf88"/>'''),
    'solitaire': ('Solitaire', '#0c513c', '''
      <rect x="27" y="19" width="74" height="96" rx="8" fill="#fff9ed" stroke="#dbcda9" stroke-width="4"/>
      <text x="39" y="45" font-family="Georgia,serif" font-size="25" font-weight="bold" fill="#a7343e">A</text>
      <path d="M64 78c-22-18-27-29-17-37 8-7 15-1 17 4 2-5 9-11 17-4 10 8 5 19-17 37Z" fill="#c1434a"/>
      <path d="M38 103h52" stroke="#e6dac0" stroke-width="4"/>'''),
    'sopwith': ('Sopwith', '#5d9bc5', '''
      <path d="M0 102q44-12 76 3t52-4v27H0Z" fill="#4f7355"/>
      <path d="M10 60h90l16-8-5 17-13-3H10Z" fill="#e8c371" stroke="#4d4133" stroke-width="4"/>
      <path d="M35 42h53l-8 10H44Z" fill="#e8c371" stroke="#4d4133" stroke-width="4"/>
      <path d="M45 52v15M79 52v15" stroke="#4d4133" stroke-width="4"/>
      <path d="M22 64 10 74M99 60l14-10" stroke="#4d4133" stroke-width="4"/>
      <circle cx="55" cy="75" r="6" fill="#3a3833"/><circle cx="88" cy="75" r="6" fill="#3a3833"/>'''),
    'spy-hunter': ('Spy Hunter', '#142832', '''
      <path d="M22 0v128M106 0v128" stroke="#829aa0" stroke-width="5"/>
      <path d="M64 5v19m0 22v23m0 23v31" stroke="#f8d995" stroke-width="5" stroke-linecap="round"/>
      <path d="M44 29h40l9 20v49l-13 15H48L35 98V49Z" fill="#e5e6de" stroke="#9cb5b9" stroke-width="4"/>
      <path d="M43 58h42l-6-17H49Z" fill="#27506c"/><path d="M47 87h34" stroke="#70a6b4" stroke-width="5"/>
      <path d="M39 103h13m24 0h13" stroke="#e9535e" stroke-width="7"/>'''),
    'grumpy-worm': ('Grumpy Worm', '#33412a', '''
      <path d="M0 98q64-10 128 0v30H0Z" fill="#3a2417"/><path d="M-4 90C26 98 34 84 40 60 46 30 68 20 88 34" fill="none" stroke="#8d4a42" stroke-width="48" stroke-linecap="round"/>
      <path d="M-4 77C16 82 22 70 28 52 34 30 48 18 62 16" fill="none" stroke="#c98474" stroke-width="6" stroke-linecap="round" opacity=".7"/>
      <circle cx="86" cy="32" r="14" fill="#f3e6cf"/><circle cx="91" cy="35" r="7" fill="#1b0f0a"/><path d="m64 13 42 15" stroke="#55231f" stroke-width="12" stroke-linecap="round"/><path d="M84 55q10-10 20-1" fill="none" stroke="#3b1512" stroke-width="5" stroke-linecap="round"/>'''),
    'understory': ('Understory', '#1c4636', '''
      <path d="M128 0v74L44 128H0V96Z" fill="#ffe28a" opacity=".45"/><path d="M0 108q64-10 128 0v20H0Z" fill="#4a3123"/>
      <path d="M64 112V58M64 84 42 66M64 74l22-18" fill="none" stroke="#a9713f" stroke-width="9" stroke-linecap="round"/>
      <circle cx="38" cy="58" r="18" fill="#4fae38"/><circle cx="90" cy="48" r="18" fill="#62b93c"/><circle cx="64" cy="36" r="23" fill="#8fd14f"/>
      <circle cx="70" cy="28" r="9" fill="#c9f07a"/>'''),
    'zaxxon': ('Zaxxon', '#121e37', '''
      <path d="m16 75 45-27 51 28-47 28Z" fill="#536c84" stroke="#9bb5bf" stroke-width="4"/>
      <path d="M16 75v20l49 26v-17M112 76v19l-47 26" fill="#30465f" stroke="#9bb5bf" stroke-width="4"/>
      <path d="m64 17 26 51-26-12-26 12Z" fill="#e8b96d" stroke="#fff2c4" stroke-width="4"/>
      <path d="M64 56v31" stroke="#ff8a5c" stroke-width="5" stroke-linecap="round"/>'''),
}

LINKS = ('<link rel="icon" type="image/png" sizes="32x32" href="favicon-32.png">'
         '<link rel="apple-touch-icon" sizes="180x180" href="apple-touch-icon.png">')

for slug, (title, background, art) in ICONS.items():
    directory = ROOT / ('assets' if slug == 'frogs-and-flies' else slug)
    prefix = 'frogs-and-flies-' if slug == 'frogs-and-flies' else ''
    svg = directory / f'{prefix}icon.svg'
    svg.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" role="img" aria-label="{title} icon">'
                   f'<rect width="128" height="128" fill="{background}"/>{art}</svg>\n')
    for size, name in ((32, 'favicon-32.png'), (180, 'apple-touch-icon.png')):
        subprocess.run(['rsvg-convert', '-w', str(size), '-h', str(size), '-o', str(directory / f'{prefix}{name}'), str(svg)], check=True)
    page = directory / 'index.html' if slug else ROOT / 'index.html'
    if slug == 'frogs-and-flies':
        page = ROOT / 'frogs-and-flies.html'
    html = page.read_text()
    if 'rel="icon"' not in html:
        links = LINKS.replace('href="', 'href="assets/frogs-and-flies-' if slug == 'frogs-and-flies' else 'href="')
        if '</head>' in html.lower():
            html, count = re.subn(r'</head>', links + '</head>', html, count=1, flags=re.I)
        else:
            html, count = re.subn(r'</title>', '</title>' + links, html, count=1, flags=re.I)
        assert count == 1, page
        page.write_text(html)
    print(f'{title}: {svg.relative_to(ROOT)}')
