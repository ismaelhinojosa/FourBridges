export const guide = {
  es: {
    start: "¿No sabes qué elegir?", back: "Volver a la lista completa",
    ask: "¿Qué quieres hacer?", choose: "Volver al formulario",
    options: ["Estudiar", "Trabajar", "Vivir con mi familia", "Trabajar en remoto", "Traducir documentos", "Explorar opciones de residencia"],
    related: "Servicios relacionados", missing: "Este objetivo no figura en la lista de este destino. Puedes consultarlo con el equipo.",
    note: "El equipo revisará tu situación antes de confirmar los requisitos.",
    summary: "Hola, mi objetivo es", help: "¿Podrían orientarme sobre los próximos pasos y el coste de la consulta?",
  },
  pt: {
    start: "Não sabe o que escolher?", back: "Voltar à lista completa",
    ask: "O que você quer fazer?", choose: "Voltar ao formulário",
    options: ["Estudar", "Trabalhar", "Morar com minha família", "Trabalhar remotamente", "Traduzir documentos", "Explorar opções de residência"],
    related: "Serviços relacionados", missing: "Este objetivo não consta na lista deste destino. Consulte a equipe.",
    note: "A equipe avaliará sua situação antes de confirmar os requisitos.",
    summary: "Olá, meu objetivo é", help: "Poderiam me orientar sobre os próximos passos e o custo da consulta?",
  },
  en: {
    start: "Not sure what to choose?", back: "Back to the full list",
    ask: "What would you like to do?", choose: "Back to form",
    options: ["Study", "Work", "Live with my family", "Work remotely", "Translate documents", "Explore residence options"],
    related: "Related services", missing: "This goal is not listed for this destination. Ask the team about your options.",
    note: "The team will review your situation before confirming the requirements.",
    summary: "Hello, my goal is to", help: "Could you explain the next steps and the consultation fee?",
  },
};

const categories = [
  ["student", "spermit"],
  ["work", "wpermit", "employment", "job", "skill", "freelance", "holiday"],
  ["family", "reunification", "partner"],
  ["nomad"],
  [],
  ["permanent", "elective"],
];

export function services(goal: number, visas: string[], translation: string, label: (key: string) => string) {
  if (goal === 4) return [translation];
  const names = (categories[goal] ?? []).map(key => label(key));
  return visas.filter(item => names.includes(item));
}
