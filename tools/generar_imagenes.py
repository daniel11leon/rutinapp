#!/usr/bin/env python3
"""Genera pictogramas SVG uniformes (maniquí, 2 posiciones, músculo resaltado en naranja)."""
import math, os, sys

OUT = sys.argv[1] if len(sys.argv) > 1 else 'img/ejercicios'
os.makedirs(OUT, exist_ok=True)

W, H, PW = 340, 200, 170
GROUND = 185
T, UA, FA, TH, SH = 44, 24, 22, 34, 32   # torso, brazo, antebrazo, muslo, pantorrilla

BG, PANEL, GROUNDC = '#0f1a0c', '#162312', '#2a3d22'
BODY, SKIN = '#d9f99d', '#ecfccb'
ORANGE = '#f97316'
GEAR, GEAR2, BENCH, BENCH2 = '#94a3b8', '#475569', '#334155', '#64748b'


def P(x, y): return (x, y)
def add(a, b): return (a[0] + b[0], a[1] + b[1])
def pol(a, ang, l): return (a[0] + l * math.cos(math.radians(ang)), a[1] + l * math.sin(math.radians(ang)))
def dist(a, b): return math.hypot(b[0] - a[0], b[1] - a[1])


def ik(base, target, l1, l2, s):
    d = dist(base, target)
    d = max(min(d, l1 + l2 - 0.01), abs(l1 - l2) + 0.01)
    a = math.atan2(target[1] - base[1], target[0] - base[0])
    c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)
    th = math.acos(max(-1, min(1, c)))
    j = (base[0] + l1 * math.cos(a + s * th), base[1] + l1 * math.sin(a + s * th))
    # la mano/pie queda donde lo permite la longitud del miembro
    end = (base[0] + d * math.cos(a), base[1] + d * math.sin(a))
    return j, end


def line(a, b, w, col, op=1):
    return f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}" stroke="{col}" stroke-width="{w}" stroke-linecap="round" opacity="{op}"/>'


def circ(c, r, fill, extra=''):
    return f'<circle cx="{c[0]:.1f}" cy="{c[1]:.1f}" r="{r}" fill="{fill}" {extra}/>'


def lerp(a, b, t): return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


# ---------- equipo ----------
def plate(c, r=13):
    return circ(c, r, GEAR2, f'stroke="{GEAR}" stroke-width="3"') + circ(c, 3, GEAR)

def dumb(c): return plate(c, 8)
def bar(c): return plate(c, 13)


def bench_flat(x0=22, x1=150, y=150):
    return (f'<rect x="{x0}" y="{y}" width="{x1-x0}" height="9" rx="4" fill="{BENCH2}"/>'
            f'<rect x="{x0+14}" y="{y+9}" width="6" height="{GROUND-y-9}" fill="{BENCH}"/>'
            f'<rect x="{x1-20}" y="{y+9}" width="6" height="{GROUND-y-9}" fill="{BENCH}"/>')


def bench_incline(seat=(98, 150), back_end=(52, 108), x1=134):
    return (f'<rect x="{seat[0]-8}" y="{seat[1]}" width="{x1-seat[0]+8}" height="9" rx="4" fill="{BENCH2}"/>'
            + line((seat[0] + 2, seat[1] + 4), (back_end[0], back_end[1] + 4), 10, BENCH2)
            + f'<rect x="{seat[0]-1}" y="{seat[1]+9}" width="6" height="{GROUND-seat[1]-9}" fill="{BENCH}"/>'
            f'<rect x="{x1-14}" y="{seat[1]+9}" width="6" height="{GROUND-seat[1]-9}" fill="{BENCH}"/>')


def chair(x, y=150, w=34):
    return (f'<rect x="{x}" y="{y}" width="{w}" height="9" rx="4" fill="{BENCH2}"/>'
            f'<rect x="{x+4}" y="{y+9}" width="5" height="{GROUND-y-9}" fill="{BENCH}"/>'
            f'<rect x="{x+w-9}" y="{y+9}" width="5" height="{GROUND-y-9}" fill="{BENCH}"/>')


# ---------- maniquí lateral ----------
def side(hip, torso, hand, foot, kb=-1, eb=1, hand2=None, foot2=None, arm=None,
         hl=(), gear=None, back=(), front=(), toe=True, flip_toe=1, lift=0, shoulder=None, line_to=None):
    """hip + ángulo de tronco (0=derecha, 270=arriba). hand/foot son destinos para IK."""
    if line_to is not None:        # tronco alineado con el pie (plancha / flexiones)
        sh = shoulder
        u = (line_to[0] - sh[0], line_to[1] - sh[1]); n = math.hypot(*u); u = (u[0] / n, u[1] / n)
        hip = (sh[0] + T * u[0], sh[1] + T * u[1])
    else:
        sh = pol(hip, torso, T) if shoulder is None else shoulder
    ang = math.degrees(math.atan2(sh[1] - hip[1], sh[0] - hip[0]))
    head = pol(sh, ang, 15)
    out = list(back)
    # miembros lejanos (tenues)
    if foot2 is not None:
        k2, f2 = ik(hip, foot2, TH, SH, kb)
        out += [line(hip, k2, 8, BODY, .45), line(k2, f2, 8, BODY, .45)]
        if toe: out.append(line(f2, (f2[0] + 9 * flip_toe, f2[1] + (GROUND - f2[1] if f2[1] > GROUND - 8 else 0)), 6, BODY, .45))
    if hand2 is not None:
        e2, h2 = ik(sh, hand2, UA, FA, eb)
        out += [line(sh, e2, 7, BODY, .45), line(e2, h2, 7, BODY, .45)]
    k, f = ik(hip, foot, TH, SH, kb)
    if arm:
        e = pol(sh, arm[0], UA); h = pol(e, arm[1], FA)
    else:
        e, h = ik(sh, hand, UA, FA, eb)
    out += [line(hip, k, 9, BODY), line(k, f, 9, BODY)]
    if toe:
        tp = (f[0] + 10 * flip_toe, GROUND - 2 if lift == 0 else GROUND - 2)
        out.append(line(f, tp, 7, BODY))
    out.append(line(hip, sh, 13, BODY))
    out += [line(sh, e, 8, BODY), line(e, h, 8, BODY)]
    out.append(circ(head, 8.5, SKIN))
    # resaltado del músculo
    for hspec in hl:
        n = hspec[0]
        if n == 'torso': out.append(line(lerp(hip, sh, hspec[1]), lerp(hip, sh, hspec[2]), 11, ORANGE, .9))
        elif n == 'uarm': out.append(line(sh, e, 9.5, ORANGE, .95))
        elif n == 'farm': out.append(line(e, h, 9.5, ORANGE, .95))
        elif n == 'thigh': out.append(line(hip, k, 11, ORANGE, .9))
        elif n == 'shin': out.append(line(k, f, 11, ORANGE, .9))
        elif n == 'hip': out.append(circ(hip, 9, ORANGE, 'opacity=".9"'))
        elif n == 'shoulder': out.append(circ(sh, 9, ORANGE, 'opacity=".9"'))
    if gear: out.append(gear(h) if callable(gear) else gear)
    out += list(front)
    return ''.join(out)


# ---------- maniquí frontal / trasero ----------
def frontal(hip, sh, head, hl_pt, hand_l, hand_r, foot_l, foot_r, hl=(), gear=None, torso_w=16, eb=(1, -1)):
    out = []
    kl, fl = ik(hip, foot_l, TH, SH, 1)
    kr, fr = ik(hip, foot_r, TH, SH, -1)
    out += [line(hip, fl, 9, BODY), line(hip, fr, 9, BODY)]
    out += [line(fl, (fl[0] - 8, fl[1]), 7, BODY), line(fr, (fr[0] + 8, fr[1]), 7, BODY)]
    out.append(line(hip, sh, torso_w, BODY))
    el, hl_ = ik((sh[0] - 8, sh[1]), hand_l, UA, FA, -1)
    er, hr_ = ik((sh[0] + 8, sh[1]), hand_r, UA, FA, 1)
    out += [line((sh[0] - 8, sh[1]), el, 8, BODY), line(el, hl_, 8, BODY),
            line((sh[0] + 8, sh[1]), er, 8, BODY), line(er, hr_, 8, BODY)]
    out.append(circ(head, 8.5, SKIN))
    for n in hl:
        if n == 'shoulders':
            out += [circ((sh[0] - 9, sh[1]), 8.5, ORANGE, 'opacity=".9"'), circ((sh[0] + 9, sh[1]), 8.5, ORANGE, 'opacity=".9"')]
        if n == 'upperback':
            out.append(line(lerp(hip, sh, .45), lerp(hip, sh, .95), 16, ORANGE, .9))
        if n == 'side':
            out.append(line(lerp(hip, sh, .1), lerp(hip, sh, .9), 7, ORANGE, .9))
    if gear:
        out += [gear(hl_), gear(hr_)]
    return ''.join(out)


# ---------- composición ----------
def panel(content, x0, n):
    return (f'<g transform="translate({x0},0)"><rect x="6" y="6" width="{PW-12}" height="{H-12}" rx="14" fill="{PANEL}"/>'
            f'<line x1="14" y1="{GROUND+2}" x2="{PW-14}" y2="{GROUND+2}" stroke="{GROUNDC}" stroke-width="3" stroke-linecap="round"/>'
            f'{content}<circle cx="24" cy="24" r="10" fill="#a3e635"/>'
            f'<text x="24" y="28.5" font-family="system-ui,sans-serif" font-size="12" font-weight="700" fill="#0c120b" text-anchor="middle">{n}</text></g>')


def svg(p1, p2=None):
    if p2 is None:
        body = (f'<rect x="6" y="6" width="{W-12}" height="{H-12}" rx="14" fill="{PANEL}"/>'
                f'<line x1="14" y1="{GROUND+2}" x2="{W-14}" y2="{GROUND+2}" stroke="{GROUNDC}" stroke-width="3" stroke-linecap="round"/>'
                f'<g transform="translate(85,0)">{p1}</g>')
    else:
        arrow = (f'<g transform="translate(170,100)"><circle r="11" fill="#0f1a0c" stroke="#a3e635" stroke-width="2"/>'
                 f'<path d="M-4 -5 L4 0 L-4 5" fill="none" stroke="#a3e635" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g>')
        body = panel(p1, 0, 1) + panel(p2, PW, 2) + arrow
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" role="img">'
            f'<rect width="{W}" height="{H}" rx="16" fill="{BG}"/>{body}</svg>')


# ===================== ejercicios =====================
EX = {}
STAND_HIP = (85, 119)
STAND_FOOT = (86, GROUND - 3)
SHO = (85, 75)

def stand(hand, hl=(), gear=None, hip=STAND_HIP, torso=270, foot=STAND_FOOT, arm=None, **kw):
    return side(hip, torso, hand, foot, hl=hl, gear=gear, arm=arm, **kw)

# --- Press banca plano (barra) ---
def lying_flat(hand, gear, hl, arm=None):
    return side((112, 141), 180, hand, (132, GROUND - 3), kb=-1, eb=1, hl=hl, gear=gear, arm=arm,
                back=[bench_flat()], flip_toe=1)

EX['banca'] = svg(lying_flat((70, 122), bar, [('torso', .5, 1), ('shoulder',)]),
                  lying_flat((68, 95), bar, [('torso', .5, 1), ('shoulder',)]))
EX['cerrado'] = svg(lying_flat((72, 126), bar, [('uarm',), ('torso', .5, 1)]),
                    lying_flat((68, 95), bar, [('uarm',), ('torso', .5, 1)]))

# --- Press inclinado ---
def lying_inc(hand, gear, hl):
    hip = (100, 142)
    return side(hip, 215, hand, (126, GROUND - 3), kb=-1, eb=1, hl=hl, gear=gear, back=[bench_incline()])

EX['inc_mancuernas'] = svg(lying_inc((74, 102), dumb, [('torso', .55, 1), ('shoulder',)]),
                           lying_inc((66, 72), dumb, [('torso', .55, 1), ('shoulder',)]))
EX['inc_barra'] = svg(lying_inc((74, 102), bar, [('torso', .55, 1), ('shoulder',)]),
                      lying_inc((66, 72), bar, [('torso', .55, 1), ('shoulder',)]))

# --- Press militar (barra de pie) ---
EX['militar'] = svg(stand((92, 78), [('shoulder',)], bar), stand((88, 30), [('shoulder',)], bar))

# --- Elevaciones laterales (vista frontal) ---
def lat(hl, hands):
    return frontal((85, 119), (85, 75), (85, 61), None, hands[0], hands[1], (70, GROUND - 3), (100, GROUND - 3), hl=hl, gear=dumb)
EX['laterales'] = svg(lat(['shoulders'], ((66, 118), (104, 118))), lat(['shoulders'], ((30, 78), (140, 78))))

# --- Extensión de tríceps sobre la cabeza ---
EX['ext_triceps'] = svg(
    stand(None, [('uarm',)], dumb, arm=(272, 165)),
    stand(None, [('uarm',)], dumb, arm=(272, 272)))

# --- Remo con barra inclinado ---
ROW_HIP = (68, 125)
def bent(hand, gear, hl, hip=ROW_HIP, torso=320, **kw):
    return side(hip, torso, hand, (84, GROUND - 3), hl=hl, gear=gear, **kw)
EX['remo_barra'] = svg(bent((104, 142), bar, [('torso', .15, .9)]), bent((90, 122), bar, [('torso', .15, .9)]))
EX['remo_inclinado'] = svg(bent((104, 142), dumb, [('torso', .15, .9)], torso=325), bent((94, 118), dumb, [('torso', .15, .9)], torso=325))

# --- Remo a una mano apoyado en banco ---
def row1(hand, hl):
    hip = (68, 128)
    return side(hip, 352, hand, (52, GROUND - 3), hand2=(98, 150), hl=hl, gear=dumb,
                back=[chair(44, 150, 66)])
EX['remo_mano'] = svg(row1((118, 168), [('torso', .15, .9)]), row1((100, 128), [('torso', .15, .9)]))

# --- Pullover ---
def pull(hand, hl):
    return side((112, 141), 180, hand, (132, GROUND - 3), kb=-1, eb=1, hl=hl, gear=dumb,
                back=[bench_flat(34, 152)])
EX['pullover'] = svg(pull((68, 96), [('torso', .5, 1), ('uarm',)]), pull((22, 150), [('torso', .5, 1), ('uarm',)]))

# --- Pájaros (vista trasera, torso inclinado) ---
def bird(hands, hl):
    return frontal((85, 128), (85, 92), (85, 104), None, hands[0], hands[1], (70, GROUND - 3), (100, GROUND - 3), hl=hl, gear=dumb, torso_w=20)
EX['pajaros'] = svg(bird(((78, 132), (92, 132)), ['upperback', 'shoulders']),
                    bird(((32, 100), (138, 100)), ['upperback', 'shoulders']))

# --- Curl con barra / martillo / inverso ---
EX['curl_barra'] = svg(stand((92, 120), [('uarm',)], bar), stand((100, 62), [('uarm',)], bar))
EX['martillo'] = svg(stand((92, 120), [('uarm',), ('farm',)], dumb), stand((100, 62), [('uarm',), ('farm',)], dumb))
EX['curl_inverso'] = svg(stand((92, 120), [('farm',)], bar), stand((100, 62), [('farm',)], bar))

# --- Sentadilla ---
EX['sentadilla'] = svg(
    side(STAND_HIP, 270, (78, 76), STAND_FOOT, hl=[('thigh',), ('hip',)], gear=bar),
    side((52, 153), 300, (66, 118), (84, GROUND - 3), hl=[('thigh',), ('hip',)], gear=bar))

# --- Peso muerto rumano ---
EX['pdr'] = svg(
    side(STAND_HIP, 270, (90, 120), STAND_FOOT, hl=[('thigh',), ('hip',)], gear=bar),
    side((64, 122), 335, (100, 146), (82, GROUND - 3), hl=[('thigh',), ('hip',)], gear=bar))

# --- Hip thrust ---
def hipth(hip, foot):
    S = (56, 140)
    return side(hip, 180, (hip[0] - 4, hip[1] - 2), foot, kb=-1, shoulder=S, hl=[('hip',), ('thigh',)],
                gear=bar, back=[bench_flat(20, 74, 150)])
EX['hip'] = svg(hipth((86, 172), (118, GROUND - 3)), hipth((100, 141), (120, GROUND - 3)))

# --- Zancadas ---
def lunge(hip, f1, f2, sh_hand, hl):
    return side(hip, 270, sh_hand, f1, foot2=f2, hl=hl, gear=dumb)
EX['zancadas'] = svg(
    lunge((85, 119), (86, GROUND - 3), (82, GROUND - 3), (85, 163), [('thigh',)]),
    lunge((82, 148), (116, GROUND - 3), (44, GROUND - 3), (82, 192), [('thigh',)]))

# --- Elevación de talones ---
def calf(hipy, ank_y):
    f = (86, ank_y)
    return side((85, hipy), 270, (88, hipy + 38), f, hl=[('shin',)], gear=dumb)
EX['talones'] = svg(calf(119, GROUND - 5), calf(107, GROUND - 17))

# --- Plancha ---
EX['plancha'] = svg(side(None, None, (58, GROUND - 3), (142, GROUND - 3), shoulder=(36, 154), line_to=(142, GROUND - 3),
                          arm=(90, 0), hl=[('torso', 0, 1)], toe=False))

# --- Flexiones ---
EX['flexiones'] = svg(
    side(None, None, (38, GROUND - 3), (142, GROUND - 4), shoulder=(38, 138), line_to=(142, GROUND - 4), hl=[('torso', .5, 1), ('uarm',)], toe=False),
    side(None, None, (38, GROUND - 3), (142, GROUND - 4), shoulder=(44, 168), line_to=(142, GROUND - 4), hl=[('torso', .5, 1), ('uarm',)], toe=False))

# --- Fondos entre sillas ---
def dip(sh, hip_y, foot_y=150):
    hand = (sh[0] - 10, 150)
    return side((sh[0] + 3, hip_y), 270, hand, (132, foot_y - 6), kb=-1, eb=1, shoulder=sh, hl=[('uarm',)], toe=False,
                back=[chair(36, 150, 40), chair(120, 150, 40)])
EX['fondos'] = svg(dip((66, 104), 148), dip((66, 126), 170))

# --- Patada de tríceps ---
def kick(fore_ang):
    return side(ROW_HIP, 320, None, (84, GROUND - 3), arm=(140, fore_ang), hl=[('uarm',)], gear=dumb)
EX['patadas'] = svg(kick(95), kick(140))

# --- Curl concentrado ---
def conc(fore_ang):
    hip = (78, 150)
    return side(hip, 320, None, (112, GROUND - 3), arm=(86, fore_ang), hl=[('uarm',)], gear=dumb, kb=-1,
                back=[chair(60, 150, 70)])
EX['concentrado'] = svg(conc(90), conc(300))

# --- Press Arnold ---
EX['arnold'] = svg(stand(None, [('shoulder',)], dumb, arm=(70, 275)), stand(None, [('shoulder',)], dumb, arm=(272, 272)))

# --- Abdominales (crunch) ---
def crunch(sh_hip, torso):
    return side((112, 176), torso, (70, 168), (128, GROUND - 4), kb=-1, hl=[('torso', .45, 1)])
EX['abs'] = svg(crunch(None, 180),
                side((112, 176), 222, (74, 134), (128, GROUND - 4), kb=-1, hl=[('torso', .45, 1)], eb=-1))

# --- Elevación de piernas ---
def legr(foot):
    return side((84, 174), 180, (50, 180), foot, kb=-1, hl=[('torso', .5, 1), ('thigh',)], toe=False, eb=-1)
EX['piernas_elev'] = svg(legr((148, 178)), legr((86, 108)))

# --- Estiramientos (inclinación lateral, vista frontal) ---
def stretch(dx):
    hip = (85, 119)
    sh = (85 + dx, 76)
    return frontal(hip, sh, (sh[0] + dx * .25, 60), None, (sh[0] + dx * 1.2 - 6, 34), (sh[0] + dx * 1.2 + 6, 34),
                   (70, GROUND - 3), (100, GROUND - 3), hl=['side'])
EX['estira'] = svg(stretch(-16), stretch(16))

# --- Cardio: elíptica / bici ---
def elliptical(f1, f2):
    mach = (line((40, GROUND), (150, GROUND), 6, GEAR2) + line((118, GROUND), (126, 70), 7, GEAR2)
            + line((126, 70), (104, 80), 6, GEAR) + line((126, 70), (136, 62), 6, GEAR)
            + f'<rect x="{f1[0]-14}" y="{f1[1]+2}" width="30" height="5" rx="2" fill="{GEAR}" opacity=".6"/>'
            + f'<rect x="{f2[0]-14}" y="{f2[1]+2}" width="30" height="5" rx="2" fill="{GEAR}"/>')
    return side((74, 118), 275, (106, 82), f1, foot2=f2, hl=[('thigh',), ('hip',)], toe=False, back=[mach], gear=None)
EX['cardio'] = svg(elliptical((58, 160), (96, 170)), elliptical((96, 160), (58, 170)))

# --- Genéricos para ejercicios personalizados ---
def generic_icon(kind):
    c = '#a3e635'
    if kind == 'mancuernas':
        g = (f'<g transform="translate(85,100)"><rect x="-38" y="-5" width="76" height="10" rx="5" fill="{GEAR}"/>'
             f'<rect x="-52" y="-24" width="16" height="48" rx="6" fill="{c}"/><rect x="36" y="-24" width="16" height="48" rx="6" fill="{c}"/>'
             f'<rect x="-64" y="-14" width="10" height="28" rx="4" fill="{GEAR2}"/><rect x="54" y="-14" width="10" height="28" rx="4" fill="{GEAR2}"/></g>')
    elif kind == 'barra':
        g = (f'<g transform="translate(85,100)"><rect x="-70" y="-3" width="140" height="6" rx="3" fill="{GEAR}"/>'
             f'<rect x="-48" y="-32" width="14" height="64" rx="5" fill="{c}"/><rect x="34" y="-32" width="14" height="64" rx="5" fill="{c}"/>'
             f'<rect x="-62" y="-22" width="10" height="44" rx="4" fill="{GEAR2}"/><rect x="52" y="-22" width="10" height="44" rx="4" fill="{GEAR2}"/></g>')
    elif kind == 'cardio':
        g = (f'<g transform="translate(85,98)"><path d="M0 34 C-46 4 -30 -34 0 -14 C30 -34 46 4 0 34 Z" fill="{ORANGE}"/>'
             f'<path d="M-30 4 H-12 L-4 -14 L8 20 L16 4 H30" fill="none" stroke="#0f1a0c" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></g>')
    else:  # cuerpo
        g = side((85, 119), 270, (92, 120), STAND_FOOT, hl=[('torso', .2, .8)])
        return svg(g)
    return svg(g)

for k in ('mancuernas', 'barra', 'cardio', 'cuerpo'):
    EX['generico_' + k] = generic_icon(k)

for k, v in EX.items():
    with open(os.path.join(OUT, k + '.svg'), 'w', encoding='utf-8') as f:
        f.write(v)
print(len(EX), 'imágenes ->', OUT)
