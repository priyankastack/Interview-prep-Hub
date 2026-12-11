export type Technology = { _id: string; name: string; slug: string; description: string; order: number };
export type Topic = {
  _id: string; technologyId: string; name: string; slug: string; description: string;
  dayNumber: number; order: number; questionCount: number;
};
export type Question = {
  _id: string; topicId: string; technologyId: string; question: string; answer: string;
  explanation: string; difficulty: string; category: string; codeExample: string;
  expectedOutput: string; solution: string; tags: string[]; dayNumber: number; order: number;
  questionHi: string; answerHi: string; explanationHi: string;
};
