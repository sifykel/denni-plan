// Jednotky jsou pixely zdrojové pózy, úhly v radiánech. Poloha chodidel
// a dlaní se počítá od země, aby se chyba v kloubech nepřenášela do opor.
const { PI, sin, cos, atan2, hypot, sqrt } = Math;
const rad = PI / 180;
const offset = ([x, y], a, dx, dy) => [x + dx * cos(a) - dy * sin(a), y + dx * sin(a) + dy * cos(a)];
const direction = ([x, y], [u, v]) => atan2(v - y, u - x);
const distance = ([x, y], [u, v]) => hypot(u - x, v - y);
const ease = t => 0.5 - 0.5 * cos(PI * t);

// Nulová úhlová rychlost na obou stranách změny směru v 15. sekundě.
// Plocha pod křivkou rychlosti je vždy přesně deset, resp. pět otáček.
function turn(ms, period) {
  const half = 15000,
    ramp = period * 0.24;
  const t = half - Math.abs((ms % (half * 2)) - half);
  const x = Math.min(t, half - t);
  const d = ((x < ramp ? (x * x) / (2 * ramp) : x - ramp / 2) * half) / (half - ramp);
  return (2 * PI * (t > half / 2 ? half - d : d)) / period;
}

// Výsledkem je úhel v radiánech nebo průběh opakování od 0 do 1.
export function phaseAt({ circle, down, up, depth = 1 }, ms) {
  if (circle) return turn(ms, circle);
  const t = ms % (down + up);
  const f = ease(t < down ? t / down : (down + up - t) / up);
  return f * depth;
}

// Textury jednotlivých článků vyřízneme jen jednou při načtení cviku.
// Překryvy v rameni, koleni a lokti drží obrys souvislý i při ohnutí.
function pieces(image, sx, sy) {
  return ([x, y, w, h], mask, [px, py]) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext('2d');
    if (!c) throw new Error('Canvas 2D není k dispozici');
    c.translate(-x, -y);
    c.clip(new Path2D(mask));
    c.drawImage(image, sx + x, sy + y, w, h, x, y, w, h);
    return (ctx, [u, v], angle = 0) => {
      ctx.save();
      ctx.translate(u, v);
      ctx.rotate(angle);
      ctx.drawImage(canvas, x - px, y - py);
      ctx.restore();
    };
  };
}

function circleArms(image) {
  const part = pieces(image, 941, 0);
  const shoulder = [118, 106],
    elbow = [193, 108];
  const base = part([88, 20, 78, 368], 'M88 20H166V78L125 80Q136 91 135 121Q150 127 153 145L165 180V388H88Z', shoulder);
  // Hrudník odkrytý v poloze s paží nad hlavou.
  const chest = pieces(image, 727, 493)([25, 21, 59, 81], 'M41 49L45 31L56 33L84 47L84 99L57 92Z', [56, 33]);
  const upper = part([94, 85, 113, 49], 'M125 91Q104 90 104 107Q104 123 124 122L195 132Q216 109 197 86Z', shoulder);
  const lower = part([179, 86, 103, 44], 'M195 93Q168 105 190 126L281 130V86Z', elbow);
  return (ctx, t) => {
    const a = PI / 2 - t,
      reach = (1 - sin(a)) / 2;
    const joint = [118 + 2 * cos(a), 106 - 5 * reach];
    base(ctx, shoulder);
    chest(ctx, [126, 86]);
    upper(ctx, joint, a);
    lower(ctx, offset(joint, a, 75, 2), a - 0.075 - 0.06 * cos(a));
  };
}

function squat(image) {
  const part = pieces(image, 0, 0);
  const ankle = [103, 375],
    hip = [114, 205];
  const leg = part([75, 261, 64, 126], 'M76 316Q94 269 110 271Q126 273 126 290L119 367L108 378L90 379Z', ankle);
  const foot = part([74, 361, 88, 52], 'M74 373L99 377L117 365L161 361V413H74Z', ankle);
  // Koleno z pokrčené polohy má celý obrys i v dolní úvrati.
  const thigh = pieces(image, 313, 418)(
    [15, 234, 155, 73],
    'M92 252L106 246Q168 258 162 288Q152 303 124 297L100 294Z',
    [143, 282]
  );
  const seat = part([74, 175, 84, 97], 'M74 218C81 164 152 165 154 216L144 248Q121 255 90 256Z', hip);
  const trunk = part(
    [70, 67, 86, 166],
    'M70 91L91 74L115 74L128 83Q132 114 144 116Q152 137 151 181L144 189Q116 217 85 194Z',
    hip
  );
  const head = part([76, 5, 73, 80], 'M76 5H149V73L123 79L94 74L76 59Z', [109, 75]);
  const arm = part([91, 74, 201, 52], 'M120 79Q98 78 96 97Q95 115 122 115L292 120V74Z', [113, 97]);
  return (ctx, t) => {
    // Při téměř natažených nohách se výška mění jen málo.
    // Větší počáteční ohyb rozloží pokles pánve přes celý interval.
    t = t * (1.7 - 0.7 * t);
    const s = sin(1.38 * t);
    const shinAngle = rad * (4.9 + 23 * s);
    const kneePos = offset(ankle, shinAngle, 0, -93.35);
    const thighAngle = rad * (2.1 - 104 * t);
    const pelvis = offset(kneePos, thighAngle, 0, -81.5);
    const lean = rad * 42 * s;
    const shoulder = offset(pelvis, lean, -1, -108);
    leg(ctx, ankle, shinAngle - atan2(8, 93));
    foot(ctx, ankle);
    thigh(ctx, kneePos, thighAngle + atan2(79, 20));
    seat(ctx, pelvis, thighAngle - atan2(3, 77));
    trunk(ctx, pelvis, lean);
    head(ctx, offset(pelvis, lean, -5, -130), rad * 8 * t);
    arm(ctx, shoulder, rad * (2 * t - 1.6 * sin(PI * t)));
  };
}

// Délky paže a předloktí určují dvě možné polohy lokte. Vybereme tu
// za tělem. Dlaň tak při poklesu ramen zůstane ve stejném bodě.
function joint(a, b, l1, l2) {
  const d = distance(a, b);
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const height = sqrt(Math.max(0, l1 * l1 - along * along));
  return offset(a, direction(a, b), along, height);
}
function pushup(image) {
  const part = pieces(image, 0, 0);
  const toe = [83, 271],
    shoulder = [411, 103],
    elbow = [410, 181],
    wrist = [415, 258];
  const body = part(
    [41, 15, 480, 263],
    'M41 15H521V118L443 105Q441 125 410 124L389 121L388 143Q387 156 363 174V276H41Z',
    toe
  );
  const upper = part([378, 69, 69, 134], 'M391 95C406 59 451 77 439 118L431 185Q409 213 392 187Z', shoulder);
  const lower = part([381, 161, 58, 108], 'M391 178Q413 151 430 177L425 255Q419 267 405 260L381 210Z', elbow);
  const hand = part([395, 242, 84, 34], 'M406 254Q416 249 425 253L479 254V276H404Z', wrist);
  return (ctx, t) => {
    const a = 0.33 * t;
    const pivot = offset(toe, a, 328, -168);
    const bent = joint(pivot, wrist, 78.01, 77.17);
    body(ctx, toe, a);
    upper(ctx, pivot, direction(pivot, bent) - direction(shoulder, elbow));
    lower(ctx, bent, direction(bent, wrist) - direction(elbow, wrist));
    hand(ctx, wrist);
  };
}
function circleHips(image) {
  const part = pieces(image, 561, 0);
  const waist = [124, 213];
  const upper = part([19, 5, 212, 220], 'M19 5H231V219H171Q123 230 80 219H19Z', waist);
  const shorts = part(
    [59, 199, 127, 99],
    'M76 216L121 208L171 216L186 284Q158 297 129 288L122 265L118 287Q89 295 59 282Z',
    waist
  );
  const left = [76, 413],
    right = [174, 413];
  const legL = part([51, 272, 69, 147], 'M53 405L69 279L111 278L106 325L101 419H79Z', left);
  const legR = part([127, 272, 71, 147], 'M134 278H176L198 384V414L153 415Z', right);
  const feet = part([49, 405, 155, 48], 'M49 407L81 405L136 409L196 405L204 453H49Z', left);
  return (ctx, t) => {
    // Pánev opisuje v čelním pohledu elipsu. Ramena vyrovnávají náklon.
    const shift = 20 * sin(t),
      depth = cos(t);
    const pivot = [124 + shift, 216 + 4 * depth];
    const a = atan2(shift, 133);
    legL(ctx, left, a);
    legR(ctx, right, a);
    feet(ctx, left);
    shorts(ctx, pivot, 0.052 * sin(t));
    upper(ctx, pivot, -0.084 * sin(t));
  };
}

function catcow(image) {
  const part = pieces(image, 418, 418);
  const hip = [126, 157],
    wrist = [177, 225],
    shoulder = [229, 104];
  const legs = part([81, 112, 148, 301], 'M81 141Q110 114 142 122L164 169L171 196L184 220L201 233L228 413H81Z', hip);
  const lumbar = part([97, 86, 103, 92], 'M97 139Q126 109 155 102Q180 98 184 131Q186 170 150 171L135 178Z', hip);
  const chest = part(
    [145, 60, 117, 116],
    'M149 133Q151 87 221 64L233 66L260 75L254 128L236 141L205 118L193 151Q163 175 149 133Z',
    shoulder
  );
  const head = part([231, 10, 87, 98], 'M231 10H318V105L260 108L238 69Z', [250, 82]);
  const arm = part(
    [161, 75, 97, 163],
    'M173 229L198 159L202 122Q207 79 233 83Q262 91 251 121L192 219Q186 235 173 229Z',
    wrist
  );
  return (ctx, t) => {
    // Opora na kolenou určuje dráhu ramen, pak bedra, hrudník a hlavu.
    const angle = rad * (30 - 18 * t);
    const pivot = offset(wrist, angle, 0, -131.7);
    const spine = [181 - 29 * t, 148 - 47 * t];
    const back = direction(spine, pivot) - direction([175, 132], shoulder);
    legs(ctx, hip);
    lumbar(ctx, hip, direction(hip, spine) - direction(hip, [175, 132]));
    head(ctx, offset(pivot, back, 21, -22), rad * (-21 + 78 * t));
    chest(ctx, pivot, back);
    arm(ctx, wrist, angle - atan2(52, 121));
  };
}

const rigs = {
  arms: [circleArms, 126.5, 384],
  hips: [circleHips, 125.5, 446],
  catcow: [catcow, 174.5, 402],
  squat: [squat, 116, 408],
  pushup: [pushup, 48, 273]
};

// Kotvy jsou v místních souřadnicích výchozí pózy. Měřítko a zem
// jsou společné s náhledem a s režimem Omezit pohyb.
export function createRig(kind, image, { center, scale }, floor) {
  const [build, x, y] = rigs[kind];
  const render = build(image);
  return (ctx, t) => {
    ctx.save();
    ctx.translate(center, floor);
    ctx.scale(scale, scale);
    ctx.translate(-x, -y);
    render(ctx, t);
    ctx.restore();
  };
}
