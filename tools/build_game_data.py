"""Writes data/game.json from hansen-bell-build-spec.txt (structure, pacing, endings).
Lines marked DRAFT are placeholder writing drawn from the story docs: replace them in the editor.
Run once; after that, edit the game in editor.html (this script would overwrite those edits).
"""
import json
P = 'data/game.json'
G = json.load(open(P))
A = 'assets/'

G['meta'].update({
    'title': 'The Hansen Bell', 'startScene': 's1_facade', 'textSpeed': 25,      # 40 ms per character
    'heavyHold': 1.5, 'sceneHold': 1, 'xfade': 0.6, 'sceneFade': 0.6, 'portraitFade': 0.2,
    'thoughtSpeaker': 'miriam', 'logo': A + 'logo-hansen-bell.png', 'menuBg': A + 'bg-main-menu.jpg', 'menuMusic': 'musicbox', 'variants': [{'if': {'night': True}, 'variant': 'night'}],
})
G['meta'].pop('warpAfterTruth', None)

G['audio'] = {
    'musicbox': {'synth': 'musicbox', 'loop': True, 'volume': 0.5, 'note': 'synth stand-in: add url to replace'},
    'musicbox_warped': {'synth': 'musicbox', 'loop': True, 'volume': 0.5, 'warp': True},
    'bell': {'synth': 'bell', 'volume': 0.9},
    'heartbeat': {'synth': 'heartbeat', 'loop': True, 'volume': 0.9},
    'drip': {'synth': 'drip', 'volume': 0.45},
}

G['flags'] = {'heardMusic': False, 'levTrust': False, 'truth': False, 'night': False}

G['settings'] = {
    'facade': {'name': 'Facade (JESUS HILFE)', 'bg': A + 'bg-facade.jpg', 'stars': A + 'bg-facade-stars.png',
               'glows': [{'x': 57, 'y': 53, 'r': 17}]},
    'corridor_amber': {'name': 'Corridor (warm)', 'bg': A + 'bg-corridor-amber.jpg', 'ambient': 'flicker',
                       'dust': {'x': 25, 'y': 8, 'w': 50, 'h': 55, 'count': 16, 'dir': 'down'}},
    'corridor_blue': {'name': 'Corridor (night)', 'bg': A + 'bg-corridor-blue.jpg', 'ambient': 'cold-flicker'},
    'courtyard_amber': {'name': 'Courtyard (night, warm)', 'bg': A + 'bg-courtyard-amber.jpg', 'leaf': True,
                        'sky': {'texture': A + 'bg-courtyard-amber-sky.jpg', 'mask': A + 'bg-courtyard-skymask.png', 'height': 38.7, 'drift': 4, 'speed': 60}},
    'courtyard_blue': {'name': 'Courtyard (late, blue)', 'bg': A + 'bg-courtyard-blue.jpg',
                       'sky': {'texture': A + 'bg-courtyard-blue-sky.jpg', 'mask': A + 'bg-courtyard-skymask.png', 'height': 38.5, 'drift': 4, 'speed': 60}},
    'courtyard_dawn': {'name': 'Courtyard (dawn)', 'bg': A + 'bg-courtyard-dawn.jpg', 'ambient': 'dawn-rise'},
    'ward': {'name': 'The ward', 'bg': A + 'bg-ward-amber.jpg', 'chandelier': {'src': A + 'bg-ward-amber-chandelier.png', 'origin': '65.2% 0%'}},
    'cistern': {'name': 'Cistern', 'bg': A + 'bg-cistern-amber.jpg', 'shimmer': A + 'bg-cistern-amber-shine.jpg',
                'ripple': {'x': 38, 'y': 74, 'every': 8, 'sfx': 'drip'}},
}

spr = lambda who, poses: {p: f'{A}sprite-{who}-{p}.png' for p in poses}
G['characters'] = {
    'miriam': {'name': 'Miriam', 'color': '#f4efe3', 'portrait': {'side': 'left', 'height': 60}, 'defaultPose': 'neutral',
               'thoughtPose': 'wistful', 'poseChapters': {'teary': ['ch3'], 'crying': ['ch3']},
               'sprites': spr('miriam', ['neutral', 'melancholy', 'teary', 'crying', 'wistful'])},
    'lorenz': {'name': 'Dr. Lorenz', 'color': '#d9b878', 'portrait': {'side': 'right', 'height': 75}, 'defaultPose': 'talk',
               'sprites': spr('lorenz', ['standing', 'profile', 'talk', 'intense'])},
    'lev': {'name': 'Lev', 'color': '#9fc3d6', 'portrait': {'side': 'right', 'height': 65}, 'defaultPose': 'neutral',
            'variants': {'night': {'neutral': 'night'}},
            'sprites': spr('lev', ['neutral', 'night', 'sitting', 'smile', 'smile-alt', 'talk', 'warning'])},
}

G['chapters'] = [
    {'id': 'ch1', 'title': 'Chapter 1', 'scenes': ['s1_facade', 's2_corridor', 's3_courtyard']},
    {'id': 'ch2', 'title': 'Chapter 2', 'scenes': ['s4_ward', 's5_courtyard_late']},
    {'id': 'ch3', 'title': 'Chapter 3', 'scenes': ['s6_bell', 'e1_embrace', 'e2_harvest'], 'poses': {'lorenz': 'intense'}},
    {'id': 'secret', 'title': 'Secret path', 'scenes': ['x1_cistern', 'x2_dawn']},
]

def _d(d):   # 'DRAFT: ' in the source marks placeholder writing; it becomes draft: true (not shown in game)
    if d.get('text', '').startswith('DRAFT: '): d['text'] = d['text'][7:]; d['draft'] = True
    return d
N = lambda t, **k: _d({'style': 'narration', 'text': t, **k})
T = lambda t, **k: _d({'style': 'thought', 'text': t, **k})
L = lambda who, t, **k: _d({'speaker': who, 'text': t, **k})
H = {'heavy': True}

almost = {'id': 'almost', 'cg': A + 'cg-ending1-almost.jpg', 'anim': {'in': 'fade', 'duration': 2},
          'fx': {'type': 'push', 'scale': 1.04, 'duration': 4, 'delay': 2, 'ease': 'linear'}, 'auto': 8}   # fade 2s, push 4s, hold 2s
hold_view = {'x': 0, 'y': 0, 'w': 100, 'h': 72}

G['scenes'] = {
    's1_facade': {'title': 'Facade', 'setting': 'facade', 'next': 's2_corridor',
                  'note': 'Stars twinkle; doorway glow breathes. SECRET: the small arched door under the staircase.',
                  'panels': [{'id': 's1p1', 'anim': {'in': 'fade', 'duration': 2.5},
                              'hotspots': [{'id': 'secret_door', 'x': 35, 'y': 68, 'w': 44, 'h': 16, 'goto': 'scene:x1_cistern', 'hint': 'shimmer', 'secret': True, 'label': 'The small door under the stairs'}],
                              'lines': [N('DRAFT: Jerusalem, 1900. The road from the city ends at a wall.'),
                                        N('DRAFT: JESUS HILFE. The letters are carved deep, as if someone feared they would wear away.'),
                                        T('DRAFT: They say no one here is ever discharged. They said it kindly, as if it were a comfort.', **H)]}]},
    's2_corridor': {'title': 'Corridor', 'setting': 'corridor_amber', 'next': 's3_courtyard',
                    'note': 'Lamp flicker + dust drifting down. CHOICE 1.',
                    'panels': [
                        {'id': 's2p1', 'lines': [N('DRAFT: My first rounds. The lamps hum like something breathing.'),
                                                 N("DRAFT: Behind the doctor's door, a sound. Small, bright, mechanical.")],
                         'choices': [{'label': 'Stop and listen', 'set': {'heardMusic': True}, 'goto': 's2p2_listen'},
                                     {'label': 'Keep walking', 'goto': '@next'}]},
                        {'id': 's2p2_listen', 'cut': True, 'music': {'track': 'musicbox', 'fade': 1.5},
                         'lines': [T('DRAFT: A music box. A lullaby I have never heard, and somehow know.', **H)], 'goto': '@next'}]},
    's3_courtyard': {'title': 'Courtyard (night)', 'setting': 'courtyard_amber', 'next': 's4_ward', 'music': {'track': None, 'fade': 2},
                     'note': 'Sky drifts 4% over 60s + a leaf every ~20s. Lev enters. CHOICE 2.',
                     'panels': [
                         {'id': 's3p1_meet', 'cg': A + 'cg-meet-lev.jpg', 'lines': [N('DRAFT: In the courtyard, a boy sits against the wall as if he has been waiting for years.')]},
                         {'id': 's3p2', 'lines': [L('lev', "DRAFT: You're the new sister. You'll want to look at my hands. Everyone does.", enter='up'),
                                                  L('miriam', "DRAFT: Only if you'll let me.")],
                          'choices': [{'label': 'Ask about the bandages', 'set': {'levTrust': True}, 'goto': 's3p3_hands'},
                                      {'label': 'Let it go', 'goto': 's3p4_letgo'}]},
                         {'id': 's3p3_hands', 'cg': A + 'cg-lev-hands-loose.jpg', 'fit': 'contain', 'cut': True,
                          'lines': [L('lev', "DRAFT: It doesn't hurt. That's the strange part. It never has."),
                                    L('lev', 'DRAFT: I came here in eighty-seven. I was seventeen.', **H)], 'goto': 's3p5'},
                         {'id': 's3p4_letgo', 'lines': [L('lev', 'DRAFT: Kind of you. Or careful.', pose='smile')]},
                         {'id': 's3p5', 'lines': [T("DRAFT: He doesn't look seventeen. He doesn't look any age at all.")]}]},
    's4_ward': {'title': 'The ward', 'setting': 'ward', 'next': 's5_courtyard_late',
                'note': 'Chandelier sways. Lorenz enters from the right. ONE investigation click on the desk sets truth.',
                'panels': [
                    {'id': 's4p0_card', 'black': True, 'auto': 1.5, 'lines': [{'style': 'chapter', 'text': 'CHAPTER 2', 'position': 'middle'}]},
                    {'id': 's4p1', 'lines': [N('DRAFT: The ward. Two beds, both made, both empty.')]},
                    {'id': 's4p2', 'lines': [L('lorenz', 'DRAFT: Sister Miriam. I hoped the Order would send someone like you.', pose='standing', enter='right'),
                                             L('lorenz', 'DRAFT: Our patients are discharged when they are well. Their names are in the records, if you are curious.')]},
                    {'id': 's4p3_music', 'if': {'heardMusic': True}, 'cg': A + 'cg-music-box-closed.jpg',
                     'lines': [L('lorenz', 'DRAFT: You heard my music box. A gift, a long time ago. Longer than you would think.')]},
                    {'id': 's4p3b_open', 'if': {'heardMusic': True}, 'cg': A + 'cg-music-box.jpg', 'xfade': 1.6,
                     'music': {'track': 'musicbox', 'fade': 2}, 'fx': {'type': 'push', 'scale': 1.03, 'duration': 8},
                     'lines': [L('lorenz', 'DRAFT: Listen.', **H)]},
                    {'id': 's4p4_rattled', 'cg': A + 'cg-lorenz-rattled.jpg', 'fit': 'contain', 'cut': True,
                     'lines': [L('lorenz', 'DRAFT: Forgive me. You resemble someone I knew.', **H)]},
                    {'id': 's4p5_desk', 'cut': True,
                     'hotspots': [{'id': 'desk', 'x': 43, 'y': 58, 'w': 14, 'h': 15, 'goto': 's4p6_records', 'set': {'truth': True}, 'hint': 'shimmer', 'label': 'The records on the night table'}],
                     'lines': [N('DRAFT: He is called away. The records lie on the night table.')]},
                    {'id': 's4p6_records', 'if': {'truth': True},
                     'lines': [_d({'style': 'register', 'text': 'DRAFT: Discharged, 1889: E. Haddad. Discharged, 1891: R. Nassar. Discharged, 1893: L. Adler.'}),
                               N("DRAFT: Beside each name, in the doctor's hand, a second date. Haddad, 1899. Nassar, 1899. Adler: tonight.", **H),
                               T('DRAFT: Discharged. They never left.', **H)]}]},
    's5_courtyard_late': {'title': 'Courtyard (late)', 'setting': 'courtyard_amber', 'next': 's6_bell', 'music': {'track': None, 'fade': 3},
                          'note': 'THE PALETTE SWAP: background and Lev swap warm to dark together, 800 ms.',
                          'panels': [
                              {'id': 's5p1', 'lines': [N('DRAFT: Late. The lamps go out one by one.'), L('lev', 'DRAFT: You came back.')]},
                              {'id': 's5p2_swap', 'setting': 'courtyard_blue', 'set': {'night': True}, 'xfade': 0.8, 'portraitFade': 0.8,
                               'lines': [L('lev', 'DRAFT: Listen to me, Sister.')]},
                              {'id': 's5p3', 'setting': 'courtyard_blue', 'lines': [L('lev', "DRAFT: Don't follow the bell.", pose='warning', **H),
                                                       L('lev', 'DRAFT: When it rings tonight, stay in your room. Whatever he says.', pose='warning')]},
                              {'id': 's5p4_moon', 'if': {'levTrust': True}, 'cg': A + 'cg-lev-moon.jpg',
                               'lines': [L('lev', "DRAFT: I've heard it ring every year since eighty-seven. I'm the only one still here to hear it.", **H)]}]},
    's6_bell': {'title': 'The bell', 'setting': 'corridor_blue',
                'note': 'Bell sound. CHOICE 3; Hesitate adds one Lorenz line, then the same path.',
                'panels': [
                    {'id': 's6p1', 'sfx': 'bell', 'lines': [N('DRAFT: The bell. One strike. Then nothing at all.', **H),
                                                            T('DRAFT: I should be afraid. I am not, and that frightens me more.')]},
                    {'id': 's6p2', 'lines': [L('lorenz', 'DRAFT: Miriam. Come to me.')],
                     'choices': [{'label': 'Go to him', 'goto': 's6p4_branch'}, {'label': 'Hesitate', 'goto': 's6p3_hesitate'}]},
                    {'id': 's6p3_hesitate', 'lines': [L('lorenz', "DRAFT: You're afraid of me now. Someone has been talking to you.", **H)]},
                    {'id': 's6p4_branch', 'branch': [{'if': {'truth': True}, 'goto': 'scene:e2_harvest'}], 'goto': 'scene:e1_embrace'}]},
    'e1_embrace': {'title': 'Ending I - The Embrace', 'note': 'No truth. Dialog stops.',
                   'music': {'track': None, 'fade': 1},
                   'panels': [dict(almost, id='e1p1_almost'),
                              {'id': 'e1p2_hold', 'cg': A + 'cg-ending2-page.jpg', 'view': hold_view, 'xfade': 1.2, 'auto': 4.2, 'goto': 'end:ending1'}]},
    'e2_harvest': {'title': 'Ending II - The Harvest', 'note': 'Truth found.',
                   'music': {'track': None, 'fade': 1},
                   'panels': [dict(almost, id='e2p1_almost'),
                              {'id': 'e2p2_hold', 'cg': A + 'cg-ending2-page.jpg', 'view': hold_view, 'xfade': 1.2,
                               'music': {'track': 'heartbeat', 'fade': 0.5}, 'fx': {'type': 'nudge', 'delay': 1.6}, 'auto': 3},
                              {'id': 'e2p3_her', 'cg': A + 'cg-ending2-herface.jpg', 'cut': True, 'auto': 1.2},
                              {'id': 'e2p4_his', 'cg': A + 'cg-ending2-hisface.jpg', 'cut': True, 'auto': 1.2},
                              {'id': 'e2p5_rip', 'cg': A + 'cg-harvest-rip.jpg', 'cut': True, 'stopMusicAfter': 1.35,
                               'fx': {'type': 'harvest', 'scale': 1.15, 'ms': 100, 'flash': 150, 'x': 32, 'y': 57, 'drainDelay': 2, 'drain': 3},
                               'auto': 5.4, 'goto': 'end:ending2'}]},
    'x1_cistern': {'title': 'Secret: the cistern', 'setting': 'cistern', 'next': 'x2_dawn',
                   'note': 'Water shimmer + drip ripple every 8s + drip sound. Music box reveals the truth early.',
                   'panels': [
                       {'id': 'x1p1', 'lines': [N('DRAFT: Under the stairs, a door that should be locked. Steps down, into the sound of water.'),
                                                T('DRAFT: Something down here is keeping time.')]},
                       {'id': 'x1p2_box', 'cg': A + 'cg-music-box-closed.jpg', 'lines': [N('DRAFT: A music box on the ledge, under glass. Someone winds it every night.')]},
                       {'id': 'x1p3_open', 'cg': A + 'cg-music-box.jpg', 'xfade': 1.6, 'set': {'truth': True}, 'music': {'track': 'musicbox', 'fade': 2},
                        'fx': {'type': 'push', 'scale': 1.03, 'duration': 8},
                        'lines': [N('DRAFT: The lid lifts. Inside it, a list of names. Every patient. Every year.', **H),
                                  T('DRAFT: Discharged. They never left.', **H)]}]},
    'x2_dawn': {'title': 'Secret: dawn', 'setting': 'courtyard_dawn', 'music': {'track': None, 'fade': 3},
                'note': 'First warm light; brightness rises 10% slowly.',
                'panels': [
                    {'id': 'x2p1', 'lines': [N("DRAFT: Dawn. The first warm light I've seen in this place."),
                                             L('lev', 'DRAFT: You found the other way out.', pose='smile', enter='up'),
                                             L('miriam', 'DRAFT: Then come with me.')]},
                    {'id': 'x2p2_kiss', 'cg': A + 'cg-ending3-kiss.jpg', 'anim': {'in': 'fade', 'duration': 2},
                     'fx': [{'type': 'push', 'scale': 1.03, 'duration': 10}, 'strands'], 'auto': 8, 'goto': 'end:ending3'}]},
}

G['endings'] = {'ending1': {'title': 'ENDING I - THE EMBRACE'}, 'ending2': {'title': 'ENDING II - THE HARVEST'}, 'ending3': {'title': 'SECRET ENDING - DAWN'}}
G['fonts']['menu'] = {'family': "'Cinzel', 'IM Fell English SC', Georgia, serif", 'url': 'https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700&display=swap'}
G['styles']['chapter'] = {'font': 'title', 'size': 40, 'color': '#f1e6c8', 'box': 'none', 'align': 'center'}

# Movie camera per setting: slow, continuous across a scene's panels (CGs stay still).
CAMERA = {
    'facade': {'move': 'tilt-up', 'dur': 50},          # from the door up to the stars
    'corridor_amber': {'move': 'push', 'dur': 40},     # walking the rounds
    'corridor_blue': {'move': 'push', 'dur': 26},      # the same walk, faster, dread
    'courtyard_amber': {'move': 'pan-left', 'dur': 60},
    'courtyard_blue': {'move': 'pan-left', 'dur': 60}, # same move: the palette swap doesn't jump
    'courtyard_dawn': {'move': 'tilt-up', 'dur': 60},  # toward the first light
    'ward': {'move': 'drift', 'dur': 45},
    'cistern': {'move': 'pan-right', 'dur': 50},
}
for k, cam in CAMERA.items(): G['settings'][k]['camera'] = cam

json.dump(G, open(P, 'w'), indent=2, ensure_ascii=False); open(P, 'a').write('\n')
print('scenes:', list(G['scenes']))
