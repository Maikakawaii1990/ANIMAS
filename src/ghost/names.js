// Nombres del difunto: gallegos y castellanos de aldea, con dos apellidos.
const F = ['Carmiña', 'Maruxa', 'Rosalía', 'Dolores', 'Pilar', 'Uxía', 'Sabela', 'Benita', 'Xosefa', 'Remedios', 'Concepción', 'Amparo',
  'Erundina', 'Generosa', 'Olvido', 'Manuela', 'Balbina', 'Herminia', 'Socorro', 'Esperanza', 'Peregrina', 'Obdulia', 'Casilda', 'Felisa'];
const M = ['Xosé', 'Manuel', 'Ramón', 'Benito', 'Xoán', 'Anxo', 'Celestino', 'Andrés', 'Severino', 'Domingo', 'Fermín', 'Avelino',
  'Baltasar', 'Camilo', 'Eladio', 'Faustino', 'Secundino', 'Bieito', 'Indalecio', 'Leandro', 'Moisés', 'Paulino', 'Ulpiano', 'Hixinio'];
const S = ['Doval', 'Pazos', 'Outeiro', 'Castro', 'Otero', 'Seoane', 'Varela', 'Lago', 'Barreiro', 'Souto', 'Rial', 'Figueroa', 'Rivas',
  'Mosquera', 'Vilar', 'Freire', 'Couceiro', 'Pereiro', 'Bouzas', 'Carballo', 'Fraga', 'Loureiro', 'Mariño', 'Regueiro', 'Gondar',
  'Saavedra', 'Taboada', 'Andrade', 'Novoa', 'Cendón', 'Quiroga', 'Valcárcel'];

const pick = (a) => a[Math.floor(Math.random() * a.length)];

export function randomDeceased(female) {
  const first = pick(female ? F : M);
  let s1 = pick(S), s2 = pick(S);
  while (s2 === s1) s2 = pick(S);
  // Edad: casi siempre mayores; a veces jóvenes (muertes trágicas)
  const r = Math.random();
  const age = r < 0.12 ? 9 + Math.floor(Math.random() * 10) : r < 0.3 ? 19 + Math.floor(Math.random() * 30) : 50 + Math.floor(Math.random() * 46);
  const deaths = female
    ? ['ahogada en el río', 'de pulmonía', 'en el parto', 'de pena', 'caída por la escalera', 'en el incendio del hórreo', 'envenenada', 'de fiebres']
    : ['ahogado en el río', 'de pulmonía', 'en la mina', 'de pena', 'caído por la escalera', 'en el incendio del hórreo', 'envenenado', 'de un tiro'];
  return { first, name: `${first} ${s1} ${s2}`, age, female, death: pick(deaths) };
}

const U = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce',
  'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro',
  'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const T = { 3: 'treinta', 4: 'cuarenta', 5: 'cincuenta', 6: 'sesenta', 7: 'setenta', 8: 'ochenta', 9: 'noventa' };

export function numberToSpanish(n) {
  if (n < 30) return U[n];
  const t = Math.floor(n / 10), u = n % 10;
  return u ? `${T[t]} y ${U[u]}` : T[t];
}
