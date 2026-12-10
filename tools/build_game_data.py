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
    'thoughtSpeaker': 'miriam', 'logo': A + 'logo-hansen-bell.png', 'menuBg': A + 'bg-main-menu.jpg', 'menuMusic': 'ost',
    'chapterFadeOut': 1.4, 'chapterHold': 1.8, 'chapterFadeIn': 1.8, 'variants': [{'if': {'night': True}, 'variant': 'night'}],
})
G['meta'].pop('warpAfterTruth', None)

# Music: the original Hansen Bell OST is the background music. The in-world music box is the game's own
# synthesized lullaby, so it stays a distinct sound that can bend (musicWarp) when reality breaks.
G['audio'] = {
    'ost': {'url': A + 'music-hansen-bell-ost.mp3', 'loop': True, 'volume': 0.42, 'warp': 0, 'note': 'Hansen Bell OST (original): menu + background'},
    'musicbox': {'synth': 'musicbox', 'loop': True, 'volume': 0.5, 'warp': 0, 'note': 'the music box in the doctor\'s room (synth lullaby)'},
    'maria': {'url': A + 'music-maria-kurenai.m4a', 'loop': True, 'volume': 0.32, 'warp': 0, 'note': "Vampire Knight OST: Maria Kurenai's Theme (unease, night, cistern, after the rip)"},
    'still_doll': {'url': A + 'music-still-doll.m4a', 'loop': True, 'volume': 0.45, 'warp': 0, 'note': 'Vampire Knight OST: Still Doll (Ending I)'},
    'bell': {'synth': 'bell', 'volume': 0.9},
    'heartbeat': {'synth': 'heartbeat', 'loop': True, 'volume': 0.9},
    'drip': {'synth': 'drip', 'volume': 0.45},
}

G['flags'] = {'heardMusic': False, 'levTrust': False, 'truth': False, 'night': False, 'noticedDoor': False, 'wentDown': False}

G['settings'] = {
    'facade': {'name': 'Facade (JESUS HILFE)', 'bg': A + 'bg-facade.jpg', 'stars': A + 'bg-facade-stars.png',
               'glows': [{'x': 57, 'y': 53, 'r': 17}]},
    'corridor_amber': {'name': 'Corridor (warm)', 'bg': A + 'bg-corridor-amber.jpg', 'ambient': 'flicker',
                       'dust': {'x': 25, 'y': 8, 'w': 50, 'h': 55, 'count': 16, 'dir': 'down'}},
    'corridor_blue': {'name': 'Corridor (night)', 'bg': A + 'bg-corridor-blue.jpg', 'ambient': 'cold-flicker'},
    'courtyard_amber': {'name': 'Courtyard (night, warm)', 'bg': A + 'bg-courtyard-amber.jpg',
                        'flyers': {'leaves': 6, 'moths': [{'x': 18, 'y': 50}, {'x': 80, 'y': 44}]},
                        'sky': {'texture': A + 'bg-courtyard-amber-sky.jpg', 'mask': A + 'bg-courtyard-skymask.png', 'height': 38.7, 'drift': 4, 'speed': 60}},
    'courtyard_blue': {'name': 'Courtyard (late, blue)', 'bg': A + 'bg-courtyard-blue.jpg', 'flyers': {'leaves': 3},
                       'sky': {'texture': A + 'bg-courtyard-blue-sky.jpg', 'mask': A + 'bg-courtyard-skymask.png', 'height': 38.5, 'drift': 4, 'speed': 60}},
    'courtyard_dawn': {'name': 'Courtyard (dawn)', 'bg': A + 'bg-courtyard-dawn.jpg', 'ambient': 'dawn-rise', 'flyers': {'leaves': 5, 'tone': 'pale'}},
    'ward': {'name': 'The ward', 'bg': A + 'bg-ward-amber.jpg', 'chandelier': {'src': A + 'bg-ward-amber-chandelier.png', 'origin': '65.2% 0%'}},
    'cistern': {'name': 'Cistern', 'bg': A + 'bg-cistern-amber.jpg', 'shimmer': A + 'bg-cistern-amber-shine.jpg',
                'ripple': {'x': 38, 'y': 74, 'every': 8, 'sfx': 'drip'}},
}

spr = lambda who, poses: {p: f'{A}sprite-{who}-{p}.png' for p in poses}
G['characters'] = {
    'miriam': {'name': 'Miriam', 'color': '#f4efe3', 'portrait': {'side': 'left', 'height': 60}, 'defaultPose': 'neutral',
               'thoughtPose': 'wistful', 'poseChapters': {'teary': ['ch3', 'secret'], 'crying': ['ch3', 'secret']}, 'fade': 0.45,
               'sprites': spr('miriam', ['neutral', 'looking', 'melancholy', 'teary', 'crying', 'wistful'])},
    'lorenz': {'name': 'Dr. Lorenz', 'color': '#d9b878', 'portrait': {'side': 'right', 'height': 68}, 'defaultPose': 'talk',
               'sprites': spr('lorenz', ['standing', 'profile', 'talk', 'intense'])},
    'lev': {'name': 'Lev', 'color': '#9fc3d6', 'portrait': {'side': 'right', 'height': 60}, 'defaultPose': 'neutral',
            'variants': {'night': {'neutral': 'night'}},
            'sprites': spr('lev', ['neutral', 'night', 'sitting', 'smile', 'smile-alt', 'talk', 'warning'])},
}

G['chapters'] = [
    {'id': 'ch1', 'title': 'Chapter 1', 'card': 'CHAPTER 1', 'scenes': ['s1_facade', 's2_corridor', 's3_courtyard']},
    {'id': 'ch2', 'title': 'Chapter 2', 'card': 'CHAPTER 2', 'scenes': ['s4_ward', 's5_courtyard_late']},
    {'id': 'ch3', 'title': 'Chapter 3', 'card': 'CHAPTER 3', 'scenes': ['s6_bell', 'e1_embrace', 'e2_harvest'], 'poses': {'lorenz': 'intense'}},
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
    's1_facade': {'title': 'Facade', 'setting': 'facade', 'next': 's2_corridor', 'music': {'track': 'ost', 'fade': 2, 'volume': 0.38},
                  'note': 'Stars twinkle; doorway glow breathes. SECRET: the small arched door under the staircase.',
                  'panels': [{'id': 's1p1', 'anim': {'in': 'fade', 'duration': 2.5},
                              'hotspots': [{'id': 'small_door', 'type': 'examine', 'x': 35, 'y': 68, 'w': 44, 'h': 16, 'goto': 's1p2_door', 'set': {'noticedDoor': True},
                                            'secret': True, 'hint': 5, 'every': 10, 'zoom': 1.6, 'label': 'The small door under the stairs'}],
                              'lines': [N('DRAFT: Jerusalem, 1900. The road from the city ends at a wall.'),
                                        N('DRAFT: JESUS HILFE. The letters are carved deep, as if someone feared they would wear away.'),
                                        T('DRAFT: They say no one here is ever discharged. They said it kindly, as if it were a comfort.', pause=1.2, **H)]},
                             {'id': 's1p2_door', 'if': {'noticedDoor': True},
                              'lines': [T('DRAFT: A little door under the stairs, half sunk into the ground. Locked. But someone keeps its hinges oiled.', pose='looking')], 'goto': '@next'}]},
    's2_corridor': {'title': 'Corridor', 'setting': 'corridor_amber', 'next': 's3_courtyard', 'music': {'track': 'ost', 'fade': 2, 'volume': 0.36},
                    'note': 'Lamp flicker + dust drifting down. CHOICE 1.',
                    'panels': [
                        {'id': 's2p1', 'lines': [N('DRAFT: My first rounds. The lamps hum like something breathing.'),
                                                 N("DRAFT: Behind the doctor's door, a sound. Small, bright, mechanical.")],
                         'choices': [{'label': 'Stop and listen', 'set': {'heardMusic': True}, 'goto': 's2p2_listen'},
                                     {'label': 'Keep walking', 'goto': '@next'}]},
                        {'id': 's2p2_listen', 'cut': True, 'music': {'track': 'musicbox', 'fade': 1.5},
                         'lines': [T('DRAFT: A music box. A lullaby I have never heard, and somehow know.', pose='looking', **H)], 'goto': '@next'}]},
    's3_courtyard': {'title': 'Courtyard (night)', 'setting': 'courtyard_amber', 'next': 's4_ward', 'music': {'track': 'ost', 'fade': 3, 'volume': 0.38},
                     'note': 'Sky drifts 4% over 60s + a leaf every ~20s. Lev enters. CHOICE 2.',
                     'panels': [
                         {'id': 's3p1_meet', 'cg': A + 'cg-meet-lev.jpg', 'anim': {'in': 'blur', 'duration': 2.2}, 'lines': [N('DRAFT: In the courtyard, a boy sits against the wall as if he has been waiting for years.')]},
                         {'id': 's3p2', 'lines': [L('lev', "DRAFT: You're the new sister. You'll want to look at my hands. Everyone does.", enter='up'),
                                                  L('miriam', "DRAFT: Only if you'll let me.", pose='looking')],
                          'choices': [{'label': 'Ask about the bandages', 'set': {'levTrust': True}, 'goto': 's3p3_hands'},
                                      {'label': 'Let it go', 'goto': 's3p4_letgo'}]},
                         {'id': 's3p3_hands', 'cg': A + 'cg-lev-hands-loose.jpg', 'cut': True,
                          # fills the width, then the camera drifts slowly down the strip: sleeve, bandaged hands, the bandage coming loose
                          'views': [{'view': {'x': 0, 'y': 22, 'w': 100, 'h': 34}, 'hold': 1.5}, {'view': {'x': 0, 'y': 60, 'w': 100, 'h': 34}, 'dur': 13}],
                          'lines': [L('lev', "DRAFT: It doesn't hurt. That's the strange part. It never has."),
                                    L('lev', 'DRAFT: I came here in eighty-seven. I was seventeen.', pause=1.0, **H)], 'goto': 's3p5'},
                         {'id': 's3p4_letgo', 'lines': [L('lev', 'DRAFT: Kind of you. Or careful.', pose='smile')]},
                         {'id': 's3p5', 'lines': [T("DRAFT: He doesn't look seventeen. He doesn't look any age at all.", pose='melancholy')]}]},
    's4_ward': {'title': 'The ward', 'setting': 'ward', 'next': 's5_courtyard_late', 'music': {'track': 'ost', 'fade': 2, 'volume': 0.34},
                'note': 'Chandelier sways. Lorenz enters from the right. ONE investigation click on the desk sets truth.',
                'panels': [
                    # pre-scene: through a half-open door, the doctor reading his ledger of the 'discharged'
                    {'id': 's4p0_reading', 'cg': A + 'cg-lorenz-reading.jpg', 'anim': {'in': 'door', 'duration': 2.4},   # still: we are watching him through the door
                     'lines': [N("DRAFT: The doctor's door stands half open. He is reading, and he does not hear me."),
                               N('DRAFT: Not a book. A ledger. He turns the pages slowly, the way you read names you know by heart.', pause=0.8),
                               L('lorenz', 'DRAFT: Haddad... Nassar... Adler...', pause=1.2, **H),
                               T('DRAFT: The names of the discharged. He says them softly, like a prayer.'),
                               L('lorenz', 'DRAFT: You may come in, Sister. I heard you on the stairs.', pause=1.0, **H)]},
                    {'id': 's4p1', 'lines': [N('DRAFT: The ward. Two beds, both made, both empty.')]},
                    {'id': 's4p2', 'lines': [L('lorenz', 'DRAFT: Sister Miriam. I hoped the Order would send someone like you.', pose='standing', enter='right'),
                                             L('lorenz', 'DRAFT: Our patients are discharged when they are well.'),
                                             L('lorenz', 'DRAFT: Those are my records, on the night table. Do not open them, Sister. Some names are not meant for young eyes.', pause=0.6, **H)]},
                    {'id': 's4p3_music', 'if': {'heardMusic': True}, 'cg': A + 'cg-music-box-closed.jpg',
                     'lines': [L('lorenz', 'DRAFT: You heard my music box. A gift, a long time ago. Longer than you would think.')]},
                    {'id': 's4p3b_open', 'if': {'heardMusic': True}, 'cg': A + 'cg-music-box.jpg', 'xfade': 1.6,
                     'music': {'track': 'musicbox', 'fade': 2}, 'fx': {'type': 'push', 'scale': 1.03, 'duration': 8},
                     'lines': [L('lorenz', 'DRAFT: Listen.', **H)]},
                    {'id': 's4p4_rattled', 'cg': A + 'cg-lorenz-rattled.jpg', 'fit': 'contain', 'cut': True, 'music': {'track': 'maria', 'fade': 2.5, 'volume': 0.28},
                     'lines': [L('lorenz', 'DRAFT: Forgive me. You resemble someone I knew.', pause=1.6, **H)]},
                    {'id': 's4p5_desk', 'cut': True,
                     'hotspots': [{'id': 'desk', 'type': 'examine', 'x': 43, 'y': 58, 'w': 14, 'h': 15, 'goto': 's4p6_records', 'set': {'truth': True}, 'always': True, 'hint': 1, 'every': 6, 'zoom': 1.7, 'label': 'Open his records'}],
                     'lines': [N('DRAFT: He is called away. The records lie on the night table, exactly where he left them.'),
                               T('DRAFT: He told me not to open them. Why would a doctor hide who has gone home?', pose='looking')]},
                    {'id': 's4p6_records', 'if': {'truth': True},
                     'lines': [_d({'style': 'register', 'text': 'DRAFT: Discharged, 1889: E. Haddad. Discharged, 1891: R. Nassar. Discharged, 1893: L. Adler.'}),
                               N("DRAFT: Beside each name, in the doctor's hand, a second date. Haddad, 1899. Nassar, 1899. Adler: tonight.", pause=1.2, **H),
                               T('DRAFT: Discharged. They never left.', pose='melancholy', pause=1.6, **H)]}]},
    's5_courtyard_late': {'title': 'Courtyard (late)', 'setting': 'courtyard_amber', 'next': 's6_bell', 'music': {'track': 'maria', 'fade': 3, 'volume': 0.3},
                          'note': 'THE PALETTE SWAP: background and Lev swap warm to dark together, 800 ms.',
                          'panels': [
                              {'id': 's5p0_wall', 'cg': A + 'cg-lev-wall.jpg', 'anim': {'in': 'wipe-down', 'duration': 1.8},
                               'views': [{'view': {'x': 0, 'y': 4, 'w': 62, 'h': 62}, 'hold': 4},
                                         {'view': {'x': 62, 'y': 14, 'w': 38, 'h': 52}, 'dur': 7, 'hold': 2}],   # from his slumped body to his face
                               'lines': [N('DRAFT: Late. Lev is against the courtyard wall, barely standing. There is blood in his hair.'),
                                         L('miriam', 'DRAFT: Lev! What happened to you?'),
                                         L('lev', 'DRAFT: The doctor\'s day. He always takes a little from us.', pause=1.0, **H),
                                         L('lev', "DRAFT: It doesn't hurt. That's the strange part.", **H)]},
                              {'id': 's5p1', 'lines': [N('DRAFT: I help him sit. The lamps go out one by one.'), L('lev', 'DRAFT: Stay a moment. There is something you need to know.')]},
                              {'id': 's5p2_swap', 'setting': 'courtyard_blue', 'set': {'night': True}, 'xfade': 0.8, 'portraitFade': 0.8, 'musicWarp': 1,
                               'lines': [L('lev', 'DRAFT: Listen to me, Sister.')]},
                              {'id': 's5p3', 'setting': 'courtyard_blue', 'lines': [L('lev', "DRAFT: Don't follow the bell.", pose='warning', pause=1.0, silence=3, **H),
                                                       L('lev', "DRAFT: When it rings tonight, don't go toward it. Go down. The cellar stairs, on the left near the end of the corridor.", pose='warning'),
                                                       L('lev', 'DRAFT: The old cistern runs under the gate. It comes up at the little door under the stairs. I will wait there until dawn.', pose='talk')]},
                              {'id': 's5p3b_door', 'if': {'noticedDoor': True}, 'setting': 'courtyard_blue',
                               'lines': [L('miriam', 'DRAFT: The little door at the gate. I saw it this morning.', pose='looking'), L('lev', 'DRAFT: Then you already know the way.', pose='smile')]},
                              {'id': 's5p4_moon', 'if': {'levTrust': True}, 'cg': A + 'cg-lev-moon.jpg', 'anim': {'in': 'dip', 'duration': 2},
                               'lines': [L('lev', "DRAFT: I've heard it ring every year since eighty-seven. I'm the only one still here to hear it.", **H),
                                         L('lev', 'DRAFT: You are the first one who asked about my hands. I would like to see you walk out of here.')]}]},
    's6_bell': {'title': 'The bell', 'setting': 'corridor_blue', 'music': {'track': 'maria', 'fade': 2, 'volume': 0.24},
                'note': 'THE CHOICE is a place in the picture: the lit doorway at the end (toward the bell) or the cellar stairs on the left (down). Found by hovering; a soft shine every few seconds is the only clue.',
                'panels': [
                    {'id': 's6p1', 'sfx': 'bell', 'silence': 3.5, 'musicWarp': 1, 'lines': [N('DRAFT: The bell. One strike. Then nothing at all.', pause=2.5, **H),
                                                            T('DRAFT: I should be afraid. I am not, and that frightens me more.', pose='melancholy')]},
                    {'id': 's6p2', 'lines': [L('lorenz', 'DRAFT: Miriam. Come to me.')]},
                    {'id': 's6p3_choose', 'explore': True,
                     'hotspots': [{'id': 'bell', 'type': 'enter', 'x': 44, 'y': 35, 'w': 12, 'h': 19, 'goto': 's6p4_toward', 'hint': 3, 'every': 7, 'label': 'Follow the bell'},
                                  {'id': 'cellar', 'type': 'down', 'x': 33, 'y': 40, 'w': 9, 'h': 20, 'goto': 'scene:x1_cistern', 'set': {'wentDown': True}, 'hint': 4.5, 'every': 7, 'label': 'Go down the cellar stairs'}],
                     'lines': [T('DRAFT: At the end of the corridor, where the bell still hums, he is waiting. On the left, the cellar stairs go down into the dark.'),
                               T("DRAFT: Lev said: don't go toward it. Go down.", pose='looking', **H)]},
                    # The records decide. He asked her not to open them: if she kept his word, he holds her (Embrace);
                    # if she opened them, he sees it in her face (the Harvest, the rip).
                    {'id': 's6p4_toward', 'if': {'truth': False},
                     'lines': [T('DRAFT: I left his records closed, as he asked. I have no reason to be afraid of him.', pose='neutral'),
                               L('lorenz', 'DRAFT: You kept your word. Come here, Miriam.', pause=1.2, **H)], 'goto': 'scene:e1_embrace'},
                    {'id': 's6p5_knowing', 'if': {'truth': True},
                     'lines': [T("DRAFT: I opened his records. I know what 'discharged' means. I go toward the bell anyway.", pose='teary', **H),
                               L('lorenz', 'DRAFT: You opened them. I can see it in your face.', pause=1.2, **H),
                               L('lorenz', 'DRAFT: I asked you for one thing.', **H)], 'goto': 'scene:e2_harvest'}]},
    'e1_embrace': {'title': 'Ending I - The Embrace', 'note': 'Records left closed; followed the bell. Dialog stops.',
                   'music': {'track': 'still_doll', 'fade': 3},
                   'panels': [
                       # the embrace, full figure: the camera rises slowly from the rocks to their faces
                       {'id': 'e1p1_embrace', 'cg': A + 'cg-ending1-embrace.jpg', 'anim': {'in': 'wipe-up', 'duration': 2.4}, 'musicWarp': 0,
                        'views': [{'view': {'x': 12, 'y': 48, 'w': 76, 'h': 52}, 'hold': 1.5}, {'view': {'x': 22, 'y': 0, 'w': 66, 'h': 48}, 'dur': 9, 'hold': 1}],
                        'auto': 11},
                       dict(almost, id='e1p2_almost', xfade=2),
                       {'id': 'e1p3_door', 'burst': 'black', 'cut': True, 'silence': 8, 'lines': [T('DRAFT: Over his shoulder, the cellar door stood open.', pause=1.2, **H)], 'goto': 'end:ending1'}]},
    'e2_harvest': {'title': 'Ending II - The Harvest', 'note': 'Opened the records he forbade, then followed the bell. Music box + heartbeat build from gentle to frantic; shadows creep in; everything cuts at the slam.',
                   'music': {'track': 'musicbox', 'fade': 3, 'volume': 0.45},
                   'panels': [
                       # tenderness first: the same almost-kiss as Ending I, a gentle heartbeat under the lullaby
                       dict(almost, id='e2p1_almost', musicWarp=0, layer={'track': 'heartbeat', 'fade': 3, 'volume': 0.25, 'bpm': 56}),
                       # the turn: he seizes her wrist. The lullaby bends, the heartbeat quickens, shadows start to close in
                       {'id': 'e2p2_grab', 'cg': A + 'cg-ending2-grab.jpg', 'cut': True, 'musicWarp': 1,
                        'layer': {'track': 'heartbeat', 'fade': 1, 'volume': 0.5, 'bpm': 72},
                        'fx': [{'type': 'punch', 'scale': 1.05, 'ms': 140, 'flash': 90}, {'type': 'shadows', 'strength': 0.6, 'duration': 6}],
                        'auto': 3},
                       # the hold: warped lullaby, a racing heart, darker
                       {'id': 'e2p3_hold', 'cg': A + 'cg-ending2-page.jpg', 'xfade': 1.6, 'fx': [{'type': 'nudge', 'delay': 2.5}, {'type': 'shadows', 'strength': 0.78, 'duration': 7}],
                        'views': [{'view': hold_view, 'hold': 2.5, 'warp': 2, 'layer': {'track': 'heartbeat', 'fade': 1.5, 'volume': 0.7, 'bpm': 84}},
                                  {'view': {'x': 8, 'y': 18, 'w': 70, 'h': 42}, 'dur': 6, 'warp': 3, 'layer': {'track': 'heartbeat', 'fade': 1.5, 'volume': 0.9, 'bpm': 100}}],
                        'auto': 8.5},
                       # the rip: from afar, the camera creeps in (heart at its fastest), the close-up slams, red, and everything stops mid-beat.
                       # Then it holds. No fade, no timer.
                       {'id': 'e2p4_rip', 'cg': A + 'cg-harvest-rip.jpg', 'xfade': 1.4, 'stopMusicAfter': 8.35,
                        'layer': {'track': 'heartbeat', 'fade': 1, 'volume': 1, 'bpm': 120},
                        'fx': [{'type': 'harvest', 'from': 0.6, 'approach': 8, 'close': 2.1, 'ms': 160, 'flash': 200, 'x': 32, 'y': 57, 'drain': 0},
                               {'type': 'shadows', 'strength': 0.7, 'duration': 8}],
                        'auto': 9.5},
                       # after: her fright, his face, then the whole page at once (silence)
                       {'id': 'e2p5_her', 'cg': A + 'cg-ending2-herface.jpg', 'cut': True, 'musicWarp': 0, 'auto': 1.5},
                       {'id': 'e2p6_his', 'cg': A + 'cg-ending2-hisface.jpg', 'cut': True, 'auto': 1.5},
                       {'id': 'e2p7_page', 'cg': A + 'cg-ending2-page.jpg', 'xfade': 2, 'music': {'track': 'maria', 'fade': 5, 'volume': 0.26},
                        'views': [{'view': {'x': 0, 'y': 0, 'w': 100, 'h': 100, 'fit': 'contain'}}], 'auto': 2.5, 'goto': 'end:ending2'}]},
    'x1_cistern': {'title': 'Secret: the cistern', 'setting': 'cistern', 'next': 'x2_dawn', 'music': {'track': 'maria', 'fade': 2, 'volume': 0.28},
                   'note': 'Reached by going down instead of toward the bell (scene 6). The music box tells the truth.',
                   'panels': [
                       {'id': 'x1p1', 'lines': [N('DRAFT: The stairs go down a long way. Then water, and lamps someone has kept lit.'),
                                                T('DRAFT: Something down here is keeping time.')]},
                       {'id': 'x1p2_box', 'cg': A + 'cg-music-box-closed.jpg', 'anim': {'in': 'iris', 'duration': 2.2}, 'lines': [N('DRAFT: A music box on the ledge, under glass. Someone winds it every night.')]},
                       {'id': 'x1p3_open', 'cg': A + 'cg-music-box.jpg', 'xfade': 1.6, 'set': {'truth': True}, 'music': {'track': 'musicbox', 'fade': 2}, 'musicWarp': 1,
                        'fx': {'type': 'push', 'scale': 1.03, 'duration': 8},
                        'lines': [N('DRAFT: The lid lifts. Inside it, a list of names. Every patient. Every year. Lev Adler, 1887.', **H),
                                  T('DRAFT: Discharged. They never left. And Lev has been waiting thirteen years for someone to go down instead.', pose='teary', pause=1.6, silence=3, **H)]},
                       {'id': 'x1p4', 'music': {'track': 'maria', 'fade': 3, 'volume': 0.26}, 'musicWarp': 0,
                        'lines': [N('DRAFT: The tunnel climbs. A little door, oiled hinges, and grey light under it.')]}]},
    'x2_dawn': {'title': 'Secret: dawn', 'setting': 'courtyard_dawn', 'music': {'track': 'ost', 'fade': 4, 'volume': 0.45},
                'note': 'He waited where he said. Thought bursts carry her from relief to choosing him.',
                'panels': [
                    {'id': 'x2p1', 'lines': [N("DRAFT: Dawn. The first warm light I've seen in this place."),
                                             L('lev', 'DRAFT: You came the other way.', pose='smile', enter='up'),
                                             L('miriam', 'DRAFT: You told me to. I believed you.', pose='looking')]},
                    {'id': 'x2p2_burst', 'burst': 'black', 'cut': True, 'silence': 7, 'lines': [T('DRAFT: Thirteen years, and no one ever believed him.', **H)]},
                    {'id': 'x2p3_hands', 'cg': A + 'cg-lev-hands.jpg', 'anim': {'in': 'blur', 'duration': 1.8},
                     'lines': [N('DRAFT: His bandaged hands are shaking. He does not hide them from me.'),
                               L('lev', 'DRAFT: If we go now, I am leaving with nothing. Only you.')]},
                    {'id': 'x2p4_burst', 'burst': 'black', 'cut': True, 'silence': 6, 'lines': [T('DRAFT: Then let that be enough.', pause=0.8, **H)]},
                    {'id': 'x2p4b_tears', 'cg': A + 'cg-miriam-tears-lev.jpg', 'focus': '50% 12%', 'anim': {'in': 'fade', 'duration': 2.6},   # still
                     'lines': [L('miriam', "DRAFT: I'm not crying because I'm afraid. Come with me, Lev. Now, before they ring it again.", pause=0.6, **H)]},
                    {'id': 'x2p5_kiss', 'cg': A + 'cg-ending3-kiss.jpg', 'anim': {'in': 'fade', 'duration': 2},
                     'fx': [{'type': 'push', 'scale': 1.03, 'duration': 10}, 'strands'], 'auto': 6, 'goto': 'end:ending3'}]},
}

G['endings'] = {
    'ending1': {'title': 'ENDING I - THE EMBRACE', 'hint': 'Leave his records closed. Then follow the bell.',
                'cause': 'You never opened his records. You kept your word and went to him, and he held you. Over his shoulder, the cellar door stood open.'},
    'ending2': {'title': 'ENDING II - THE HARVEST', 'hint': 'Open the records he told you not to touch. Then follow the bell.',
                'cause': 'You opened the records he told you not to touch, then followed the bell. He saw it in your face the moment you came to him.'},
    'ending3': {'title': 'SECRET ENDING - DAWN', 'hint': "Listen to Lev. When the bell rings, go down.",
                'cause': "You believed Lev and went down instead of toward the bell. The cistern told you the truth, and the little door under the stairs let you both out."},
}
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
for k, cam in CAMERA.items(): G['settings'][k]['camera'] = {**cam, 'dur': round(cam['dur'] * 1.5)}   # slower, calmer

json.dump(G, open(P, 'w'), indent=2, ensure_ascii=False); open(P, 'a').write('\n')
print('scenes:', list(G['scenes']))
