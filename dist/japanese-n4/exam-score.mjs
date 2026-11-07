export const N4_MARKS = Object.freeze({total:90,languageReading:38,listening:19});

export function scoreN4Practice(questions, answers) {
  const sections = {
    languageReading:{total:0,visited:0,correct:0,skipped:0,max:120,pass:N4_MARKS.languageReading},
    listening:{total:0,visited:0,correct:0,skipped:0,max:60,pass:N4_MARKS.listening},
  };
  for (const question of questions) {
    const section = question.category === 'listening' ? sections.listening : sections.languageReading;
    section.total++;
    if (!Object.hasOwn(answers, question.number)) continue;
    section.visited++;
    if (answers[question.number] === true) section.correct++;
    if (answers[question.number] === null) section.skipped++;
  }
  const visited = sections.languageReading.visited + sections.listening.visited;
  const total = sections.languageReading.total + sections.listening.total;
  const complete = visited === total && sections.languageReading.total > 0 && sections.listening.total > 0;
  if (!complete) return {sections,visited,total,complete,estimate:null};
  const languageReading = Math.round(120 * sections.languageReading.correct / sections.languageReading.total);
  const listening = Math.round(60 * sections.listening.correct / sections.listening.total);
  const combined = languageReading + listening;
  return {sections,visited,total,complete,estimate:{languageReading,listening,total:combined,
    meetsThresholds:combined >= N4_MARKS.total && languageReading >= N4_MARKS.languageReading && listening >= N4_MARKS.listening}};
}
