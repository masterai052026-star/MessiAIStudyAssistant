// Student self-check with the family's Gemini *skill* (ADR-0004; Gems were replaced by skills in the Gemini app).
// The app never calls Gemini: it opens gemini.google.com in a separate window (iframes are blocked by
// X-Frame-Options: DENY) and prepares a prompt that invokes the skill by name. Pure helpers — unit-tested.

export const GEMINI_APP_URL = "https://gemini.google.com/app";

export const SETTING_ENABLED = "student_gemini_enabled";
export const SETTING_SKILL = "gemini_skill_name";
export const SETTING_TRIGGER = "gemini_skill_trigger";
export const skillSettingFor = (subjectCode: string) => `${SETTING_SKILL}:${subjectCode}`;

export type Trigger = "/" | "@";
export const toTrigger = (v: string): Trigger => (v === "@" ? "@" : "/");

/** Skill names as typed after "/" or "@" in Gemini: letters (incl. Vietnamese), digits, space, - _ . ; 1–60 chars. */
export function isValidSkillName(raw: string): boolean {
  const s = raw.trim();
  return s.length >= 1 && s.length <= 60 && /^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(s);
}

/** Subject-specific skill wins over the default one. */
export function pickSkill(defaultName: string, subjectName: string): string | null {
  if (subjectName && isValidSkillName(subjectName)) return subjectName.trim();
  if (defaultName && isValidSkillName(defaultName)) return defaultName.trim();
  return null;
}

export interface PromptInput {
  skill: string | null;
  trigger: Trigger;
  subject: string;
  topic: string | null;
  question: string | null;
  answerKey: string | null; // only included when the parent allows it (never shown in the student UI)
  studentAnswer: string | null;
  criteria: { name: string; points: number }[] | null;
  maxScore: number;
  pageCount: number;
  language: "vi" | "en" | "both";
}

/** Prompt the student pastes into Gemini after the page images. Friendly explanation first, then one JSON block. */
export function buildSelfCheckPrompt(p: PromptInput): string {
  const lang = p.language === "en" ? "English" : p.language === "both" ? "Vietnamese and English" : "Vietnamese (tiếng Việt)";
  const rubric = p.criteria?.length ? p.criteria.map((c) => `- ${c.name}: ${c.points}`).join("\n") : `- whole task out of ${p.maxScore}`;
  const lines: (string | null)[] = [
    p.skill ? `${p.trigger}${p.skill}` : null,
    `Please check my Grade 5 homework. I attached ${p.pageCount} photo(s) of my handwritten work.`,
    `Subject: ${p.subject}${p.topic ? ` — Topic: ${p.topic}` : ""}`,
    `Question: ${p.question?.trim() || "(read it from my photos; if you cannot read it, tell me)"}`,
    p.answerKey?.trim() ? `Answer key: ${p.answerKey.trim()}` : null,
    p.studentAnswer?.trim() ? `My final answer: ${p.studentAnswer.trim()}` : null,
    `Rubric (max ${p.maxScore}):`,
    rubric,
    "",
    "How to answer:",
    "- Check every step of my work, not only the final answer. Other correct methods are OK.",
    "- Do NOT give me the full solution. For each wrong step, give a hint so I can fix it myself.",
    "- Never guess writing you cannot read; if a photo is unclear, set score to null and tell me.",
    `- Score must be between 0 and ${p.maxScore}.`,
    `- Write in ${lang}, short, kind and encouraging for a 10-year-old.`,
    "",
    "First write a short friendly explanation. Then, at the end, add exactly one ```json block like this:",
    '```json',
    `{"score": number|null, "extracted_answer": string|null, "steps": [{"description": string, "correct": true|false|null, "evidence": "page N"}], "error_type": string|null, "explanation": string|null, "suggested_exercise": string|null, "evidence_page": number|null}`,
    "```",
  ];
  return lines.filter((l): l is string => l !== null).join("\n");
}

/** Take the ```json block if present (Gemini adds prose around it), else the outermost {...}. */
export function extractJsonObject(text: string): string {
  const fenced = /```(?:json)?\s*(\{[\s\S]*?\})\s*```/i.exec(text);
  if (fenced) return fenced[1];
  const t = text.trim();
  const a = t.indexOf("{");
  const b = t.lastIndexOf("}");
  return a >= 0 && b > a ? t.slice(a, b + 1) : t;
}

/** Correct / incorrect / undetermined step counts for the student summary. */
export function stepSummary(steps: { correct: boolean | null }[]): { right: number; wrong: number; unknown: number } {
  return {
    right: steps.filter((s) => s.correct === true).length,
    wrong: steps.filter((s) => s.correct === false).length,
    unknown: steps.filter((s) => s.correct === null || s.correct === undefined).length,
  };
}

/** Suggested SKILL instructions (Gemini → Customize → Skills → create skill), shown to the parent in Settings. */
export const SKILL_INSTRUCTIONS = `Name: cham-bai-lop5
Description: Use when a Grade 5 student in Vietnam sends photos of handwritten homework and asks to check it.

Instructions:
You are a kind, careful homework checker for a 10-year-old student in Vietnam (Vietnamese primary curriculum).
1. Read each photo. Only use writing you can actually read; never guess unreadable text.
2. Check every reasoning step and the final answer. Accept other valid methods.
3. Name the exact mistake (not just "wrong") and the topic it belongs to.
4. Do NOT give the full solution. Give one hint per wrong step so the student can fix it.
5. Score strictly within the rubric given; if a photo is unreadable or the question is missing, use "score": null.
6. Write short, encouraging explanations in the language requested.
7. End every answer with exactly one \`\`\`json block:
{"score": number|null, "extracted_answer": string|null, "steps": [{"description": string, "correct": true|false|null, "evidence": "page N"}], "error_type": string|null, "explanation": string|null, "suggested_exercise": string|null, "evidence_page": number|null}`;
