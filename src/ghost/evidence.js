// Fuente de verdad de las 7 pruebas. La UI (diario) y EQUIPO importan esta lista.
export const EVIDENCE = [
  { id: 'cem5', name: 'CEM nivel 5', tool: 'Detector CEM', hint: 'La aguja del detector llega al rojo: nivel 5.' },
  { id: 'psicofonia', name: 'Psicofonía', tool: 'Radio de onda corta', hint: 'Una voz responde entre la estática, a oscuras y cerca de él.' },
  { id: 'huellas', name: 'Huellas', tool: 'Linterna UV', hint: 'Manos y pies marcados en puertas e interruptores que ha tocado.' },
  { id: 'bajo_cero', name: 'Temperaturas bajo cero', tool: 'Termómetro', hint: 'Su estancia baja de 0 °C: el aliento se hace vaho.' },
  { id: 'escritura', name: 'Escritura en la libreta', tool: 'Libreta de ánimas', hint: 'Garabatea en la libreta si la dejas en su estancia.' },
  { id: 'orbes', name: 'Fuegos fatuos (orbes)', tool: 'Cámara de vídeo', hint: 'Luces errantes que solo se ven a través de la cámara.' },
  { id: 'sombra', name: 'Silueta en el proyector', tool: 'Proyector láser', hint: 'Una figura cruza la malla de puntos del proyector.' },
];

export const EVIDENCE_BY_ID = Object.fromEntries(EVIDENCE.map((e) => [e.id, e]));
