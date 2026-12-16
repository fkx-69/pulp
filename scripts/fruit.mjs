// Rubber-hose fruit characters in local coordinates, centred on (0,0).
const ink = '#100c18',
  white = '#fffdf4'
const path = (d, fill = 'none', sw = 4) =>
  `<path d="${d}" fill="${fill}" stroke="${ink}" stroke-width="${sw}"/>`
const ellipse = (x, y, rx, ry, c = white, sw = 4) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}" stroke="${ink}" stroke-width="${sw}"/>`
const g = (t, s) => `<g transform="${t}" stroke-linejoin="round" stroke-linecap="round">${s}</g>`
const glove =
  path(
    'M-10 7C-23 7 -41 -15 -33 -20 Q-27 -25 -20 -16 C-26 -41 -16 -50 -10 -36L-6 -24C-6 -54 9 -51 7 -29L7 -23C16 -46 29 -36 20 -21L12 -5Q10 0 8 6Z',
    white,
  ) +
  path('M-20 -16Q-8 -16 -9 -5M-4 -17L-4 -13M4 -17L4 -14', 'none', 2.8) +
  path('M-16 8Q-16 0 -9 0L11 -1Q18 -1 15 11L-11 13Q-17 14 -16 8Z', white)
const shoe =
  path('M-4 -12L8 8Q5 20 -24 23Q-51 27 -58 16Q-63 -1 -46 -9Q-25 -16 -20 -5Z', white) +
  path('M-60 12Q-43 21 6 5L9 14Q-39 35 -59 20Z', white) +
  path('M-30 -8L-26 -2M-23 -7L-18 -2M-49 -6Q-42 -4 -39 12', 'none', 2.6) +
  path('M-12 -11L-5 3L6 -3L-1 -17Z', white)
const leaf =
  path('M0 -57Q-35 -49 -53 -79Q-17 -87 0 -57Q19 -88 41 -77Q38 -57 0 -57Z', ink) +
  path('M-3 -53Q-2 -74 10 -86', 'none', 6)
const smile =
  path('M-45 9Q-10 31 43 3Q48 47 0 52 Q-37 49 -45 9Z', ink) +
  path('M-33 16L-30 30L-11 31L-11 19Z', white, 2) +
  path('M-10 38Q5 23 21 35C40 49 62 61 70 47 C66 68 45 74 23 62Q5 49 -10 38Z', '#ff4268', 3.5) +
  path('M7 36L19 44M-49 13Q-45 5 -39 7', 'none', 3)
const teeth =
  path('M-48 14Q-20 25 44 8C55 52 -28 75 -48 14Z', white) +
  path('M-41 26Q-14 43 41 23M-23 19L-16 42M-2 19L1 48M20 17L22 42', 'none', 2.8)
function eye(side, i) {
  let pupil = ellipse(-3, 3, 14, 24, ink, 0) + ellipse(-8, -8, 4.6, 8, white, 0)
  if (i === 1) {
    let d = 'M0 0'
    for (let k = 0; k < 105; k++)
      d += 'L' + Math.cos(k * 0.152) * k * 0.2 + ' ' + Math.sin(k * 0.152) * k * 0.236
    pupil = path(d, 'none', 4)
  }
  if (i === 2) pupil = path('M0 -25L6 -7L23 -7L10 5L15 23L0 12L-15 23L-10 5L-23 -7L-6 -7Z', ink, 1)
  if (i === 3 && side === 1) pupil = path('M12 -11L-12 1L12 11', 'none', 6)
  return g(
    'translate(' + side * 26 + ' -21) rotate(' + side * 9 + ')',
    ellipse(0, 0, 27, 37) + pupil,
  )
}
export function character(i, c) {
  const fruit = [
    path('M0 -55C-42 -83 -92 -39 -72 7Q-58 49 3 68Q66 52 75 4C88 -42 44 -77 0 -55Z', c) + leaf,
    ellipse(0, 0, 73, 69, c) + leaf,
    path('M0 -54C-68 -83 -96 -18 -57 23 Q-34 53 -4 70Q35 62 68 12Q97 -46 40 -60Z', c) +
      path(
        'M-8 -53Q-47 -49 -57 -68L-25 -64L-32 -84L0 -69L20 -88L22 -65L52 -70Q45 -51 -8 -53Z',
        ink,
      ),
    path(
      'M0 -72C-45 -72 -40 -30 -66 -1C-104 54 -36 82 0 65Q50 83 76 38Q88 17 57 -16C35 -45 36 -69 0 -72Z',
      c,
    ) + g('translate(0 -10)', leaf),
  ][i]
  const arms =
    path('M-60 -4Q-102 5 -113 -33M70 7Q106 17 116 -18', 'none', 10) +
    g('translate(-116 -37) rotate(-28)', glove) +
    g('translate(119 -24) rotate(33) scale(-1 1)', glove)
  const legs =
    path('M-30 46Q-61 99 -95 58 M25 55Q44 48 77 89', 'none', 13) +
    g('translate(-91 56) rotate(65)', shoe) +
    g('translate(83 83) rotate(-23) scale(-1 1)', shoe)
  return g(
    '',
    arms +
      legs +
      fruit +
      eye(-1, i) +
      eye(1, i) +
      (i % 2 ? teeth : smile) +
      path(
        'M-62 6L-58 0M-56 9L-53 4 M55 6L58 1M60 10L63 5M-164 2L-138 7M-162 15L-146 15M114 34Q132 35 142 27',
        'none',
        3,
      ),
  )
}
