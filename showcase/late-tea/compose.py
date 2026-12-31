"""The notes of Late tea, played by music-skill (https://github.com/owoevan-dev/music-skill, MIT), a separate program: MUSIC_SKILL names its folder,
MUSIC_SKILL_CONFIG its configuration with the vcsl_world instruments (Versilian Community Sample Library, CC0). Its master is assets/music.flac.
90 beats a minute, one beat is 20 frames of the film. Time bends from beat 6 (bar 2, beat 2) and snaps on bar 4, beat 1."""
import os, sys
sys.path.insert(0, os.path.join(os.environ['MUSIC_SKILL'], 'scripts'))
from pathlib import Path
from musiclib.builder import Song
HERE = Path(__file__).parent
song = Song('Late Tea', bars=4, tempo=90, tail_seconds=2, config=os.environ['MUSIC_SKILL_CONFIG'])
song.section('pour', 1, 'the drone, the drum and the tune: tea poured in time')
song.section('late', 2, 'the tune climbs while time bends; the glass sings higher as it fills')
song.section('served', 1, 'everything lands together, then three small beats')
for bar in (1, 2, 3, 4): song.harmony(bar, 1, 'D')
W = 'vcsl_world '
drone = song.part('drone', 'harmony', W + '0:25', mix={'level_dbfs': -25})
tune = song.part('tune', 'melody', W + '0:15', mix={'level_dbfs': -20, 'reverb_db': -16})
glass = song.part('glass', 'texture', W + '0:92', mix={'level_dbfs': -30, 'reverb_db': -12})
chime = song.part('chime', 'effect', W + '0:14', mix={'level_dbfs': -25, 'reverb_db': -12})
drum = song.part('drum', 'drums', W + '128:25', mix={'level_dbfs': -20, 'reverb_db': -22})
# strumstick: a rolling drone, open fifths, the way a tanpura turns round its strings
for bar in (1, 2, 3):
    for i, (p, v) in enumerate([('A3', 66), ('D4', 58), ('D4', 62), ('D3', 74)] * 2):
        drone.note(bar, 1 + i / 2, p, 0.9, velocity=v + (4 if i == 0 else 0))
# plucked psaltery, near a santoor: a four-note call, answered a step higher each time (D E F# A B)
T = {1: [(1, 'D5', .5, 84), (1.5, 'E5', .5, 70), (2, 'F#5', 1, 88), (3, 'A5', .5, 82), (3.5, 'F#5', .5, 70), (4, 'E5', 1, 78)],
     2: [(1, 'E5', .5, 86), (1.5, 'F#5', .5, 72), (2, 'A5', 1, 92), (3, 'B5', .5, 86), (3.5, 'A5', .5, 74), (4, 'F#5', .5, 80), (4.5, 'A5', .5, 76)],
     3: [(1, 'B5', .5, 92), (1.5, 'A5', .5, 76), (2, 'B5', .5, 90), (2.5, 'D6', 1, 98), (3.5, 'B5', .5, 84), (4, 'D6', .25, 86), (4.25, 'D6', .25, 90), (4.5, 'E6', .5, 100)]}
for bar, notes in T.items():
    for beat, p, n, v in notes: tune.note(bar, beat, p, n, velocity=v)
# the glass: one finger round the rim, higher as the tea rises
for bar, p, v in ((1, 'D5', 60), (2, 'F#5', 68), (3, 'A5', 78)): glass.note(bar, 1, p, 3.9, velocity=v)
# darbuka and frame drum, a keherwa-like eight; shaker on the off beats; finger cymbals on two and four
for bar in (1, 2, 3):
    for beat, k, v in ((1, 35, 96), (1.5, 46, 62), (1.75, 47, 50), (2, 46, 82), (2.5, 35, 72), (3, 44, 88), (3.25, 47, 48), (3.5, 46, 64), (4, 46, 84), (4.5, 47, 60), (4.75, 47, 66)):
        drum.note(bar, beat, k, .25, velocity=v + bar * 2)
    for beat in (1.5, 2.5, 3.5, 4.5): drum.note(bar, beat, 71, .25, velocity=48)
    for beat in (2, 4): drum.note(bar, beat, 80, .5, velocity=54)
for i in range(4): drum.note(3, 4 + i / 4, 46, .25, velocity=70 + i * 11)
# served: one landing, then the tail of the tune, as short as a nod
drum.note(4, 1, 35, .5, velocity=122); drum.note(4, 1, 44, .5, velocity=112); drum.note(4, 1, 80, 1, velocity=92)
for p, v in (('D3', 104), ('A3', 92), ('D4', 96)): drone.note(4, 1, p, 3, velocity=v)
for p, v in (('D5', 92), ('A5', 88), ('D6', 104)): tune.note(4, 1, p, 1.5, velocity=v)
for p, v in (('D5', 74), ('F#5', 66), ('A5', 70)): chime.note(4, 1, p, 3, velocity=v)
for beat, k, v in ((2, 46, 66), (2.5, 47, 56), (3, 35, 92)): drum.note(4, beat, k, .25, velocity=v)
for beat, p, v in ((2, 'A5', 72), (2.5, 'F#5', 68), (3, 'D5', 84)): tune.note(4, beat, p, .5 if beat < 3 else 1, velocity=v)
song.project['association'] = {'none': 'the film and its own picture decide this score'}
print(song.save(str(HERE / 'song.json')))
