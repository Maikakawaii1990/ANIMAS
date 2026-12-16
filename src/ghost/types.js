// Las 12 entidades del folclore peninsular que pueden encantar el pazo.
// Campos públicos (los usa la UI): id, name, description, evidence[3], strengths, weaknesses.
// Campos internos (los usa la IA): model, traits.
//
// Combinaciones de pruebas (todas distintas):
//  santa_compana  psicofonia · orbes · bajo_cero
//  anima_pena     psicofonia · escritura · cem5
//  lavandeira     huellas · bajo_cero · cem5
//  trasgu         huellas · orbes · escritura
//  moura          sombra · orbes · bajo_cero
//  home_saco      huellas · sombra · cem5
//  coco           sombra · escritura · bajo_cero
//  tardo          escritura · bajo_cero · psicofonia
//  guestia        orbes · cem5 · psicofonia
//  nuberu         cem5 · sombra · psicofonia
//  diano          huellas · psicofonia · sombra
//  meiga          orbes · escritura · cem5

export const GHOST_TYPES = [
  {
    id: 'santa_compana', name: 'Santa Compaña',
    description: 'Procesión de ánimas que recorre de noche los caminos de Galicia, cirio en mano, tras un vivo condenado a llevar la cruz. Se anuncia con olor a cera y el tintineo de una campanilla. Quien la ve de frente se une a ella.',
    evidence: ['psicofonia', 'orbes', 'bajo_cero'],
    strengths: 'Avanza en procesión: durante la cacería su paso es constante y no se detiene en las puertas; caza durante más tiempo.',
    weaknesses: 'La campanilla la delata: suena siempre unos segundos antes de que empiece una cacería. No acelera aunque te vea.',
    model: 'encapuchado',
    traits: { activity: 1.0, huntSanity: 50, speed: 1.08, losAccel: 0, huntTime: 1.25, idleSound: 'campana', bellWarning: true, procession: true },
  },
  {
    id: 'anima_pena', name: 'Ánima en pena',
    description: 'Alma que no halló descanso y vaga entre los vivos pidiendo misas que nadie le dijo. Llora en los rincones y escribe sus deudas pendientes. Su lamento se mete dentro de la cabeza.',
    evidence: ['psicofonia', 'escritura', 'cem5'],
    strengths: 'Sus lamentos y susurros al oído roban el doble de cordura.',
    weaknesses: 'Un cirio encendido cerca la sosiega: mientras arda a su lado no inicia cacerías y su actividad se reduce.',
    model: 'dama',
    traits: { activity: 1.0, huntSanity: 50, speed: 1.0, losAccel: 0.6, huntTime: 1, idleSound: 'susurro', whisperDrain: 2, candleCalms: true },
  },
  {
    id: 'lavandeira', name: 'Lavandeira',
    description: 'Mujer que lava sudarios en el río a medianoche y pide ayuda para retorcerlos. Quien la ayuda mal, muere. Deja tras de sí un rastro húmedo y un frío de agua estancada.',
    evidence: ['huellas', 'bajo_cero', 'cem5'],
    strengths: 'Cerca del agua (baño, cocina, lavadero) su cacería empieza con mucha más cordura y se mueve más rápido.',
    weaknesses: 'Rara vez se aleja de las estancias con agua; fuera de ellas es lenta y torpe.',
    model: 'dama',
    traits: { activity: 1.0, huntSanity: 45, speed: 1.0, losAccel: 0.6, huntTime: 1, idleSound: 'susurro', water: true },
  },
  {
    id: 'trasgu', name: 'Trasgu',
    description: 'Duende doméstico, cojo y de gorro rojo, que de noche revuelve la cocina, esconde las cosas y se ríe de los dueños. Si se enfada, la casa no tiene paz.',
    evidence: ['huellas', 'orbes', 'escritura'],
    strengths: 'Lanza objetos mucho más a menudo y con más fuerza; cada lanzamiento resta cordura si lo ves.',
    weaknesses: 'No soporta las tareas imposibles: si pisa un puñado de sal se queda contando los granos y la cacería se detiene unos segundos.',
    model: 'trasno',
    traits: { activity: 1.15, huntSanity: 50, speed: 0.95, losAccel: 0.6, huntTime: 1, idleSound: 'risa', throwMult: 3, saltStops: true },
  },
  {
    id: 'moura', name: 'Moura',
    description: 'Encantada que guarda tesoros bajo castros y fuentes, peinándose con un peine de oro. Pasa siglos quieta, esperando. Pero no perdona a quien intenta llevarse su imagen.',
    evidence: ['sombra', 'orbes', 'bajo_cero'],
    strengths: 'Fotografiarla o grabarla de cerca la enfurece: puede iniciar una cacería al instante, aunque tengas la cordura alta.',
    weaknesses: 'Es muy pasiva: interactúa poco y deambula aún menos fuera de su estancia.',
    model: 'dama',
    traits: { activity: 0.55, huntSanity: 45, speed: 1.05, losAccel: 0.6, huntTime: 1, idleSound: 'susurro', photoRage: true, wander: 0.4 },
  },
  {
    id: 'home_saco', name: 'Hombre del Saco',
    description: 'Viejo andrajoso que recorre los pueblos con un saco a la espalda donde mete a quien se esconde. Sus pasos se oyen desde lejos, arrastrados, pesados.',
    evidence: ['huellas', 'sombra', 'cem5'],
    strengths: 'Huele a quien se esconde: si estás escondido cerca, acelera y te encuentra.',
    weaknesses: 'Sus pasos retumban: se le oye venir desde mucho más lejos que a los demás.',
    model: 'viejo',
    traits: { activity: 1.0, huntSanity: 50, speed: 1.0, losAccel: 0.6, huntTime: 1, idleSound: 'respiracion', hiddenHunter: true, loudSteps: true },
  },
  {
    id: 'coco', name: 'El Coco',
    description: 'Fantasma sin forma fija que vive en los rincones oscuros y en los tejados, y al que se nombra en las nanas para asustar a los niños. Solo es fuerte donde no llega la luz.',
    evidence: ['sombra', 'escritura', 'bajo_cero'],
    strengths: 'A oscuras es mucho más activo y en la cacería corre más donde las luces están apagadas.',
    weaknesses: 'La luz lo debilita: en estancias iluminadas es lento y casi no interactúa.',
    model: 'viejo',
    traits: { activity: 1.0, huntSanity: 50, speed: 1.0, losAccel: 0.6, huntTime: 1, idleSound: 'respiracion', darkLover: true },
  },
  {
    id: 'tardo', name: 'Tardo',
    description: 'Trasno de la pesadilla que se sienta sobre el pecho de los durmientes y no les deja respirar. Llega con la quietud y se alimenta del miedo de quien no se mueve.',
    evidence: ['escritura', 'bajo_cero', 'psicofonia'],
    strengths: 'Si te quedas quieto o agachado en su estancia, tu cordura cae muy deprisa.',
    weaknesses: 'Sus cacerías son cortas y se cansa pronto si corres.',
    model: 'trasno',
    traits: { activity: 1.0, huntSanity: 50, speed: 0.95, losAccel: 0.5, huntTime: 0.7, idleSound: 'respiracion', stillDrain: true },
  },
  {
    id: 'guestia', name: 'Güestia',
    description: 'La hermana asturiana de la Santa Compaña: hilera de difuntos que vaga de casa en casa avisando de la próxima muerte. Nunca se queda mucho tiempo en el mismo sitio.',
    evidence: ['orbes', 'cem5', 'psicofonia'],
    strengths: 'Cambia de estancia favorita a lo largo de la noche: es difícil seguirle el rastro.',
    weaknesses: 'Habla sin parar: responde por la radio mucho más a menudo.',
    model: 'encapuchado',
    traits: { activity: 1.0, huntSanity: 50, speed: 1.0, losAccel: 0.6, huntTime: 1, idleSound: 'campana', roomHopper: true, chatty: true },
  },
  {
    id: 'nuberu', name: 'Nuberu',
    description: 'Señor de las nubes y del granizo, viejo vestido de pieles que cabalga la tormenta. Donde está él, la luz se apaga y el trueno se oye dentro de la casa.',
    evidence: ['cem5', 'sombra', 'psicofonia'],
    strengths: 'Apaga luces y hace saltar el cuadro eléctrico con frecuencia; sus truenos estremecen la cordura.',
    weaknesses: 'El relámpago lo delata: durante la cacería permanece visible más tiempo, fácil de esquivar.',
    model: 'encapuchado',
    traits: { activity: 1.05, huntSanity: 50, speed: 1.0, losAccel: 0.6, huntTime: 1, idleSound: 'trueno', lightKiller: true, stormVisible: true },
  },
  {
    id: 'diano', name: 'Diañu burlón',
    description: 'Diablillo asturiano que cambia de forma —cordero, niño, viejo— para burlarse de los caminantes. Imita voces y se ríe de quien cae en la trampa.',
    evidence: ['huellas', 'psicofonia', 'sombra'],
    strengths: 'Cambia de aspecto en cada manifestación e imita pasos y voces en otras estancias para despistar.',
    weaknesses: 'Teme lo sagrado: el crucifijo le afecta en un radio mucho mayor.',
    model: 'random',
    traits: { activity: 1.0, huntSanity: 50, speed: 1.0, losAccel: 0.6, huntTime: 1, idleSound: 'risa', shapeshift: true, mimic: true, crucifixRange: 5.5 },
  },
  {
    id: 'meiga', name: 'Meiga',
    description: 'Bruja de aldea que en vida echaba el mal de ojo y preparaba queimadas y conjuros. Muerta, sigue escribiendo sus maleficios. «Haberlas, haylas».',
    evidence: ['orbes', 'escritura', 'cem5'],
    strengths: 'Su mal de ojo: cada vez que la miras durante una manifestación pierdes mucha más cordura.',
    weaknesses: 'El romero la espanta por más tiempo que a ningún otro espíritu.',
    model: 'meiga',
    traits: { activity: 1.0, huntSanity: 50, speed: 1.0, losAccel: 0.6, huntTime: 1, idleSound: 'susurro', evilEye: true, smudgeLong: true },
  },
];

export const GHOST_BY_ID = Object.fromEntries(GHOST_TYPES.map((g) => [g.id, g]));
